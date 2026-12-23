"use client";

import React from "react";
import { BrandMark } from "@/components/Brand";
import type { Locale } from "@/lib/types";

const DEFAULT_STATUS: Record<Locale, string> = {
  fr: "Chargement…",
  ar: "جارٍ التحميل…",
  en: "Loading…",
};

export function LoadingScreen({
  statusText,
  locale = "fr",
  exiting = false,
  overlay = false,
}: {
  statusText?: string;
  locale?: Locale;
  exiting?: boolean;
  overlay?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print ss-curtain flex flex-col items-center justify-center gap-5 bg-canvas ${
        overlay ? "fixed inset-0 z-[100]" : "min-h-screen w-full"
      } ${exiting ? "ss-curtain-exit" : ""}`}
    >
      <BrandMark className="size-10" />
      <div className="h-0.5 w-24 overflow-hidden rounded-full bg-subtle">
        <div className="ss-loading-line h-full w-1/3 rounded-full bg-ink" />
      </div>
      <span className="sr-only">{statusText || DEFAULT_STATUS[locale]}</span>
    </div>
  );
}
