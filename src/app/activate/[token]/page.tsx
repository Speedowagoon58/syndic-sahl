"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CenteredPage } from "@/components/Brand";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { UserButton, useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { useAuthEnabled } from "@/components/AuthAvailability";
import { LIFETIME_TRIAL_DAYS } from "@/lib/config";

interface ActivateMetadata {
  maskedEmail: string;
  fullName: string;
  buildingName: string;
  city: string;
  trialDays: number;
  maxBuildings: number;
  status: string;
}

function ClerkAccessActivator({
  token,
  meta,
}: {
  token: string;
  meta: ActivateMetadata;
}) {
  const router = useRouter();
  const { locale, refreshWorkspace, t } = useApp();
  const isAr = locale === "ar";
  const { isLoaded, isSignedIn, user } = useUser();

  const attemptedRef = useRef(false);
  const [state, setState] = useState<
    "idle" | "activating" | "activated" | "mismatch" | "error"
  >("idle");
  const [mismatchInfo, setMismatchInfo] = useState<{
    expectedEmail: string;
    currentEmail: string;
  } | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || attemptedRef.current) return;
    attemptedRef.current = true;
    queueMicrotask(() => setState("activating"));

    fetch(`/api/activate/${encodeURIComponent(token)}`, { method: "POST" })
      .then(async (res) => {
        const json = await res.json();
        if (res.ok && json.ok) {
          setState("activated");
          await refreshWorkspace();
          router.replace("/");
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
  }, [isLoaded, isSignedIn, meta.maskedEmail, refreshWorkspace, router, token]);

  if (!isLoaded) {
    return (
      <p className="mt-6 text-sm text-muted">{t.common.loading}</p>
    );
  }

  if (!isSignedIn) {
    const redirectParam = encodeURIComponent(`/activate/${token}`);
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
            ? "البريد الإلكتروني غير مطابق للدعوة"
            : locale === "en" ? "Your email address does not match the invitation" : "Adresse e-mail différente de l'invitation"}
        </p>
        <p className="text-warn">
          {isAr
            ? `هذه الدعوة مخصصة لـ ${mismatchInfo.expectedEmail} بينما أنت متصل بـ ${mismatchInfo.currentEmail}. غيّر الحساب للمتابعة.`
            : locale === "en" ? `This trial access is for ${mismatchInfo.expectedEmail}, but you’re signed in as ${mismatchInfo.currentEmail}. Switch accounts below.` : `Cet accès essai est réservé à ${mismatchInfo.expectedEmail}, mais vous êtes connecté avec ${mismatchInfo.currentEmail}. Changez de compte ci-dessous.`}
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

  if (state === "activated") {
    return (
      <div className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-good">
        <CheckCircle2 className="h-4 w-4" />
        <span>
          {isAr
            ? "تم تفعيل الولوج التجريبي، جاري التوجيه..."
            : locale === "en" ? "Trial access activated. Redirecting…" : "Accès essai activé, redirection..."}
        </span>
      </div>
    );
  }

  if (state === "error") {
    return (
      <p className="mt-5 text-center text-sm text-bad">
        {isAr
          ? "تعذر تفعيل هذا الرابط."
          : locale === "en" ? "Could not activate access." : "Impossible d'activer cet accès."}
      </p>
    );
  }

  return (
    <p className="mt-6 text-sm text-muted">
      {isAr ? "جاري تفعيل الولوج..." : locale === "en" ? "Activating your trial access…" : "Activation de votre accès essai..."}
    </p>
  );
}

export default function ActivateTrialPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";
  const authEnabled = useAuthEnabled();
  const { locale, t } = useApp();
  const isAr = locale === "ar";

  const [loading, setLoading] = useState(true);
  const [errorKind, setErrorKind] = useState<
    "none" | "not_found" | "revoked" | "pending"
  >("none");
  const [meta, setMeta] = useState<ActivateMetadata | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/activate/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 410) {
          setErrorKind("revoked");
          setLoading(false);
          return;
        }
        if (res.status === 409) {
          setErrorKind("pending");
          setLoading(false);
          return;
        }
        if (!res.ok) {
          setErrorKind("not_found");
          setLoading(false);
          return;
        }
        const json = (await res.json()) as ActivateMetadata;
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
            <p className="text-muted">{t.common.loading}</p>
          ) : errorKind !== "none" || !meta ? (
            <div>
              <h1 className="page-title">
                {errorKind === "revoked"
                  ? isAr
                    ? "تم إلغاء هذا الولوج"
                    : locale === "en" ? "Access revoked" : "Accès révoqué"
                  : errorKind === "pending"
                  ? isAr
                    ? "الطلب قيد المراجعة"
                    : locale === "en" ? "Request awaiting approval" : "Demande en attente de validation"
                  : isAr
                  ? "رابط التفعيل غير صالح"
                  : locale === "en" ? "Activation link not found" : "Lien d'activation introuvable"}
              </h1>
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
                {meta.buildingName || (isAr ? "تفعيل التجربة المجانية" : locale === "en" ? "Activate your free trial" : "Activation essai gratuit")}
              </h1>
              {meta.city && (
                <p className="mt-1 text-muted">{meta.city}</p>
              )}

              <div className="mt-6 space-y-2.5 border-y border-line py-4 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">
                    {meta.trialDays >= LIFETIME_TRIAL_DAYS
                      ? isAr
                        ? "نوع الولوج"
                        : locale === "en" ? "Free access" : "Accès offert"
                      : isAr
                      ? "المدة التجريبية"
                      : locale === "en" ? "Free trial" : "Essai offert"}
                  </span>
                  <span className="font-medium text-good">
                    {meta.trialDays >= LIFETIME_TRIAL_DAYS
                      ? isAr
                        ? "مجاني مدى الحياة (VIP)"
                        : locale === "en" ? "Free lifetime access (VIP)" : "Gratuit à vie (VIP)"
                      : `${meta.trialDays} ${isAr ? "يوماً" : locale === "en" ? "days" : "jours"}`}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">{isAr ? "البريد المدعو" : locale === "en" ? "Invited email" : "E-mail invité"}</span>
                  <span className="tabular-nums text-body">
                    {meta.maskedEmail}
                  </span>
                </div>
              </div>

              {authEnabled ? (
                <ClerkAccessActivator token={token} meta={meta} />
              ) : (
                <Link
                  href="/"
                  className="btn btn-primary mt-6 w-full"
                >
                  {isAr ? "متابعة في الوضع المحلي" : locale === "en" ? "Continue in local mode" : "Continuer en mode local"}
                </Link>
              )}
            </div>
          )}
        </div>
      </CenteredPage>
  );
}
