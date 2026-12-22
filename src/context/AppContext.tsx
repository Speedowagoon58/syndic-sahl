"use client";

import { usePathname } from "next/navigation";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { LIFETIME_EXPIRES_ISO, PLANS, TRIAL_DAYS } from "@/lib/config";
import {
  canAddPayment,
  feeHistoryAfterChange,
  generateReceiptNumber,
  getBuildingReferenceCode,
  getCurrentMonthKey,
  getLocalDateKey,
  getMonthBalance,
  getPlanAccess,
  readFee,
  roundMoney,
  slugifyBuildingName,
  type PlanAccessInfo,
} from "@/lib/calculations";
import { translations, type TranslationDict } from "@/lib/i18n";
import {
  createId,
  loadAppData,
  saveLocale,
  resetDemoAppData,
  saveAppData,
  savePreferences,
} from "@/lib/storage";
import type {
  AnnouncementCategory,
  Apartment,
  AppData,
  AppTab,
  AuditLogEntry,
  BillingCycle,
  Building,
  BuildingAnnouncement,
  BuildingMembership,
  JoinRequest,
  Expense,
  ExpenseCategory,
  Locale,
  MaintenanceTicket,
  MemberRole,
  Payment,
  PaymentMethod,
  PlanDuration,
  PlatformAccessGrant,
  SubscriptionChannel,
  SubscriptionRequest,
  ThemeMode,
  TicketCategory,
  TicketStatus,
  WhatsAppLang,
} from "@/lib/types";

