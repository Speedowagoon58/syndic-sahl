"use client";

import { useApp } from "@/context/AppContext";
import type { Locale } from "@/lib/types";

const options = [
  ["fr", "FR", "Français"],
  ["ar", "ع", "العربية"],
  ["en", "EN", "English"],
] as const satisfies readonly (readonly [Locale, string, string])[];

export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useApp();
  return (
    <div
      role="group"
      aria-label={{ fr: "Langue", ar: "اللغة", en: "Language" }[locale]}
      className={`inline-flex shrink-0 items-center ${className}`}
    >
      {options.map(([code, shortLabel, label]) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={label}
          title={label}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className="h-9 min-w-9 cursor-pointer rounded-[10px] px-2 text-sm text-muted hover:text-ink aria-pressed:font-semibold aria-pressed:text-ink"
        >
          {shortLabel}
        </button>
      ))}
    </div>
  );
}
