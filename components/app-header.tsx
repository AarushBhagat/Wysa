import Link from "next/link";
import type { UserRole } from "@/lib/types";

export function AppHeader({
  user,
}: {
  user?: { name: string; role: UserRole };
}) {
  return (
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="text-lg font-semibold tracking-tight text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-zinc-100 dark:focus-visible:outline-indigo-400"
        >
          Think<span className="text-indigo-600 dark:text-indigo-400">Loop</span>
        </Link>

        {user && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {user.name}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium capitalize text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {user.role}
              </span>
            </span>
            <Link
              href="/"
              className="rounded px-2 py-1 text-sm font-medium text-indigo-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-indigo-400 dark:focus-visible:outline-indigo-400"
            >
              Switch user
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
