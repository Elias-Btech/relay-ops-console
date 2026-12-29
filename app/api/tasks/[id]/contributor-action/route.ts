import { apiError, contributorActionValue, requestBody } from "@/lib/api";
import { StoreError } from "@/lib/store";
import { applyContributorAction } from "@/lib/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = await requestBody(request);
    const action = contributorActionValue(body.action);
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!action) throw new StoreError("Choose a valid contributor action.", 400);
    if (reason.length > 500) throw new StoreError("Reasons must be 500 characters or fewer.", 400);
    const task = await applyContributorAction(id, action, reason);
    return Response.json({ task });
  } catch (error) {
    return apiError(error);
  }
}
