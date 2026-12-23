import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { APP_NAME } from "@/lib/config";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-canvas p-4 text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-on-ink">
            S
          </div>
          <span className="text-sm font-semibold tracking-tight">{APP_NAME}</span>
        </Link>
      </header>

      <main className="mx-auto w-full max-w-md py-8">
        <div className="card ss-animate-fade-up p-6 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink">
            <Compass className="h-4 w-4" />
          </div>
          <p className="stat-label mt-3">
            404
          </p>
          <h1 className="mt-1 text-base font-semibold text-ink">
            Page introuvable
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Le lien demandé n&apos;existe pas ou a expiré. — هذه الصفحة غير موجودة.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/"
              className="btn btn-primary flex-1"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Tableau de bord</span>
            </Link>
            <Link
              href="/landing"
              className="btn btn-secondary flex-1"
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
