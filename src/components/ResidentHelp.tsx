"use client";
import {useState} from "react";
import {Check, Copy, KeyRound, MessageCircle} from "lucide-react";
import {resident} from "@/lib/signup";
import type {SetupLocale} from "@/lib/use-setup";
import {buildWhatsAppUrl} from "@/lib/whatsapp";

/** Guidance for residents who signed in without their syndic's invite link. */
export function ResidentHelp({locale, onBack}: {locale: SetupLocale; onBack: () => void}) {
  const r = resident[locale];
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (typeof navigator.share === "function") { await navigator.share({text: r.message}); return; }
      await navigator.clipboard.writeText(r.message);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* user dismissed the share sheet */ }
  };
  return <div>
    <button type="button" className="mb-3 text-sm font-medium underline" onClick={onBack}>{r.back}</button>
    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"><KeyRound className="h-4 w-4"/></div>
    <h1 className="mt-3 text-xl font-semibold">{r.title}</h1>
    <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{r.body}</p>
    <ol className="mt-4 space-y-2">
      {r.steps.map((step, i) => <li key={i} className="flex gap-3 text-sm leading-6">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950">{i + 1}</span>
        <span>{step}</span>
      </li>)}
    </ol>
    <a href={buildWhatsAppUrl(null, r.message)} target="_blank" rel="noopener noreferrer"
      className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700">
      <MessageCircle className="h-4 w-4"/><span>{r.whatsapp}</span>
    </a>
    <button type="button" onClick={share}
      className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-4 py-2.5 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
      {copied ? <Check className="h-4 w-4 text-emerald-600"/> : <Copy className="h-4 w-4"/>}<span>{r.share}</span>
    </button>
    <p className="mt-4 border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">{r.note}</p>
  </div>;
}
