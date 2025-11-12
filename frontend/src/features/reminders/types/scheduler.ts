import { DocumentReference, Timestamp } from "firebase/firestore";
import { ExtendedReminder, ModalType, BadgeVariant } from "./reminder-types";

// ============================================================================
// COMPONENT PROPS INTERFACES
// ============================================================================

export interface ReminderSchedulerProps {
  reminders?: ExtendedReminder[];
  isLoading?: boolean;
  onRefresh?: () => void;
  onCreateReminder?: (date: Date) => void;
  patientName?: string;
  selectedDate?: Date;
  onDateChange?: (date: Date) => void;
  onViewReminder?: (reminder: ExtendedReminder) => void;
  onUpdateStatus?: (reminderId: string, status: string) => Promise<boolean>;
  onUpdateReminder?: (reminderId: string, data: any) => Promise<boolean>;
}

export interface PatientInfo {
  patientId: string;
  tbCode: string;
  patientRef: DocumentReference;
}

// ============================================================================
// STATE INTERFACES
// ============================================================================

export interface SchedulerState {
  // Modal state
  modalState: ModalType;
  selectedReminderForDetail: ExtendedReminder | null;
  dateModalOpen: boolean;
  selectedDateForModal: Date;
  showAddReminderModal: boolean;

  // Form states
  medicationIntakeForm: MedicationIntakeFormState;
  reminderEditForm: ReminderEditFormState;
  monthlyCheckupForm: MonthlyCheckupFormState;

  // Bulk operations
  selectedReminderIds: Set<string>;
  bulkUpdateModalOpen: boolean;

  // Search and filtering
  searchQuery: string;
  deferredSearchQuery: string;
  filteredStatus: string;

  // Patient info
  patientInfo: PatientInfo;

  // Video upload
  videoUploadProgress: number;
  isVideoUploading: boolean;

  // Intensive operations
  intensiveOperation: IntensiveOperationState;
}

export interface MedicationIntakeFormState {
  isOpen: boolean;
  selectedReminder: ExtendedReminder | null;
  formData: {
    taken: boolean;
    dose_amount: string;
    time_taken: string;
    notes: string;
    side_effects: string;
    video_proof_url: string | null;
  };
  linkedMedicationData: any;
  isSubmitting: boolean;
}

export interface ReminderEditFormState {
  isOpen: boolean;
  selectedReminder: ExtendedReminder | null;
  formData: {
    title: string;
    notes: string;
    priority: string;
    status: string;
  };
  isSubmitting: boolean;
}

export interface MonthlyCheckupFormState {
  isOpen: boolean;
  selectedReminder: ExtendedReminder | null;
  formData: any;
  previousWeight: number | null;
  isSubmitting: boolean;
  weightValidation: WeightValidationResult;
}

export interface IntensiveOperationState {
  isActive: boolean;
  operation: string;
  step: number;
  totalSteps: number;
}

// ============================================================================
// UTILITY INTERFACES
// ============================================================================

export interface StatusMetadata {
  color: string;
  iconName: string;
  label: string;
  badge: BadgeVariant;
}

export interface WeightValidationResult {
  isValid: boolean;
  message?: string;
  severity?: "warning" | "error";
}

export interface HolidayInfo {
  id: string;
  name: string;
  date: Date;
  type: "regular" | "special_non_working" | "special_working" | "custom";
  scope: "national" | "regional" | "local";
  source: "philippine" | "regional" | "local" | "custom";
  description?: string;
}

export interface CalendarEvent {
  title: string;
  start: Date;
  allDay: boolean;
  extendedProps: any;
  className?: string;
  backgroundColor?: string;
  borderColor?: string;
}

// ============================================================================
// FORM DATA INTERFACES
// ============================================================================

export interface VideoUploadState {
  file: File | null;
  progress: number;
  isUploading: boolean;
  url: string | null;
  error: string | null;
}

export interface BulkUpdateData {
  status: string;
  notes?: string;
  reminderIds: string[];
}

// ============================================================================
// PERFORMANCE OPTIMIZATION INTERFACES
// ============================================================================

export interface CacheConfig {
  maxSize: number;
  ttl: number; // Time to live in milliseconds
}

export interface CacheEntry<T> {
  value: T;
  timestamp: number;
}

export interface PerformanceMetrics {
  renderTime: number;
  filterTime: number;
  cacheHitRate: number;
  totalOperations: number;
}

// ============================================================================
// CONSTANTS AND ENUMS
// ============================================================================

export const REMINDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
  { value: "missed", label: "Missed" },
  { value: "for review", label: "For Review" },
  { value: "invalid", label: "Invalid" },
] as const;

export const REMINDER_TYPE_OPTIONS = [
  { value: "Medication", label: "Medication" },
  { value: "MonthlyCheckup", label: "Monthly Checkup" },
  { value: "Refill", label: "Refill" },
  { value: "Lab", label: "Lab Test" },
] as const;

export const MEDICATION_STATUS_OPTIONS = [
  { value: "taken", label: "Taken" },
  { value: "missed", label: "Missed" },
  { value: "partial", label: "Partial" },
  { value: "delayed", label: "Delayed" },
] as const;

// ============================================================================
// TYPE GUARDS
// ============================================================================

export const isExtendedReminder = (obj: any): obj is ExtendedReminder => {
  return (
    obj &&
    typeof obj === "object" &&
    "id" in obj &&
    "due_date" in obj &&
    "patient_ref" in obj &&
    "tb_code" in obj
  );
};

export const isHolidayInfo = (obj: any): obj is HolidayInfo => {
  return (
    obj &&
    typeof obj === "object" &&
    "id" in obj &&
    "name" in obj &&
    "date" in obj &&
    "type" in obj
  );
};

// ============================================================================
// COMPUTED TYPES
// ============================================================================

export type ReminderStatusType =
  (typeof REMINDER_STATUS_OPTIONS)[number]["value"];
export type ReminderTypeValue = (typeof REMINDER_TYPE_OPTIONS)[number]["value"];
export type MedicationStatusType =
  (typeof MEDICATION_STATUS_OPTIONS)[number]["value"];
