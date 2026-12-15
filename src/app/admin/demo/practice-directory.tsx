
"use client";

import Link from "next/link";
import { useState } from "react";
import { applyPracticePlan, createPracticeProfiles, findPracticeProfiles, type PracticeTerm } from "@/lib/practice";

type Language = "fr" | "ar" | "en";
const copy = {
  en: {
    title: "Owner practice", notice: "Dummy profiles only. No real accounts, subscriptions, messages or payments are created.",
    back: "Back to dashboard", reset: "Reset examples", search: "Search dummy profiles", empty: "No examples match.", clear: "Clear search",
    details: "View selected profile", select: "Select a profile to edit its details or try a subscription.", name: "Display name",
    phone: "Dummy phone (optional)", save: "Save dummy details", access: "Simulate granting access", granted: "Demo access granted.",
    saved: "Demo details saved.", resetDone: "Examples reset.", noProperties: "This dummy account has no building yet.",
    expires: "Expires", vip: "Lifetime VIP", six: "6 months", twelve: "12 months", cancel: "Cancel", confirm: "Confirm simulation",
    prompt: "Simulate this subscription?", applied: "Demo subscription updated.", active: "Access granted", pending: "Access not granted",
    directory: "Dummy directory", subscriptions: "Buildings and subscriptions", language: "Language",
  },
  fr: {
    title: "Espace d’entraînement", notice: "Profils fictifs uniquement. Aucun compte, abonnement, message ou paiement réel.",
    back: "Retour au tableau de bord", reset: "Réinitialiser les exemples", search: "Rechercher un profil fictif", empty: "Aucun exemple ne correspond.", clear: "Effacer la recherche",
    details: "Voir la fiche sélectionnée", select: "Sélectionnez un profil pour modifier sa fiche ou tester un abonnement.", name: "Nom affiché",
    phone: "Téléphone fictif (facultatif)", save: "Enregistrer la fiche fictive", access: "Simuler l’octroi d’accès", granted: "Accès de test accordé.",
    saved: "Fiche fictive enregistrée.", resetDone: "Exemples réinitialisés.", noProperties: "Ce compte fictif n’a pas encore d’immeuble.",
    expires: "Échéance", vip: "VIP à vie", six: "6 mois", twelve: "12 mois", cancel: "Annuler", confirm: "Confirmer la simulation",
    prompt: "Simuler cet abonnement ?", applied: "Abonnement fictif mis à jour.", active: "Accès accordé", pending: "Accès non accordé",
    directory: "Répertoire fictif", subscriptions: "Immeubles et abonnements", language: "Langue",
  },
  ar: {
    title: "تجربة لوحة المالك", notice: "حسابات تجريبية فقط. لا يتم إنشاء أي حساب أو اشتراك أو رسالة أو دفعة حقيقية.",
    back: "العودة إلى لوحة التحكم", reset: "إعادة ضبط الأمثلة", search: "البحث عن حساب تجريبي", empty: "لا توجد أمثلة مطابقة.", clear: "مسح البحث",
    details: "عرض الحساب المحدد", select: "اختر حسابًا لتعديل بياناته أو تجربة الاشتراك.", name: "الاسم المعروض",
    phone: "هاتف تجريبي (اختياري)", save: "حفظ البيانات التجريبية", access: "محاكاة منح الوصول", granted: "تم منح الوصول التجريبي.",
    saved: "تم حفظ البيانات التجريبية.", resetDone: "تمت إعادة ضبط الأمثلة.", noProperties: "لا توجد عمارة لهذا الحساب التجريبي بعد.",
    expires: "ينتهي في", vip: "اشتراك VIP مدى الحياة", six: "٦ أشهر", twelve: "١٢ شهرًا", cancel: "إلغاء", confirm: "تأكيد المحاكاة",
    prompt: "هل تريد محاكاة هذا الاشتراك؟", applied: "تم تحديث الاشتراك التجريبي.", active: "تم منح الوصول", pending: "لم يُمنح الوصول",
    directory: "دليل تجريبي", subscriptions: "العمارات والاشتراكات", language: "اللغة",
  },
} as const;

const panel = "rounded-2xl border border-zinc-200 bg-white p-5";
const input = "mt-1 w-full rounded-lg border border-zinc-300 p-2 focus-visible:outline-2";
const button = "rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold hover:bg-zinc-100 focus-visible:outline-2";

