/**
 * Treatment Plan Types
 * Extracted from original treatment-plan-service for reusability
 */
import { DocumentReference, Timestamp } from "firebase/firestore";

export interface Regimen {
  id: string;
  name: string;
  description: string;
  documentRef: DocumentReference;
  recommended_duration_days?: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface TreatmentPlan {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  start_date: Timestamp;
  end_date: Timestamp;
  status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
  notes?: string;
  relapse_reference_ref?: DocumentReference | null;
  current_weight?: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  weight_band?: string;
  tablet_count?: number;
  is_adult_dosing?: boolean;
  outcome?: string;
  outcome_details?: Record<string, any>;
  // New prescription fields
  prescribed_by_name?: string;
  prescription_proof_url?: string;
}

export interface TreatmentPhase {
  id?: string;
  treatment_plan_ref: DocumentReference;
  patient_ref: DocumentReference;
  tb_code: string;
  phase_name: "intensive" | "Continuation";
  phase_number: number;
  start_date: Timestamp;
  end_date: Timestamp;
  treatment_status: "Ongoing" | "Completed" | "Pending";
  description?: string;
  medication_regimen?: string;
  tablet_count?: number;
  weight_band?: string;
  requires_sputum_evaluation?: boolean;
  sputum_evaluation_date?: Timestamp;
  outcome?:
    | "cured"
    | "treatment_completed"
    | "treatment_failed"
    | "died"
    | "lost_to_follow_up"
    | "not_evaluated"
    | "ongoing";
  outcome_definition?: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface FacilityData {
  name?: string;
  city?: string;
  province?: string;
}
