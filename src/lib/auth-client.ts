import { createAuthClient } from "better-auth/react";

/** Browser-side client. Talks to /api/auth on the same origin. */
export const authClient = createAuthClient();
