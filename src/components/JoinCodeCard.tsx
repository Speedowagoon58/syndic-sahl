"use client";
import { useState } from "react";
import { Check, Copy, KeyRound, MessageCircle, RefreshCw, UserCheck, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatJoinCode } from "@/lib/join-code";
import { joinCopy } from "@/lib/join-copy";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

const button =
  "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-900";

/** Building join code + link for residents, and the requests waiting for approval. */
export function JoinCodeCard() {
  const { data, locale, activeBuilding, activeBuildingRole, buildingApartments, approveMember, revokeMember, rotateJoinCode } = useApp();
  const c = joinCopy[locale];
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [aptChoice, setAptChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const code = activeBuilding.joinCode;
  if (!code) return null;
  const pretty = formatJoinCode(code);
  const link = typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;
  const requests = (data.memberships ?? []).filter((m) => m.buildingId === activeBuilding.id && m.status === "pending");

  const copy = async (what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? pretty : link);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* clipboard blocked */ }
  };
  const rotate = async () => {
    if (!window.confirm(c.newCodeConfirm)) return;
    setBusy("rotate");
    await rotateJoinCode(activeBuilding.id);
    setBusy(null);
  };

  return (
    <div className="rounded-xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800 dark:bg-[#111113]">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-600 dark:text-zinc-400">
        <KeyRound className="h-3.5 w-3.5" />{c.adminCardTitle}
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{c.adminCardBody}</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{c.codeLabel}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span dir="ltr" className="font-mono text-lg font-semibold tracking-widest">{pretty}</span>
            <button type="button" className={button} onClick={() => copy("code")} aria-label={c.copy}>
              {copied === "code" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === "code" ? c.copied : c.copy}
            </button>
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{c.linkLabel}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span dir="ltr" className="truncate font-mono text-xs">{link.replace(/^https?:\/\//, "")}</span>
            <button type="button" className={button} onClick={() => copy("link")} aria-label={c.copy}>
              {copied === "link" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === "link" ? c.copied : c.copy}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={buildWhatsAppUrl(null, c.shareMessage(activeBuilding.name, pretty, link))}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700"
        >
          <MessageCircle className="h-3.5 w-3.5" />{c.shareWhatsApp}
        </a>
        {activeBuildingRole === "syndic" && (
          <button type="button" className={button} onClick={rotate} disabled={busy === "rotate"}>
            <RefreshCw className="h-3.5 w-3.5" />{c.newCode}
          </button>
        )}
      </div>

      <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
        <h4 className="text-xs font-semibold">{c.requestsTitle}{requests.length > 0 ? ` (${requests.length})` : ""}</h4>
        {requests.length === 0 ? (
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">{c.noRequests}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {requests.map((m) => {
              const apt = aptChoice[m.id] ?? m.apartmentId ?? "";
              return (
                <li key={m.id} className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="text-sm font-medium">{m.displayName || m.email}</p>
                  <p dir="ltr" className="truncate text-start font-mono text-[11px] text-zinc-500">{m.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={apt}
                      onChange={(e) => setAptChoice((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      aria-label={c.pickApartment}
                      className="min-h-10 rounded-lg border border-zinc-200 bg-white px-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">{c.unitNotChosen}</option>
                      {buildingApartments.map((a) => (
                        <option key={a.id} value={a.id}>{a.unitLabel}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy === m.id}
                      onClick={async () => { setBusy(m.id); await approveMember(m.id, apt || null); setBusy(null); }}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      <UserCheck className="h-3.5 w-3.5" />{c.approve}
                    </button>
                    <button
                      type="button"
                      disabled={busy === m.id}
                      onClick={async () => { if (!window.confirm(c.declineConfirm)) return; setBusy(m.id); await revokeMember(m.id); setBusy(null); }}
                      className={button}
                    >
                      <X className="h-3.5 w-3.5" />{c.decline}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
