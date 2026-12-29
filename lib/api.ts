import { StoreError } from "@/lib/store";
import { EXPERTISE_AREAS } from "@/lib/types";
import type { ContributorAction, Priority, RoutingMode } from "@/lib/types";

export async function requestBody(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new StoreError("Request body must be valid JSON.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new StoreError("Request body must be a JSON object.", 400);
  }
  return body as Record<string, unknown>;
}

export function apiError(error: unknown): Response {
  if (error instanceof StoreError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error("Unhandled task-router API error.", error);
  return Response.json({ error: "An unexpected server error occurred." }, { status: 500 });
}

export function expertiseValue(value: unknown): (typeof EXPERTISE_AREAS)[number] | null {
  return typeof value === "string" &&
    (EXPERTISE_AREAS as readonly string[]).includes(value)
    ? (value as (typeof EXPERTISE_AREAS)[number])
    : null;
}

export function priorityValue(value: unknown): Priority | null {
  return value === "LOW" || value === "MEDIUM" || value === "HIGH" ? value : null;
}

export function routingModeValue(value: unknown): RoutingMode | null {
  return value === "NORMAL" ||
    value === "INSTANT" ||
    value === "FORCE_HANG" ||
    value === "FORCE_NO_MATCH"
    ? value
    : null;
}

export function contributorActionValue(value: unknown): ContributorAction | null {
  return value === "ACCEPT" ||
    value === "DECLINE" ||
    value === "FAIL" ||
    value === "COMPLETE"
    ? value
    : null;
}
