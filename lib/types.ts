export const EXPERTISE_AREAS = [
  "finance",
  "healthcare",
  "data-analysis",
  "operations",
] as const;

export type Expertise = (typeof EXPERTISE_AREAS)[number];
export type Priority = "LOW" | "MEDIUM" | "HIGH";
export type TaskStatus =
  | "CREATED"
  | "ROUTING"
  | "ASSIGNED"
  | "ACTIVE"
  | "NO_MATCH"
  | "DECLINED"
  | "FAILED"
  | "COMPLETED";
export type RoutingMode =
  | "NORMAL"
  | "INSTANT"
  | "FORCE_HANG"
  | "FORCE_NO_MATCH";
export type AuditActor = "SYSTEM" | "OPERATOR" | "CONTRIBUTOR";

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: AuditActor;
  action: string;
  details: string;
  warnings?: string[];
}

export interface Contributor {
  id: string;
  name: string;
  expertise: Expertise[];
  activeTaskId: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  requiredExpertise: Expertise;
  priority: Priority;
  status: TaskStatus;
  assigneeId: string | null;
  routingAttemptId: string | null;
  routingStartedAt: string | null;
  createdAt: string;
  updatedAt: string;
  history: AuditEvent[];
}

export interface StoreState {
  tasks: Task[];
  contributors: Contributor[];
}

export interface StateResponse extends StoreState {
  serverTimestamp: string;
}

export type ContributorAction = "ACCEPT" | "DECLINE" | "FAIL" | "COMPLETE";