export function PracticeDirectory({ initialLanguage }: { initialLanguage: Language }) {
  const [language, setLanguage] = useState(initialLanguage);
  const t = copy[language];
  const [profiles, setProfiles] = useState(() => createPracticeProfiles());
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [feedback, setFeedback] = useState<"granted" | "saved" | "resetDone" | "applied" | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; term: PracticeTerm } | null>(null);
  const profile = profiles.find(({ id }) => id === selection);
  const property = profile?.properties.find(({ id }) => id === confirm?.id);
  const results = findPracticeProfiles(profiles, query);
  const termLabel = (term: PracticeTerm) => term === "lifetime" ? t.vip : term === 6 ? t.six : t.twelve;

  return (
    <main lang={language} dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-950">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link className="text-sm font-medium underline" href="/admin">{t.back}</Link>
            <div className="flex gap-2" aria-label={t.language}>
              {([["fr", "Français"], ["ar", "العربية"], ["en", "English"]] as const).map(([id, label]) =>
                <button key={id} type="button" className={button} aria-pressed={language === id} onClick={() => setLanguage(id)}>{label}</button>)}
            </div>
          </div>
          <h1 className="text-3xl font-semibold">{t.title}</h1>
          <a className="inline-block rounded-lg bg-zinc-900 px-4 py-3 text-sm font-semibold text-white" href={`/al-amal.html?lang=${language}`}>
            {language === "ar" ? "تدريب مجمع الأمل · ٥ عمارات" : language === "fr" ? "Simuler la gestion de la résidence Al Amal · 5 immeubles" : "Practice managing Al Amal · 5 buildings"}
          </a>
          <aside className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <p>{t.notice}</p>
            <button className={button + " mt-2"} type="button" onClick={() => {
              setProfiles(createPracticeProfiles()); setSelection(""); setQuery(""); setConfirm(null); setFeedback("resetDone");
            }}>{t.reset}</button>
          </aside>
        </header>
        <div className="grid items-start gap-4 md:grid-cols-[minmax(240px,1fr)_minmax(0,1.4fr)]">
          <section className={panel} aria-labelledby="practice-list">
            <h2 id="practice-list" className="mb-3 text-lg font-semibold">{t.directory}</h2>
            <label className="block text-sm" htmlFor="practice-query">{t.search}</label>
            <input id="practice-query" className={input} type="search" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} />
            {!results.length && <p className="mt-3 text-sm">{t.empty} <button type="button" className="underline" onClick={() => setQuery("")}>{t.clear}</button></p>}
            <ul className="mt-3 space-y-2">
              {results.map((entry) => <li key={entry.id}>
                <button className={button + " w-full text-start"} type="button" aria-pressed={entry.id === selection} onClick={() => {
                  setSelection(entry.id); setName(entry.name); setPhone(entry.phone); setConfirm(null); setFeedback(null);
                }}>
                  <span className="block">{entry.name}</span>
                  <span className="block break-all text-xs font-normal">{entry.email}</span>
                  <span className="mt-1 block text-xs font-normal">{entry.access ? t.active : t.pending}</span>
                </button>
              </li>)}
            </ul>
            {profile && <a href="#practice-details" className="mt-3 inline-block text-sm font-semibold underline md:hidden">{t.details}</a>}
          </section>
          <section id="practice-details" className={panel}>
            {!profile ? <p>{t.select}</p> : <div className="space-y-4">
              <h2 className="text-xl font-semibold">{profile.name}</h2>
              <form className="space-y-3" onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                setProfiles((items) => items.map((entry) => entry.id === profile.id ? { ...entry, name: name.trim(), phone: phone.trim() } : entry));
                setFeedback("saved");
              }}>
                <label className="block text-sm">{t.name}<input className={input} value={name} required maxLength={80} onChange={(event) => setName(event.target.value)} /></label>
                <label className="block text-sm">{t.phone}<input className={input} value={phone} type="tel" maxLength={30} onChange={(event) => setPhone(event.target.value)} /></label>
                <button className={button} type="submit">{t.save}</button>
              </form>
              {!profile.access && <button className={button} type="button" onClick={() => {
                setProfiles((items) => items.map((entry) => entry.id === profile.id ? { ...entry, access: true } : entry));
                setFeedback("granted");
              }}>{t.access}</button>}
              <h3 className="border-t border-zinc-200 pt-3 font-semibold">{t.subscriptions}</h3>
              {!profile.properties.length && <p>{t.noProperties}</p>}
              {profile.properties.map((building) => <div key={building.id} className="rounded-xl border border-zinc-200 p-3">
                <p className="font-semibold">{building.name} · {building.city}</p>
                {building.lifetime ? <p className="mt-2 font-medium text-emerald-800">{t.vip}</p> : <>
                  <p>{t.expires}: {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(building.endsAt))}</p>
                  <div className="mt-2 flex flex-wrap gap-2">{([6, 12, "lifetime"] as const).map((term) =>
                    <button key={term} type="button" className={button} onClick={() => setConfirm({ id: building.id, term })}>{termLabel(term)}</button>)}</div>
                </>}
              </div>)}
              {confirm && property && <div className="space-y-2 rounded-xl bg-zinc-100 p-3">
                <p>{t.prompt} {property.name} · {termLabel(confirm.term)}</p>
                <div className="flex gap-2">
                  <button type="button" className={button} onClick={() => {
                    setProfiles((items) => applyPracticePlan(items, profile.id, property.id, confirm.term));
                    setConfirm(null); setFeedback("applied");
                  }}>{t.confirm}</button>
                  <button type="button" className={button} onClick={() => setConfirm(null)}>{t.cancel}</button>
                </div>
              </div>}
            </div>}
            {feedback && <p role="status" className="mt-3 font-medium text-emerald-800">{t[feedback]}</p>}
          </section>
        </div>
      </div>
    </main>
  );
}

