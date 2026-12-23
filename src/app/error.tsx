"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import { APP_NAME } from "@/lib/config";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[SyndicSahl ErrorBoundary]", error);
  }, [error]);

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
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-bad-soft text-bad">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-ink">
            Une erreur inattendue est survenue
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            حدث خطأ غير متوقع. يرجى إعادة المحاولة أو العودة إلى الصفحة الرئيسية.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={reset}
              className="btn btn-primary flex-1"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Réessayer</span>
            </button>
            <Link
              href="/"
              className="btn btn-secondary flex-1"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Accueil</span>
            </Link>
          </div>
        </div>
      </main>
      <div />
    </div>
  );
}
