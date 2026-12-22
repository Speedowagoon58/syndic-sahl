export type Locale = "fr" | "ar" | "en";
export type ThemeMode = "light" | "dark";
export type WhatsAppLang = "darija" | "fr" | "ar";
export type BillingCycle = "monthly" | "quarterly" | "annual";
export type PaymentMethod = "cash" | "virement" | "cheque";
export type ExpenseCategory =
  | "gardiennage"
  | "eau_electricite"
  | "ascenseur"
  | "nettoyage"
  | "reparation"
  | "autre";
export type PlanStatus = "trial" | "active" | "expired";
export type PlanDuration = "semi_annual" | "annual";
export type SubscriptionChannel = "virement" | "cashplus";
export type SubscriptionRequestStatus = "pending" | "approved" | "rejected";
export type MemberRole = "syndic" | "assistant" | "tenant";
export type MemberStatus = "invited" | "pending" | "active" | "revoked";
export type AccessGrantStatus = "pending" | "approved" | "revoked";
export type AnnouncementCategory = "info" | "ag" | "travaux" | "urgence";
export type TicketCategory =
  | "plomberie"
  | "electricite"
  | "ascenseur"
  | "nettoyage"
  | "securite"
  | "autre";
export type TicketStatus = "open" | "in_progress" | "resolved";
export type AppTab =
  | "payments"
  | "expenses"
  | "community"
  | "report"
  | "subscription"
  | "settings";

export interface Building {
  id: string;
  name: string;
  complexName?: string;
  ownedByMe?: boolean;
  /** Building join code; only sent to the syndic and assistants. */
  joinCode?: string;
  city: string;
  defaultMonthlyFee: number;
  openingBalance: number;
  startMonth: string; // YYYY-MM
  rib: string;
  shareSlug: string;
  sharePin: string;
  showNamesPublicly: boolean;
  planStatus: PlanStatus;
  trialEndsAt: string;
  planExpiresAt: string | null;
  createdAt: string;
}

/** A fee the lot used to pay, valid up to and including the month `until` (YYYY-MM). */
export interface PastFee {
  until: string;
  fee: number;
}

export interface Apartment {
  id: string;
  buildingId: string;
  unitLabel: string;
  residentName: string;
  phone: string;
  /** The latest fee. For a given month use `feeForMonth`. */
  monthlyFee: number;
  /** Earlier fees, oldest first. */
  feeHistory?: PastFee[];
  billingCycle?: BillingCycle;
  active: boolean;
  sortOrder: number;
}

export interface Payment {
  id: string;
  buildingId: string;
  apartmentId: string;
  monthKey: string; // YYYY-MM
  amount: number;
  method: PaymentMethod;
  receiptNumber: string;
  note: string;
  paidAt: string;
}

export interface Expense {
  id: string;
  buildingId: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  description: string;
  receiptPhotoUrl: string | null;
  createdAt: string;
}

export interface SubscriptionRequest {
  id: string;
  buildingId: string;
  buildingName: string;
  referenceCode: string;
  plan: PlanDuration;
  amountMAD: number;
  channel: SubscriptionChannel;
  proofPhotoUrl: string | null;
  note: string;
  status: SubscriptionRequestStatus;
  createdAt: string;
}

export interface BuildingMembership {
  id: string;
  buildingId: string;
  email: string;
  clerkUserId: string | null;
  role: MemberRole;
  apartmentId: string | null;
  displayName: string;
  inviteToken: string;
  status: MemberStatus;
  invitedBy: string | null;
  createdAt: string;
  acceptedAt: string | null;
}

export interface JoinRequest {
  id: string;
  buildingId: string;
  buildingName: string;
  unitLabel: string;
  createdAt: string;
}

export interface BuildingAnnouncement {
  id: string;
  buildingId: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  createdAt: string;
}

export interface MaintenanceTicket {
  id: string;
  buildingId: string;
  apartmentId: string | null;
  unitLabel: string;
  reporterName: string;
  reporterEmail: string;
  title: string;
  description: string;
  category: TicketCategory;
  status: TicketStatus;
  photoUrl: string | null;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  buildingId: string;
  actorUserId: string | null;
  actorName: string;
  actorEmail: string;
  actorRole: MemberRole;
  action: string;
  summary: string;
  createdAt: string;
}

export interface PlatformAccessGrant {
  id: string;
  email: string;
  fullName: string;
  buildingName: string;
  city: string;
  requestedBuildings?: number;
  unitsEstimate: number;
  phone: string;
  status: AccessGrantStatus;
  trialDays: number;
  maxBuildings: number;
  accessToken: string;
  note: string;
  grantedBy: string | null;
  clerkUserId: string | null;
  createdAt: string;
  approvedAt: string | null;
  claimedAt: string | null;
}

export interface AppData {
  locale: Locale;
  theme: ThemeMode;
  whatsappLang: WhatsAppLang;
  activeBuildingId: string;
  buildings: Building[];
  apartments: Apartment[];
  payments: Payment[];
  expenses: Expense[];
  subscriptionRequests: SubscriptionRequest[];
  memberships: BuildingMembership[];
  announcements: BuildingAnnouncement[];
  tickets: MaintenanceTicket[];
  auditLogs: AuditLogEntry[];
  myRoles: Record<string, MemberRole>;
}
