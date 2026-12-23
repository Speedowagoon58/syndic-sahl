"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SignIn, SignUp } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { PageHeader } from "@/components/Brand";
import { useAuthEnabled } from "@/components/AuthAvailability";

interface AuthPageShellProps {
  mode: "sign-in" | "sign-up";
}

/** The site's colours (globals.css) for Clerk's sign-in box, which needs plain values. */
const COLORS = {
  light: { back: "#ffffff", ink: "#131316", onInk: "#ffffff", muted: "#696972", line: "#e8e8eb", subtle: "#f4f4f5", neutral: "#131316" },
  dark: { back: "#141416", ink: "#f3f3f4", onInk: "#131316", muted: "#9b9ba5", line: "#28282c", subtle: "#1e1e21", neutral: "#f3f3f4" },
};

/** The page around Clerk's sign-in and sign-up (Google included). */
export function AuthPageShell({ mode }: AuthPageShellProps) {
  const authEnabled = useAuthEnabled();
  const { locale, theme } = useApp();
  const isAr = locale === "ar";
  const c = COLORS[theme === "dark" ? "dark" : "light"];

  const clerkAppearance = {
    variables: {
      colorBackground: c.back,
      colorText: c.ink,
      colorForeground: c.ink,
      colorMutedForeground: c.muted,
      colorTextSecondary: c.muted,
      colorInputBackground: c.back,
      colorInputText: c.ink,
      colorInputForeground: c.ink,
      colorPrimary: c.ink,
      colorTextOnPrimaryBackground: c.onInk,
      colorPrimaryForeground: c.onInk,
      colorNeutral: c.neutral,
      borderRadius: "10px",
      fontFamily: "inherit",
    },
    elements: {
      cardBox: { boxShadow: "none", border: `1px solid ${c.line}`, borderRadius: "16px" },
      card: { boxShadow: "none", backgroundColor: c.back },
      socialButtonsBlockButton: { backgroundColor: c.back, border: `1px solid ${c.line}`, color: c.ink, boxShadow: "none", "&:hover": { backgroundColor: c.subtle } },
      socialButtonsBlockButtonText: { color: c.ink },
      dividerText: { color: c.muted },
      dividerLine: { backgroundColor: c.line },
      formFieldLabel: { color: c.ink },
      formButtonPrimary: { backgroundColor: c.ink, color: c.onInk, boxShadow: "none", "&:hover": { backgroundColor: c.ink, opacity: 0.85 } },
      footerActionText: { color: c.muted },
      footerActionLink: { color: c.ink },
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <PageHeader brandHref="/landing" />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-4 pt-6 pb-16 sm:pt-12">
        {authEnabled ? (
          <div className="flex w-full justify-center">
            <Suspense fallback={<div className="card h-96 w-full max-w-sm" />}>
              {mode === "sign-up" ? (
                <SignUp
                  routing="path"
                  path="/sign-up"
                  signInUrl="/sign-in"
                  fallbackRedirectUrl="/"
                  appearance={clerkAppearance}
                />
              ) : (
                <SignIn
                  routing="path"
                  path="/sign-in"
                  signUpUrl="/sign-up"
                  fallbackRedirectUrl="/"
                  appearance={clerkAppearance}
                />
              )}
            </Suspense>
          </div>
        ) : (
          <p className="notice w-full text-center">
            {isAr
              ? "تسجيل الدخول عبر Google متاح على النسخة المتصلة."
              : locale === "en" ? "Google sign-in is available on the online version." : "La connexion Google est disponible sur la version en ligne."}
          </p>
        )}

        <Link href="/" className="btn btn-ghost mt-4">
          {isAr
            ? "المتابعة إلى لوحة التحكم"
            : locale === "en" ? "Continue to the dashboard" : "Continuer vers le tableau de bord"}
          <ArrowRight className="rtl:rotate-180" />
        </Link>
      </main>
    </div>
  );
}
