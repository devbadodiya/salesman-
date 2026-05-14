"use client";

import { useSearchParams } from "next/navigation";
import { PasswordAuthForm } from "@/components/PasswordAuthForm";

export function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/";

  return (
    <PasswordAuthForm
      afterAuthRedirect={callbackUrl}
      headingSignIn="Sign in"
      headingSignUp="Create account"
      subheading="Email and password (Convex)"
      idPrefix="login-"
    />
  );
}
