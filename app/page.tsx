import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { connection } from "next/server";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { db } from "@/lib/firebase";

const demoUsers = [
  { id: "coach-asha", name: "Asha", role: "coach" },
  { id: "learner-ravi", name: "Ravi", role: "learner" },
  { id: "learner-meera", name: "Meera", role: "learner" },
];

async function seed() {
  "use server";
  const batch = db.batch();
  for (const { id, ...user } of demoUsers) {
    batch.set(db.collection("users").doc(id), user);
  }
  await batch.commit();
  revalidatePath("/");
}

async function UserList() {
  await connection(); // load fresh data on every request
  const snapshot = await db.collection("users").get();

  if (snapshot.empty) {
    return (
      <form action={seed} className="text-center">
        <button className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:outline-indigo-400">
          Load demo users
        </button>
      </form>
    );
  }

  return (
    <ul className="space-y-2.5">
      {snapshot.docs.map((doc) => {
        const user = doc.data();
        return (
          <li key={doc.id}>
            <Link
              href={`/${user.role}/${doc.id}`}
              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-indigo-700 dark:focus-visible:outline-indigo-400"
            >
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {user.name}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium capitalize text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {user.role}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <AppHeader />

      <main className="mx-auto w-full max-w-md flex-1 space-y-6 px-4 py-12 sm:px-6">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Choose a demo user
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Switch between coach and learner views. Demo switching replaces real
            login in this prototype.
          </p>
        </div>

        <section className="rounded-lg border border-zinc-200 bg-zinc-100/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
          <Suspense
            fallback={
              <p className="py-4 text-center text-sm text-zinc-600 dark:text-zinc-400">
                Loading users...
              </p>
            }
          >
            <UserList />
          </Suspense>
        </section>
      </main>
    </div>
  );
}
