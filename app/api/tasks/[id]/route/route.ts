import { apiError, requestBody, routingModeValue } from "@/lib/api";
import { routeTask, scheduleRouting } from "@/lib/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = await requestBody(request);
    const mode = body.mode === undefined ? "NORMAL" : routingModeValue(body.mode);
    if (!mode) {
      return Response.json({ error: "Choose a valid routing simulation mode." }, { status: 400 });
    }
    const result = await routeTask(id, mode);
    scheduleRouting(result.routingWork);
    return Response.json({ task: result.task }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
