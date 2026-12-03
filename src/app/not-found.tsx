import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { APP_NAME } from "@/lib/config";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
            S
          </div>
          <span className="text-sm font-semibold tracking-tight">{APP_NAME}</span>
        </Link>
      </header>

      <main className="mx-auto w-full max-w-md py-8">
        <div className="ss-animate-fade-up rounded-xl border border-zinc-200/90 bg-white p-6 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
            <Compass className="h-4 w-4" />
          </div>
          <p className="mt-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            404
          </p>
          <h1 className="mt-1 text-base font-semibold text-zinc-950 dark:text-zinc-100">
            Page introuvable
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Le lien demandé n&apos;existe pas ou a expiré. — هذه الصفحة غير موجودة.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Tableau de bord</span>
            </Link>
            <Link
              href="/landing"
              className="inline-flex flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Présentation
            </Link>
          </div>
        </div>
      </main>
      <div />
    </div>
  );
}
