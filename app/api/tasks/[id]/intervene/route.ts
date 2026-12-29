import { apiError, requestBody } from "@/lib/api";
import { StoreError } from "@/lib/store";
import { interveneTask } from "@/lib/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = await requestBody(request);
    const contributorId =
      typeof body.contributorId === "string" ? body.contributorId : "";
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!contributorId) throw new StoreError("Choose a contributor.", 400);
    if (note.length > 500) throw new StoreError("Intervention notes must be 500 characters or fewer.", 400);
    const task = await interveneTask(id, contributorId, note);
    return Response.json({ task });
  } catch (error) {
    return apiError(error);
  }
}
