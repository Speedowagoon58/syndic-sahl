"use client";

import React from "react";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AuthControls } from "@/components/AuthControls";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { APP_NAME, APP_NAME_AR } from "@/lib/config";

export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="28" height="28" rx="8" className="fill-ink" />
      <path
        d="M9 20V11.2L14 8l5 3.2V20M12.4 20v-3.4a1.6 1.6 0 0 1 3.2 0V20"
        className="stroke-on-ink"
        fill="none"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ href, className = "" }: { href?: string; className?: string }) {
  const { locale } = useApp();
  const content = (
    <>
      <BrandMark />
      <span className="text-[15px] font-semibold tracking-tight">{locale === "ar" ? APP_NAME_AR : APP_NAME}</span>
    </>
  );
  const box = `inline-flex items-center gap-2.5 text-ink ${className}`;
  return href ? (
    <Link href={href} className={box}>
      {content}
    </Link>
  ) : (
    <div className={box}>{content}</div>
  );
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme, t } = useApp();
  const label = theme === "dark" ? t.header.lightMode : t.header.darkMode;
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`btn btn-sm btn-icon btn-ghost ${className}`}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}

/** The top line of every page outside the dashboard: name on one side, language and theme on the other. */
export function PageHeader({
  children,
  auth = false,
  brandHref,
  width = "max-w-5xl",
}: {
  children?: React.ReactNode;
  auth?: boolean;
  brandHref?: string;
  width?: string;
}) {
  return (
    <header
      className={`no-print mx-auto flex w-full ${width} flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6`}
    >
      <Brand href={brandHref} className="[&>span]:max-[420px]:sr-only" />
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
        {children}
        <LanguageSwitcher />
        <ThemeToggle />
        {auth && <AuthControls variant="header" />}
      </div>
    </header>
  );
}

/** One short message or form in the middle of an otherwise empty page. */
export function CenteredPage({
  children,
  actions,
  auth,
  brandHref,
  width = "max-w-md",
}: {
  children: React.ReactNode;
  actions?: React.ReactNode;
  auth?: boolean;
  brandHref?: string;
  width?: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <PageHeader auth={auth} brandHref={brandHref}>
        {actions}
      </PageHeader>
      <main className={`mx-auto w-full flex-1 px-4 pt-8 pb-16 sm:pt-16 ${width}`}>{children}</main>
    </div>
  );
}
