"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, FileText, Link2, MessageCircle } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { BrandMark, PageHeader } from "@/components/Brand";
import { formatMAD } from "@/lib/calculations";
import { APP_NAME, PLANS, SAMPLE_PORTAL_SLUG } from "@/lib/config";

type Copy = (ar: string, fr: string, en: string) => string;

/** A small, made-up building, drawn with the same styles as the real dashboard. */
function Preview({ copy }: { copy: Copy }) {
  const { locale } = useApp();
  const paid = copy("مؤدى", "Payé", "Paid");
  const late = copy("متأخر", "En retard", "Overdue");
  const rows = [
    [copy("شقة 1", "Apt 1", "Apt 1"), copy("السيد كريم", "M. Karim", "Mr. Karim"), true],
    [copy("شقة 2", "Apt 2", "Apt 2"), copy("السيدة نادية", "Mme Nadia", "Ms. Nadia"), true],
    [copy("شقة 3", "Apt 3", "Apt 3"), copy("السيد رشيد", "M. Rachid", "Mr. Rachid"), false],
    [copy("شقة 4", "Apt 4", "Apt 4"), copy("السيدة سلمى", "Mme Salma", "Ms. Salma"), true],
  ] as const;
  return (
    <div
      role="img"
      aria-label={copy("مثال من لوحة التحكم", "Exemple du tableau de bord", "Example of the dashboard")}
      className="mt-14 rounded-3xl bg-subtle p-3 sm:p-10"
    >
      <div className="card mx-auto max-w-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div>
            <p className="stat-label">{copy("رصيد الصندوق", "Solde de la caisse", "Current balance")}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatMAD(10055, locale)}</p>
          </div>
          <div className="w-32">
            <p className="text-sm text-muted tabular-nums">3/4 {copy("مؤدى", "payés", "paid")}</p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle">
              <div className="h-full w-3/4 rounded-full bg-good" />
            </div>
          </div>
        </div>
        <ul className="divide-y divide-line text-sm">
          {rows.map(([unit, name, ok]) => (
            <li key={unit} className="flex items-center gap-3 py-3 last:pb-0">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{unit}</span> <span className="text-muted">{name}</span>
              </span>
              <span className={`inline-flex items-center gap-1.5 ${ok ? "text-good" : "text-bad"}`}>
                <span className={`size-1.5 rounded-full ${ok ? "bg-good" : "bg-bad"}`} />
                {ok ? paid : late}
              </span>
              <span className="w-20 text-end font-medium tabular-nums">{formatMAD(250, locale)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { locale } = useApp();
  const copy: Copy = (ar, fr, en) => (locale === "ar" ? ar : locale === "en" ? en : fr);

  const features = [
    {
      icon: Link2,
      title: copy("بدون تطبيق للجيران", "Zéro application à installer", "No app to install"),
      text: copy("رابط واحد في مجموعة واتساب يعرض الرصيد وصور فواتير الماء والكهرباء والحراسة.", "Un simple lien Web affiche le solde et les photos des factures en direct.", "Residents can see the balance and invoice photos in real time through a simple web link."),
    },
    {
      icon: MessageCircle,
      title: copy("تذكيرات ووصولات واتساب بالدارجة", "WhatsApp en Darija, Français & Arabe", "WhatsApp in Darija, French, and Arabic"),
      text: copy("أرسل تذكيراً مهذباً أو وصل أداء رقمي بضغطة واحدة، بدون إحراج طلب المساهمة وجهاً لوجه.", "Envoyez un rappel courtois ou une quittance PDF en un clic, sans réclamer à la porte.", "Send a polite reminder or a PDF receipt in one click, without the awkward talk at the door."),
    },
    {
      icon: FileText,
      title: copy("تقارير جاهزة للجمع العام", "Bilan prêt pour l'Assemblée Générale", "Reports ready for the general meeting"),
      text: copy("اطبع التقرير المالي الشهري أو السنوي مع جدول المتأخرات وتوزيع المصاريف.", "Imprimez ou exportez en PDF les encaissements, les charges et les arriérés par lot.", "Print or download a PDF of payments received, expenses, and overdue dues by unit."),
    },
  ];

  const before = [
    copy("شكوك مستمرة حول أين تذهب أموال العمارة", "Suspicions sur l'utilisation de la caisse commune", "Questions about how shared funds are spent"),
    copy("فواتير ضائعة وصعوبة في تحصيل المتأخرات", "Factures égarées dans des centaines de messages", "Invoices lost among hundreds of messages"),
    copy("إحراج السانديك المتطوع عند مطالبة الجيران بالأداء", "Usure rapide du syndic bénévole face aux impayés", "Volunteer managers burn out chasing overdue dues"),
  ];
  const after = [
    copy("كل درهم مصروف موثق بصورة الفاتورة", "Chaque dirham dépensé est justifié par la photo du reçu", "An invoice photo shows where the money went"),
    copy("وصولات PDF مرقمة فورية لكل ساكن", "Quittances PDF numérotées envoyées sur WhatsApp", "Numbered PDF receipts sent over WhatsApp"),
    copy("تتبع وتحصيل أسهل للمساهمات", "Suivi et recouvrement des cotisations plus faciles", "Easier tracking and collection of building dues"),
  ];

  const plans = [
    {
      name: copy("تجربة بدعوة مسبقة", "Essai sur invitation", "Trial by invitation"),
      price: 0,
      text: copy("90 يوماً مجاناً بدعوة من الإدارة، ثم اختيار الباقة", "90 jours d'essai gratuit sur invitation, puis abonnement", "90-day free trial by invitation, then a paid subscription"),
    },
    {
      name: copy(PLANS.semi_annual.labelAr, PLANS.semi_annual.labelFr, "Every six months"),
      price: PLANS.semi_annual.priceMAD,
      text: copy("شقق غير محدودة لمدة 6 أشهر", "Lots illimités pendant 6 mois", "Unlimited units for six months"),
    },
    {
      name: copy(PLANS.annual.labelAr, PLANS.annual.labelFr, "Annual"),
      price: PLANS.annual.priceMAD,
      text: copy("~5 دراهم فقط للشقة في الشهر (لعمارة من 20 شقة)", "Soit ~5 MAD / appartement / mois (pour 20 lots)", "About 5 MAD per unit per month for a 20-unit building"),
      best: copy("الأكثر اختياراً", "Recommandé", "Recommended"),
    },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <PageHeader>
        <Link href="/" className="btn btn-sm btn-ghost max-sm:order-last max-sm:hidden">
          {copy("فتح التطبيق", "Ouvrir l'application", "Open the app")}
        </Link>
      </PageHeader>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        <section className="pt-10 sm:pt-20">
          <h1 className="max-w-3xl text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-6xl rtl:leading-[1.25]">
            {copy("تسيير السانديك بكل شفافية، بلا خلافات في مجموعات واتساب.", "La gestion de syndic claire, sans conflits dans le groupe WhatsApp.", "Clear building management without the WhatsApp disputes.")}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-body">
            {copy("سجل الأداءات، أرسل الوصولات والتذكيرات عبر واتساب، وشارك رابطاً واحداً ليطلع الجيران على الصندوق وصور الفواتير.", "Enregistrez les cotisations, envoyez reçus et rappels sur WhatsApp, et partagez un lien où chaque voisin consulte la caisse et les factures.", "Record dues, send receipts and reminders on WhatsApp, and share one link where residents can see the balance and the invoices.")}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/" className="btn btn-primary !h-12 px-5">
              {copy("طلب تجربة مجانية (90 يوماً)", "Demander un essai de 90 jours", "Request a 90-day trial")}
              <ArrowRight className="rtl:rotate-180" />
            </Link>
            <Link href={`/r/${SAMPLE_PORTAL_SLUG}`} className="btn btn-secondary !h-12 px-5">
              {copy("معاينة نموذج لرابط السكان", "Voir un exemple résidents", "View a sample resident portal")}
            </Link>
          </div>
          <p className="mt-5 text-sm text-muted">
            {copy("مصمم لإقامات وعمارات المغرب (القانون 18-00)", "Conçu pour les copropriétés au Maroc (Loi 18-00 / 106-12)", "Built for condominiums in Morocco (Laws 18-00 and 106-12)")}
          </p>
          <Preview copy={copy} />
        </section>

        <section className="grid gap-10 pt-20 md:grid-cols-3 md:gap-8">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <Icon className="size-5 text-muted" />
              <h2 className="section-title mt-4">{title}</h2>
              <p className="mt-2 leading-relaxed text-body">{text}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-10 pt-20 md:grid-cols-2 md:gap-8">
          <div>
            <h2 className="section-title text-muted">
              {copy("دفتر ورقي + فوضى واتساب", "Cahier papier & groupe WhatsApp", "A paper ledger and a WhatsApp group")}
            </h2>
            <ul className="mt-4 divide-y divide-line border-y border-line text-muted">
              {before.map((line) => (
                <li key={line} className="py-3">{line}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="section-title">
              {copy("مع سانديك ساهل", `Avec ${APP_NAME}`, `With ${APP_NAME}`)}
            </h2>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {after.map((line) => (
                <li key={line} className="flex gap-3 py-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-good" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="pt-20">
          <h2 className="max-w-2xl text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            {copy("تسعيرة واضحة تؤدى من صندوق العمارة", "Tarification simple, prise en charge par la caisse de l'immeuble", "Simple pricing, paid from the building’s shared funds")}
          </h2>
          <p className="mt-3 text-body">
            {copy("الأداء عبر تحويل بنكي (RIB) أو CashPlus، بدون بطاقة بنكية.", "Règlement par virement bancaire ou CashPlus, sans carte bancaire.", "Pay by bank transfer or CashPlus. No bank card required.")}
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {plans.map(({ name, price, text, best }) => (
              <div key={name} className={`card p-6 ${best ? "border-ink" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm text-body">{name}</h3>
                  {best && <span className="tag">{best}</span>}
                </div>
                <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{formatMAD(price, locale)}</p>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto mt-24 flex max-w-5xl flex-wrap items-center justify-between gap-4 border-t border-line px-4 py-6 text-sm text-muted sm:px-6">
        <span className="flex items-center gap-2">
          <BrandMark className="size-5" />
          {APP_NAME} · {copy("المغرب", "Maroc", "Morocco")}
        </span>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/" className="hover:text-ink">{copy("التطبيق", "Tableau de bord", "Dashboard")}</Link>
          <Link href={`/r/${SAMPLE_PORTAL_SLUG}`} className="hover:text-ink">{copy("بوابة السكان", "Portail résidents", "Resident portal")}</Link>
          <Link href="/sign-in" className="hover:text-ink">{copy("دخول", "Connexion", "Sign in")}</Link>
        </nav>
      </footer>
    </div>
  );
}
