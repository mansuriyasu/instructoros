
export type StudentStatus = 'active' | 'booked' | 'on-hold' | 'deactivated';
export type LicenseType = 'G1' | 'G2' | 'G' | 'Other';
export type PaymentMethod = 'Cash' | 'E-Transfer' | 'Other' | 'Unpaid' | 'Advance';
export type PaymentStatus = 'paid' | 'unpaid';
export type LessonStatus = 'scheduled' | 'no-show' | 'cancelled';
export type ExamResult = 'passed' | 'failed';
export type PaymentTransactionType = 'payment' | 'adjustment' | 'credit-created' | 'credit-applied';

export interface Student {
  id: string;
  name: string;
  mobileNumber: string;
  email?: string;
  address: string;
  birthdate: string; // YYYYMMDD
  licenseNumber: string;
  licenseExpiry: string; // YYYYMMDD
  licenseType: LicenseType;
  status: StudentStatus;
  comments: string;
  registrationDate: string;
  avatarUrl?: string; // Optional face image stored as base64 or URL
  licenseImageUrl?: string; // Optional full license image URL in Firebase Storage
  tags?: string[];
  /** When the student was pinned to the top of the student list; null/absent = not pinned. */
  pinnedAt?: string | null;
  assignedInstructorIds?: string[];
  drivingGoal?: 'beginner' | 'g2-prep' | 'g-prep' | 'refresher' | 'other';
  experienceLevel?: 'none' | 'beginner' | 'some' | 'experienced';
  pickupAddress?: { street: string; unit?: string; city: string; province: string; postalCode: string };
  roadTest?: { testType: 'G2' | 'G'; date: string; time: string; location: string };
  studentSubmittedNotes?: string;
  emergencyContact?: { name: string; phone: string; relationship: string };
  guardianContact?: { name: string; phone: string; relationship: string };
  privacyAcceptedAt?: string;
  termsAcceptedAt?: string;
  cancellationPolicyAcceptedAt?: string;
  registrationCompletedAt?: string;
  updatedAt?: string;
  updatedByUid?: string;
  portalUid?: string;
  portalStatus?: 'not-activated' | 'active' | 'revoked';
  portalEmail?: string;
  registrationReview?: 'possible-duplicate';
  createdVia?: string;
}

export type TenantNotificationType = 'student-registration';
export type TenantNotificationStatus = 'unread' | 'read';

export interface TenantNotification {
  id: string;
  type: TenantNotificationType;
  status: TenantNotificationStatus;
  title: string;
  message: string;
  studentId?: string;
  studentName?: string;
  createdAt: string;
  createdVia?: string;
  severity?: 'info' | 'warning';
  registrationReview?: 'possible-duplicate';
}

export interface PackageComponent {
  serviceId: string; // component Service id at definition time
  name: string; // snapshot of the component name
  quantity: number; // units included, >= 1
}

export interface Service {
  id: string;
  name: string;
  price: number;
  cost?: number;
  discount?: number;
  order: number;
  category?: string;
  duration?: number; // in minutes
  packageItems?: PackageComponent[]; // non-empty => this service is a package
  /** Street address, for services in an exam-centre category. */
  address?: string | null;
}

export interface ServiceCategory {
    id: string;
    name: string;
    order: number;
}

export interface BillItem extends Omit<Service, 'order' | 'discount' | 'category' | 'duration' | 'address'>{
  billItemId: string; // To uniquely identify items in a bill
  date: string; // ISO 8601
  quantity: number;
  eventId?: string; // schedule event this line was billed from, when applicable
}

export interface Payment {
  id:string;
  studentId: string | null; // null for walk-in
  studentName: string;
  items: BillItem[];
  subtotal: number;
  discount: number;
  tax: number;
  taxLabel?: string | null;
  taxRate?: number | null;
  total: number;
  totalCost: number;
  paidAmount: number;
  amountDue: number;
  paymentMethod: PaymentMethod;
  paymentDate: string; // ISO 8601
  status: PaymentStatus;
  notes?: string;
  instructorId?: string | null;
  creditApplied?: number;
  transactions?: PaymentTransaction[];
}

export interface PaymentTransaction {
  id: string;
  type: PaymentTransactionType;
  amount: number;
  method: PaymentMethod;
  date: string;
  note?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string; // ISO 8601
  end: string;   // ISO 8601
  studentId: string | null;
  studentName: string;
  /** Pickup used on screen: the custom pickup when set, else the student's home. Derived, never saved. */
  studentAddress?: string;
  /** Saved pickup for this lesson only, when it differs from the student's home address. */
  customPickupAddress?: string | null;
  /** Shared by every booking of one group road test trip (one car, several students). */
  examTripId?: string;
  services: { id: string; name: string; price?: number; cost?: number; discount?: number; }[];
  notes?: string;
  googleEventId?: string;
  googleEventIds?: Record<string, string>;
  googleSyncSignatures?: Record<string, string>;
  paymentId?: string;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  instructorId?: string | null;
  lessonStatus?: LessonStatus;
  examCenter?: string;
  /** Street address of the exam centre, when added on this booking. */
  examCenterAddress?: string | null;
  examDateTime?: string;
  examImageDataUri?: string;
  /** Road test outcome, set by the instructor after the exam. null clears it. */
  examResult?: ExamResult | null;
}

export type EvaluationTestType = 'G2' | 'G';
export type EvaluationItemStatus = 'ok' | 'minor' | 'major';
export type EvaluationVerdict = 'pass' | 'borderline' | 'fail';

// ✓ = "some improvement necessary" (minor), ✗ = "lack of skill, knowledge or
// judgment" (major) — the DriveTest examiner sheet's own legend.
export interface EvaluationMark {
  code: string; // the item letter code, e.g. "A", "B" (empty for code-less items)
  severity: 'minor' | 'major';
  lane?: string; // Left/Right or Business/Expressway column on split sections
}

