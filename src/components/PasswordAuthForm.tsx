"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

export type PasswordAuthFormProps = {
  afterAuthRedirect: string;
  headingSignIn: string;
  headingSignUp: string;
  subheading?: string;
  idPrefix?: string;
  footerLink?: { href: string; label: string };
};

export function PasswordAuthForm({
  afterAuthRedirect,
  headingSignIn,
  headingSignUp,
  subheading = "Email and password (Convex)",
  idPrefix = "auth-",
  footerLink,
}: PasswordAuthFormProps) {
  const { signIn } = useAuthActions();
  const router = useRouter();
  const [step, setStep] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [salesCode, setSalesCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (step === "signUp") {
        await signIn("password", {
          flow: "signUp",
          email: email.trim().toLowerCase(),
          password,
          name: name.trim() || "User",
          salesCode: salesCode.trim(),
        });
      } else {
        await signIn("password", {
          flow: "signIn",
          email: email.trim().toLowerCase(),
          password,
        });
      }
      router.push(afterAuthRedirect);
      router.refresh();
    } catch (err) {
      const raw =
        err instanceof Error ? err.message : "Sign-in failed.";
      const cleaned = raw.replace(/^\[Request ID:[^\]]+\]\s*/i, "").trim();
      setError(cleaned || "Something went wrong. Try again.");
      setPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-sm space-y-8">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          {step === "signIn" ? headingSignIn : headingSignUp}
        </h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          {subheading}
        </p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        {step === "signUp" ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor={`${idPrefix}name`} className="text-sm font-medium">
                Name
              </label>
              <input
                id={`${idPrefix}name`}
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-base outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${idPrefix}salesCode`} className="text-sm font-medium">
                Badge / ID (optional)
              </label>
              <input
                id={`${idPrefix}salesCode`}
                name="salesCode"
                type="text"
                placeholder="e.g. ADM-001"
                value={salesCode}
                onChange={(e) => setSalesCode(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-base outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <p className="text-xs text-zinc-500">
                Leave blank to auto-generate an ID.
              </p>
            </div>
          </>
        ) : null}
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}email`} className="text-sm font-medium">
            Email
          </label>
          <input
            id={`${idPrefix}email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-base outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}password`} className="text-sm font-medium">
            Password
          </label>
          <input
            id={`${idPrefix}password`}
            name="password"
            type="password"
            autoComplete={step === "signUp" ? "new-password" : "current-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-3 text-base outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <p className="text-xs text-zinc-500">At least 8 characters.</p>
        </div>
        {error ? (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center rounded-xl bg-zinc-900 py-3.5 text-base font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {pending
            ? step === "signIn"
              ? "Signing in…"
              : "Creating account…"
            : step === "signIn"
              ? "Sign in"
              : "Sign up"}
        </button>
        <button
          type="button"
          className="w-full text-center text-sm text-zinc-600 underline dark:text-zinc-400"
          onClick={() => {
            setStep(step === "signIn" ? "signUp" : "signIn");
            setError(null);
          }}
        >
          {step === "signIn"
            ? "Need an account? Sign up"
            : "Have an account? Sign in"}
        </button>
        {footerLink ? (
          <p className="text-center text-sm text-zinc-500">
            <Link
              href={footerLink.href}
              className="font-medium text-zinc-800 underline dark:text-zinc-200"
            >
              {footerLink.label}
            </Link>
          </p>
        ) : null}
      </form>
    </div>
  );
}
