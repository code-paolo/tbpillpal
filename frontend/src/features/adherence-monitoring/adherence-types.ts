import { Timestamp, DocumentReference } from "firebase/firestore";

export type AdherenceStatus =
  | "Pending" // Initial state, before any action
  | "For Review" // Submitted by patient (e.g., with video), needs HCW/Admin check
  | "Missed" // Intake was missed
  | "Completed" // Confirmed as taken (either self-reported and trusted, or reviewed and approved)
  | "Invalid"; // Reviewed but marked as not valid (e.g., video unclear, wrong medication)

export interface MedicationIntakeForReview {
  id: string; // Document ID of the medication_intake
  patient_id: string; // ID of the patient
  patient_name: string; // For display
  tb_code: string; // For display and context
  medication_name: string;
  intake_time: Timestamp; // Scheduled or actual intake time from medication_intake
  video_url?: string;
  adherence_status: "For Review"; // This type specifically deals with items for review
  submitted_at: Timestamp; // When it was set to "For Review" or created, essentially updated_at of the intake
  facility_id?: string; // To help scope for healthcare workers
  facility_name?: string; // For display
}

export interface MedicationIntakePending {
  id: string;
  patient_id: string;
  patient_name: string;
  tb_code: string;
  contact_number?: string; // For follow-ups
  medication_name: string;
  expected_intake_time: Timestamp; // From the scheduled intake
  adherence_status: "Pending";
}

export interface MedicationIntakeCompleted {
  id: string;
  patient_id: string;
  patient_name: string;
  tb_code: string;
  medication_name: string;
  completed_at: Timestamp; // When it was marked completed
  adherence_status: "Completed";
  reviewed_by?: string; // Name/ID of reviewer if applicable
}

export interface UpdateAdherenceStatusPayload {
  intakeId: string;
  newStatus: "Completed" | "Invalid";
  reviewerId: string; // User ID of the admin/HCW who reviewed
  reviewNotes?: string; // Optional notes from the reviewer
}
