"use client";

import { useApp } from "@/context/AppContext";
import type { Locale } from "@/lib/types";

const options = [
  ["fr", "FR", "Français"],
  ["ar", "عربي", "العربية"],
  ["en", "EN", "English"],
] as const satisfies readonly (readonly [Locale, string, string])[];

export function LanguageSwitcher({
  className = "",
  compact = false,
}: {
  className?: string;
  /** On phones, collapse the three buttons into one select so the header never overflows. */
  compact?: boolean;
}) {
  const { locale, setLocale } = useApp();
  const groupLabel = { fr: "Langue", ar: "اللغة", en: "Language" }[locale];
  return (
    <>
      {compact && (
        <select
          aria-label={groupLabel}
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          className={`shrink-0 rounded-md border border-zinc-200 bg-white px-1.5 py-1 text-xs font-medium text-zinc-700 sm:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 ${className}`}
        >
          {options.map(([code, shortLabel]) => (
            <option key={code} value={code} lang={code}>
              {shortLabel}
            </option>
          ))}
        </select>
      )}
    <div
      role="group"
      aria-label={groupLabel}
      className={`${compact ? "hidden sm:inline-flex" : "inline-flex"} shrink-0 items-center rounded-md border border-zinc-200 bg-white p-0.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-900 ${className}`}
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
    </>
  );
}
