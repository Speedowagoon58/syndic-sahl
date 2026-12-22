"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FileText,
  Link2,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AuthControls } from "@/components/AuthControls";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Reveal } from "@/components/Reveal";
import { APP_NAME, APP_NAME_AR, PLANS, SAMPLE_PORTAL_SLUG } from "@/lib/config";

export default function LandingPage() {
  const { locale, theme, toggleTheme, t } = useApp();
  const isAr = locale === "ar";
  const copy = (ar: string, fr: string, en: string) =>
    isAr ? ar : locale === "en" ? en : fr;

  return (
    <div className="min-h-screen bg-[#F6F6F4] text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-[#111113]/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
              S
            </div>
            <span className="text-sm font-semibold tracking-tight">
              {isAr ? APP_NAME_AR : APP_NAME}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              title={theme === "dark" ? t.header.lightMode : t.header.darkMode}
              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <LanguageSwitcher />

            <div className="hidden sm:inline-flex">
              <AuthControls variant="header" />
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>{copy("فتح التطبيق", "Ouvrir l'application", "Open the app")}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative mx-auto max-w-6xl overflow-hidden px-4 pt-14 pb-12 sm:px-6 sm:pt-20">
        <div
          aria-hidden="true"
          className="ss-animate-float pointer-events-none absolute -top-24 end-10 h-80 w-80 rounded-full bg-teal-500/10 blur-3xl dark:bg-teal-400/10"
        />
        <div className="relative max-w-3xl">
          <div className="ss-animate-fade-up inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
            <span>
              {copy("مصمم خصيصاً لإقامات وعمارات المغرب (القانون 18-00)", "Conçu pour les copropriétés au Maroc (Loi 18-00 / 106-12)", "Built for condominiums in Morocco (Laws 18-00 and 106-12)")}
            </span>
          </div>

          <h1 className="ss-animate-fade-up ss-delay-1 mt-5 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100 sm:text-5xl sm:leading-[1.12]">
            {copy("تسيير السانديك بكل شفافية، بلا خلافات في مجموعات واتساب.", "La gestion de syndic claire, sans conflits dans le groupe WhatsApp.", "Clear building management without the WhatsApp disputes.")}
          </h1>

          <p className="ss-animate-fade-up ss-delay-2 mt-4 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
            {copy("سجل الأداءات الشهرية، أرسل وصولات PDF وتذكيرات ودية بالدارجة أو الفرنسية عبر واتساب، وشارك رابطاً واحداً مع الجيران للاطلاع على رصيد الصندوق وصور الفواتير بدون تحميل أي تطبيق.", "Enregistrez les cotisations, envoyez des quittances PDF et rappels courtois en Darija ou Français sur WhatsApp, et partagez un lien unique où chaque voisin consulte la caisse et les photos des factures sans installer d'application.", "Record dues, send PDF receipts and polite WhatsApp reminders in Darija or French, and share one link where residents can view the balance and invoice photos without installing an app.")}
          </p>

          <div className="ss-animate-fade-up ss-delay-3 mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="ss-btn-press group inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>
                {copy("طلب تجربة مجانية (90 يوماً بدعوة)", "Demander un accès essai (90 jours)", "Request a 90-day trial")}
              </span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>

            <Link
              href={`/r/${SAMPLE_PORTAL_SLUG}`}
              className="ss-btn-press group inline-flex items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-4 py-2.5 text-xs font-medium text-zinc-800 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <span>
                {copy("معاينة نموذج لرابط السكان", "Voir un exemple de lien résidents", "View a sample resident portal")}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>

        {/* Live Product Preview Strip */}
        <Reveal delayMs={120}>
          <div className="mt-12 grid grid-cols-1 divide-y divide-zinc-200/80 overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-2xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111113] sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
          <div className="p-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Link2 className="h-4 w-4 text-zinc-400" />
              <span>
                {copy("1. صفر تطبيق للجيران", "1. Zéro application à installer", "1. No app to install")}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {copy("لا حاجة لتحميل أي تطبيق. رابط واحد في مجموعة واتساب يعرض الرصيد وصور فواتير الماء والكهرباء والحراسة.", "Aucun voisin ne veut télécharger une application pour son immeuble. Un simple lien Web affiche le solde et les photos des factures en direct.", "Residents can see the balance and invoice photos in real time through a simple web link.")}
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {copy("2. تذكيرات ووصولات واتساب بالدارجة", "2. WhatsApp en Darija, Français & Arabe", "2. WhatsApp in Darija, French, and Arabic")}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {copy("تخلص من إحراج طلب المساهمة وجهاً لوجه. أرسل تذكيراً مهذباً أو وصل أداء رقمي بضغطة واحدة.", "Évitez la gêne (hchouma) de réclamer les cotisations à la porte. Envoyez un rappel courtois ou une quittance PDF en un clic sur WhatsApp.", "Skip the awkward conversations at the door. Send a polite reminder or a PDF receipt over WhatsApp in one click.")}
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <FileText className="h-4 w-4 text-zinc-400" />
              <span>
                {copy("3. تقارير جاهزة للجمع العام", "3. Bilan prêt pour l'Assemblée Générale", "3. Reports ready for the general meeting")}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {copy("اطبع التقرير المالي الشهري أو السنوي مع جدول المتأخرات وتوزيع المصاريف في ثانية واحدة.", "Imprimez ou exportez en PDF le bilan des encaissements, la répartition des charges et l'état des arriérés par lot.", "Print or download a PDF showing payments received, a breakdown of expenses, and overdue dues by unit.")}
            </p>
          </div>
          </div>
        </Reveal>
      </section>

      {/* Before vs After Comparison */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Reveal>
            <div className="ss-card-interactive h-full rounded-xl border border-zinc-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#111113]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
              {copy("الطريقة التقليدية", "Gestion classique", "Traditional management")}
            </span>
            <h2 className="mt-1 text-base font-semibold text-zinc-950 dark:text-zinc-100">
              {copy("دفتر ورقي + فوضى واتساب", "Cahier papier & groupe WhatsApp", "A paper ledger and a WhatsApp group")}
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-zinc-500 dark:text-zinc-400">
              <li>
                •{" "}
                {copy("شكوك مستمرة حول أين تذهب أموال العمارة", "Suspicions sur l'utilisation de la caisse commune", "Questions about how shared funds are spent")}
              </li>
              <li>
                •{" "}
                {copy("فواتير ضائعة وصعوبة في تحصيل المتأخرات", "Factures égarées dans des centaines de messages", "Invoices lost among hundreds of messages")}
              </li>
              <li>
                •{" "}
                {copy("إحراج السانديك المتطوع عند مطالبة الجيران بالأداء", "Usure rapide du syndic bénévole face aux impayés", "Volunteer managers burn out chasing overdue dues")}
              </li>
            </ul>
            </div>
          </Reveal>

          <Reveal delayMs={100}>
            <div className="ss-card-interactive h-full rounded-xl border border-zinc-900 bg-white p-6 dark:border-zinc-200 dark:bg-[#111113]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-700 dark:text-emerald-400">
              {copy("مع سانديك ساهل", `Avec ${APP_NAME}`, "With SyndicSahl")}
            </span>
            <h2 className="mt-1 text-base font-semibold text-zinc-950 dark:text-zinc-100">
              {copy("شفافية كاملة وثقة بين الجيران", "Comptes clairs & confiance immédiate", "Clear accounts that build trust")}
            </h2>
            <ul className="mt-4 space-y-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {copy("كل درهم مصروف موثق بصورة الفاتورة", "Chaque dirham dépensé est justifié par la photo du reçu", "An invoice photo shows where the money went")}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {copy("وصولات PDF مرقمة فورية لكل ساكن", "Quittances PDF numérotées envoyées sur WhatsApp", "Numbered PDF receipts sent over WhatsApp")}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {copy("ارتفاع نسبة التحصيل بفضل الشفافية", "Hausse immédiate du taux de recouvrement des cotisations", "Easier tracking and collection of building dues")}
                </span>
              </li>
            </ul>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Transparent Pricing */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Reveal>
          <div className="mb-6">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-100">
              {copy("تسعيرة واضحة تؤدى من صندوق العمارة", "Tarification simple, prise en charge par la caisse de l'immeuble", "Simple pricing, paid from the building’s shared funds")}
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {copy("الأداء عبر تحويل بنكي (RIB) أو CashPlus — بدون بطاقة بنكية.", "Règlement par virement bancaire ou CashPlus — aucune carte bancaire requise.", "Pay by bank transfer or CashPlus. No bank card required.")}
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Reveal delayMs={0}>
            <div className="ss-card-interactive h-full rounded-xl border border-zinc-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#111113]">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {copy("تجربة بدعوة مسبقة", "Essai sur invitation", "Trial by invitation")}
              </span>
              <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
                0 MAD
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {copy("90 يوماً مجاناً بدعوة من الإدارة، ثم اختيار الباقة", "90 jours d'essai gratuit sur invitation, puis abonnement", "90-day free trial by invitation, then a paid subscription")}
              </p>
            </div>
          </Reveal>

          <Reveal delayMs={90}>
            <div className="ss-card-interactive h-full rounded-xl border border-zinc-200/90 bg-white p-6 dark:border-zinc-800 dark:bg-[#111113]">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {copy(PLANS.semi_annual.labelAr, PLANS.semi_annual.labelFr, "Every six months")}
              </span>
              <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
                {PLANS.semi_annual.priceMAD} MAD
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {copy("شقق غير محدودة لمدة 6 أشهر", "Lots illimités pendant 6 mois", "Unlimited units for six months")}
              </p>
            </div>
          </Reveal>

          <Reveal delayMs={180}>
            <div className="ss-card-interactive h-full rounded-xl border border-zinc-900 bg-white p-6 ring-1 ring-zinc-900 dark:border-zinc-100 dark:bg-[#111113] dark:ring-zinc-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {copy(PLANS.annual.labelAr, PLANS.annual.labelFr, "Annual")}
                </span>
                <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950">
                  {copy("الأكثر اختياراً", "Recommandé", "Recommended")}
                </span>
              </div>
              <p className="mt-2 tabular-nums text-2xl font-semibold text-zinc-950 dark:text-zinc-100">
                {PLANS.annual.priceMAD} MAD
              </p>
              <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {copy("~5 دراهم فقط للشقة في الشهر (لعمارة من 20 شقة)", "Soit ~5 MAD / appartement / mois (pour 20 lots)", "About 5 MAD per unit per month for a 20-unit building")}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-12 border-t border-zinc-200/80 bg-white py-6 dark:border-zinc-800 dark:bg-[#111113]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-zinc-500 dark:text-zinc-400 sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-zinc-400" />
            <span>{APP_NAME} — Maroc</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-zinc-900 dark:hover:text-zinc-100">
              {copy("التطبيق", "Tableau de bord", "Dashboard")}
            </Link>
            <Link
              href={`/r/${SAMPLE_PORTAL_SLUG}`}
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {copy("بوابة السكان", "Portail résidents", "Resident portal")}
            </Link>
            <Link
              href="/sign-in"
              className="hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {copy("دخول", "Connexion", "Sign in")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
