"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CenteredPage } from "@/components/Brand";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { useAuthEnabled } from "@/components/AuthAvailability";
import { joinCopy } from "@/lib/join-copy";
import { normalizeJoinCode } from "@/lib/join-code";

interface JoinMeta {
  buildingName: string;
  city: string;
  apartments: { id: string; unitLabel: string }[];
}

const primaryBtn =
  "btn btn-primary w-full";
const secondaryBtn =
  "btn btn-secondary w-full";
const field =
  "field";

function JoinForm({ code, meta }: { code: string; meta: JoinMeta }) {
  const router = useRouter();
  const { locale, t } = useApp();
  const c = joinCopy[locale];
  const { isLoaded, isSignedIn, user } = useUser();
  const [apartmentId, setApartmentId] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "pending" | "member" | "error">("idle");

  useEffect(() => {
    if (user?.fullName && !name) queueMicrotask(() => setName(user.fullName ?? ""));
  }, [user?.fullName, name]);

  if (!isLoaded) return <p className="mt-6 text-sm text-muted">{t.common.loading}</p>;

  if (!isSignedIn) {
    const back = encodeURIComponent(`/join/${code}`);
    return (
      <div className="mt-5 space-y-2.5">
        <p className="text-center text-sm text-muted">{c.signInFirst}</p>
        <Link href={`/sign-up?redirect_url=${back}`} className={primaryBtn}>{t.common.signUpBtn}</Link>
        <Link href={`/sign-in?redirect_url=${back}`} className={secondaryBtn}>{t.common.signInBtn}</Link>
      </div>
    );
  }

  if (state === "pending") {
    return (
      <div className="mt-5 rounded-lg border border-warn/25 bg-warn-soft p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-warn">
          <Clock className="h-4 w-4" /> {c.pendingTitle}
        </p>
        <p className="mt-1.5 text-warn">{c.pendingBody(meta.buildingName)}</p>
      </div>
    );
  }

  if (state === "member") {
    return (
      <div className="mt-5 space-y-3 text-center">
        <p className="flex items-center justify-center gap-2 text-sm font-medium text-good">
          <CheckCircle2 className="h-4 w-4" /> {c.alreadyMember}
        </p>
        <button type="button" className={primaryBtn} onClick={() => router.replace("/")}>{c.openBuilding}</button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apartmentId: apartmentId || null, displayName: name }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.status === "active") return setState("member");
      if (res.ok && json.status === "pending") return setState("pending");
      setState("error");
    } catch {
      setState("error");
    }
  };

  return (
    <form onSubmit={submit} className="mt-5 space-y-3">
      <label className="block text-sm font-medium text-body">
        {c.pickApartment}
        <select value={apartmentId} onChange={(e) => setApartmentId(e.target.value)} className={field}>
          <option value="">{c.apartmentUnknown}</option>
          {meta.apartments.map((a) => (
            <option key={a.id} value={a.id}>{a.unitLabel}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-body">
        {c.yourName}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} />
      </label>
      {state === "error" && (
        <p className="text-sm text-bad">{t.common.syncErrorToast}</p>
      )}
      <button type="submit" disabled={state === "sending"} className={primaryBtn}>
        {state === "sending" ? c.sending : c.requestBtn}
      </button>
    </form>
  );
}

export default function JoinBuildingPage() {
  const params = useParams<{ code: string }>();
  const code = normalizeJoinCode(typeof params?.code === "string" ? params.code : "") ?? "";
  const authEnabled = useAuthEnabled();
  const { locale, t } = useApp();
  const c = joinCopy[locale];
  const [meta, setMeta] = useState<JoinMeta | null>(null);
  const [failed, setFailed] = useState(!code);

  useEffect(() => {
    if (!code) return;
    let active = true;
    fetch(`/api/join/${encodeURIComponent(code)}`)
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) return setFailed(true);
        setMeta((await res.json()) as JoinMeta);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <CenteredPage brandHref="/landing">
        <div className="ss-animate-fade-up">
          {failed ? (
            <div>
              <h1 className="page-title">{c.notFoundTitle}</h1>
              <p className="mt-2 leading-relaxed text-body">{c.notFoundBody}</p>
              <Link href="/" className="btn btn-primary mt-6">
                {t.portal.backHome}
              </Link>
            </div>
          ) : !meta ? (
            <p className="text-muted">{t.common.loading}</p>
          ) : (
            <div>
              <p className="text-muted">{c.pageTitle}</p>
              <h1 className="page-title mt-1">{meta.buildingName}</h1>
              {meta.city && <p className="mt-1 text-muted">{meta.city}</p>}
              {authEnabled ? (
                <JoinForm code={code} meta={meta} />
              ) : (
                <p className="mt-6 text-sm text-muted">{c.signInFirst}</p>
              )}
            </div>
          )}
        </div>
      </CenteredPage>
  );
}
