"use client";

import Link from "next/link";
import { CenteredPage } from "@/components/Brand";
import { useApp } from "@/context/AppContext";

const COPY = {
  fr: {
    title: "Page introuvable",
    body: "Ce lien n’existe pas ou a expiré.",
    home: "Tableau de bord",
    about: "Présentation",
  },
  ar: {
    title: "الصفحة غير موجودة",
    body: "هذا الرابط غير موجود أو انتهت صلاحيته.",
    home: "لوحة التحكم",
    about: "تعرف على الخدمة",
  },
  en: {
    title: "Page not found",
    body: "This link does not exist or has expired.",
    home: "Dashboard",
    about: "About",
  },
};

export default function NotFound() {
  const { locale } = useApp();
  const c = COPY[locale];
  return (
    <CenteredPage brandHref="/">
      <h1 className="page-title">{c.title}</h1>
      <p className="page-hint mt-2">{c.body}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn btn-primary">
          {c.home}
        </Link>
        <Link href="/landing" className="btn btn-secondary">
          {c.about}
        </Link>
      </div>
    </CenteredPage>
  );
}
