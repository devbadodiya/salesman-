import Link from "next/link";

export function LoginHeader() {
  return (
    <header className="sticky top-0 z-10 shrink-0 border-b border-zinc-200 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
        >
          RouteTrack
        </Link>
        <nav className="flex items-center gap-0.5 text-sm">
          <Link
            href="/field"
            className="rounded-lg px-3 py-2 text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            Sales login
          </Link>
          <Link
            href="/admin"
            className="rounded-lg bg-zinc-900 px-3 py-2 font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Admin login
          </Link>
        </nav>
      </div>
    </header>
  );
}
