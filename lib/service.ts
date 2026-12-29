import { randomUUID } from "node:crypto";
import {
  createAuditEvent,
  findContributor,
  findTask,
  newTask,
  readState,
  resetState,
  StoreError,
  updateState,
} from "@/lib/store";
import type {
  ContributorAction,
  Expertise,
  Priority,
  RoutingMode,
  StoreState,
  Task,
} from "@/lib/types";

export interface RoutingWork {
  taskId: string;
  attemptId: string;
  mode: RoutingMode;
  delayMs: number;
  hangs: boolean;
}

function beginRouting(task: Task, mode: RoutingMode): RoutingWork {
  const now = new Date().toISOString();
  const attemptId = randomUUID();
  task.status = "ROUTING";
  task.routingAttemptId = attemptId;
  task.routingStartedAt = now;
  task.assigneeId = null;
  task.updatedAt = now;
  task.history.push(
    createAuditEvent(
      "SYSTEM",
      "ROUTING_STARTED",
      `Routing attempt ${attemptId} started in ${mode} mode.`,
    ),
  );

  const delays: Record<RoutingMode, number> = {
    NORMAL: 5_000 + Math.floor(Math.random() * 15_001),
    INSTANT: 2_000,
    FORCE_HANG: 0,
    FORCE_NO_MATCH: 3_000,
  };
  const hangs = mode === "FORCE_HANG" || (mode === "NORMAL" && Math.random() < 0.2);
  return { taskId: task.id, attemptId, mode, delayMs: delays[mode], hangs };
}

function freeCurrentAssignee(state: StoreState, task: Task): void {
  if (!task.assigneeId) return;
  const contributor = state.contributors.find((person) => person.id === task.assigneeId);
  if (contributor?.activeTaskId === task.id) contributor.activeTaskId = null;
  task.assigneeId = null;
}

export async function createTask(input: {
  title: string;
  description: string;
  requiredExpertise: Expertise;
  priority: Priority;
  autoRoute: boolean;
  mode: RoutingMode;
}): Promise<{ task: Task; routingWork: RoutingWork | null }> {
  return updateState((state) => {
    const task = newTask(input);
    state.tasks.unshift(task);
    const routingWork = input.autoRoute ? beginRouting(task, input.mode) : null;
    return { task, routingWork };
  });
}

export async function routeTask(
  taskId: string,
  mode: RoutingMode,
): Promise<{ task: Task; routingWork: RoutingWork }> {
  return updateState((state) => {
    const task = findTask(state, taskId);
    if (!["CREATED", "ROUTING", "NO_MATCH", "DECLINED", "FAILED"].includes(task.status)) {
      throw new StoreError(`A ${task.status} task cannot be routed.`, 409);
    }
    freeCurrentAssignee(state, task);
    const routingWork = beginRouting(task, mode);
    return { task, routingWork };
  });
}

export function scheduleRouting(work: RoutingWork): void {
  if (work.hangs) return;
  const timer = setTimeout(() => {
    void completeRouting(work).catch((error: unknown) => {
      console.error(`Routing worker failed for task ${work.taskId}.`, error);
    });
  }, work.delayMs);
  timer.unref?.();
}

async function completeRouting(work: RoutingWork): Promise<void> {
  await updateState((state) => {
    const task = state.tasks.find((candidate) => candidate.id === work.taskId);
    if (!task) return;
    if (task.status !== "ROUTING" || task.routingAttemptId !== work.attemptId) {
      task.history.push(
        createAuditEvent(
          "SYSTEM",
          "STALE_ROUTING_IGNORED",
          `Background routing attempt #${work.attemptId} returned late and was ignored because an operator already intervened.`,
        ),
      );
      task.updatedAt = new Date().toISOString();
      return;
    }

    const completedAt = new Date().toISOString();
    task.routingAttemptId = null;
    task.routingStartedAt = null;
    task.updatedAt = completedAt;

    if (work.mode === "FORCE_NO_MATCH") {
      task.status = "NO_MATCH";
      task.history.push(
        createAuditEvent(
          "SYSTEM",
          "NO_MATCH_FOUND",
          "Simulation completed in FORCE_NO_MATCH mode; no contributor was assigned.",
        ),
      );
      return;
    }

    const eligible = state.contributors.filter(
      (contributor) =>
        contributor.activeTaskId === null &&
        contributor.expertise.includes(task.requiredExpertise),
    );
    if (!eligible.length) {
      task.status = "NO_MATCH";
      task.history.push(
        createAuditEvent(
          "SYSTEM",
          "NO_MATCH_FOUND",
          "No contributor with the required expertise was available when routing completed.",
        ),
      );
      return;
    }

    const contributor = eligible[Math.floor(Math.random() * eligible.length)];
    contributor.activeTaskId = task.id;
    task.assigneeId = contributor.id;
    task.status = "ASSIGNED";
    task.history.push(
      createAuditEvent(
        "SYSTEM",
        "CONTRIBUTOR_ASSIGNED",
        `Matched ${contributor.name} based on ${task.requiredExpertise} expertise and current availability.`,
      ),
    );
  });
}

