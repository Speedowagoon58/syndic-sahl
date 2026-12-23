"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  ArrowUpRight,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Layers,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { ComplexField } from "./Complex";
import { JoinCodeCard } from "@/components/JoinCodeCard";
import { ComplexMembership } from "@/components/ComplexMembership";
import { UnitFeeField } from "@/components/UnitFeeField";
import { useApp } from "@/context/AppContext";
import {
  computeBuildingSummary,
  formatDateTimeShort,
  normalizeBillingCycle,
  readFee,
} from "@/lib/calculations";
import {
  exportArrearsCsv,
  exportBuildingBackupJson,
  exportExpensesCsv,
  exportPaymentsCsv,
} from "@/lib/export-csv";
import {
  buildGroupTransparencyMessage,
  buildMemberInviteMessage,
  buildWhatsAppUrl,
} from "@/lib/whatsapp";
import type { BillingCycle } from "@/lib/types";

function parseCsvLinesToUnits(
  rawText: string,
  defaultFee: number
): {
  unitLabel: string;
  residentName: string;
  phone: string;
  monthlyFee: number;
  billingCycle: BillingCycle;
}[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const units: {
    unitLabel: string;
    residentName: string;
    phone: string;
    monthlyFee: number;
    billingCycle: BillingCycle;
  }[] = [];

  for (const line of lines) {
    // Skip header row if present
    if (/^(lot|appartement|unit)\b/i.test(line) && /[;,\t]/.test(line)) {
      continue;
    }
    const parts = line
      .split(/\t|;|,/)
      .map((p) => p.trim().replace(/^["']|["']$/g, ""));

    const unitLabel = parts[0] || "";
    if (!unitLabel) continue;
    const residentName = parts[1] || "";
    const phone = parts[2] || "";
    const monthlyFee = readFee((parts[3] ?? "").replace(/[^\d.]/g, ""), defaultFee);
    const billingCycle = normalizeBillingCycle(parts[4]);

    units.push({ unitLabel, residentName, phone, monthlyFee, billingCycle });
  }

  return units;
}

export function SettingsTab() {
  const {
    t,
    locale,
    whatsappLang,
    cloudConnected,
    isFounder,
    data,
    activeBuilding,
    activeBuildingRole,
    buildingApartments,
    buildingPayments,
    buildingExpenses,
    buildingMemberships,
    buildingAnnouncements,
    buildingTickets,
    buildingAuditLogs,
    selectedMonthKey,
    updateBuildingSettings,
    deleteBuilding,
    addApartment,
    bulkAddApartments,
    importApartmentsBatch,
    updateApartment,
    inviteMember,
    updateMemberRole,
    revokeMember,
    transferOwnership,
    adminSetBuildingExpired,
    adminRestoreBuildingTrial,
    resetDemoData,
    refreshWorkspace,
    showToast,
  } = useApp();

  const [name, setName] = useState(activeBuilding.name);
  const [complexName, setComplexName] = useState(activeBuilding.complexName ?? "");
  const [city, setCity] = useState(activeBuilding.city);
  const [defaultFee, setDefaultFee] = useState(activeBuilding.defaultMonthlyFee);
  const [openingBalance, setOpeningBalance] = useState(
    activeBuilding.openingBalance
  );
  const [startMonth, setStartMonth] = useState(activeBuilding.startMonth);
  const [rib, setRib] = useState(activeBuilding.rib);
  const [sharePin, setSharePin] = useState(activeBuilding.sharePin);
  const [showNames, setShowNames] = useState(activeBuilding.showNamesPublicly);

  const [lastBuildingId, setLastBuildingId] = useState(activeBuilding.id);
  if (lastBuildingId !== activeBuilding.id) {
    setLastBuildingId(activeBuilding.id);
    setName(activeBuilding.name);
    setComplexName(activeBuilding.complexName ?? "");
    setCity(activeBuilding.city);
    setDefaultFee(activeBuilding.defaultMonthlyFee);
    setOpeningBalance(activeBuilding.openingBalance);
    setStartMonth(activeBuilding.startMonth);
    setRib(activeBuilding.rib);
    setSharePin(activeBuilding.sharePin);
    setShowNames(activeBuilding.showNamesPublicly);
  }

  const [newLabel, setNewLabel] = useState("");
  const [newResident, setNewResident] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newFee, setNewFee] = useState(activeBuilding.defaultMonthlyFee);
  const [newCycle, setNewCycle] = useState<BillingCycle>("monthly");

  const [showBulk, setShowBulk] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [bulkPrefix, setBulkPrefix] = useState("Apt");
  const [bulkStart, setBulkStart] = useState(buildingApartments.length + 1);
  const [bulkCount, setBulkCount] = useState(5);

  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState("");

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<"assistant" | "tenant">("tenant");
  const [inviteAptId, setInviteAptId] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);

  const parsedCsvUnits = useMemo(
    () => parseCsvLinesToUnits(csvText, activeBuilding.defaultMonthlyFee),
    [csvText, activeBuilding.defaultMonthlyFee]
  );

  const summary = useMemo(
    () =>
      computeBuildingSummary(
        activeBuilding,
        buildingApartments,
        buildingPayments,
        buildingExpenses,
        selectedMonthKey
      ),
    [
      activeBuilding,
      buildingApartments,
      buildingPayments,
      buildingExpenses,
      selectedMonthKey,
    ]
  );

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const portalUrl = `${origin}/r/${activeBuilding.shareSlug}`;

  const handleSaveBuilding = (e: React.FormEvent) => {
    e.preventDefault();
    updateBuildingSettings(activeBuilding.id, {
      name: name.trim() || activeBuilding.name,
      complexName: complexName.trim(),
      city: city.trim(),
      defaultMonthlyFee: readFee(defaultFee, activeBuilding.defaultMonthlyFee),
      openingBalance: Number(openingBalance) || 0,
      startMonth,
      rib: rib.trim(),
      sharePin: sharePin.replace(/\D/g, "").slice(0, 4),
      showNamesPublicly: showNames,
    });
  };

  const handleAddApartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const ok = addApartment({
      unitLabel: newLabel,
      residentName: newResident,
      phone: newPhone,
      monthlyFee: readFee(newFee, activeBuilding.defaultMonthlyFee),
      billingCycle: newCycle,
    });
    if (ok) {
      setNewLabel("");
      setNewResident("");
      setNewPhone("");
      setNewCycle("monthly");
    }
  };

  const handleBulkAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = bulkAddApartments({
      prefix: bulkPrefix,
      startFrom: Number(bulkStart) || 1,
      count: Number(bulkCount) || 1,
      monthlyFee: activeBuilding.defaultMonthlyFee,
    });
    if (ok) {
      setShowBulk(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      "Lot;Nom du coproprietaire;Telephone WhatsApp;Cotisation MAD;Frequence",
      "Apt 1;M. Karim Benali;0661234501;250;mensuel",
      "Apt 2;Mme Nadia El Fassi;0661234502;250;mensuel",
      "Apt 3;M. Youssef Tazi;0662345603;250;trimestriel",
      "Magasin RDC;Pharmacie Al Amal;0661987612;400;annuel",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele-lots-syndicsahl.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmCsvImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedCsvUnits.length === 0) return;
    const ok = importApartmentsBatch(parsedCsvUnits);
    if (ok) {
      setCsvText("");
      setShowCsvImport(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || inviteBusy) return;
    setInviteBusy(true);
    const effectiveRole =
      activeBuildingRole === "syndic" ? inviteRole : "tenant";
    const created = await inviteMember({
      buildingId: activeBuilding.id,
      email: inviteEmail.trim(),
      role: effectiveRole,
      apartmentId: inviteAptId || null,
      displayName: inviteName.trim(),
    });
    setInviteBusy(false);
    if (created) {
      setInviteEmail("");
      setInviteName("");
      setInviteAptId("");
    }
  };

  const groupShareWaUrl = buildWhatsAppUrl(
    null,
    buildGroupTransparencyMessage({
      lang: whatsappLang,
      buildingName: activeBuilding.name,
      portalUrl,
      sharePin: activeBuilding.sharePin,
      currentBalance: summary.currentBalance,
    })
  );

  return (
    <div className="space-y-10 sm:space-y-14">
      <div>
        <h1 className="page-title">
          {t.settings.title}
        </h1>
      </div>

      {/* 1. Public Resident Transparency Link */}
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="section-title">
              {t.settings.portalTitle}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t.settings.portalDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/r/${activeBuilding.shareSlug}`}
              target="_blank"
              className="btn btn-sm btn-secondary"
            >
              <span>{t.settings.openPortal}</span>
              <ArrowUpRight />
            </Link>
            <a
              href={groupShareWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm btn-primary"
            >
              <MessageCircle />
              <span>{t.settings.sharePortalWa}</span>
            </a>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-subtle py-2 ps-4 pe-2">
          <code
            dir="ltr"
            className="truncate font-sans text-sm text-body"
          >
            {portalUrl}
          </code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(portalUrl);
              showToast(t.header.linkCopied);
            }}
            className="btn btn-sm btn-secondary shrink-0"
          >
            <Copy />
            <span>{t.settings.copyPortal}</span>
          </button>
        </div>
      </section>

      {/* 2. Building Profile & Privacy Settings */}
      <form
        onSubmit={handleSaveBuilding}
        className="space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title">
            {t.settings.profileTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sett-field-1" className="field-label">
              {t.settings.buildingName}
            </label>
            <input
              id="sett-field-1"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>
          {activeBuilding.ownedByMe !== false && <ComplexField value={complexName} change={setComplexName} />}
          <div>
            <label htmlFor="sett-field-2" className="field-label">
              {t.settings.city}
            </label>
            <input
              id="sett-field-2"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="sett-field-3" className="field-label">
              {t.settings.defaultFee}
            </label>
            <input
              id="sett-field-3"
              type="number"
              min={0}
              value={defaultFee}
              onChange={(e) => setDefaultFee(Number(e.target.value))}
              className="field tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sett-field-4" className="field-label">
              {t.settings.openingBalance}
            </label>
            <input
              id="sett-field-4"
              type="number"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(Number(e.target.value))}
              className="field tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sett-field-5" className="field-label">
              {t.settings.startMonth}
            </label>
            <input
              id="sett-field-5"
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="sett-field-6" className="field-label">
              {t.settings.rib}
            </label>
            <input
              id="sett-field-6"
              type="text"
              value={rib}
              onChange={(e) => setRib(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="sett-field-7" className="field-label">
              {t.settings.pinLabel}
            </label>
            <input
              id="sett-field-7"
              type="text"
              maxLength={4}
              value={sharePin}
              onChange={(e) =>
                setSharePin(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder={t.settings.pinPlaceholder}
              className="field"
            />
          </div>
          <div className="flex flex-col justify-center">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={showNames}
                onChange={(e) => setShowNames(e.target.checked)}
                className="h-4 w-4 rounded-md accent-ink"
              />
              {t.settings.showNamesLabel}
            </label>
            <p className="mt-1 text-xs text-muted">
              {t.settings.showNamesHint}
            </p>
          </div>
        </div>
        <button
          type="submit"
          className="btn btn-primary"
        >
          <Save />
          <span>{t.settings.saveBuilding}</span>
        </button>
      </form>

      {/* 3. Apartments Ledger Manager */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">
            {t.settings.apartmentsTitle} ({buildingApartments.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCsvImport(!showCsvImport);
                setShowBulk(false);
              }}
              className="btn btn-sm btn-secondary"
            >
              <FileSpreadsheet />
              <span>{t.settings.importCsvBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBulkStart(buildingApartments.length + 1);
                setShowBulk(!showBulk);
                setShowCsvImport(false);
              }}
              className="btn btn-sm btn-secondary"
            >
              <Layers />
              <span>{t.settings.bulkAddUnits}</span>
            </button>
          </div>
        </div>

        {/* 1-Click Excel / CSV / WhatsApp List Importer */}
        {showCsvImport && (
          <form
            onSubmit={handleConfirmCsvImport}
            className="space-y-3 rounded-2xl bg-subtle p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="section-title">
                  {t.settings.importCsvTitle}
                </h3>
                <p className="text-xs text-muted">
                  {t.settings.importCsvHint}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="btn btn-sm btn-secondary"
                >
                  <Download />
                  <span>{t.settings.importDownloadSample}</span>
                </button>
                <label className="btn btn-sm btn-secondary cursor-pointer">
                  <Upload />
                  <span>{t.settings.importUploadFile}</span>
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={t.settings.importCsvPlaceholder}
              className="field"
            />

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-body">
                <strong className="tabular-nums text-ink">
                  {parsedCsvUnits.length}
                </strong>{" "}
                {t.settings.importDetectedCount}
              </span>
              <button
                type="submit"
                disabled={parsedCsvUnits.length === 0}
                className="btn btn-sm btn-primary"
              >
                {t.settings.importConfirmBtn} ({parsedCsvUnits.length})
              </button>
            </div>
          </form>
        )}

        {showBulk && (
          <form
            onSubmit={handleBulkAdd}
            className="grid grid-cols-1 gap-3 rounded-2xl bg-subtle p-4.5 sm:grid-cols-4"
          >
            <div>
              <label htmlFor="sett-field-8" className="field-label">
                {t.settings.bulkPrefix}
              </label>
              <input
                id="sett-field-8"
                type="text"
                value={bulkPrefix}
                onChange={(e) => setBulkPrefix(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="sett-field-9" className="field-label">
                {t.settings.bulkStartFrom}
              </label>
              <input
                id="sett-field-9"
                type="number"
                min={1}
                value={bulkStart}
                onChange={(e) => setBulkStart(Number(e.target.value))}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="sett-field-10" className="field-label">
                {t.settings.bulkCount}
              </label>
              <input
                id="sett-field-10"
                type="number"
                min={1}
                max={50}
                value={bulkCount}
                onChange={(e) => setBulkCount(Number(e.target.value))}
                className="field"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="btn btn-sm btn-primary w-full"
              >
                {t.settings.bulkConfirm}
              </button>
            </div>
          </form>
        )}

        {/* Quick Add Single Apartment */}
        <form
          onSubmit={handleAddApartment}
          className="grid grid-cols-2 gap-2 rounded-2xl bg-subtle p-3 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={t.settings.unitLabel}
            className="field sm:col-span-2"
          />
          <input
            type="text"
            value={newResident}
            onChange={(e) => setNewResident(e.target.value)}
            placeholder={t.settings.residentName}
            className="field sm:col-span-3"
          />
          <input
            type="text"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder={t.settings.phone}
            className="field sm:col-span-2"
          />
          <select
            aria-label={t.settings.billingCycle}
            value={newCycle}
            onChange={(e) => setNewCycle(normalizeBillingCycle(e.target.value))}
            className="field sm:col-span-2"
          >
            <option value="monthly">{t.payments.cycleShort.monthly}</option>
            <option value="quarterly">{t.payments.cycleShort.quarterly}</option>
            <option value="annual">{t.payments.cycleShort.annual}</option>
          </select>
          <div className="col-span-2 flex gap-2 sm:col-span-3">
            <input
              type="number"
              min={0}
              value={newFee}
              onChange={(e) => setNewFee(Number(e.target.value))}
              placeholder={t.settings.customFee}
              className="field tabular-nums sm:!w-20"
            />
            <button
              type="submit"
              className="btn btn-primary flex-1"
            >
              <Plus />
              <span>{t.settings.addUnit}</span>
            </button>
          </div>
        </form>

        {/* Editable Apartments Rows */}
        <div className="divide-y divide-line border-y border-line">
          {buildingApartments.map((apt) => (
            <div
              key={apt.id}
              className="grid grid-cols-2 items-center gap-2 py-3 sm:grid-cols-12 sm:gap-1 sm:py-1.5 [&_.field]:sm:border-transparent [&_.field]:sm:bg-transparent [&_.field:hover]:sm:border-line-strong [&_.field:focus]:sm:border-ink"
            >
              <div className="sm:col-span-2">
                <input
                  type="text"
                  defaultValue={apt.unitLabel}
                  onBlur={(e) => {
                    if (e.target.value !== apt.unitLabel) {
                      updateApartment(apt.id, { unitLabel: e.target.value });
                    }
                  }}
                  className="field"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  defaultValue={apt.residentName}
                  placeholder={t.settings.residentName}
                  onBlur={(e) => {
                    if (e.target.value !== apt.residentName) {
                      updateApartment(apt.id, { residentName: e.target.value });
                    }
                  }}
                  className="field"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  defaultValue={apt.phone}
                  placeholder={t.settings.phone}
                  onBlur={(e) => {
                    if (e.target.value !== apt.phone) {
                      updateApartment(apt.id, { phone: e.target.value });
                    }
                  }}
                  className="field"
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  aria-label={t.settings.billingCycle}
                  value={apt.billingCycle ?? "monthly"}
                  onChange={(e) =>
                    updateApartment(apt.id, {
                      billingCycle: normalizeBillingCycle(e.target.value),
                    })
                  }
                  className="field"
                >
                  <option value="monthly">{t.payments.cycleShort.monthly}</option>
                  <option value="quarterly">{t.payments.cycleShort.quarterly}</option>
                  <option value="annual">{t.payments.cycleShort.annual}</option>
                </select>
              </div>
              <UnitFeeField apt={apt} />
              <div className="sm:col-span-1 text-end">
                <button
                  type="button"
                  onClick={() =>
                    updateApartment(apt.id, { active: !apt.active })
                  }
                  className={`tag cursor-pointer ${
                    apt.active
                      ? "tag-good"
                      : ""
                  }`}
                >
                  {apt.active
                    ? t.settings.activeLabel
                    : t.settings.inactiveLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {(activeBuildingRole === "syndic" || activeBuildingRole === "assistant") && <JoinCodeCard />}

      {/* 3.5 Private Access & Invited Members (Syndic / Building Admins / Tenants) */}
      {(activeBuildingRole === "syndic" || activeBuildingRole === "assistant") && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">
              {t.settings.membersTitle}
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                {t.settings.membersDesc}
              </p>
            </div>
            <span className="tag">
              {t.header.roleBadge[activeBuildingRole]}
            </span>
          </div>

          <form
            onSubmit={handleInviteMember}
            className="grid grid-cols-1 gap-3 rounded-2xl bg-subtle p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <label htmlFor="sett-field-11" className="field-label">
                {t.settings.inviteEmailLabel} *
              </label>
              <input
                id="sett-field-11"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder={t.settings.inviteEmailPlaceholder}
                className="field"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="sett-field-12" className="field-label">
                {t.settings.inviteNameLabel}
              </label>
              <input
                id="sett-field-12"
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder={t.settings.inviteNamePlaceholder}
                className="field"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sett-field-13" className="field-label">
                {t.settings.inviteRoleLabel}
              </label>
              <select
                id="sett-field-13"
                aria-label={t.settings.inviteRoleLabel}
                value={activeBuildingRole === "syndic" ? inviteRole : "tenant"}
                disabled={activeBuildingRole !== "syndic"}
                onChange={(e) =>
                  setInviteRole(
                    e.target.value === "assistant" ? "assistant" : "tenant"
                  )
                }
                className="field"
              >
                {activeBuildingRole === "syndic" && (
                  <option value="assistant">{t.header.roleBadge.assistant}</option>
                )}
                <option value="tenant">{t.header.roleBadge.tenant}</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="sett-field-14" className="field-label">
                {t.settings.inviteUnitLabel}
              </label>
              <select
                id="sett-field-14"
                aria-label={t.settings.inviteUnitLabel}
                value={inviteAptId}
                onChange={(e) => {
                  const id = e.target.value;
                  setInviteAptId(id);
                  if (!inviteName.trim() && id) {
                    const matched = buildingApartments.find((a) => a.id === id);
                    if (matched?.residentName) {
                      setInviteName(matched.residentName);
                    }
                  }
                }}
                className="field"
              >
                <option value="">{t.settings.inviteNoUnitOption}</option>
                {buildingApartments.map((apt) => (
                  <option key={apt.id} value={apt.id}>
                    {apt.unitLabel}
                    {apt.residentName ? ` — ${apt.residentName}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-12 pt-1">
              <p className="text-xs text-muted">
                {(activeBuildingRole === "syndic" ? inviteRole : "tenant") ===
                "assistant"
                  ? t.settings.roleHelpAssistant
                  : t.settings.roleHelpTenant}
              </p>
              <button
                type="submit"
                disabled={inviteBusy}
                className="btn btn-sm btn-primary"
              >
                <UserPlus />
                <span>{t.settings.inviteSubmitBtn}</span>
              </button>
            </div>
          </form>

          {buildingMemberships.length === 0 ? (
            <p className="text-sm text-muted">
              {t.settings.noMembersYet}
            </p>
          ) : (
            <div className="divide-y divide-line border-y border-line">
              {buildingMemberships.map((m) => {
                const linkedApt = m.apartmentId
                  ? buildingApartments.find((a) => a.id === m.apartmentId)
                  : undefined;
                const inviteUrl = m.inviteToken
                  ? `${origin}/invite/${m.inviteToken}`
                  : "";
                const waInviteUrl = inviteUrl
                  ? buildWhatsAppUrl(
                      linkedApt?.phone,
                      buildMemberInviteMessage({
                        lang: whatsappLang,
                        buildingName: activeBuilding.name,
                        role: m.role,
                        inviteUrl,
                        recipientEmail: m.email,
                      })
                    )
                  : "";
                const canRevoke =
                  m.role !== "syndic" &&
                  (activeBuildingRole === "syndic" ||
                    (activeBuildingRole === "assistant" && m.role === "tenant"));

                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">
                          {m.displayName || m.email}
                        </span>
                        <span
                          className={`tag ${
                            m.role === "syndic"
                              ? "!bg-ink !text-on-ink"
                              : m.role === "assistant"
                              ? ""
                              : ""
                          }`}
                        >
                          {t.header.roleBadge[m.role]}
                        </span>
                        <span
                          className={`tag ${
                            m.status === "active"
                              ? "tag-good"
                              : "tag-warn"
                          }`}
                        >
                          {t.settings.memberStatus[m.status]}
                        </span>
                        {linkedApt && (
                          <span className="tag">
                            {linkedApt.unitLabel}
                          </span>
                        )}
                      </div>
                      <p
                        dir="ltr"
                        className="truncate text-start tabular-nums text-xs text-muted"
                      >
                        {m.email}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(activeBuildingRole === "syndic" ||
                        (activeBuildingRole === "assistant" && m.role === "tenant")) &&
                        m.role !== "syndic" && (
                          <select
                            aria-label={t.settings.inviteUnitLabel}
                            value={m.apartmentId ?? ""}
                            onChange={(e) =>
                              void updateMemberRole({
                                membershipId: m.id,
                                role:
                                  m.role === "assistant" ? "assistant" : "tenant",
                                apartmentId: e.target.value || null,
                              })
                            }
                            className="field !h-9 !w-auto max-w-36"
                          >
                            <option value="">{t.settings.inviteNoUnitOption}</option>
                            {buildingApartments.map((apt) => (
                              <option key={apt.id} value={apt.id}>
                                {apt.unitLabel}
                              </option>
                            ))}
                          </select>
                        )}

                      {activeBuildingRole === "syndic" && m.role !== "syndic" && (
                        <select
                          aria-label={t.settings.inviteRoleLabel}
                          value={m.role}
                          onChange={(e) =>
                            void updateMemberRole({
                              membershipId: m.id,
                              role:
                                e.target.value === "assistant"
                                  ? "assistant"
                                  : "tenant",
                            })
                          }
                          className="field !h-9 !w-auto"
                        >
                          <option value="assistant">
                            {t.header.roleBadge.assistant}
                          </option>
                          <option value="tenant">{t.header.roleBadge.tenant}</option>
                        </select>
                      )}

                      {inviteUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(inviteUrl);
                              showToast(t.settings.inviteLinkCopied);
                            }}
                            className="btn btn-sm btn-secondary"
                          >
                            <Copy />
                            <span>{t.settings.inviteCopyLink}</span>
                          </button>
                          <a
                            href={waInviteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-secondary"
                          >
                            <MessageCircle />
                            <span>{t.settings.inviteSendWa}</span>
                          </a>
                        </>
                      )}

                      {activeBuildingRole === "syndic" &&
                        m.role !== "syndic" &&
                        m.status === "active" && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(t.settings.transferSyndicConfirm)
                              ) {
                                void transferOwnership(activeBuilding.id, m.id);
                              }
                            }}
                            className="btn btn-sm btn-secondary"
                          >
                            <ArrowRightLeft />
                            <span>{t.settings.transferSyndicBtn}</span>
                          </button>
                        )}

                      {canRevoke && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(t.settings.inviteRevokeConfirm)) {
                              void revokeMember(m.id);
                            }
                          }}
                          className="btn btn-sm btn-danger"
                        >
                          {t.settings.inviteRevokeBtn}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeBuildingRole === "syndic" && (
            <p className="text-xs text-muted">
              {t.settings.transferSyndicActiveOnlyHint}
            </p>
          )}
        </section>
      )}

      {/* 3.6 Excel/CSV Exports & JSON Backup */}
      {(activeBuildingRole === "syndic" || activeBuildingRole === "assistant") && (
        <section className="space-y-4">
          <div>
            <h2 className="section-title">
              {t.settings.exportBackupTitle}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {t.settings.exportBackupDesc}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                exportPaymentsCsv(
                  activeBuilding,
                  buildingApartments,
                  buildingPayments,
                  locale
                )
              }
              className="btn btn-secondary"
            >
              <Download />
              <span>{t.settings.exportPaymentsCsv}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportArrearsCsv(
                  activeBuilding,
                  buildingApartments,
                  buildingPayments,
                  selectedMonthKey,
                  locale
                )
              }
              className="btn btn-secondary"
            >
              <Download />
              <span>{t.settings.exportArrearsCsv}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportExpensesCsv(activeBuilding, buildingExpenses, locale)
              }
              className="btn btn-secondary"
            >
              <Download />
              <span>{t.settings.exportExpensesCsv}</span>
            </button>
            <button
              type="button"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true);
                const missingPhotos = await exportBuildingBackupJson({
                  building: activeBuilding,
                  apartments: buildingApartments,
                  payments: buildingPayments,
                  expenses: buildingExpenses,
                  announcements: buildingAnnouncements,
                  tickets: buildingTickets,
                });
                setBackupBusy(false);
                if (missingPhotos > 0) showToast(t.settings.backupPhotosMissing);
              }}
              className="btn btn-primary"
            >
              <FileJson />
              <span>{backupBusy ? t.common.loading : t.settings.exportBackupJson}</span>
            </button>
          </div>
        </section>
      )}

      {/* 3.7 Activity / Audit Log */}
      {(activeBuildingRole === "syndic" || activeBuildingRole === "assistant") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="section-title">
              {t.settings.auditLogTitle}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {t.settings.auditLogDesc}
              </p>
            </div>
            {cloudConnected && (
              <button
                type="button"
                onClick={() => void refreshWorkspace()}
                className="btn btn-sm btn-secondary"
              >
                <RefreshCw />
                <span>{t.settings.refreshAuditLog}</span>
              </button>
            )}
          </div>

          {buildingAuditLogs.length === 0 ? (
            <p className="text-sm text-muted">
              {t.settings.auditLogEmpty}
            </p>
          ) : (
            <div className="max-h-72 divide-y divide-line overflow-y-auto border-y border-line">
              {buildingAuditLogs.map((log) => {
                const actionLabel =
                  t.settings.auditActions[
                    log.action as keyof typeof t.settings.auditActions
                  ] ?? log.action;
                return (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tag">
                          {actionLabel}
                        </span>
                        <span className="font-medium text-ink">
                          {log.summary}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {log.actorName || log.actorEmail} •{" "}
                        {t.header.roleBadge[log.actorRole]}
                      </p>
                    </div>
                    <span className="tabular-nums text-xs text-muted">
                      {formatDateTimeShort(log.createdAt, locale)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. Founder Demo Controls & Danger Zone */}
      {(isFounder || !cloudConnected) && (
        <div className="rounded-2xl bg-subtle p-4">
          <h3 className="stat-label">
            {t.settings.demoToolsTitle}
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {/* These act on this browser's sample data only; real buildings are managed in /admin. */}
            {!cloudConnected && (<>
            <button
              type="button"
              onClick={() => adminSetBuildingExpired(activeBuilding.id)}
              className="btn btn-sm btn-secondary"
            >
              {t.settings.simulateExpired}
            </button>

            <button
              type="button"
              onClick={() => adminRestoreBuildingTrial(activeBuilding.id)}
              className="btn btn-sm btn-secondary"
            >
              {t.settings.restoreTrial}
            </button>

            <button
              type="button"
              onClick={resetDemoData}
              className="btn btn-sm btn-secondary"
            >
              <RotateCcw className="h-4 w-4 text-muted" />
              <span>{t.settings.resetDemo}</span>
            </button>
            </>)}

            <Link
              href="/admin"
              className="btn btn-sm btn-primary"
            >
              <span>{t.settings.openAdminPanel}</span>
              <ArrowUpRight />
            </Link>
          </div>
        </div>
      )}

      {activeBuildingRole === "syndic" && <ComplexMembership onCleared={() => setComplexName("")} />}

      {activeBuildingRole === "syndic" && (
        <div className="rounded-2xl border border-bad/25 bg-bad-soft p-5">
          <h3 className="stat-label">
            {t.settings.dangerZoneTitle}
          </h3>
          <div className="mt-3">
            <button
              type="button"
              disabled={data.buildings.length <= 1}
              onClick={() => {
                if (data.buildings.length <= 1) return;
                if (window.confirm(t.settings.deleteBuildingConfirm)) {
                  deleteBuilding(activeBuilding.id);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-bad/25 bg-surface px-3 py-1.5 text-sm font-medium text-bad hover:bg-bad-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 />
              <span>{t.settings.deleteBuildingBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
