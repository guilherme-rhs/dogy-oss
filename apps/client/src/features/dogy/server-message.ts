import { isAxiosError } from "axios";

/** What the server says in Portuguese to the person. Other errors stay general. */
export function serverMessage(err: unknown): string | undefined {
  if (!isAxiosError(err)) return undefined;
  const { status, data } = err.response ?? {};
  return [400, 403, 404, 409, 413, 429].includes(status) &&
    typeof data?.message === "string"
    ? data.message
    : undefined;
}
