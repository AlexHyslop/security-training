import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Browser-side client. Talks to /api/auth on the same origin. */
export const authClient = createAuthClient({
  plugins: [
    twoFactorClient({
      // The sign-in form handles the second step itself, without a page reload.
      onTwoFactorRedirect() {},
    }),
  ],
});
