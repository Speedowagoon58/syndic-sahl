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
  generateReceiptNumber,
  getBuildingReferenceCode,
  getCurrentMonthKey,
  getPlanAccess,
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
  refreshWorkspace: () => Promise<void>;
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
    >
  ) => boolean;
  recordPayment: (input: {
    apartmentId: string;
    monthKey: string;
    amount: number;
    method: PaymentMethod;
    note: string;
  }) => Promise<Payment | null>;
  recordPaymentsBatch: (input: {
    apartmentId: string;
    monthKeys: string[];
    amountPerMonth: number;
    method: PaymentMethod;
    note: string;
  }) => Promise<Payment[]>;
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
  adminApproveRequest: (requestId: string) => void;
  adminRejectRequest: (requestId: string) => void;
  adminActivateBuilding: (buildingId: string, months: number) => void;
  adminSetBuildingExpired: (buildingId: string) => void;
  adminRestoreBuildingTrial: (buildingId: string) => void;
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

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace");
      if (!res.ok) return;
      const remote = (await res.json()) as Record<string, unknown>;
      if (remote) {
        applyRemoteWorkspace(remote);
      }
    } catch {
      // Ignore network errors silently during background refresh
    }
  }, [applyRemoteWorkspace]);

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

  const t = translations[data.locale];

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
        defaultMonthlyFee: Math.max(0, Number(input.defaultMonthlyFee) || 200),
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
        monthlyFee: Math.max(0, Number(u.monthlyFee) || newBuilding.defaultMonthlyFee),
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
      syncWorkspaceAction("delete_building", { buildingId }, handleSyncError);
      showToast(t.common.saved);
      return true;
    },
    [cloudConnected, data.buildings, data.myRoles, handleSyncError, showToast, t.common.saved]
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
        syncWorkspaceAction(
          "update_building",
          { building: { ...target, ...patch } },
          handleSyncError
        );
        appendAuditEntry(buildingId, "update_building", patch.name ?? target.name);
      }
      showToast(t.settings.savedToast);
      return true;
    },
    [appendAuditEntry, data.buildings, guardWritable, handleSyncError, showToast, t.settings.savedToast]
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
        monthlyFee: Math.max(0, Number(input.monthlyFee) || activeBuilding.defaultMonthlyFee),
        billingCycle: input.billingCycle ?? "monthly",
        active: true,
        sortOrder: maxOrder + 1,
      };
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, apt],
      }));
      syncWorkspaceAction("add_apartments", { apartments: [apt] }, handleSyncError);
      appendAuditEntry(activeBuilding.id, "add_apartments", apt.unitLabel);
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, appendAuditEntry, buildingApartments, guardWritable, handleSyncError, showToast, t.common.saved]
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
          monthlyFee: Math.max(
            0,
            Number(input.monthlyFee) || activeBuilding.defaultMonthlyFee
          ),
          billingCycle: "monthly",
          active: true,
          sortOrder: maxOrder + i + 1,
        });
      }
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, ...created],
      }));
      syncWorkspaceAction("add_apartments", { apartments: created }, handleSyncError);
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, buildingApartments, guardWritable, handleSyncError, showToast, t.common.saved]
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
        monthlyFee: Math.max(
          0,
          Number(u.monthlyFee) || activeBuilding.defaultMonthlyFee
        ),
        billingCycle: u.billingCycle ?? "monthly",
        active: true,
        sortOrder: maxOrder + idx + 1,
      }));
      setData((prev) => ({
        ...prev,
        apartments: [...prev.apartments, ...created],
      }));
      syncWorkspaceAction("add_apartments", { apartments: created }, handleSyncError);
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding, buildingApartments, guardWritable, handleSyncError, showToast, t.common.saved]
  );

  const updateApartment = useCallback(
    (
      apartmentId: string,
      patch: Partial<
        Pick<
          Apartment,
          "unitLabel" | "residentName" | "phone" | "monthlyFee" | "billingCycle" | "active"
        >
      >
    ): boolean => {
      if (!guardWritable()) return false;
      const targetApt = data.apartments.find((a) => a.id === apartmentId);
      setData((prev) => ({
        ...prev,
        apartments: prev.apartments.map((a) =>
          a.id === apartmentId ? { ...a, ...patch } : a
        ),
      }));
      if (targetApt) {
        syncWorkspaceAction(
          "update_apartment",
          { apartment: { ...targetApt, ...patch } },
          handleSyncError
        );
      }
      showToast(t.common.saved);
      return true;
    },
    [data.apartments, guardWritable, handleSyncError, showToast, t.common.saved]
  );

  const savingReceipts = useRef(false);
  const saveReceipts = useCallback(async (created: Payment[], batch: boolean) => {
    if (savingReceipts.current) return false;
    const conflict = {
      fr: "Un reçu existe déjà pour un mois sélectionné. Aucun paiement ajouté.",
      ar: "يوجد وصل لأحد الأشهر المحددة. لم تُضف أي دفعة.",
      en: "A selected month already has a receipt. No payments added.",
    }[data.locale];
    if (created.some(c => data.payments.some(p =>
      p.apartmentId === c.apartmentId && p.monthKey === c.monthKey))) {
      showToast(conflict);
      return false;
    }
    savingReceipts.current = true;
    try {
      if (cloudConnected) {
        const response = await fetch("/api/workspace", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(batch
            ? {action: "record_payments_batch", payload: {payments: created}}
            : {action: "record_payment", payload: {payment: created[0]}}),
        });
        if (!response.ok) {
          if (response.status === 409) showToast(conflict);
          else handleSyncError(response.status);
          await refreshWorkspace();
          return false;
        }
        const result = await response.json();
        if (result.mode !== "neon" || !result.ok) throw Error("Payment not confirmed");
      }
      setData(prev => ({
        ...prev,
        payments: [...prev.payments, ...created.filter(c => !prev.payments.some(p => p.id === c.id))],
      }));
      return true;
    } catch {
      handleSyncError();
      await refreshWorkspace();
      return false;
    } finally {
      savingReceipts.current = false;
    }
  }, [cloudConnected, data.locale, data.payments, handleSyncError, refreshWorkspace, showToast]);

  const recordPayment = useCallback(
    async (input: {
      apartmentId: string;
      monthKey: string;
      amount: number;
      method: PaymentMethod;
      note: string;
    }): Promise<Payment | null> => {
      if (!guardWritable()) return null;
      const receiptNumber = generateReceiptNumber(data.payments, input.monthKey);
      const newPayment: Payment = {
        id: createId("pay"),
        buildingId: activeBuilding.id,
        apartmentId: input.apartmentId,
        monthKey: input.monthKey,
        amount: Math.max(1, Number(input.amount) || activeBuilding.defaultMonthlyFee),
        method: input.method,
        receiptNumber,
        note: input.note.trim(),
        paidAt: new Date().toISOString(),
      };

      if (!(await saveReceipts([newPayment], false))) return null;
      appendAuditEntry(
        activeBuilding.id,
        "record_payment",
        `${newPayment.receiptNumber} • ${newPayment.monthKey} (${newPayment.amount} MAD)`
      );
      showToast(t.common.saved);
      return newPayment;
    },
    [activeBuilding, appendAuditEntry, data.payments, guardWritable, saveReceipts, showToast, t.common.saved]
  );

  const recordPaymentsBatch = useCallback(
    async (input: {
      apartmentId: string;
      monthKeys: string[];
      amountPerMonth: number;
      method: PaymentMethod;
      note: string;
    }): Promise<Payment[]> => {
      if (!guardWritable()) return [];
      const uniqueMonths = Array.from(new Set(input.monthKeys)).sort();
      if (uniqueMonths.length === 0) return [];

      const created: Payment[] = [];
      let virtualList = [...data.payments];
      const nowIso = new Date().toISOString();

      for (const mk of uniqueMonths) {
        const receiptNumber = generateReceiptNumber(virtualList, mk);
        const payment: Payment = {
          id: createId("pay"),
          buildingId: activeBuilding.id,
          apartmentId: input.apartmentId,
          monthKey: mk,
          amount: Math.max(
            1,
            Number(input.amountPerMonth) || activeBuilding.defaultMonthlyFee
          ),
          method: input.method,
          receiptNumber,
          note: input.note.trim(),
          paidAt: nowIso,
        };
        created.push(payment);
        virtualList = [...virtualList, payment];
      }

      if (!(await saveReceipts(created, true))) return [];
      const totalBatch = created.reduce((sum, p) => sum + p.amount, 0);
      appendAuditEntry(
        activeBuilding.id,
        "record_payments_batch",
        `${created.length} mois (${totalBatch} MAD)`
      );
      showToast(t.common.saved);
      return created;
    },
    [activeBuilding, appendAuditEntry, data.payments, guardWritable, saveReceipts, showToast, t.common.saved]
  );

  const cancelPayment = useCallback(
    (paymentId: string): boolean => {
      if (!guardWritable()) return false;
      const target = data.payments.find((p) => p.id === paymentId);
      setData((prev) => ({
        ...prev,
        payments: prev.payments.filter((p) => p.id !== paymentId),
      }));
      syncWorkspaceAction("cancel_payment", { paymentId }, handleSyncError);
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "cancel_payment",
          `${target.receiptNumber} (${target.monthKey})`
        );
      }
      return true;
    },
    [appendAuditEntry, data.payments, guardWritable, handleSyncError]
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
        expenseDate: input.expenseDate || new Date().toISOString().slice(0, 10),
        description: input.description.trim() || t.expenses.categories[input.category],
        receiptPhotoUrl: input.receiptPhotoUrl,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        expenses: [exp, ...prev.expenses],
      }));
      syncWorkspaceAction("add_expense", { expense: exp }, handleSyncError);
      appendAuditEntry(
        activeBuilding.id,
        "add_expense",
        `${exp.description} (${exp.amount} MAD)`
      );
      showToast(t.common.saved);
      return true;
    },
    [activeBuilding.id, appendAuditEntry, guardWritable, handleSyncError, showToast, t.common.saved, t.expenses.categories]
  );

  const deleteExpense = useCallback(
    (expenseId: string): boolean => {
      if (!guardWritable()) return false;
      const target = data.expenses.find((e) => e.id === expenseId);
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }));
      syncWorkspaceAction("delete_expense", { expenseId }, handleSyncError);
      if (target) {
        appendAuditEntry(
          target.buildingId,
          "delete_expense",
          `${target.description} (${target.amount} MAD)`
        );
      }
      return true;
    },
    [appendAuditEntry, data.expenses, guardWritable, handleSyncError]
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
      syncWorkspaceAction(
        "submit_subscription_request",
        { request: req },
        handleSyncError
      );
      showToast(t.subscription.submittedMsg);
      return refCode;
    },
    [activeBuilding.id, activeBuilding.name, handleSyncError, showToast, t.subscription.submittedMsg]
  );

  const adminActivateBuilding = useCallback(
    (buildingId: string, months: number) => {
      const expires = new Date();
      expires.setMonth(expires.getMonth() + months);
      const expiresIso = months === 1200 ? LIFETIME_EXPIRES_ISO : expires.toISOString();
      const target = data.buildings.find((b) => b.id === buildingId);
      setData((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === buildingId
            ? {
                ...b,
                planStatus: "active",
                planExpiresAt: expiresIso,
              }
            : b
        ),
      }));
      syncWorkspaceAction(
        "admin_update_building_plan",
        {
          buildingId,
          planStatus: "active",
          trialEndsAt: target?.trialEndsAt ?? new Date().toISOString(),
          planExpiresAt: expiresIso,
        },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [data.buildings, handleSyncError, showToast, t.common.saved]
  );

  const adminApproveRequest = useCallback(
    (requestId: string) => {
      const target = data.subscriptionRequests.find((r) => r.id === requestId);
      if (!target) {
        syncWorkspaceAction(
          "update_subscription_request",
          { requestId, status: "approved" },
          handleSyncError
        );
        showToast(t.common.saved);
        return;
      }
      const months = PLANS[target.plan].months;
      const expires = new Date();
      expires.setMonth(expires.getMonth() + months);
      const expiresIso = expires.toISOString();
      const targetBuilding = data.buildings.find(
        (b) => b.id === target.buildingId
      );

      setData((prev) => ({
        ...prev,
        subscriptionRequests: prev.subscriptionRequests.map((r) =>
          r.id === requestId ? { ...r, status: "approved" } : r
        ),
        buildings: prev.buildings.map((b) =>
          b.id === target.buildingId
            ? { ...b, planStatus: "active", planExpiresAt: expiresIso }
            : b
        ),
      }));
      syncWorkspaceAction(
        "update_subscription_request",
        { requestId, status: "approved" },
        handleSyncError
      );
      syncWorkspaceAction(
        "admin_update_building_plan",
        {
          buildingId: target.buildingId,
          planStatus: "active",
          trialEndsAt: targetBuilding?.trialEndsAt ?? new Date().toISOString(),
          planExpiresAt: expiresIso,
        },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [data.buildings, data.subscriptionRequests, handleSyncError, showToast, t.common.saved]
  );

  const adminRejectRequest = useCallback(
    (requestId: string) => {
      setData((prev) => ({
        ...prev,
        subscriptionRequests: prev.subscriptionRequests.map((r) =>
          r.id === requestId ? { ...r, status: "rejected" } : r
        ),
      }));
      syncWorkspaceAction(
        "update_subscription_request",
        { requestId, status: "rejected" },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [handleSyncError, showToast, t.common.saved]
  );

  const adminSetBuildingExpired = useCallback(
    (buildingId: string) => {
      const pastIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      setData((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === buildingId
            ? {
                ...b,
                planStatus: "expired",
                trialEndsAt: pastIso,
                planExpiresAt: pastIso,
              }
            : b
        ),
      }));
      syncWorkspaceAction(
        "admin_update_building_plan",
        {
          buildingId,
          planStatus: "expired",
          trialEndsAt: pastIso,
          planExpiresAt: pastIso,
        },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [handleSyncError, showToast, t.common.saved]
  );

  const adminRestoreBuildingTrial = useCallback(
    (buildingId: string) => {
      const futureIso = new Date(
        Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000
      ).toISOString();
      setData((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === buildingId
            ? {
                ...b,
                planStatus: "trial",
                trialEndsAt: futureIso,
                planExpiresAt: null,
              }
            : b
        ),
      }));
      syncWorkspaceAction(
        "admin_update_building_plan",
        {
          buildingId,
          planStatus: "trial",
          trialEndsAt: futureIso,
          planExpiresAt: null,
        },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [handleSyncError, showToast, t.common.saved]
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
      syncWorkspaceAction(
        "toggle_announcement_pin",
        { announcementId },
        handleSyncError
      );
      showToast(t.common.saved);
    },
    [guardWritable, handleSyncError, showToast, t.common.saved]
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
      syncWorkspaceAction(
        "delete_announcement",
        { announcementId },
        handleSyncError
      );
      if (target) {
        appendAuditEntry(target.buildingId, "delete_announcement", target.title);
      }
      showToast(t.common.saved);
    },
    [appendAuditEntry, data.announcements, guardWritable, handleSyncError, showToast, t.common.saved]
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
      syncWorkspaceAction("delete_ticket", { ticketId }, handleSyncError);
      if (target) {
        appendAuditEntry(target.buildingId, "delete_ticket", target.title);
      }
      showToast(t.common.saved);
    },
    [appendAuditEntry, data.tickets, guardWritable, handleSyncError, showToast, t.common.saved]
  );

  const resetDemoData = useCallback(() => {
    const fresh = resetDemoAppData();
    setData(fresh);
    setSelectedMonthKey(getCurrentMonthKey());
    syncWorkspaceAction("reset_demo", {}, handleSyncError);
    showToast(t.common.saved);
  }, [handleSyncError, showToast, t.common.saved]);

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
      locale: data.locale,
      theme: data.theme,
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
      recordPayment,
      recordPaymentsBatch,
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
      recordPayment,
      recordPaymentsBatch,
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
