import { ApiError } from "../types";

/** The browser gets a short error code; details stay in the server log. */
export async function answer(fn: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await fn());
  } catch (e) {
    if (!(e instanceof ApiError)) console.error(e);
    return Response.json({ error: e instanceof ApiError ? e.code : "unknown" }, { status: 400 });
  }
}
/** "" never matches a stored hash, so an unset secret means "forbidden". */
export const serverSecret = () => process.env.SERVER_SECRET ?? "";
