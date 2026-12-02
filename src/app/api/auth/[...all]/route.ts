import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

// Built per request rather than at import, so `next build` needs no database.
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
