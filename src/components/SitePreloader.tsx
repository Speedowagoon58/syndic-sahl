"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { LoadingScreen } from "@/components/LoadingScreen";

const FADE_MS = 180;
const SAFETY_CAP_MS = 12000;

/** Covers the page only until it is ready, so nobody sees the wrong language or an empty screen first. */
export function SitePreloader() {
  const pathname = usePathname();
  const { hydrated, workspaceReady, locale } = useApp();
  const [gaveUp, setGaveUp] = useState(false);
  const [done, setDone] = useState(false);

  const requiresWorkspace = pathname === "/" || pathname === "/admin";
  const ready = gaveUp || (hydrated && (workspaceReady || !requiresWorkspace));

  useEffect(() => {
    if (done) return;
    const timer = ready
      ? setTimeout(() => setDone(true), FADE_MS)
      : setTimeout(() => setGaveUp(true), SAFETY_CAP_MS);
    return () => clearTimeout(timer);
  }, [ready, done]);

  return done ? null : <LoadingScreen overlay exiting={ready} locale={locale} />;
}
