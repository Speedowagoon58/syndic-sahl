"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { CenteredPage } from "@/components/Brand";
import { useApp } from "@/context/AppContext";

const COPY = {
  fr: {
    title: "Une erreur inattendue est survenue",
    body: "Réessayez, ou revenez à l’accueil.",
    retry: "Réessayer",
    home: "Accueil",
  },
  ar: {
    title: "حدث خطأ غير متوقع",
    body: "يرجى إعادة المحاولة أو العودة إلى الصفحة الرئيسية.",
    retry: "إعادة المحاولة",
    home: "الرئيسية",
  },
  en: {
    title: "Something went wrong",
    body: "Try again, or go back to the home page.",
    retry: "Try again",
    home: "Home",
  },
};

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useApp();
  const c = COPY[locale];

  useEffect(() => {
    console.error("[SyndicSahl ErrorBoundary]", error);
  }, [error]);

  return (
    <CenteredPage brandHref="/">
      <h1 className="page-title">{c.title}</h1>
      <p className="page-hint mt-2">{c.body}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="btn btn-primary">
          {c.retry}
        </button>
        <Link href="/" className="btn btn-secondary">
          {c.home}
        </Link>
      </div>
    </CenteredPage>
  );
}
