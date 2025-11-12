import { DocumentReference, Timestamp } from "firebase/firestore";
import {
  Bell,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Pill,
} from "lucide-react";

// Define reminder type
export interface Reminder {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  reminder_type:
    | "MedicationIntake"
    | "MonthlyCheckup"
    | "MedicationRefill"
    | "SputumReEvaluation"
    | string;
  linked_table: string;
  linked_id: string | null;
  due_date: Date | Timestamp;
  status:
    | "Pending"
    | "For Review"
    | "Completed"
    | "Invalid"
    | "Missed"
    | string;
  notes: string;
  created_at: Timestamp;
  sent_at: Date | null;
  acknowledged_at: Date | null;
  patientName?: string;
  patientData?: any;
  video_proof_url?: string | null;
  requires_video_proof?: boolean;
  medication_refill_ref?: DocumentReference;
}

// Patient user_ref must be DocumentReference
export interface Patient {
  id: string;
  tb_code: string;
  name: string;
  display: string;
  user_ref: DocumentReference;
  [key: string]: any;
}

// Define reminder type constants
export const REMINDER_TYPES = {
  MedicationIntake: {
    label: "Medication Intake",
    color: "bg-blue-100 text-blue-800",
    icon: Pill,
  },
  MonthlyCheckup: {
    label: "Monthly Checkup",
    color: "bg-green-100 text-green-800",
    icon: Calendar,
  },
  MedicationRefill: {
    label: "Medication Refill",
    color: "bg-purple-100 text-purple-800",
    icon: Pill,
  },
  SputumReEvaluation: {
    label: "Sputum Re-evaluation",
    color: "bg-amber-100 text-amber-800",
    icon: AlertCircle,
  },
  Sputum: {
    label: "Sputum Test",
    color: "bg-orange-100 text-orange-800",
    icon: AlertCircle,
  },
};

// Define status colors
export const STATUS_COLORS = {
  Pending: "bg-amber-100 text-amber-800",
  Sent: "bg-blue-100 text-blue-800",
  Acknowledged: "bg-green-100 text-green-800",
  Completed: "bg-green-100 text-green-800",
  Cancelled: "bg-gray-100 text-gray-800",
};

// Utility to prettify type names
export function prettifyTypeName(type: string): string {
  if (!type) return "Unknown";
  return type
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .replace(/\s+/g, " ")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();
}