export interface EvaluationItem {
  id: string;
  name: string;
  status: EvaluationItemStatus;
  tags: string[];
  category?: string; // section id from evaluation-criteria; absent on older records
  marks?: EvaluationMark[]; // DriveTest-sheet records; status is derived from these
}

export interface EvaluationIntervention {
  time: string;
  intervention: string;
  violation: string;
  description: string;
}

export interface Evaluation {
  id: string;
  studentId: string;
  lessonId: string;
  testType: EvaluationTestType;
  date: string;
  area: string;
  instructor: string;
  instructorUid: string;
  createdByUid: string;
  items: EvaluationItem[];
  minor_count: number;
  major_count: number;
  autofails: string[];
  verdict: EvaluationVerdict;
  notes: string;
  created_at: string;
  updated_at?: string;
  // DriveTest-replica sheet fields (absent on older records, which use the
  // legacy tag-based model):
  sheetVersion?: string; // e.g. 'on-g2-v1', 'on-g-v1'
  sectionStatus?: Record<string, 'ok' | 'not-completed'>;
  outcome?: 'meets' | 'does-not-meet';
  summaryReasons?: string[];
  improperUseOf?: string[];
  examinerFlags?: string[];
  interventions?: EvaluationIntervention[];
}

export interface InstructorOption {
  uid: string;
  displayName?: string;
  email?: string;
  role?: string;
}

// ---- Finance & Zakat Models ----

export interface ZakatYear {
  id: string;
  name: string; // e.g. "Zakat 2026"
  zakatDate: string; // ISO 8601
  baseCurrency: string; // Default 'CAD'
  nisabMethod: 'gold' | 'silver';
  goldPrice: number; // per gram
  silverPrice: number; // per gram
  exchangeRateINR: number; // CAD to INR rate
}

export type AssetCategory = 'Cash' | 'Bank' | 'Gold' | 'Silver' | 'Investment' | 'TFSA' | 'RRSP' | 'FHSA' | 'India Account' | 'Loan Receivable' | 'Business Inventory' | 'Other';

export interface FinanceAsset {
  id: string;
  yearId: string;
  name: string;
  owner: string;
  category: AssetCategory;
  currency: string;
  originalValue: number;
  exchangeRate: number; // to CAD
  valueInCAD: number;
  zakatablePercentage: number; // 0 to 100
  zakatableValue: number;
  notes?: string;
}

export interface FinanceLiability {
  id: string;
  yearId: string;
  name: string;
  personCompany: string;
  amount: number;
  currency: string;
  exchangeRate: number; // to CAD
  valueInCAD: number;
  dueDate: string; // ISO 8601
  deductible: boolean; // Only short-term deductibles
  notes?: string;
}

export interface ZakatPayment {
  id: string;
  yearId: string;
  date: string; // ISO 8601
  recipientName: string;
  amount: number;
  currency: string;
  exchangeRate: number; // to CAD
  valueInCAD: number;
  method: 'Cash' | 'Bank Transfer' | 'E-transfer' | 'Other';
  notes?: string;
  receiptAttachment?: string;
}

export interface FinanceLoan {
  id: string;
  personName: string;
  type: 'gave' | 'borrowed';
  originalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  currency: string;
  date: string; // ISO 8601
  status: 'Open' | 'Partial' | 'Paid';
  notes?: string;
}

export interface FinanceSpending {
  id: string;
  date: string; // ISO 8601
  category: string;
  description: string;
  amount: number;
  currency: string;
  paid: boolean;
  relatedPerson?: string;
  notes?: string;
}

export interface WhatsAppLog {
  id: string;
  date: string; // ISO 8601
  to: string;
  body: string;
  status: 'sent' | 'error';
  channel?: 'whatsapp' | 'sms' | 'email';
  errorMessage?: string;
}

export interface AvailabilityWindow {
  weekday: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  startTime: string; // 'HH:mm'
  endTime: string;   // 'HH:mm'
}

export interface AvailabilityOverride {
  date: string;      // YYYY-MM-DD
  startTime?: string; // 'HH:mm', optional if !available
  endTime?: string;   // 'HH:mm', optional if !available
  available: boolean;
}

export interface StudentAvailability {
  studentId: string;
  tenantId: string;
  timezone: string; // e.g. 'America/Toronto'
  weeklyWindows: AvailabilityWindow[];
  overrides: AvailabilityOverride[];
  tokenHash?: string;
  tokenCreatedAt?: string; // ISO 8601
  tokenEnabled?: boolean;
  updatedAt?: string; // ISO 8601
}

export interface ScheduleCandidate {
  studentId: string;
  studentName: string;
  studentAddress: string;
  studentLat?: number;
  studentLng?: number;
  serviceId: string;
  serviceName?: string;
  servicePrice?: number;
  serviceCost?: number;
  serviceDiscount?: number;
  duration: number; // minutes
  availableWindows: { start: string, end: string }[]; // ISO strings
}

export interface ScheduleLockedEvent {
  id: string;
  start: string;
  end: string;
  address?: string;
}

export interface ProposedLesson {
  eventId: string;
  studentId: string;
  studentName: string;
  studentAddress: string;
  serviceId: string;
  serviceName: string;
  servicePrice?: number;
  serviceCost?: number;
  serviceDiscount?: number;
  suggestedStartTime: string;
  suggestedEndTime: string;
  travelMinutes: number;
  bufferMinutes: number;
}

export interface ScheduleProposal {
  id: string; // random ID
  candidates: ProposedLesson[];
  totalTravelMinutes: number;
  totalDuration: number;
  exclusions: { studentId: string; reason: string }[];
  explanation: string;
}
