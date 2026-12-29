import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  AuditActor,
  AuditEvent,
  Contributor,
  Expertise,
  Priority,
  StoreState,
  Task,
} from "@/lib/types";

const dataPath = path.join(process.cwd(), "data.json");
let operationQueue: Promise<void> = Promise.resolve();

export class StoreError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "StoreError";
  }
}

export function createAuditEvent(
  actor: AuditActor,
  action: string,
  details: string,
  warnings?: string[],
): AuditEvent {
  return {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    actor,
    action,
    details,
    ...(warnings?.length ? { warnings } : {}),
  };
}

function historicalEvent(
  minutesAgo: number,
  actor: AuditActor,
  action: string,
  details: string,
): AuditEvent {
  return {
    id: randomUUID(),
    timestamp: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    actor,
    action,
    details,
  };
}

function seedState(): StoreState {
  const contributors: Contributor[] = [
    {
      id: "contrib-maya",
      name: "Maya Chen",
      expertise: ["finance", "data-analysis"],
      activeTaskId: "TSK-1042",
    },
    {
      id: "contrib-omar",
      name: "Omar Hassan",
      expertise: ["healthcare", "operations"],
      activeTaskId: null,
    },
    {
      id: "contrib-priya",
      name: "Priya Nair",
      expertise: ["finance", "healthcare"],
      activeTaskId: null,
    },
    {
      id: "contrib-leo",
      name: "Leo Martinez",
      expertise: ["data-analysis", "operations"],
      activeTaskId: null,
    },
  ];

  const tasks: Task[] = [
    {
      id: "TSK-1042",
      title: "Reconcile Q3 settlement discrepancies",
      description:
        "Review the payment processor variance report, isolate the three unmatched settlement batches, and prepare a reconciliation summary for finance leadership.",
      requiredExpertise: "finance",
      priority: "HIGH",
      status: "ACTIVE",
      assigneeId: "contrib-maya",
      routingAttemptId: null,
      routingStartedAt: null,
      createdAt: new Date(Date.now() - 43 * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - 27 * 60_000).toISOString(),
      history: [
        historicalEvent(43, "OPERATOR", "TASK_CREATED", "Task created from the weekly settlement review."),
        historicalEvent(42, "SYSTEM", "ROUTING_STARTED", "Automatic finance routing started in NORMAL mode."),
        historicalEvent(41, "SYSTEM", "CONTRIBUTOR_ASSIGNED", "Matched Maya Chen based on finance expertise and availability."),
        historicalEvent(27, "CONTRIBUTOR", "ASSIGNMENT_ACCEPTED", "Maya Chen accepted the assignment and began work."),
      ],
    },
    {
      id: "TSK-1041",
      title: "Validate discharge follow-up workflow",
      description:
        "Check the revised discharge checklist against the current care-transition policy and flag any follow-up steps missing an owner.",
      requiredExpertise: "healthcare",
      priority: "MEDIUM",
      status: "DECLINED",
      assigneeId: null,
      routingAttemptId: null,
      routingStartedAt: null,
      createdAt: new Date(Date.now() - 71 * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - 54 * 60_000).toISOString(),
      history: [
        historicalEvent(71, "OPERATOR", "TASK_CREATED", "Added after the care-transition policy update."),
        historicalEvent(69, "SYSTEM", "ROUTING_STARTED", "Automatic healthcare routing started in INSTANT mode."),
        historicalEvent(67, "SYSTEM", "CONTRIBUTOR_ASSIGNED", "Matched Omar Hassan based on healthcare expertise and availability."),
        historicalEvent(54, "CONTRIBUTOR", "ASSIGNMENT_DECLINED", "Omar Hassan declined due to a competing clinical review. Re-route or manually assign."),
      ],
    },
    {
      id: "TSK-1039",
      title: "Refresh warehouse SLA exception report",
      description:
        "Compile late-pick and delayed-dispatch exceptions from the last 24 hours and identify the two highest-impact warehouse lanes.",
      requiredExpertise: "operations",
      priority: "LOW",
      status: "NO_MATCH",
      assigneeId: null,
      routingAttemptId: null,
      routingStartedAt: null,
      createdAt: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - 96 * 60_000).toISOString(),
      history: [
        historicalEvent(120, "OPERATOR", "TASK_CREATED", "Routine operations reporting request."),
        historicalEvent(115, "SYSTEM", "ROUTING_STARTED", "Automatic routing started in NORMAL mode."),
        historicalEvent(96, "SYSTEM", "NO_MATCH_FOUND", "No eligible operations contributor was available when the routing window closed."),
      ],
    },
    {
      id: "TSK-1038",
      title: "Review cohort retention outliers",
      description:
        "Compare month-over-month retention across the latest onboarding cohorts and annotate any segments with a material drop-off.",
      requiredExpertise: "data-analysis",
      priority: "HIGH",
      status: "CREATED",
      assigneeId: null,
      routingAttemptId: null,
      routingStartedAt: null,
      createdAt: new Date(Date.now() - 8 * 60_000).toISOString(),
      updatedAt: new Date(Date.now() - 8 * 60_000).toISOString(),
      history: [
        historicalEvent(8, "OPERATOR", "TASK_CREATED", "Draft saved from the growth operations intake."),
      ],
    },
  ];

  return { tasks, contributors };
}

async function readFromDisk(): Promise<StoreState> {
  try {
    const content = await readFile(dataPath, "utf8");
    return JSON.parse(content) as StoreState;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      const initialState = seedState();
      await writeToDisk(initialState);
      return initialState;
    }
    throw error;
  }
}

async function writeToDisk(state: StoreState): Promise<void> {
  await mkdir(path.dirname(dataPath), { recursive: true });
  const temporaryPath = `${dataPath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  await rename(temporaryPath, dataPath);
}

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = operationQueue.then(operation);
  operationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export function readState(): Promise<StoreState> {
  return serialize(readFromDisk);
}

export function updateState<T>(
  update: (state: StoreState) => T | Promise<T>,
): Promise<T> {
  return serialize(async () => {
    const state = await readFromDisk();
    const result = await update(state);
    await writeToDisk(state);
    return result;
  });
}

export function resetState(): Promise<StoreState> {
  return serialize(async () => {
    const state = seedState();
    await writeToDisk(state);
    return state;
  });
}

export function newTask(input: {
  title: string;
  description: string;
  requiredExpertise: Expertise;
  priority: Priority;
  status?: Task["status"];
}): Task {
  const now = new Date().toISOString();
  return {
    id: `TSK-${randomUUID().slice(0, 8).toUpperCase()}`,
    title: input.title,
    description: input.description,
    requiredExpertise: input.requiredExpertise,
    priority: input.priority,
    status: input.status ?? "CREATED",
    assigneeId: null,
    routingAttemptId: null,
    routingStartedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [createAuditEvent("OPERATOR", "TASK_CREATED", "Task created in the operator console.")],
  };
}

export function findTask(state: StoreState, taskId: string): Task {
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) throw new StoreError("Task not found.", 404);
  return task;
}

export function findContributor(state: StoreState, contributorId: string): Contributor {
  const contributor = state.contributors.find((candidate) => candidate.id === contributorId);
  if (!contributor) throw new StoreError("Contributor not found.", 404);
  return contributor;
}
