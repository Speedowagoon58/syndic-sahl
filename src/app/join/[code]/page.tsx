"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, CheckCircle2, Clock, Moon, ShieldAlert, Sun } from "lucide-react";
import { useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useAuthEnabled } from "@/components/AuthAvailability";
import { joinCopy } from "@/lib/join-copy";
import { normalizeJoinCode } from "@/lib/join-code";

interface JoinMeta {
  buildingName: string;
  city: string;
  apartments: { id: string; unitLabel: string }[];
}

const primaryBtn =
  "flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200";
const secondaryBtn =
  "flex w-full items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const field =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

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

  if (!isLoaded) return <p className="mt-5 text-center text-xs text-zinc-400">{t.common.loading}</p>;

  if (!isSignedIn) {
    const back = encodeURIComponent(`/join/${code}`);
    return (
      <div className="mt-5 space-y-2.5">
        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">{c.signInFirst}</p>
        <Link href={`/sign-up?redirect_url=${back}`} className={primaryBtn}>{t.common.signUpBtn}</Link>
        <Link href={`/sign-in?redirect_url=${back}`} className={secondaryBtn}>{t.common.signInBtn}</Link>
      </div>
    );
  }

  if (state === "pending") {
    return (
      <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs dark:border-amber-900/60 dark:bg-amber-950/40">
        <p className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-300">
          <Clock className="h-4 w-4" /> {c.pendingTitle}
        </p>
        <p className="mt-1.5 text-amber-800 dark:text-amber-200/90">{c.pendingBody(meta.buildingName)}</p>
      </div>
    );
  }

  if (state === "member") {
    return (
      <div className="mt-5 space-y-3 text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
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
      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {c.pickApartment}
        <select value={apartmentId} onChange={(e) => setApartmentId(e.target.value)} className={field}>
          <option value="">{c.apartmentUnknown}</option>
          {meta.apartments.map((a) => (
            <option key={a.id} value={a.id}>{a.unitLabel}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {c.yourName}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} />
      </label>
      {state === "error" && (
        <p className="text-xs text-red-600 dark:text-red-400">{t.common.syncErrorToast}</p>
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
  const { locale, theme, toggleTheme, t } = useApp();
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
    <div className="min-h-screen flex flex-col justify-between bg-[#F6F6F4] p-4 text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between py-2">
        <Link href="/landing" className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">S</span>
          <span>SyndicSahl</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
            className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto w-full max-w-md py-8">
        <div className="rounded-xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111113]">
          {failed ? (
            <div className="text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h1 className="mt-4 text-sm font-semibold">{c.notFoundTitle}</h1>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">{c.notFoundBody}</p>
              <Link href="/" className="mt-5 inline-flex rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950">
                {t.portal.backHome}
              </Link>
            </div>
          ) : !meta ? (
            <p className="py-6 text-center text-xs text-zinc-400">{t.common.loading}</p>
          ) : (
            <div>
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                <Building2 className="h-4 w-4" />
              </div>
              <p className="mt-4 text-center text-xs text-zinc-500 dark:text-zinc-400">{c.pageTitle}</p>
              <h1 className="mt-0.5 text-center text-base font-semibold">{meta.buildingName}</h1>
              {meta.city && <p className="mt-0.5 text-center text-xs text-zinc-400">{meta.city}</p>}
              {authEnabled ? (
                <JoinForm code={code} meta={meta} />
              ) : (
                <p className="mt-5 text-center text-xs text-zinc-400">{c.signInFirst}</p>
              )}
            </div>
          )}
        </div>
      </main>
      <footer />
    </div>
  );
}
