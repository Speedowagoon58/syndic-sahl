"use client";

import { useApp } from "@/context/AppContext";
import type { Locale } from "@/lib/types";

const options = [
  ["fr", "FR", "Français"],
  ["ar", "عربي", "العربية"],
  ["en", "EN", "English"],
] as const satisfies readonly (readonly [Locale, string, string])[];

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useApp();
  return (
    <div
      role="group"
      aria-label={{ fr: "Langue", ar: "اللغة", en: "Language" }[locale]}
      className={`inline-flex shrink-0 items-center rounded-md border border-zinc-200 bg-white p-0.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-900 ${className}`}
    >
      {options.map(([code, shortLabel, label]) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={label}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className="rounded px-2 py-1 text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 aria-pressed:bg-zinc-900 aria-pressed:text-white dark:text-zinc-400 dark:hover:text-white dark:aria-pressed:bg-zinc-100 dark:aria-pressed:text-zinc-950"
        >
          {shortLabel}
        </button>
      ))}
    </div>
  );
}
