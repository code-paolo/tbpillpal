import { DocumentReference, Timestamp } from "firebase/firestore";
import {
  Reminder,
  ReminderType,
  ReminderStatus,
  ReminderPriority,
} from "../../common/types/models";

// Extended Reminder type with additional fields
export interface ExtendedReminder extends Reminder {
  id: string;
  due_date: Timestamp;
  patient_ref: DocumentReference;
  tb_code: string;
  reminder_type: ReminderType;
  status: ReminderStatus;
  priority: ReminderPriority;
  patient_name?: string;
  notes?: string;
  screening_ref?: DocumentReference;
  monthly_checkup_ref?: DocumentReference;
  medication_intake_ref?: DocumentReference;
  treatment_plan_ref?: DocumentReference;
  treatment_phase_ref?: DocumentReference;
  lab_result_ref?: DocumentReference;
  repeat_interval?: string;
  message?: string;
  sent_at?: Timestamp;
  acknowledged_at?: Timestamp;
  completed_at?: Timestamp;
  medication_refill_ref?: DocumentReference;
  linked_table?: string;
  linked_id?: string;
  medication_name?: string;
  dosage?: string;
  video_url?: string;
  linkedObject?: any;
  metadata?: Record<string, any>;
  checkupMonth?: number;
  sputum_required?: boolean;
  sputum_test_reason?: string;
  is_critical_checkpoint?: boolean;
  transition_point?: boolean;
  required_for_phase?: string;
  transition_type?: string;
  month_number?: number;
  phase?: string;
  treatmentPlanId?: string;
  currentPhase?: string;
  adherenceRate?: number;
  calculatedAdherence?: string;
}

// Enum for Modal Types
export enum ModalType {
  NONE = "none",
  DETAIL = "detail",
  ADD = "add",
  EDIT = "edit",
  DATE_MODAL = "dateModal",
  MEDICATION_INTAKE = "medicationIntake",
  BULK_MEDICATION_UPDATE = "bulkMedicationUpdate",
  MONTHLY_CHECKUP = "monthlyCheckup",
}

// Badge variant type for consistent UI
export type BadgeVariant =
  | "default"
  | "success"
  | "destructive"
  | "warning"
  | "secondary"
  | "outline";

// Props interface for ReminderScheduler component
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

// Props interface for DateReminderModal
export interface DateReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: Date;
  reminders: ExtendedReminder[];
  patientName?: string;
  onStatusChange?: (reminderId: string, status: string) => Promise<boolean>;
}

// Interface for intensive operation overlay
export interface IntensiveOperationState {
  isActive: boolean;
  operation: string;
  step: number;
  totalSteps: number;
}

// Interface for medication refill form data
export interface MedicationRefillFormData {
  quantity: string;
  pickup_date: Date;
  pickup_location: string;
  notes: string;
  proof_image_url: string | null;
}
