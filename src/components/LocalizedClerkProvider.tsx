"use client";

import React, { useEffect, useState } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { useApp } from "@/context/AppContext";
import { loadClerkLanguage } from "@/lib/clerk-language";

type ClerkLanguage = Awaited<ReturnType<typeof loadClerkLanguage>>;

/** Keeps Clerk's own screens (sign-in, sign-up, account menu) in the language chosen in the app. */
export function LocalizedClerkProvider({
  publishableKey,
  children,
}: {
  publishableKey: string;
  children: React.ReactNode;
}) {
  const { hydrated, locale } = useApp();
  const [language, setLanguage] = useState<ClerkLanguage>();

  useEffect(() => {
    // Before this, `locale` is the server's French, not the visitor's choice.
    if (!hydrated) return;
    let current = true;
    loadClerkLanguage(locale)
      .then((next) => current && setLanguage(next))
      // Signing in matters more than its language: Clerk keeps the texts it already has.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [hydrated, locale]);

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
      localization={language}
    >
      {children}
    </ClerkProvider>
  );
}