export async function interveneTask(
  taskId: string,
  contributorId: string,
  note: string,
): Promise<Task> {
  return updateState((state) => {
    const task = findTask(state, taskId);
    const contributor = findContributor(state, contributorId);
    if (task.status === "COMPLETED") {
      throw new StoreError("A completed task cannot be reassigned.", 409);
    }
    if (contributor.activeTaskId && contributor.activeTaskId !== task.id) {
      throw new StoreError(`${contributor.name} is already assigned to another task.`, 409);
    }

    const warnings: string[] = [];
    if (!contributor.expertise.includes(task.requiredExpertise)) {
      warnings.push(`${contributor.name} does not have the required ${task.requiredExpertise} expertise.`);
    }
    if (task.status === "ROUTING" && task.routingAttemptId) {
      warnings.push(`Routing attempt ${task.routingAttemptId} was overridden.`);
    }

    freeCurrentAssignee(state, task);
    contributor.activeTaskId = task.id;
    task.assigneeId = contributor.id;
    task.status = "ASSIGNED";
    task.routingAttemptId = null;
    task.routingStartedAt = null;
    task.updatedAt = new Date().toISOString();
    task.history.push(
      createAuditEvent(
        "OPERATOR",
        warnings.length ? "MANUAL_ASSIGNMENT_WITH_WARNINGS" : "MANUAL_ASSIGNMENT",
        `Operator assigned the task to ${contributor.name}.${note ? ` Note: ${note}` : ""}`,
        warnings,
      ),
    );
    return task;
  });
}

export async function applyContributorAction(
  taskId: string,
  action: ContributorAction,
  reason: string,
): Promise<Task> {
  return updateState((state) => {
    const task = findTask(state, taskId);
    const contributor = task.assigneeId
      ? findContributor(state, task.assigneeId)
      : null;
    if (!contributor) throw new StoreError("This task has no assigned contributor.", 409);
    if (action === "ACCEPT" && task.status !== "ASSIGNED") {
      throw new StoreError("Only an assigned task can be accepted.", 409);
    }
    if (["DECLINE", "FAIL"].includes(action) && task.status !== "ASSIGNED") {
      throw new StoreError("Only an assigned task can be declined or failed.", 409);
    }
    if (action === "COMPLETE" && task.status !== "ACTIVE") {
      throw new StoreError("Only an active task can be completed.", 409);
    }

    const now = new Date().toISOString();
    task.updatedAt = now;
    if (action === "ACCEPT") {
      task.status = "ACTIVE";
      task.history.push(
        createAuditEvent("CONTRIBUTOR", "ASSIGNMENT_ACCEPTED", `${contributor.name} accepted the assignment.`),
      );
    } else if (action === "DECLINE" || action === "FAIL") {
      contributor.activeTaskId = null;
      task.assigneeId = null;
      task.status = action === "DECLINE" ? "DECLINED" : "FAILED";
      const failureReason = reason || "No additional reason was supplied.";
      task.history.push(
        createAuditEvent(
          "CONTRIBUTOR",
          action === "DECLINE" ? "ASSIGNMENT_DECLINED" : "ASSIGNMENT_FAILED",
          `${contributor.name} ${action === "DECLINE" ? "declined" : "could not start"} the assignment. Reason: ${failureReason}`,
        ),
      );
    } else {
      contributor.activeTaskId = null;
      task.status = "COMPLETED";
      task.history.push(
        createAuditEvent("CONTRIBUTOR", "TASK_COMPLETED", `${contributor.name} completed the task.`),
      );
    }
    return task;
  });
}

export { readState, resetState };
