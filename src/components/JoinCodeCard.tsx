"use client";
import { useState } from "react";
import { Check, Copy, MessageCircle, RefreshCw, UserCheck, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatJoinCode } from "@/lib/join-code";
import { joinCopy } from "@/lib/join-copy";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

const button = "btn btn-secondary";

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
    <section>
      <h2 className="section-title">{c.adminCardTitle}</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">{c.adminCardBody}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-subtle p-4">
          <p className="text-xs text-muted">{c.codeLabel}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span dir="ltr" className="tabular-nums text-xl font-semibold tracking-wider">{pretty}</span>
            <button type="button" className={button} onClick={() => copy("code")} aria-label={c.copy}>
              {copied === "code" ? <Check /> : <Copy />}
              {copied === "code" ? c.copied : c.copy}
            </button>
          </div>
        </div>
        <div className="rounded-2xl bg-subtle p-4">
          <p className="text-xs text-muted">{c.linkLabel}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span dir="ltr" className="truncate tabular-nums text-sm">{link.replace(/^https?:\/\//, "")}</span>
            <button type="button" className={button} onClick={() => copy("link")} aria-label={c.copy}>
              {copied === "link" ? <Check /> : <Copy />}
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
          className="btn btn-primary"
        >
          <MessageCircle />{c.shareWhatsApp}
        </a>
        {activeBuildingRole === "syndic" && (
          <button type="button" className={button} onClick={rotate} disabled={busy === "rotate"}>
            <RefreshCw />{c.newCode}
          </button>
        )}
      </div>

      <div className="mt-6">
        <h3 className="font-medium">{c.requestsTitle}{requests.length > 0 ? ` (${requests.length})` : ""}</h3>
        {requests.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted">{c.noRequests}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {requests.map((m) => {
              const apt = aptChoice[m.id] ?? m.apartmentId ?? "";
              return (
                <li key={m.id} className="rounded-2xl bg-warn-soft p-4">
                  <p className="text-sm font-medium">{m.displayName || m.email}</p>
                  <p dir="ltr" className="truncate text-start tabular-nums text-xs text-muted">{m.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={apt}
                      onChange={(e) => setAptChoice((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      aria-label={c.pickApartment}
                      className="field !w-auto"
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
                      className="btn btn-primary"
                    >
                      <UserCheck />{c.approve}
                    </button>
                    <button
                      type="button"
                      disabled={busy === m.id}
                      onClick={async () => { if (!window.confirm(c.declineConfirm)) return; setBusy(m.id); await revokeMember(m.id); setBusy(null); }}
                      className={button}
                    >
                      <X />{c.decline}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
