"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Check, Clock, Copy, KeyRound, MessageCircle} from "lucide-react";
import {useApp} from "@/context/AppContext";
import {normalizeJoinCode} from "@/lib/join-code";
import {joinCopy} from "@/lib/join-copy";
import {resident} from "@/lib/signup";
import type {SetupLocale} from "@/lib/use-setup";
import {buildWhatsAppUrl} from "@/lib/whatsapp";

/** Guidance for residents who signed in without their syndic's invite link. */
export function ResidentHelp({locale, onBack}: {locale: SetupLocale; onBack: () => void}) {
  const r = resident[locale];
  const c = joinCopy[locale];
  const router = useRouter();
  const {joinRequests} = useApp();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [copied, setCopied] = useState(false);
  const goToCode = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeJoinCode(code);
    if (!normalized) { setCodeError(true); return; }
    router.push(`/join/${normalized}`);
  };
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
    {joinRequests.length > 0 && <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm dark:border-amber-900/60 dark:bg-amber-950/40">
      <p className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-300"><Clock className="h-4 w-4"/>{c.pendingListTitle}</p>
      <ul className="mt-1.5 space-y-1 text-amber-800 dark:text-amber-200/90">
        {joinRequests.map((j) => <li key={j.id}>{j.buildingName}{j.unitLabel ? ` · ${j.unitLabel}` : ""}</li>)}
      </ul>
    </div>}
    <form onSubmit={goToCode} className="mt-4 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <label htmlFor="join-code" className="text-sm font-semibold">{c.enterCodeTitle}</label>
      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{c.enterCodeHint}</p>
      <div className="mt-2 flex gap-2">
        <input id="join-code" dir="ltr" value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          onChange={(e) => { setCode(e.target.value); setCodeError(false); }} placeholder={c.codePlaceholder} maxLength={12}
          className="min-h-11 flex-1 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm uppercase tracking-widest dark:border-zinc-700 dark:bg-zinc-900"/>
        <button type="submit" className="min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950">{c.continueBtn}</button>
      </div>
      {codeError && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{c.invalidCode}</p>}
    </form>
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
