import { apiError } from "@/lib/api";
import { readState } from "@/lib/service";

export async function GET(): Promise<Response> {
  try {
    const state = await readState();
    return Response.json(
      { ...state, serverTimestamp: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
