"use client";

import { useState } from "react";

type DemoBuilding = { id: string; name: string; city: string; expiresAt: string | null; lifetime?: boolean };
type DemoDuration = 6 | 12 | "lifetime";
type DemoSyndic = {
  id: string; name: string; email: string; phone: string; label: string;
  access: boolean; buildings: DemoBuilding[];
};

const fixtures: DemoSyndic[] = [
  {
    id: "DEMO-MINA", name: "Mina Démo", email: "mina@syndic.example", phone: "",
    label: "Résidence Démo Jasmin", access: true,
    buildings: [{ id: "DEMO-KENITRA", name: "Résidence Démo Jasmin", city: "Kénitra", expiresAt: "2026-10-01" }],
  },
  {
    id: "DEMO-YASSINE", name: "Yassine Démo", email: "yassine@syndic.example", phone: "",
    label: "Résidence Démo Atlas", access: true,
    buildings: [{ id: "DEMO-RABAT", name: "Résidence Démo Atlas", city: "Rabat", expiresAt: "2027-11-30" }],
  },
  {
    id: "DEMO-SARA", name: "Sara Démo", email: "sara@syndic.example", phone: "",
    label: "", access: false, buildings: [],
  },
];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}
function labelDate(date: string | null) {
  return date ? new Intl.DateTimeFormat("fr-MA", {
    dateStyle: "medium", timeZone: "UTC",
  }).format(new Date(date)) : "Aucun abonnement";
}
function extendDate(expiry: string | null, months: 6 | 12) {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(expiry && expiry > today ? expiry : today);
  const day = start.getUTCDate();
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + months);
  const maxDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  start.setUTCDate(Math.min(day, maxDay));
  return start.toISOString().slice(0, 10);
}

const panelStyle = "rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6";
const inputStyle = "mt-2 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900 focus:outline-none";
const buttonStyle = "inline-flex items-center justify-center rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2";

