import {
  apiError,
  expertiseValue,
  priorityValue,
  requestBody,
  routingModeValue,
} from "@/lib/api";
import { createTask, scheduleRouting } from "@/lib/service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await requestBody(request);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const requiredExpertise = expertiseValue(body.requiredExpertise);
    const priority = priorityValue(body.priority);
    const autoRoute = body.autoRoute === true;
    const mode =
      body.mode === undefined ? "NORMAL" : routingModeValue(body.mode);
    if (!title || title.length > 120) {
      return Response.json({ error: "Title is required and must be 120 characters or fewer." }, { status: 400 });
    }
    if (!description || description.length > 1_000) {
      return Response.json({ error: "Description is required and must be 1,000 characters or fewer." }, { status: 400 });
    }
    if (!requiredExpertise) {
      return Response.json({ error: "Choose a valid required expertise area." }, { status: 400 });
    }
    if (!priority) {
      return Response.json({ error: "Choose a valid priority." }, { status: 400 });
    }
    if (!mode) {
      return Response.json({ error: "Choose a valid routing simulation mode." }, { status: 400 });
    }
    const result = await createTask({
      title,
      description,
      requiredExpertise,
      priority,
      autoRoute,
      mode,
    });
    if (result.routingWork) scheduleRouting(result.routingWork);
    return Response.json({ task: result.task }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
