import { apiError } from "@/lib/api";
import { resetState } from "@/lib/service";

export async function POST(): Promise<Response> {
  try {
    return Response.json(await resetState());
  } catch (error) {
    return apiError(error);
  }
}
