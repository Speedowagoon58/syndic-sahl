"use client";

import React from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { UserButton, useUser } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import type { Locale } from "@/lib/types";
import { useAuthEnabled } from "@/components/AuthAvailability";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function ClerkAuthControlsInner({
  variant,
  locale,
}: {
  variant: "sidebar" | "header";
  locale: Locale;
}) {
  const isAr = locale === "ar";
  const { isLoaded, isSignedIn, user } = useUser();

  if (!isLoaded) {
    return (
      <div className={`h-9 rounded-[10px] bg-subtle ${variant === "sidebar" ? "w-full" : "w-9"}`} />
    );
  }

  if (isSignedIn && user) {
    const label =
      user.fullName ||
      user.firstName ||
      user.primaryEmailAddress?.emailAddress ||
      (isAr ? "حسابي" : locale === "en" ? "My account" : "Mon compte");

    if (variant === "header") {
      return (
        <div className="grid size-9 place-items-center" title={label}>
          <UserButton />
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2.5 px-2 py-1">
        <UserButton />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">
            {label}
          </p>
          <p className="truncate text-xs text-muted">
            {user.primaryEmailAddress?.emailAddress ?? "Google / Clerk"}
          </p>
        </div>
      </div>
    );
  }

  if (variant === "header") {
    return (
      <Link
        href="/sign-in"
        className="btn btn-sm btn-secondary"
      >
        <GoogleGlyph />
        <span>{isAr ? "دخول Google" : locale === "en" ? "Sign in" : "Connexion"}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/sign-in"
      className="btn btn-secondary w-full"
    >
      <GoogleGlyph />
      <span>{isAr ? "الدخول بحساب Google" : locale === "en" ? "Sign in with Google" : "Connexion / Google"}</span>
    </Link>
  );
}

/**
 * Adaptive sign-in / user avatar button for navigation bars and sidebar footers.
 */
export function AuthControls({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "header";
}) {
  const authEnabled = useAuthEnabled();
  const { locale } = useApp();
  const isAr = locale === "ar";

  if (!authEnabled) {
    return (
      <Link
        href="/sign-in"
        className={
          variant === "sidebar"
            ? "btn btn-secondary w-full"
            : "btn btn-sm btn-secondary"
        }
      >
        <LogIn />
        <span>{isAr ? "دخول" : locale === "en" ? "Sign in" : "Connexion"}</span>
      </Link>
    );
  }

  return <ClerkAuthControlsInner variant={variant} locale={locale} />;
}
