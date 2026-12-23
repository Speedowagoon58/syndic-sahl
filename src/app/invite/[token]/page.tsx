"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CenteredPage } from "@/components/Brand";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import { UserButton, useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { useAuthEnabled } from "@/components/AuthAvailability";
import type { MemberRole, MemberStatus } from "@/lib/types";

interface InviteMetadata {
  buildingName: string;
  city: string;
  shareSlug: string;
  role: MemberRole;
  status: MemberStatus;
  maskedEmail: string;
  displayName: string;
}

function ClerkInviteAcceptor({
  token,
  meta,
}: {
  token: string;
  meta: InviteMetadata;
}) {
  const router = useRouter();
  const { locale, t } = useApp();
  const isAr = locale === "ar";
  const { isLoaded, isSignedIn, user } = useUser();

  const attemptedRef = useRef(false);
  const [state, setState] = useState<
    "idle" | "accepting" | "accepted" | "mismatch" | "error"
  >("idle");
  const [mismatchInfo, setMismatchInfo] = useState<{
    expectedEmail: string;
    currentEmail: string;
  } | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || attemptedRef.current) return;
    attemptedRef.current = true;
    queueMicrotask(() => setState("accepting"));

    fetch(`/api/invite/${encodeURIComponent(token)}`, { method: "POST" })
      .then(async (res) => {
        const json = await res.json();
        if (res.ok && json.ok) {
          setState("accepted");
          const dest =
            json.role === "tenant" ? `/r/${json.shareSlug}` : "/";
          router.replace(dest);
          return;
        }
        if (res.status === 403 && json.error === "email_mismatch") {
          setMismatchInfo({
            expectedEmail: json.expectedEmail ?? meta.maskedEmail,
            currentEmail: json.currentEmail ?? "",
          });
          setState("mismatch");
          return;
        }
        setState("error");
      })
      .catch(() => {
        setState("error");
      });
  }, [isLoaded, isSignedIn, meta.maskedEmail, router, token]);

  if (!isLoaded) {
    return (
      <p className="mt-6 text-sm text-muted">{t.common.loading}</p>
    );
  }

  if (!isSignedIn) {
    const redirectParam = encodeURIComponent(`/invite/${token}`);
    return (
      <div className="mt-5 space-y-2.5">
        <Link
          href={`/sign-in?redirect_url=${redirectParam}`}
          className="btn btn-primary w-full"
        >
          {t.common.signInBtn}
        </Link>
        <Link
          href={`/sign-up?redirect_url=${redirectParam}`}
          className="btn btn-secondary w-full"
        >
          {t.common.signUpBtn}
        </Link>
      </div>
    );
  }

  if (state === "mismatch" && mismatchInfo) {
    return (
      <div className="mt-5 space-y-3 rounded-lg border border-warn/25 bg-warn-soft p-4 text-sm">
        <p className="font-semibold text-warn">
          {isAr
            ? "البريد الإلكتروني المتصل غير مطابق للدعوة"
            : locale === "en" ? "Your email address does not match the invitation" : "Adresse e-mail différente de l'invitation"}
        </p>
        <p className="text-warn">
          {isAr
            ? `الدعوة مخصصة لـ ${mismatchInfo.expectedEmail} بينما أنت متصل بـ ${mismatchInfo.currentEmail}. غيّر الحساب للدخول.`
            : locale === "en" ? `This invitation is for ${mismatchInfo.expectedEmail}, but you’re signed in as ${mismatchInfo.currentEmail}. Switch accounts below.` : `Cette invitation est réservée à ${mismatchInfo.expectedEmail}, mais vous êtes connecté avec ${mismatchInfo.currentEmail}. Changez de compte ci-dessous.`}
        </p>
        <div className="flex items-center justify-between pt-1">
          <span className="truncate tabular-nums text-xs text-body">
            {user?.primaryEmailAddress?.emailAddress}
          </span>
          <UserButton />
        </div>
      </div>
    );
  }

  if (state === "accepted") {
    return (
      <div className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-good">
        <CheckCircle2 className="h-4 w-4" />
        <span>{isAr ? "تم تفعيل الولوج، جاري التوجيه..." : locale === "en" ? "Access activated. Redirecting…" : "Accès activé, redirection..."}</span>
      </div>
    );
  }

  if (state === "error") {
    return (
      <p className="mt-5 text-center text-sm text-bad">
        {isAr
          ? "تعذر قبول الدعوة. تأكد من صلاحية الرابط."
          : locale === "en" ? "Could not accept this invitation." : "Impossible d'accepter cette invitation."}
      </p>
    );
  }

  return (
    <p className="mt-6 text-sm text-muted">
      {isAr ? "جاري تفعيل الدعوة..." : locale === "en" ? "Activating your access…" : "Activation de votre accès..."}
    </p>
  );
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";
  const authEnabled = useAuthEnabled();
  const { locale, t } = useApp();
  const isAr = locale === "ar";

  const [loading, setLoading] = useState(true);
  const [errorKind, setErrorKind] = useState<"none" | "not_found" | "revoked">(
    "none"
  );
  const [meta, setMeta] = useState<InviteMetadata | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/invite/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 410) {
          setErrorKind("revoked");
          setLoading(false);
          return;
        }
        if (!res.ok) {
          setErrorKind("not_found");
          setLoading(false);
          return;
        }
        const json = (await res.json()) as InviteMetadata;
        if (!active) return;
        setMeta(json);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setErrorKind("not_found");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <CenteredPage brandHref="/landing">
        <div className="ss-animate-fade-up">
          {loading ? (
            <p className="text-muted">
              {t.common.loading}
            </p>
          ) : errorKind !== "none" || !meta ? (
            <div>
              <h1 className="page-title">
                {errorKind === "revoked"
                  ? isAr
                    ? "تم إلغاء هذه الدعوة"
                    : locale === "en" ? "Invitation revoked" : "Invitation révoquée"
                  : isAr
                  ? "رابط الدعوة غير صالح"
                  : locale === "en" ? "Invitation not found" : "Invitation introuvable"}
              </h1>
              <p className="mt-2 leading-relaxed text-body">
                {isAr
                  ? "اطلب من السانديك أو مساعده إرسال دعوة جديدة."
                  : locale === "en" ? "Ask your building manager or their assistant for a new invitation link." : "Demandez au syndic ou à son adjoint un nouveau lien d'invitation."}
              </p>
              <Link
                href="/"
                className="btn btn-primary mt-6"
              >
                {t.portal.backHome}
              </Link>
            </div>
          ) : (
            <div>
              <h1 className="page-title">
                {meta.buildingName}
              </h1>
              {meta.city && (
                <p className="mt-1 text-muted">
                  {meta.city}
                </p>
              )}

              <div className="mt-6 space-y-2.5 border-y border-line py-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted">
                    {t.settings.inviteRoleLabel}
                  </span>
                  <span className="tag">
                    {t.header.roleBadge[meta.role]}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">
                    {isAr ? "البريد المدعو" : locale === "en" ? "Invited account" : "Compte invité"}
                  </span>
                  <span className="tabular-nums text-ink">
                    {meta.maskedEmail}
                  </span>
                </div>
              </div>

              {authEnabled ? (
                <ClerkInviteAcceptor token={token} meta={meta} />
              ) : (
                <div className="mt-6 flex items-center gap-2 text-sm text-muted">
                  <Lock className="h-4 w-4" />
                  <span>
                    {isAr
                      ? "تفعيل الحساب متاح على النسخة السحابية."
                      : locale === "en" ? "Sign in on the online version to accept the invitation." : "Connexion requise sur l'environnement cloud."}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </CenteredPage>
  );
}
