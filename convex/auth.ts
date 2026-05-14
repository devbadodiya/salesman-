import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";

/** Lowercase emails that become ADMIN on sign-up. Add more via Convex env `ADMIN_EMAILS` (comma-separated). */
const DEFAULT_ADMIN_EMAILS = ["dbadodiya09@gmail.com"];

function isAdminSignupEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const fromEnv =
    process.env.ADMIN_EMAILS?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) ??
    [];
  const allowed = new Set([...DEFAULT_ADMIN_EMAILS, ...fromEnv]);
  return allowed.has(normalized);
}

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      profile: (params, _ctx) => {
        const email = String(params.email ?? "")
          .trim()
          .toLowerCase();
        if (!email.includes("@")) {
          throw new Error("Invalid email");
        }
        const flow = params.flow as string | undefined;
        if (flow === "signUp") {
          const name = String(params.name ?? "").trim() || "User";
          const role = isAdminSignupEmail(email) ? ("ADMIN" as const) : ("SALES" as const);

          const requestedCode = String(params.salesCode ?? "").trim();
          const salesCode =
            requestedCode.length >= 2
              ? requestedCode.toUpperCase()
              : role === "ADMIN"
                ? `ADM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
                : `SL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

          return { email, name, role, salesCode };
        }
        // Sign-in and other flows: only email — do not pass role/name/salesCode or Convex
        // Auth will patch the user and would overwrite ADMIN with SALES on every login.
        return { email } as {
          email: string;
          name: string;
          role: "ADMIN" | "SALES";
          salesCode: string;
        };
      },
    }),
  ],
});
