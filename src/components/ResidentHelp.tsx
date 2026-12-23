"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Check, Clock, Copy, MessageCircle} from "lucide-react";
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
    <button type="button" className="btn btn-sm btn-ghost -ms-3 mb-3" onClick={onBack}>{r.back}</button>
    <h1 className="page-title">{r.title}</h1>
    <p className="mt-2 leading-relaxed text-body">{r.body}</p>
    {joinRequests.length > 0 && <div className="mt-6 rounded-2xl bg-warn-soft p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-warn"><Clock/>{c.pendingListTitle}</p>
      <ul className="mt-1.5 space-y-1 text-warn">
        {joinRequests.map((j) => <li key={j.id}>{j.buildingName}{j.unitLabel ? ` · ${j.unitLabel}` : ""}</li>)}
      </ul>
    </div>}
    <form onSubmit={goToCode} className="mt-6 rounded-2xl bg-subtle p-4">
      <label htmlFor="join-code" className="font-medium">{c.enterCodeTitle}</label>
      <p className="mt-0.5 text-sm text-muted">{c.enterCodeHint}</p>
      <div className="mt-2 flex gap-2">
        <input id="join-code" dir="ltr" value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          onChange={(e) => { setCode(e.target.value); setCodeError(false); }} placeholder={c.codePlaceholder} maxLength={12}
          className="field !w-auto flex-1 tracking-wider uppercase placeholder:normal-case"/>
        <button type="submit" className="btn btn-primary max-sm:h-11">{c.continueBtn}</button>
      </div>
      {codeError && <p className="mt-1.5 text-sm text-bad">{c.invalidCode}</p>}
    </form>
    <ol className="mt-6 space-y-3">
      {r.steps.map((step, i) => <li key={i} className="flex gap-3 text-sm leading-6">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-subtle text-xs font-medium text-ink">{i + 1}</span>
        <span>{step}</span>
      </li>)}
    </ol>
    <a href={buildWhatsAppUrl(null, r.message)} target="_blank" rel="noopener noreferrer"
      className="btn btn-primary mt-6 w-full">
      <MessageCircle/><span>{r.whatsapp}</span>
    </a>
    <button type="button" onClick={share}
      className="btn btn-secondary mt-2 w-full">
      {copied ? <Check className="h-4 w-4 text-good"/> : <Copy/>}<span>{r.share}</span>
    </button>
    <p className="mt-6 border-t border-line pt-4 text-sm leading-relaxed text-muted">{r.note}</p>
  </div>;
}