const EMPTY_BUILDING_FALLBACK: Building = {
  id: "",
  name: "",
  city: "",
  defaultMonthlyFee: 200,
  openingBalance: 0,
  startMonth: "2026-01",
  rib: "",
  shareSlug: "",
  sharePin: "",
  showNamesPublicly: false,
  planStatus: "trial",
  trialEndsAt: "2026-12-31T00:00:00.000Z",
  planExpiresAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const emptySubscribe = () => () => {};

function syncWorkspaceAction(
  action: string,
  payload: Record<string, unknown> = {},
  onError?: (status?: number) => void
): void {
  if (typeof window === "undefined") return;
  fetch("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  })
    .then((res) => {
      if (!res.ok) onError?.(res.status);
    })
    .catch(() => {
      onError?.();
    });
}

function monthsFromNow(months: number): string {
  if (months === 1200) return LIFETIME_EXPIRES_ISO;
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date.toISOString();
}

/** Gives each receipt the next free number of its building, so every building has its own sequence. */
function numberReceipts(drafts: Payment[], saved: Payment[]): Payment[] {
  const known = saved.filter((p) => p.buildingId === drafts[0]?.buildingId);
  return drafts.map((draft) => {
    const numbered = { ...draft, receiptNumber: generateReceiptNumber(known, draft.monthKey) };
    known.push(numbered);
    return numbered;
  });
}

interface CreateBuildingInput {
  name: string;
  complexName?: string;
  city: string;
  defaultMonthlyFee: number;
  openingBalance: number;
  rib: string;
  units: {
    unitLabel: string;
    residentName: string;
    phone: string;
    monthlyFee: number;
    billingCycle?: BillingCycle;
  }[];
}

interface AppContextValue {
  hydrated: boolean;
  workspaceReady: boolean;
  workspaceFailed: boolean;
  authRequired: boolean;
  cloudConnected: boolean;
  isFounder: boolean;
  canCreateBuilding: boolean;
  /** The signed-in user's own join requests still waiting for a syndic. */
  joinRequests: JoinRequest[];
  ownedBuildingsCount: number;
  accessGrant: PlatformAccessGrant | null;
  data: AppData;
  t: TranslationDict;
  locale: Locale;
  theme: ThemeMode;
  whatsappLang: WhatsAppLang;
  activeTab: AppTab;
  selectedMonthKey: string;
  hasBuildings: boolean;
  activeBuilding: Building;
  activeBuildingRole: MemberRole;
  buildingApartments: Apartment[];
  buildingPayments: Payment[];
  buildingExpenses: Expense[];
  buildingMemberships: BuildingMembership[];
  buildingAnnouncements: BuildingAnnouncement[];
  buildingTickets: MaintenanceTicket[];
  buildingAuditLogs: AuditLogEntry[];
  openTicketsCount: number;
  planAccess: PlanAccessInfo;
  toast: string | null;
  setActiveTab: (tab: AppTab) => void;
  setSelectedMonthKey: (monthKey: string) => void;
  setLocale: (locale: Locale) => void;
  toggleTheme: () => void;
  setWhatsappLang: (lang: WhatsAppLang) => void;
  setActiveBuildingId: (buildingId: string) => void;
  showToast: (message: string) => void;
  refreshWorkspace: () => Promise<boolean>;
  requestPlatformAccess: (input: {
    fullName: string;
    buildingName: string;
    city: string;
    requestedBuildings?: number;
      unitsEstimate: number;
    phone: string;
  }) => Promise<{ ok: boolean; status?: string; error?: string }>;
  createBuilding: (input: CreateBuildingInput) => Building;
  deleteBuilding: (buildingId: string) => boolean;
  updateBuildingSettings: (
    buildingId: string,
    patch: Partial<
      Pick<
        Building,
        | "name"
        | "complexName"
        | "city"
        | "defaultMonthlyFee"
        | "openingBalance"
        | "startMonth"
        | "rib"
        | "sharePin"
        | "showNamesPublicly"
      >
    >
  ) => boolean;
  addApartment: (input: {
    unitLabel: string;
    residentName: string;
    phone: string;
    monthlyFee: number;
    billingCycle?: BillingCycle;
  }) => boolean;
  bulkAddApartments: (input: {
    prefix: string;
    startFrom: number;
    count: number;
    monthlyFee: number;
  }) => boolean;
  importApartmentsBatch: (
    units: {
      unitLabel: string;
      residentName: string;
      phone: string;
      monthlyFee: number;
      billingCycle?: BillingCycle;
    }[]
  ) => boolean;
  updateApartment: (
    apartmentId: string,
    patch: Partial<
      Pick<
        Apartment,
        "unitLabel" | "residentName" | "phone" | "monthlyFee" | "billingCycle" | "active"
      >
    >,
    /** The first month a new monthlyFee applies to. Earlier months keep the old one. */
    feeFrom?: string
  ) => boolean;
  /** Saves what was received, one receipt per month. False when nothing was saved. */
  recordPayments: (input: {
    apartmentId: string;
    parts: { monthKey: string; amount: number }[];
    method: PaymentMethod;
    note: string;
  }) => Promise<boolean>;
  cancelPayment: (paymentId: string) => boolean;
  addExpense: (input: {
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
    description: string;
    receiptPhotoUrl: string | null;
  }) => boolean;
  deleteExpense: (expenseId: string) => boolean;
  submitSubscriptionRequest: (input: {
    plan: PlanDuration;
    channel: SubscriptionChannel;
    proofPhotoUrl: string | null;
    note: string;
  }) => string;
  /** Founder actions resolve to true once the server has saved them. */
  adminApproveRequest: (requestId: string) => Promise<boolean>;
  adminRejectRequest: (requestId: string) => Promise<boolean>;
  /** Adds 6 or 12 months; 1200 means lifetime. */
  adminActivateBuilding: (buildingId: string, months: number) => Promise<boolean>;
  adminSetBuildingExpired: (buildingId: string) => Promise<boolean>;
  adminRestoreBuildingTrial: (buildingId: string) => Promise<boolean>;
  inviteMember: (input: {
    buildingId: string;
    email: string;
    role: "assistant" | "tenant";
    apartmentId?: string | null;
    displayName?: string;
  }) => Promise<BuildingMembership | null>;
  updateMemberRole: (input: {
    membershipId: string;
    role: "assistant" | "tenant";
    apartmentId?: string | null;
  }) => Promise<boolean>;
  revokeMember: (membershipId: string) => Promise<boolean>;
  approveMember: (membershipId: string, apartmentId?: string | null) => Promise<boolean>;
  rotateJoinCode: (buildingId: string) => Promise<string | null>;
  transferOwnership: (buildingId: string, targetMembershipId: string) => Promise<boolean>;
  createAnnouncement: (input: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    pinned: boolean;
  }) => Promise<boolean>;
  toggleAnnouncementPin: (announcementId: string) => void;
  deleteAnnouncement: (announcementId: string) => void;
  createTicket: (input: {
    title: string;
    description: string;
    category: TicketCategory;
    unitLabel?: string;
    photoUrl?: string | null;
  }) => Promise<boolean>;
  updateTicketStatus: (input: {
    ticketId: string;
    status: TicketStatus;
    adminNote: string;
  }) => Promise<boolean>;
  deleteTicket: (ticketId: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [data, setData] = useState<AppData>(() => loadAppData());
  const [cloudConnected, setCloudConnected] = useState(false);
  const [isFounder, setIsFounder] = useState(false);
  const [canCreateBuilding, setCanCreateBuilding] = useState(true);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [ownedBuildingsCount, setOwnedBuildingsCount] = useState(0);
  const [accessGrant, setAccessGrant] = useState<PlatformAccessGrant | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const pathname = usePathname();
  const [localMode, setLocalMode] = useState(false);
  const [workspaceFailed, setWorkspaceFailed] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("payments");
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() =>
    getCurrentMonthKey()
  );
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const applyRemoteWorkspace = useCallback((remote: Record<string, unknown>) => {
    if (remote.mode === "auth_required") {
      setAuthRequired(true);
      setCloudConnected(false);
      setIsFounder(false);
      setCanCreateBuilding(false);
      setOwnedBuildingsCount(0);
      setAccessGrant(null);
      setData((prev) => ({
        ...prev,
        activeBuildingId: "",
        buildings: [],
        apartments: [],
        payments: [],
        expenses: [],
        subscriptionRequests: [],
        memberships: [],
        announcements: [],
        tickets: [],
        auditLogs: [],
        myRoles: {},
      }));
      return;
    }
    if (remote.mode !== "neon" || !Array.isArray(remote.buildings)) {
      return;
    }
    setAuthRequired(false);
    setCloudConnected(true);
    setIsFounder(Boolean(remote.isFounder));
    setCanCreateBuilding(remote.canCreateBuilding !== false);
    setJoinRequests(Array.isArray(remote.joinRequests) ? (remote.joinRequests as JoinRequest[]) : []);
    setOwnedBuildingsCount(Number(remote.ownedBuildingsCount ?? 0));
    setAccessGrant((remote.accessGrant as PlatformAccessGrant | null) ?? null);
    setData((prev) => {
      const remoteBuildings = remote.buildings as Building[];
      const validActive = remoteBuildings.some(
        (b) => b.id === prev.activeBuildingId
      )
        ? prev.activeBuildingId
        : remoteBuildings[0]?.id ?? "";
      return {
        ...prev,
        activeBuildingId: validActive,
        buildings: remoteBuildings,
        apartments: (remote.apartments as Apartment[]) ?? [],
        payments: (remote.payments as Payment[]) ?? [],
        expenses: (remote.expenses as Expense[]) ?? [],
        subscriptionRequests:
          (remote.subscriptionRequests as SubscriptionRequest[]) ?? [],
        memberships: (remote.memberships as BuildingMembership[]) ?? [],
        announcements:
          (remote.announcements as BuildingAnnouncement[]) ?? [],
        tickets: (remote.tickets as MaintenanceTicket[]) ?? [],
        auditLogs: (remote.auditLogs as AuditLogEntry[]) ?? [],
        myRoles: (remote.myRoles as Record<string, MemberRole>) ?? {},
      };
    });
  }, []);

  const fetchWorkspace = useCallback(async (): Promise<Record<string, unknown> | null> => {
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (!res.ok) return null;
      const remote = (await res.json()) as Record<string, unknown> | null;
      if (remote) applyRemoteWorkspace(remote);
      return remote;
    } catch {
      return null;
    }
  }, [applyRemoteWorkspace]);

  const refreshWorkspace = useCallback(
    async () => Boolean(await fetchWorkspace()),
    [fetchWorkspace]
  );

  useEffect(() => {
    if (!hydrated) return;
    const skipWorkspaceFetch =
      pathname.startsWith("/r/") ||
      pathname.startsWith("/receipt/") ||
      pathname.startsWith("/landing") ||
      pathname.startsWith("/sign-in") ||
      pathname.startsWith("/sign-up") ||
      pathname.startsWith("/login") ||
      pathname.startsWith("/invite/") ||
      pathname.startsWith("/activate/");
    if (skipWorkspaceFetch) {
      queueMicrotask(() => setWorkspaceReady(true));
      return;
    }

    let active = true;
    fetch("/api/workspace", {cache:"no-store"})
      .then((res) => (res.ok ? res.json() : null))
      .then((remote) => {
        if (!active) return;
        const local = remote?.mode === "local";
        const valid = local || remote?.mode === "auth_required" || (remote?.mode === "neon" && Array.isArray(remote.buildings));
        setWorkspaceFailed(!valid);
        setLocalMode(local);
        if (local) setData(loadAppData(true));
        else if (valid) applyRemoteWorkspace(remote);
        setWorkspaceReady(true);
      })
      .catch(() => {
        if (active) { setWorkspaceFailed(true); setWorkspaceReady(true); }
      });

    return () => {
      active = false;
    };
  }, [applyRemoteWorkspace, hydrated, pathname]);

  useEffect(() => {
    if (!hydrated) return;
    if (localMode && !authRequired && workspaceReady) {
      saveAppData(data);
    } else if (cloudConnected && !workspaceFailed) {
      savePreferences(data);
    }
    document.documentElement.lang = data.locale;
    document.documentElement.dir = data.locale === "ar" ? "rtl" : "ltr";
    document.documentElement.classList.toggle("dark", data.theme === "dark");
  }, [authRequired, data, hydrated, workspaceReady, localMode, cloudConnected, workspaceFailed]);

  const hasBuildings = data.buildings.length > 0;

  const activeBuilding = useMemo(() => {
    return (
      data.buildings.find((b) => b.id === data.activeBuildingId) ??
      data.buildings[0] ??
      EMPTY_BUILDING_FALLBACK
    );
  }, [data.buildings, data.activeBuildingId]);

  const activeBuildingRole = useMemo<MemberRole>(() => {
    if (!hasBuildings || !activeBuilding.id) return "syndic";
    if (!cloudConnected) return "syndic";
    return data.myRoles?.[activeBuilding.id] ?? "syndic";
  }, [activeBuilding.id, cloudConnected, data.myRoles, hasBuildings]);

  const buildingApartments = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return data.apartments
      .filter((a) => a.buildingId === activeBuilding.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [data.apartments, activeBuilding.id, hasBuildings]);

  const buildingPayments = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return data.payments.filter((p) => p.buildingId === activeBuilding.id);
  }, [data.payments, activeBuilding.id, hasBuildings]);

  const buildingExpenses = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return data.expenses
      .filter((e) => e.buildingId === activeBuilding.id)
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [data.expenses, activeBuilding.id, hasBuildings]);

  const buildingMemberships = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return (data.memberships ?? []).filter(
      (m) => m.buildingId === activeBuilding.id && m.status !== "revoked" && m.status !== "pending"
    );
  }, [data.memberships, activeBuilding.id, hasBuildings]);

  const buildingAnnouncements = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return (data.announcements ?? [])
      .filter((a) => a.buildingId === activeBuilding.id)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [data.announcements, activeBuilding.id, hasBuildings]);

  const buildingTickets = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return (data.tickets ?? [])
      .filter((tkt) => tkt.buildingId === activeBuilding.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [data.tickets, activeBuilding.id, hasBuildings]);

  const buildingAuditLogs = useMemo(() => {
    if (!hasBuildings || !activeBuilding.id) return [];
    return (data.auditLogs ?? [])
      .filter((log) => log.buildingId === activeBuilding.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [data.auditLogs, activeBuilding.id, hasBuildings]);

  const openTicketsCount = useMemo(
    () => buildingTickets.filter((tkt) => tkt.status !== "resolved").length,
    [buildingTickets]
  );

  const effectiveIsFounder = cloudConnected ? isFounder : true;

  const activeUnitsCount = useMemo(
    () => buildingApartments.filter((a) => a.active).length,
    [buildingApartments]
  );

  const planAccess = useMemo(() => {
    if (!hasBuildings) {
      return { mode: "trial" as const, isReadOnly: false, daysRemaining: TRIAL_DAYS };
    }
    return getPlanAccess(activeBuilding, activeUnitsCount);
  }, [activeBuilding, activeUnitsCount, hasBuildings]);

  // The server only knows French and light mode. The first browser render must match it, or React
  // discards the page and rebuilds it for everyone who uses Arabic, English or dark mode.
  const locale = hydrated ? data.locale : "fr";
  const theme = hydrated ? data.theme : "light";
  const t = translations[locale];

  const handleSyncError = useCallback(
    (status?: number) => {
      if (status === 402) {
        showToast(t.common.readOnlyToast);
        setActiveTab("subscription");
        return;
      }
      if (cloudConnected) showToast(t.common.syncErrorToast);
    },
    [cloudConnected, showToast, t.common.readOnlyToast, t.common.syncErrorToast]
  );

  const shownData = useRef(data);
  useEffect(() => {
    shownData.current = data;
  }, [data]);

  /**
   * Sends a change that is already on screen. If the server refuses it, or can't be reached,
   * the screen goes back to what is really saved: a payment that was not cancelled, or an
   * expense that was not recorded, must never look as if it was.
   */
  const sync = useCallback(
    (action: string, payload: Record<string, unknown> = {}) => {
      const before = shownData.current;
      syncWorkspaceAction(action, payload, async (status) => {
        handleSyncError(status);
        if (!cloudConnected || (await refreshWorkspace())) return;
        setData((prev) => ({
          ...before,
          locale: prev.locale,
          theme: prev.theme,
          whatsappLang: prev.whatsappLang,
        }));
      });
    },
    [cloudConnected, handleSyncError, refreshWorkspace]
  );

  const appendAuditEntry = useCallback(
    (buildingId: string, action: string, summary: string, role?: MemberRole) => {
      const entry: AuditLogEntry = {
        id: createId("aud"),
        buildingId,
        actorUserId: null,
        actorName: t.header.roleBadge[role ?? activeBuildingRole],
        actorEmail: "",
        actorRole: role ?? activeBuildingRole,
        action,
        summary,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        auditLogs: [entry, ...(prev.auditLogs ?? [])].slice(0, 150),
      }));
    },
    [activeBuildingRole, t.header.roleBadge]
  );

  const guardWritable = useCallback((): boolean => {
    if (!hasBuildings) return false;
    if (activeBuildingRole === "tenant") return false;
    if (planAccess.isReadOnly) {
      showToast(t.common.readOnlyToast);
      setActiveTab("subscription");
      return false;
    }
    return true;
  }, [activeBuildingRole, hasBuildings, planAccess.isReadOnly, showToast, t.common.readOnlyToast]);

  const setLocale = useCallback((locale: Locale) => {
    saveLocale(locale);
    setData((prev) => ({ ...prev, locale }));
  }, []);

  const toggleTheme = useCallback(() => {
    setData((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }, []);

  const setWhatsappLang = useCallback((whatsappLang: WhatsAppLang) => {
    setData((prev) => ({ ...prev, whatsappLang }));
  }, []);

  const setActiveBuildingId = useCallback((buildingId: string) => {
    setData((prev) => ({ ...prev, activeBuildingId: buildingId }));
  }, []);

  const createBuilding = useCallback(
    (input: CreateBuildingInput): Building => {
      const now = new Date();
      const buildingId = createId("bld");
      const trialEndsAt = new Date(
        now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000
      ).toISOString();
      const existingSlugs = data.buildings.map((b) => b.shareSlug);
      const shareSlug = slugifyBuildingName(input.name, existingSlugs);

      const newBuilding: Building = {
        id: buildingId,
        name: input.name.trim() || "Nouvelle Résidence",
        ownedByMe: true,
        complexName: input.complexName?.trim(),
        city: input.city.trim() || "Casablanca",
        defaultMonthlyFee: readFee(input.defaultMonthlyFee, 200),
        openingBalance: Number(input.openingBalance) || 0,
        startMonth: getCurrentMonthKey(now),
        rib: input.rib.trim(),
        shareSlug,
        sharePin: "",
        showNamesPublicly: false,
        planStatus: "trial",
        trialEndsAt,
        planExpiresAt: null,
        createdAt: now.toISOString(),
      };

      const newApartments: Apartment[] = input.units.map((u, idx) => ({
        id: createId("apt"),
        buildingId,
        unitLabel: u.unitLabel.trim() || `Apt ${idx + 1}`,
        residentName: u.residentName.trim(),
        phone: u.phone.trim(),
        monthlyFee: readFee(u.monthlyFee, newBuilding.defaultMonthlyFee),
        billingCycle: u.billingCycle ?? "monthly",
        active: true,
        sortOrder: idx + 1,
      }));

      setData((prev) => ({
        ...prev,
        activeBuildingId: buildingId,
        buildings: [...prev.buildings, newBuilding],
        apartments: [...prev.apartments, ...newApartments],
        myRoles: {
          ...(prev.myRoles ?? {}),
          [buildingId]: "syndic",
        },
      }));
      appendAuditEntry(
        buildingId,
        "create_building",
        `${newBuilding.name} (${newApartments.length} lots)`,
        "syndic"
      );

      if (cloudConnected && typeof window !== "undefined") {
        fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create_building",
            payload: { building: newBuilding, apartments: newApartments },
          }),
        })
          .then(async (res) => {
            if (res.status === 403) {
              await refreshWorkspace();
              showToast(t.common.accessGateTitle);
              return;
            }
            if (!res.ok) {
              handleSyncError(res.status);
              return;
            }
            const json = (await res.json()) as {
              shareSlug?: string;
              planStatus?: Building["planStatus"];
              trialEndsAt?: string;
            };
            setOwnedBuildingsCount((n) => n + 1);
            if (json.shareSlug || json.trialEndsAt) {
              setData((prev) => ({
                ...prev,
                buildings: prev.buildings.map((b) =>
                  b.id === buildingId
                    ? {
                        ...b,
                        shareSlug: json.shareSlug ?? b.shareSlug,
                        planStatus: json.planStatus ?? b.planStatus,
                        trialEndsAt: json.trialEndsAt ?? b.trialEndsAt,
                      }
                    : b
                ),
              }));
            }
          })
          .catch(() => {
            handleSyncError();
          });
      }
      showToast(t.common.saved);
      return newBuilding;
    },
    [appendAuditEntry, cloudConnected, data.buildings, handleSyncError, refreshWorkspace, showToast, t.common.accessGateTitle, t.common.saved]
  );

  const requestPlatformAccess = useCallback(
    async (input: {
      fullName: string;
      buildingName: string;
      city: string;
      requestedBuildings?: number;
      unitsEstimate: number;
      phone: string;
    }): Promise<{ ok: boolean; status?: string; error?: string }> => {
      try {
        const res = await fetch("/api/access-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          status?: string;
          error?: string;
          grant?: PlatformAccessGrant | null;
        };
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error ?? "request_failed" };
        }
        if (json.grant) {
          setAccessGrant(json.grant);
        }
        if (json.status === "approved") {
          await refreshWorkspace();
        }
        return { ok: true, status: json.status };
      } catch {
        return { ok: false, error: "network_error" };
      }
    },
    [refreshWorkspace]
  );

  const deleteBuilding = useCallback(
    (buildingId: string): boolean => {
      if (data.buildings.length <= 1) return false;
      if (cloudConnected && data.myRoles?.[buildingId] !== "syndic") {
        return false;
      }
      const remaining = data.buildings.filter((b) => b.id !== buildingId);
      setData((prev) => {
        const nextRoles = { ...(prev.myRoles ?? {}) };
        delete nextRoles[buildingId];
        return {
          ...prev,
          activeBuildingId:
            prev.activeBuildingId === buildingId
              ? remaining[0]?.id ?? ""
              : prev.activeBuildingId,
          buildings: prev.buildings.filter((b) => b.id !== buildingId),
          apartments: prev.apartments.filter((a) => a.buildingId !== buildingId),
          payments: prev.payments.filter((p) => p.buildingId !== buildingId),
          expenses: prev.expenses.filter((e) => e.buildingId !== buildingId),
          subscriptionRequests: prev.subscriptionRequests.filter(
            (r) => r.buildingId !== buildingId
          ),
          memberships: (prev.memberships ?? []).filter(
            (m) => m.buildingId !== buildingId
          ),
          announcements: (prev.announcements ?? []).filter(
            (a) => a.buildingId !== buildingId
          ),
          tickets: (prev.tickets ?? []).filter(
            (tkt) => tkt.buildingId !== buildingId
          ),
          auditLogs: (prev.auditLogs ?? []).filter(
            (aud) => aud.buildingId !== buildingId
          ),
          myRoles: nextRoles,
        };
      });
      sync("delete_building", { buildingId });
      showToast(t.common.saved);
      return true;
    },
    [cloudConnected, data.buildings, data.myRoles, sync, showToast, t.common.saved]
  );

  const updateBuildingSettings = useCallback(
    (
      buildingId: string,
      patch: Partial<
        Pick<
          Building,
          | "name"
          | "complexName"
          | "city"
          | "defaultMonthlyFee"
          | "openingBalance"
          | "startMonth"
          | "rib"
          | "sharePin"
          | "showNamesPublicly"
        >
      >
    ): boolean => {
      if (!guardWritable()) return false;
      const target = data.buildings.find((b) => b.id === buildingId);
      setData((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === buildingId ? { ...b, ...patch } : b
        ),
      }));
      if (target) {
        sync("update_building", { building: { ...target, ...patch } });
        appendAuditEntry(buildingId, "update_building", patch.name ?? target.name);
      }
      showToast(t.settings.savedToast);
      return true;
    },
    [appendAuditEntry, data.buildings, guardWritable, sync, showToast, t.settings.savedToast]
  );

  const addApartment = useCallback(
    (input: {
      unitLabel: string;
      residentName: string;
      phone: string;
      monthlyFee: number;
      billingCycle?: BillingCycle;
    }): boolean => {
      if (!guardWritable()) return false;
      const maxOrder = buildingApartments.reduce(
        (max, a) => Math.max(max, a.sortOrder),
        0
      );
      const apt: Apartment = {
        id: createId("apt"),
        buildingId: activeBuilding.id,
        unitLabel: input.unitLabel.trim() || `Apt ${maxOrder + 1}`,
        residentName: input.residentName.trim(),
        phone: input.phone.trim(),
        monthlyFee: readFee(input.monthlyFee, activeBuilding.defaultMonthlyFee),
        billingCycle: input.billingCycle ?? "monthly",
        active: true,
        sortOrder: maxOrder + 1,
      };
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, apt],
      }));
      sync("add_apartments", { apartments: [apt] });
      appendAuditEntry(activeBuilding.id, "add_apartments", apt.unitLabel);
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, appendAuditEntry, buildingApartments, guardWritable, sync, showToast, t.common.saved]
  );

  const bulkAddApartments = useCallback(
    (input: {
      prefix: string;
      startFrom: number;
      count: number;
      monthlyFee: number;
    }): boolean => {
      if (!guardWritable()) return false;
      const safeCount = Math.min(100, Math.max(1, input.count));
      const maxOrder = buildingApartments.reduce(
        (max, a) => Math.max(max, a.sortOrder),
        0
      );
      const created: Apartment[] = [];
      for (let i = 0; i < safeCount; i += 1) {
        const num = input.startFrom + i;
        created.push({
          id: createId("apt"),
          buildingId: activeBuilding.id,
          unitLabel: `${input.prefix.trim() || "Apt"} ${num}`,
          residentName: "",
          phone: "",
          monthlyFee: readFee(input.monthlyFee, activeBuilding.defaultMonthlyFee),
          billingCycle: "monthly",
          active: true,
          sortOrder: maxOrder + i + 1,
        });
      }
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, ...created],
      }));
      sync("add_apartments", { apartments: created });
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, buildingApartments, guardWritable, sync, showToast, t.common.saved]
  );

  const importApartmentsBatch = useCallback(
    (
      units: {
        unitLabel: string;
        residentName: string;
        phone: string;
        monthlyFee: number;
        billingCycle?: BillingCycle;
      }[]
    ): boolean => {
      if (!guardWritable()) return false;
      if (units.length === 0) return false;
      const maxOrder = buildingApartments.reduce(
        (max, a) => Math.max(max, a.sortOrder),
        0
      );
      const created: Apartment[] = units.slice(0, 200).map((u, idx) => ({
        id: createId("apt"),
        buildingId: activeBuilding.id,
        unitLabel: u.unitLabel.trim() || `Apt ${maxOrder + idx + 1}`,
        residentName: u.residentName.trim(),
        phone: u.phone.trim(),
        monthlyFee: readFee(u.monthlyFee, activeBuilding.defaultMonthlyFee),
        billingCycle: u.billingCycle ?? "monthly",
        active: true,
        sortOrder: maxOrder + idx + 1,
      }));
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, ...created],
      }));
      sync("add_apartments", { apartments: created });
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, buildingApartments, guardWritable, sync, showToast, t.common.saved]
  );

  const updateApartment = useCallback(
    (
      apartmentId: string,
      patch: Partial<
        Pick<
          Apartment,
          "unitLabel" | "residentName" | "phone" | "monthlyFee" | "billingCycle" | "active"
        >
      >,
      feeFrom?: string
    ): boolean => {
      if (!guardWritable()) return false;
      const targetApt = data.apartments.find((a) => a.id === apartmentId);
      if (!targetApt) return false;
      const change: Partial<Apartment> = { ...patch };
      let newFeeFrom: string | null = null;
      if (patch.monthlyFee !== undefined && patch.monthlyFee !== targetApt.monthlyFee) {
        newFeeFrom = feeFrom ?? getCurrentMonthKey();
        change.feeHistory = feeHistoryAfterChange(
          targetApt, patch.monthlyFee, newFeeFrom, activeBuilding.startMonth);
      }
      setData((prev) => ({
        ...prev,
        apartments: prev.apartments.map((a) => (a.id === apartmentId ? { ...a, ...change } : a)),
      }));
      sync("update_apartment", { apartment: { ...targetApt, ...change }, feeFrom: newFeeFrom });
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.startMonth, data.apartments, guardWritable, sync, showToast, t.common.saved]
  );

  const savingReceipts = useRef(false);
  // A save can reach the server and lose its answer. Sent again with the same ids, it is recorded only once.
  const unconfirmedReceipts = useRef<{ request: string; receipts: Payment[] } | null>(null);
  /** Saves receipts and returns them as saved, or null. Someone else may have used a number first. */
  const saveReceipts = useCallback(async (drafts: Payment[]): Promise<Payment[] | null> => {
    if (savingReceipts.current) return null;
    const conflict = {
      fr: "Ce mois est déjà réglé, ou le montant dépasse le reste à payer. Aucun paiement ajouté.",
      ar: "هذا الشهر مؤدى من قبل، أو المبلغ يتجاوز الباقي للأداء. لم تُضف أي دفعة.",
      en: "This month is already paid, or the amount is more than what is left. No payment added.",
    }[data.locale];
    const refused = (list: Payment[]) => drafts.some((d) => {
      const apt = data.apartments.find((a) => a.id === d.apartmentId);
      return !apt || !canAddPayment(getMonthBalance(apt, list, d.monthKey), d.amount);
    });
    if (refused(data.payments)) {
      showToast(conflict);
      return null;
    }
    const request = JSON.stringify(drafts.map((d) => [d.apartmentId, d.monthKey, d.amount, d.method, d.note]));
    const pending = unconfirmedReceipts.current;
    // Once one of its ids or numbers shows up in the workspace, that save is settled: start afresh.
    const settled = data.payments.some((p) => pending?.receipts.some(
      (r) => r.id === p.id || (r.buildingId === p.buildingId && r.receiptNumber === p.receiptNumber)
    ));
    savingReceipts.current = true;
    try {
      let created = pending?.request === request && !settled ? pending.receipts : numberReceipts(drafts, data.payments);
      if (cloudConnected) {
        for (let attempt = 0; ; attempt += 1) {
          unconfirmedReceipts.current = { request, receipts: created };
          const response = await fetch("/api/workspace", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(created.length > 1
              ? {action: "record_payments_batch", payload: {payments: created}}
              : {action: "record_payment", payload: {payment: created[0]}}),
          });
          const result = await response.json().catch(() => ({}));
          if (response.ok) {
            if (result.mode !== "neon" || !result.ok) throw Error("Payment not confirmed");
            unconfirmedReceipts.current = null;
            break;
          }
          const latest = await fetchWorkspace();
          if (result.error === "receipt_number_taken" && attempt < 2 && Array.isArray(latest?.payments)) {
            const list = latest.payments as Payment[];
            if (!refused(list)) {
              created = numberReceipts(drafts, list);
              continue;
            }
          }
          if (response.status === 409) showToast(conflict);
          else handleSyncError(response.status);
          return null;
        }
      }
      setData(prev => ({
        ...prev,
        payments: [...prev.payments, ...created.filter(c => !prev.payments.some(p => p.id === c.id))],
      }));
      return created;
    } catch {
      handleSyncError();
      await refreshWorkspace();
      return null;
    } finally {
      savingReceipts.current = false;
    }
  }, [cloudConnected, data.apartments, data.locale, data.payments, fetchWorkspace, handleSyncError, refreshWorkspace, showToast]);

  const recordPayments = useCallback(
    async (input: {
      apartmentId: string;
      parts: { monthKey: string; amount: number }[];
      method: PaymentMethod;
      note: string;
    }): Promise<boolean> => {
      if (!guardWritable() || input.parts.length === 0) return false;
      const paidAt = new Date().toISOString();
      const created = await saveReceipts(
        input.parts.map((part) => ({
          id: createId("pay"),
          buildingId: activeBuilding.id,
          apartmentId: input.apartmentId,
          monthKey: part.monthKey,
          amount: part.amount,
          method: input.method,
          receiptNumber: "",
          note: input.note.trim(),
          paidAt,
        }))
      );
      if (!created) return false;
      if (created.length === 1) {
        const [only] = created;
        appendAuditEntry(
          activeBuilding.id,
          "record_payment",
          `${only.receiptNumber} • ${only.monthKey} (${only.amount} MAD)`
        );
      } else {
        const total = roundMoney(created.reduce((sum, p) => sum + p.amount, 0));
        appendAuditEntry(activeBuilding.id, "record_payments_batch", `${created.length} mois (${total} MAD)`);
      }
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.id, appendAuditEntry, guardWritable, saveReceipts, showToast, t.common.saved]
  );

  const cancelPayment = useCallback(
    (paymentId: string): boolean => {
      if (!guardWritable()) return false;
      const target = data.payments.find((p) => p.id === paymentId);
      setData((prev) => ({
        ...prev,
        payments: prev.payments.filter((p) => p.id !== paymentId),
      }));
      sync("cancel_payment", { paymentId });
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "cancel_payment",
          `${target.receiptNumber} (${target.monthKey})`
        );
      }
      return true;
    },
    [appendAuditEntry, data.payments, guardWritable, sync]
  );

  const addExpense = useCallback(
    (input: {
      category: ExpenseCategory;
      amount: number;
      expenseDate: string;
      description: string;
      receiptPhotoUrl: string | null;
    }): boolean => {
      if (!guardWritable()) return false;
      const exp: Expense = {
        id: createId("exp"),
        buildingId: activeBuilding.id,
        category: input.category,
        amount: Math.max(1, Number(input.amount) || 0),
        expenseDate: input.expenseDate || getLocalDateKey(),
        description: input.description.trim() || t.expenses.categories[input.category],
        receiptPhotoUrl: input.receiptPhotoUrl,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        expenses: [exp, ...prev.expenses],
      }));
      sync("add_expense", { expense: exp });
      appendAuditEntry(
        activeBuilding.id,
        "add_expense",
        `${exp.description} (${exp.amount} MAD)`
      );
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.id, appendAuditEntry, guardWritable, sync, showToast, t.common.saved, t.expenses.categories]
  );

  const deleteExpense = useCallback(
    (expenseId: string): boolean => {
      if (!guardWritable()) return false;
      const target = data.expenses.find((e) => e.id === expenseId);
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }));
      sync("delete_expense", { expenseId });
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "delete_expense",
          `${target.description} (${target.amount} MAD)`
        );
      }
      return true;
    },
    [appendAuditEntry, data.expenses, guardWritable, sync]
  );

  const submitSubscriptionRequest = useCallback(
    (input: {
      plan: PlanDuration;
      channel: SubscriptionChannel;
      proofPhotoUrl: string | null;
      note: string;
    }): string => {
      const refCode = getBuildingReferenceCode(activeBuilding.id);
      const req: SubscriptionRequest = {
        id: createId("subreq"),
        buildingId: activeBuilding.id,
        buildingName: activeBuilding.name,
        referenceCode: refCode,
        plan: input.plan,
        amountMAD: PLANS[input.plan].priceMAD,
        channel: input.channel,
        proofPhotoUrl: input.proofPhotoUrl,
        note: input.note.trim(),
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        subscriptionRequests: [req, ...prev.subscriptionRequests],
      }));
      sync("submit_subscription_request", { request: req });
      showToast(t.subscription.submittedMsg);
      return refCode;
    },
    [activeBuilding.id, activeBuilding.name, sync, showToast, t.subscription.submittedMsg]
  );

  /** Sends a founder change, then shows it with the end date the server decided on. */
  const changePlan = useCallback(
    async (
      action: "admin_update_building_plan" | "update_subscription_request",
      payload: Record<string, unknown>,
      change: { buildingId?: string; building?: Partial<Building> }
    ): Promise<boolean> => {
      let planExpiresAt = change.building?.planExpiresAt ?? null;
      if (cloudConnected) {
        try {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, payload }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) throw new Error("plan_not_saved");
          if (json.planExpiresAt) planExpiresAt = String(json.planExpiresAt);
        } catch {
          showToast(t.common.syncErrorToast);
          return false;
        }
      }
      setData((prev) => ({
        ...prev,
        subscriptionRequests: prev.subscriptionRequests.map((r) =>
          r.id === payload.requestId
            ? { ...r, status: payload.status as SubscriptionRequest["status"] }
            : r
        ),
        buildings: prev.buildings.map((b) =>
          change.building && b.id === change.buildingId
            ? { ...b, ...change.building, planExpiresAt }
            : b
        ),
      }));
      showToast(t.common.saved);
      return true;
    },
    [cloudConnected, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const adminActivateBuilding = useCallback(
    (buildingId: string, months: number) => {
      const planExpiresAt = monthsFromNow(months);
      return changePlan(
        "admin_update_building_plan",
        {
          buildingId,
          planStatus: "active",
          trialEndsAt:
            data.buildings.find((b) => b.id === buildingId)?.trialEndsAt ?? new Date().toISOString(),
          ...(months === 1200 ? { planExpiresAt } : { months }),
        },
        { buildingId, building: { planStatus: "active", planExpiresAt } }
      );
    },
    [changePlan, data.buildings]
  );

  const adminApproveRequest = useCallback(
    (requestId: string) => {
      const target = data.subscriptionRequests.find((r) => r.id === requestId);
      return changePlan(
        "update_subscription_request",
        { requestId, status: "approved" },
        target
          ? {
              buildingId: target.buildingId,
              building: {
                planStatus: "active",
                planExpiresAt: monthsFromNow(PLANS[target.plan].months),
              },
            }
          : {}
      );
    },
    [changePlan, data.subscriptionRequests]
  );

  const adminRejectRequest = useCallback(
    (requestId: string) =>
      changePlan("update_subscription_request", { requestId, status: "rejected" }, {}),
    [changePlan]
  );

  const adminSetBuildingExpired = useCallback(
    (buildingId: string) => {
      const pastIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const building = {
        planStatus: "expired" as const,
        trialEndsAt: pastIso,
        planExpiresAt: pastIso,
      };
      return changePlan(
        "admin_update_building_plan",
        { buildingId, ...building },
        { buildingId, building }
      );
    },
    [changePlan]
  );

  const adminRestoreBuildingTrial = useCallback(
    (buildingId: string) => {
      const building = {
        planStatus: "trial" as const,
        trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        planExpiresAt: null,
      };
      return changePlan(
        "admin_update_building_plan",
        { buildingId, ...building },
        { buildingId, building }
      );
    },
    [changePlan]
  );

  const inviteMember = useCallback(
    async (input: {
      buildingId: string;
      email: string;
      role: "assistant" | "tenant";
      apartmentId?: string | null;
      displayName?: string;
    }): Promise<BuildingMembership | null> => {
      if (!guardWritable()) return null;
      const email = input.email.trim().toLowerCase();
      if (!email) return null;

      try {
        if (cloudConnected) {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "invite_member",
              payload: {
                buildingId: input.buildingId,
                email,
                role: input.role,
                apartmentId: input.apartmentId ?? null,
                displayName: input.displayName ?? "",
              },
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.membership) {
            showToast(json?.message || t.common.syncErrorToast);
            return null;
          }
          const created = json.membership as BuildingMembership;
          setData((prev) => ({
            ...prev,
            memberships: [
              ...(prev.memberships ?? []).filter((m) => m.id !== created.id),
              created,
            ],
          }));
          appendAuditEntry(input.buildingId, "invite_member", `${email} (${input.role})`);
          showToast(t.settings.inviteCreatedToast);
          return created;
        }
      } catch {
        showToast(t.common.syncErrorToast);
        return null;
      }

      // Offline / local fallback
      const localMember: BuildingMembership = {
        id: createId("mem"),
        buildingId: input.buildingId,
        email,
        clerkUserId: null,
        role: input.role,
        apartmentId: input.apartmentId ?? null,
        displayName: input.displayName?.trim() ?? "",
        inviteToken: createId("tok"),
        status: "invited",
        invitedBy: null,
        createdAt: new Date().toISOString(),
        acceptedAt: null,
      };
      setData((prev) => ({
        ...prev,
        memberships: [
          ...(prev.memberships ?? []).filter(
            (m) => !(m.buildingId === input.buildingId && m.email === email)
          ),
          localMember,
        ],
      }));
      appendAuditEntry(input.buildingId, "invite_member", `${email} (${input.role})`);
      showToast(t.settings.inviteCreatedToast);
      return localMember;
    },
    [appendAuditEntry, cloudConnected, guardWritable, showToast, t.common.syncErrorToast, t.settings.inviteCreatedToast]
  );

  const updateMemberRole = useCallback(
    async (input: {
      membershipId: string;
      role: "assistant" | "tenant";
      apartmentId?: string | null;
    }): Promise<boolean> => {
      if (!guardWritable()) return false;
      const target = (data.memberships ?? []).find(
        (m) => m.id === input.membershipId
      );
      try {
        if (cloudConnected) {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "update_member_role",
              payload: input,
            }),
          });
          if (!res.ok) {
            showToast(t.common.syncErrorToast);
            return false;
          }
        }
      } catch {
        showToast(t.common.syncErrorToast);
        return false;
      }

      setData((prev) => ({
        ...prev,
        memberships: (prev.memberships ?? []).map((m) =>
          m.id === input.membershipId
            ? {
                ...m,
                role: input.role,
                apartmentId:
                  input.apartmentId !== undefined
                    ? input.apartmentId
                    : m.apartmentId,
              }
            : m
        ),
      }));
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "update_member_role",
          `${target.email} -> ${input.role}`
        );
      }
      showToast(t.common.saved);
      return true;
    },
    [appendAuditEntry, cloudConnected, data.memberships, guardWritable, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const revokeMember = useCallback(
    async (membershipId: string): Promise<boolean> => {
      if (!guardWritable()) return false;
      const target = (data.memberships ?? []).find((m) => m.id === membershipId);
      try {
        if (cloudConnected) {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "revoke_member",
              payload: { membershipId },
            }),
          });
          if (!res.ok) {
            showToast(t.common.syncErrorToast);
            return false;
          }
        }
      } catch {
        showToast(t.common.syncErrorToast);
        return false;
      }

      setData((prev) => ({
        ...prev,
        memberships: (prev.memberships ?? []).filter(
          (m) => m.id !== membershipId
        ),
      }));
      if (target) {
        appendAuditEntry(target.buildingId, "revoke_member", target.email);
      }
      showToast(t.common.saved);
      return true;
    },
    [appendAuditEntry, cloudConnected, data.memberships, guardWritable, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const approveMember = useCallback(
    async (membershipId: string, apartmentId?: string | null): Promise<boolean> => {
      if (!guardWritable()) return false;
      try {
        const res = await fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve_member", payload: { membershipId, apartmentId: apartmentId ?? null } }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.membership) {
          showToast(t.common.syncErrorToast);
          return false;
        }
        const updated = json.membership as BuildingMembership;
        setData((prev) => ({
          ...prev,
          memberships: (prev.memberships ?? []).map((m) => (m.id === membershipId ? updated : m)),
        }));
        appendAuditEntry(updated.buildingId, "approve_member", updated.email);
        showToast(t.common.saved);
        return true;
      } catch {
        showToast(t.common.syncErrorToast);
        return false;
      }
    },
    [appendAuditEntry, guardWritable, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const rotateJoinCode = useCallback(
    async (buildingId: string): Promise<string | null> => {
      try {
        const res = await fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "rotate_join_code", payload: { buildingId } }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.joinCode) {
          showToast(t.common.syncErrorToast);
          return null;
        }
        const joinCode = String(json.joinCode);
        setData((prev) => ({
          ...prev,
          buildings: prev.buildings.map((b) => (b.id === buildingId ? { ...b, joinCode } : b)),
        }));
        return joinCode;
      } catch {
        showToast(t.common.syncErrorToast);
        return null;
      }
    },
    [showToast, t.common.syncErrorToast]
  );

  const transferOwnership = useCallback(
    async (buildingId: string, targetMembershipId: string): Promise<boolean> => {
      if (!guardWritable()) return false;
      try {
        if (cloudConnected) {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "transfer_ownership",
              payload: { buildingId, targetMembershipId },
            }),
          });
          const json = await res.json();
          if (!res.ok) {
            showToast(json?.message || t.common.syncErrorToast);
            return false;
          }
          await refreshWorkspace();
          showToast(t.settings.transferSyndicSuccess);
          return true;
        }
      } catch {
        showToast(t.common.syncErrorToast);
        return false;
      }

      setData((prev) => ({
        ...prev,
        memberships: (prev.memberships ?? []).map((m) =>
          m.buildingId !== buildingId
            ? m
            : m.id === targetMembershipId
            ? { ...m, role: "syndic" }
            : m.role === "syndic"
            ? { ...m, role: "assistant" }
            : m
        ),
        myRoles: {
          ...(prev.myRoles ?? {}),
          [buildingId]: "assistant",
        },
      }));
      showToast(t.settings.transferSyndicSuccess);
      return true;
    },
    [cloudConnected, guardWritable, refreshWorkspace, showToast, t.common.syncErrorToast, t.settings.transferSyndicSuccess]
  );

  const createAnnouncement = useCallback(
    async (input: {
      title: string;
      body: string;
      category: AnnouncementCategory;
      pinned: boolean;
    }): Promise<boolean> => {
      if (!guardWritable()) return false;
      const nowIso = new Date().toISOString();
      const ann: BuildingAnnouncement = {
        id: createId("ann"),
        buildingId: activeBuilding.id,
        title: input.title.trim(),
        body: input.body.trim(),
        category: input.category,
        pinned: input.pinned,
        authorName: "Syndic",
        createdAt: nowIso,
      };
      if (!ann.title || !ann.body) return false;

      if (cloudConnected) {
        try {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "create_announcement", payload: ann }),
          });
          const json = await res.json();
          if (!res.ok) {
            showToast(json?.message || t.common.syncErrorToast);
            return false;
          }
          const created = (json.announcement as BuildingAnnouncement) || ann;
          setData((prev) => ({
            ...prev,
            announcements: [created, ...(prev.announcements ?? [])],
          }));
          appendAuditEntry(
            activeBuilding.id,
            "create_announcement",
            `${created.title} (${created.category})`
          );
          showToast(t.common.saved);
          return true;
        } catch {
          showToast(t.common.syncErrorToast);
          return false;
        }
      }

      setData((prev) => ({
        ...prev,
        announcements: [ann, ...(prev.announcements ?? [])],
      }));
      appendAuditEntry(
        activeBuilding.id,
        "create_announcement",
        `${ann.title} (${ann.category})`
      );
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.id, appendAuditEntry, cloudConnected, guardWritable, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const toggleAnnouncementPin = useCallback(
    (announcementId: string) => {
      if (!guardWritable()) return;
      setData((prev) => ({
        ...prev,
        announcements: (prev.announcements ?? []).map((a) =>
          a.id === announcementId ? { ...a, pinned: !a.pinned } : a
        ),
      }));
      sync("toggle_announcement_pin", { announcementId });
      showToast(t.common.saved);
    },
    [guardWritable, sync, showToast, t.common.saved]
  );

  const deleteAnnouncement = useCallback(
    (announcementId: string) => {
      if (!guardWritable()) return;
      const target = (data.announcements ?? []).find((a) => a.id === announcementId);
      setData((prev) => ({
        ...prev,
        announcements: (prev.announcements ?? []).filter(
          (a) => a.id !== announcementId
        ),
      }));
      sync("delete_announcement", { announcementId });
      if (target) {
        appendAuditEntry(target.buildingId, "delete_announcement", target.title);
      }
      showToast(t.common.saved);
    },
    [appendAuditEntry, data.announcements, guardWritable, sync, showToast, t.common.saved]
  );

  const createTicket = useCallback(
    async (input: {
      title: string;
      description: string;
      category: TicketCategory;
      unitLabel?: string;
      photoUrl?: string | null;
    }): Promise<boolean> => {
      if (!hasBuildings || !activeBuilding.id) return false;
      const nowIso = new Date().toISOString();
      const ticket: MaintenanceTicket = {
        id: createId("tkt"),
        buildingId: activeBuilding.id,
        apartmentId: null,
        unitLabel: input.unitLabel?.trim() ?? "",
        reporterName: "Syndic",
        reporterEmail: "",
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        status: "open",
        photoUrl: input.photoUrl ?? null,
        adminNote: "",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (!ticket.title) return false;

      if (cloudConnected) {
        try {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "create_ticket", payload: ticket }),
          });
          const json = await res.json();
          if (!res.ok) {
            showToast(json?.message || t.common.syncErrorToast);
            return false;
          }
          const created = (json.ticket as MaintenanceTicket) || ticket;
          setData((prev) => ({
            ...prev,
            tickets: [created, ...(prev.tickets ?? [])],
          }));
          appendAuditEntry(activeBuilding.id, "create_ticket", created.title);
          showToast(t.common.saved);
          return true;
        } catch {
          showToast(t.common.syncErrorToast);
          return false;
        }
      }

      setData((prev) => ({
        ...prev,
        tickets: [ticket, ...(prev.tickets ?? [])],
      }));
      appendAuditEntry(activeBuilding.id, "create_ticket", ticket.title);
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.id, appendAuditEntry, cloudConnected, hasBuildings, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const updateTicketStatus = useCallback(
    async (input: {
      ticketId: string;
      status: TicketStatus;
      adminNote: string;
    }): Promise<boolean> => {
      if (!guardWritable()) return false;
      const nowIso = new Date().toISOString();
      const target = (data.tickets ?? []).find((tkt) => tkt.id === input.ticketId);
      if (cloudConnected) {
        try {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "update_ticket_status",
              payload: input,
            }),
          });
          if (!res.ok) {
            showToast(t.common.syncErrorToast);
            return false;
          }
        } catch {
          showToast(t.common.syncErrorToast);
          return false;
        }
      }

      setData((prev) => ({
        ...prev,
        tickets: (prev.tickets ?? []).map((tkt) =>
          tkt.id === input.ticketId
            ? {
                ...tkt,
                status: input.status,
                adminNote: input.adminNote.trim(),
                updatedAt: nowIso,
              }
            : tkt
        ),
      }));
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "update_ticket_status",
          `${target.title} -> ${input.status}`
        );
      }
      showToast(t.common.saved);
      return true;
    },
    [appendAuditEntry, cloudConnected, data.tickets, guardWritable, showToast, t.common.saved, t.common.syncErrorToast]
  );

  const deleteTicket = useCallback(
    (ticketId: string) => {
      if (!guardWritable()) return;
      const target = (data.tickets ?? []).find((tkt) => tkt.id === ticketId);
      setData((prev) => ({
        ...prev,
        tickets: (prev.tickets ?? []).filter((tkt) => tkt.id !== ticketId),
      }));
      sync("delete_ticket", { ticketId });
      if (target) {
        appendAuditEntry(target.buildingId, "delete_ticket", target.title);
      }
      showToast(t.common.saved);
    },
    [appendAuditEntry, data.tickets, guardWritable, sync, showToast, t.common.saved]
  );

  const resetDemoData = useCallback(() => {
    if (cloudConnected) return;
    setData(resetDemoAppData());
    setSelectedMonthKey(getCurrentMonthKey());
    showToast(t.common.saved);
  }, [cloudConnected, showToast, t.common.saved]);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      workspaceReady,
      workspaceFailed,
      authRequired,
      cloudConnected,
      isFounder: effectiveIsFounder,
      canCreateBuilding,
      joinRequests,
      ownedBuildingsCount,
      accessGrant,
      data,
      t,
      locale,
      theme,
      whatsappLang: data.whatsappLang,
      activeTab,
      selectedMonthKey,
      hasBuildings,
      activeBuilding,
      activeBuildingRole,
      buildingApartments,
      buildingPayments,
      buildingExpenses,
      buildingMemberships,
      buildingAnnouncements,
      buildingTickets,
      buildingAuditLogs,
      openTicketsCount,
      planAccess,
      toast,
      setActiveTab,
      setSelectedMonthKey,
      setLocale,
      toggleTheme,
      setWhatsappLang,
      setActiveBuildingId,
      showToast,
      refreshWorkspace,
      requestPlatformAccess,
      createBuilding,
      deleteBuilding,
      updateBuildingSettings,
      addApartment,
      bulkAddApartments,
      importApartmentsBatch,
      updateApartment,
      recordPayments,
      cancelPayment,
      addExpense,
      deleteExpense,
      submitSubscriptionRequest,
      adminApproveRequest,
      adminRejectRequest,
      adminActivateBuilding,
      adminSetBuildingExpired,
      adminRestoreBuildingTrial,
      inviteMember,
      updateMemberRole,
      revokeMember,
      approveMember,
      rotateJoinCode,
      transferOwnership,
      createAnnouncement,
      toggleAnnouncementPin,
      deleteAnnouncement,
      createTicket,
      updateTicketStatus,
      deleteTicket,
      resetDemoData,
    }),
    [
      hydrated,
      workspaceReady,
      workspaceFailed,
      authRequired,
      cloudConnected,
      effectiveIsFounder,
      canCreateBuilding,
      joinRequests,
      ownedBuildingsCount,
      accessGrant,
      data,
      locale,
      theme,
      t,
      activeTab,
      selectedMonthKey,
      hasBuildings,
      activeBuilding,
      activeBuildingRole,
      buildingApartments,
      buildingPayments,
      buildingExpenses,
      buildingMemberships,
      buildingAnnouncements,
      buildingTickets,
      buildingAuditLogs,
      openTicketsCount,
      planAccess,
      toast,
      setLocale,
      toggleTheme,
      setWhatsappLang,
      setActiveBuildingId,
      showToast,
      refreshWorkspace,
      requestPlatformAccess,
      createBuilding,
      deleteBuilding,
      updateBuildingSettings,
      addApartment,
      bulkAddApartments,
      importApartmentsBatch,
      updateApartment,
      recordPayments,
      cancelPayment,
      addExpense,
      deleteExpense,
      submitSubscriptionRequest,
      adminApproveRequest,
      adminRejectRequest,
      adminActivateBuilding,
      adminSetBuildingExpired,
      adminRestoreBuildingTrial,
      inviteMember,
      updateMemberRole,
      revokeMember,
      approveMember,
      rotateJoinCode,
      transferOwnership,
      createAnnouncement,
      toggleAnnouncementPin,
      deleteAnnouncement,
      createTicket,
      updateTicketStatus,
      deleteTicket,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside <AppProvider>");
  }
  return ctx;
}