export function PracticeDirectory() {
  const [syndics, setSyndics] = useState(fixtures);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [label, setLabel] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirm, setConfirm] = useState<{ buildingId: string; months: DemoDuration } | null>(null);
  const matches = syndics.filter((item) => normalize([
    item.name, item.email, item.label, ...item.buildings.map((building) => building.city),
  ].join(" ")).includes(normalize(query)));
  const selected = syndics.find((item) => item.id === selectedId);
  const currentBuilding = selected?.buildings.find((item) => item.id === confirm?.buildingId);

  function open(id: string) {
    const item = syndics.find((syndic) => syndic.id === id);
    if (!item) return;
    setSelectedId(id);
    setName(item.name);
    setContact(item.phone);
    setLabel(item.label);
    setConfirm(null);
    setFeedback("");
  }
  function reset() {
    setSyndics(fixtures);
    setSelectedId(null);
    setQuery("");
    setConfirm(null);
    setFeedback("Exemples réinitialisés.");
  }
  function acceptExtension() {
    if (!selected || !confirm || !currentBuilding) return;
    const { months, buildingId } = confirm;
    setSyndics((items) => items.map((item) => item.id !== selected.id ? item : {
      ...item,
      buildings: item.buildings.map((building) => {
        if (building.id !== buildingId || building.lifetime) return building;
        return months === "lifetime"
          ? { ...building, expiresAt: null, lifetime: true }
          : { ...building, expiresAt: extendDate(building.expiresAt, months) };
      }),
    }));
    setConfirm(null);
    setFeedback(months === "lifetime"
      ? "Simulation : VIP gratuit à vie accordé. Aucun paiement."
      : `Simulation : abonnement prolongé de ${months} mois. Aucun paiement.`);
  }

  return (
    <main className="min-h-screen bg-[#f6f6f4] px-4 py-8 text-zinc-900 sm:py-14">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-3">
          <p className="text-sm font-semibold text-zinc-600">SyndicSahl · Administration</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Répertoire des syndics</h1>
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p><strong>Mode simulation.</strong> Profils fictifs. Aucun compte, abonnement, message ou paiement réel n’est créé.</p>
            <button className={buttonStyle} onClick={reset}>Réinitialiser les exemples</button>
          </div>
        </header>
        <div className="grid items-start gap-5 md:grid-cols-[minmax(240px,1fr)_minmax(0,1.4fr)]">
          <section className={panelStyle} aria-labelledby="signed-up">
            <h2 id="signed-up" className="text-lg font-semibold">Syndics inscrits</h2>
            <label className="mt-4 block text-sm font-medium" htmlFor="demo-search">Rechercher un syndic</label>
            <input id="demo-search" className={inputStyle} type="search" value={query}
              placeholder="Nom, e-mail ou ville" onChange={(event) => setQuery(event.target.value)} />
            <p className="mb-3 mt-3 text-xs text-zinc-600" aria-live="polite">{matches.length} profil(s) fictif(s)</p>
            <ul className="space-y-2">
              {matches.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={selected?.id === item.id} onClick={() => open(item.id)}
                    className={`w-full rounded-xl border p-3 text-left hover:bg-zinc-100 ${selected?.id === item.id ? "border-zinc-900 bg-zinc-100" : "border-zinc-200"}`}>
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block break-all text-sm text-zinc-600">{item.email}</span>
                    <span className="mt-1 block text-xs text-zinc-600">{item.access ? "Accès actif" : "Inscrit · accès non accordé"} · {item.buildings.length} immeuble(s)</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section className={panelStyle} aria-label="Fiche et abonnements">
            {!selected ? <p>Sélectionnez un profil à gauche pour éditer sa fiche ou tester un abonnement.</p> : (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-semibold">{selected.name}</h2>
                  <p className="break-all text-sm text-zinc-600">{selected.email} · Profil fictif</p>
                </div>
                <form className="space-y-3" onSubmit={(event) => {
                  event.preventDefault();
                  if (!name.trim()) return;
                  setSyndics((items) => items.map((item) => item.id === selected.id ?
                    { ...item, name: name.trim(), phone: contact.trim(), label: label.trim() } : item));
                  setFeedback("Fiche de test enregistrée. Rien n’a été envoyé au serveur.");
                }}>
                  <label className="block text-sm font-medium">Nom affiché
                    <input className={inputStyle} value={name} required maxLength={80} onChange={(event) => setName(event.target.value)} />
                  </label>
                  <label className="block text-sm font-medium">Téléphone fictif (facultatif)
                    <input className={inputStyle} value={contact} maxLength={30} onChange={(event) => setContact(event.target.value)} />
                  </label>
                  <label className="block text-sm font-medium">Libellé de l’immeuble
                    <input className={inputStyle} value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} />
                  </label>
                  <button type="submit" className={buttonStyle}>Enregistrer la fiche de test</button>
                </form>
                {!selected.access && (
                  <button className={buttonStyle} onClick={() => {
                    setSyndics((items) => items.map((item) => item.id === selected.id ? { ...item, access: true } : item));
                    setFeedback("Simulation : accès accordé à ce profil fictif.");
                  }}>Simuler l’octroi d’accès</button>
                )}
                <div className="space-y-3 border-t border-zinc-200 pt-4">
                  <h3 className="font-semibold">Immeubles et abonnements</h3>
                  {!selected.buildings.length && <p className="text-sm text-zinc-600">Ce profil est inscrit mais n’a pas encore d’immeuble.</p>}
                  {selected.buildings.map((building) => (
                    <div key={building.id} className="rounded-xl border border-zinc-200 p-3">
                      <p className="font-semibold">{building.name} · {building.city}</p>
                      <p className="mt-1 text-sm text-zinc-600">{building.lifetime ? "Abonnement : VIP gratuit à vie" : `Échéance : ${labelDate(building.expiresAt)}`}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {([6, 12, "lifetime"] as const).map((months) => (
                          <button key={months} disabled={building.lifetime} className={buttonStyle + " disabled:opacity-40"} onClick={() => setConfirm({ buildingId: building.id, months })}>{months === "lifetime" ? "VIP à vie" : `${months} mois`}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {confirm && currentBuilding && (
                    <div className="space-y-2 rounded-xl bg-zinc-100 p-3">
                      <p className="text-sm">Simuler {confirm.months === "lifetime" ? "un accès VIP gratuit à vie" : `${confirm.months} mois`} pour {currentBuilding.name} ? Aucun débit.</p>
                      <div className="flex flex-wrap gap-2">
                        <button className={buttonStyle} onClick={acceptExtension}>Confirmer la simulation</button>
                        <button className={buttonStyle} onClick={() => setConfirm(null)}>Annuler</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
            <p role="status" className="mt-4 text-sm font-medium text-emerald-800">{feedback}</p>
          </section>
        </div>
      </div>
    </main>
  );
}
