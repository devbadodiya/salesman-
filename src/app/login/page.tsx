import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { LoginHeader } from "./LoginHeader";

export default function LoginPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <LoginHeader />
      <div className="flex flex-1 flex-col justify-center px-4 py-8">
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-sm py-12 text-center text-sm text-zinc-500">
              Loading…
            </div>
          }
        >
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
