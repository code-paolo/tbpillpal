import { DocumentReference, Timestamp } from "firebase/firestore";

/**
 * Risk level for TB patients
 */
export type RiskLevel = "low" | "medium" | "high" | "critical";

/**
 * Risk factor categories that contribute to overall risk
 */
export type RiskFactorCategory =
  | "medication_adherence"
  | "symptoms"
  | "lab_results"
  | "comorbidities"
  | "social_factors"
  | "weight_change"
  | "missed_appointments";

/**
 * Risk factor that contributes to patient risk
 */
export interface RiskFactor {
  category: RiskFactorCategory;
  description: string;
  severity: number; // 1-10 scale
  detected_at: Timestamp;
  resolved: boolean;
  resolved_at?: Timestamp;
  notes?: string;
}

/**
 * Intervention type for at-risk patients
 */
export type InterventionType =
  | "medication_adjustment"
  | "counseling"
  | "home_visit"
  | "additional_testing"
  | "specialist_referral"
  | "social_support"
  | "emergency_care";

/**
 * Intervention status
 */
export type InterventionStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "cancelled";

/**
 * Intervention for a patient at risk
 */
export interface Intervention {
  type: InterventionType;
  description: string;
  status: InterventionStatus;
  priority: "low" | "medium" | "high" | "urgent";
  assigned_to: DocumentReference;
  planned_date: Timestamp;
  actual_date?: Timestamp;
  outcome?: string;
  notes?: string;
}

/**
 * Alert types for patient monitoring
 */
export type AlertType =
  | "missed_dose"
  | "missed_appointment"
  | "adverse_reaction"
  | "weight_loss"
  | "deteriorating_symptoms"
  | "lab_result_warning";

/**
 * Alert status
 */
export type AlertStatus =
  | "active"
  | "acknowledged"
  | "resolved"
  | "false_alarm";

/**
 * Alert generated for a patient
 */
export interface MonitoringAlert {
  type: AlertType;
  status: AlertStatus;
  message: string;
  severity: "low" | "medium" | "high" | "critical";
  created_at: Timestamp;
  acknowledged_at?: Timestamp;
  acknowledged_by?: DocumentReference;
  resolved_at?: Timestamp;
  resolved_by?: DocumentReference;
  related_data?: {
    collection: string;
    doc_id: string;
  };
}

/**
 * Patient monitoring record
 */
export interface PatientMonitoring {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  current_risk_level: RiskLevel;
  previous_risk_level?: RiskLevel;
  risk_changed_at?: Timestamp;
  risk_factors: RiskFactor[];
  interventions: Intervention[];
  alerts: MonitoringAlert[];
  last_assessed_at: Timestamp;
  assessed_by: DocumentReference;
  notes?: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}
