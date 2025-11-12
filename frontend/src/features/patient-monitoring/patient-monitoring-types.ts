import { DocumentReference, Timestamp } from "firebase/firestore";

/**
 * Patient Monitoring Types
 * This file contains types for the patient monitoring system
 */

// Risk level for patient monitoring
export type RiskLevel = "low" | "medium" | "high" | "critical";

// Monitoring status types
export type MonitoringStatus =
  | "stable"
  | "needs_attention"
  | "critical"
  | "lost_to_followup"
  | "non_adherent"
  | "adverse_reaction"
  | "delayed_conversion"
  | "treatment_failure_risk";

// Intervention type
export type InterventionType =
  | "counseling"
  | "home_visit"
  | "medication_adjustment"
  | "additional_tests"
  | "specialist_referral"
  | "adherence_support"
  | "emergency_care"
  | "adherence_counseling"
  | "social_support_referral"
  | "nutritional_support"
  | "side_effect_management"
  | "emergency_hospitalization";

// Alert status type
export type AlertStatus = "open" | "in_progress" | "resolved" | "escalated";

// Intervention status type
export type InterventionStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "failed"
  | "cancelled";

// Monitoring alert
export interface MonitoringAlert {
  id: string;
  patient_ref: DocumentReference;
  patient_id: string;
  tb_code: string;
  alert_type: string;
  risk_level: RiskLevel;
  details: string;
  assigned_to?: DocumentReference | string;
  status: AlertStatus;
  created_at: Date | Timestamp;
  updated_at?: Date | Timestamp;
  resolved_at?: Date | Timestamp;
  resolution_notes?: string;
  resolved_by?: string;
  related_data_ref?: DocumentReference; // Reference to related data (lab result, medication intake, etc.)
}

// Patient risk assessment
export interface PatientRiskAssessment {
  id?: string;
  patient_ref: DocumentReference;
  patient_id: string;
  tb_code: string;
  risk_level: RiskLevel;
  monitoring_status: MonitoringStatus;
  assessment_notes: string;
  recommended_interventions?: string;
  assessed_by: string;
  assessed_at: Date | Timestamp;

  // Optional expanded fields for additional risk metrics
  adherence_risk?: number; // 0-100, higher means better adherence
  clinical_risk?: number; // 0-100, higher means better clinical status
  social_risk?: number; // 0-100, higher means better social support
  latest_assessment_date?: Date | Timestamp;
  next_review_date?: Date | Timestamp;
  key_risk_factors?: string[];
  created_at?: Date | Timestamp;
  updated_at?: Date | Timestamp;
}

// Intervention record
export interface InterventionRecord {
  id: string;
  patient_ref: DocumentReference;
  patient_id: string;
  tb_code: string;
  intervention_type: InterventionType;
  status: InterventionStatus;
  notes: string;
  intervention_date: Date | Timestamp;

  // Optional fields
  created_by?: string;
  performed_by?: DocumentReference | string;
  outcome?: string;
  follow_up_required?: boolean;
  follow_up_date?: Date | Timestamp;
  alert_ref?: DocumentReference; // Reference to the alert that triggered this intervention
  created_at?: Date | Timestamp;
  updated_at?: Date | Timestamp;
}

// Monitoring dashboard filters
export interface MonitoringFilters {
  risk_level?: RiskLevel[];
  monitoring_status?: MonitoringStatus[];
  date_range?: {
    start: Date;
    end: Date;
  };
  facility?: string;
  healthcare_worker?: string;
  region?: string;
  search_term?: string;
}

// Common monitoring statistics
export interface MonitoringStatistics {
  total_patients: number;
  patients_by_risk: {
    low: number;
    medium: number;
    high: number;
    critical: number;
  };
  patients_by_status: {
    [key in MonitoringStatus]: number;
  };
  open_alerts: number;
  pending_interventions: number;
  resolved_cases_this_month: number;
  escalated_cases_this_month: number;
}

// Patient Monitoring Dashboard data
export interface MonitoringDashboardData {
  stats: MonitoringStatistics;
  high_priority_patients: MonitoringPatientSummary[];
  recent_alerts: MonitoringAlert[];
  upcoming_interventions: InterventionRecord[];
}

// Patient summary for monitoring
export interface MonitoringPatientSummary {
  id: string;
  tb_code: string;
  patient_name: string;
  age: number;
  gender: string;
  risk_level: RiskLevel;
  monitoring_status: MonitoringStatus;
  treatment_phase: string;
  days_remaining: number;
  adherence_rate: number;
  last_checkup_date?: Date | Timestamp;
  days_since_last_checkup?: number;
  open_alerts: number;
  active_interventions: number;
}

// Helper function to convert Firestore timestamp to Date
export function convertTimestampToDate<T>(obj: T): T {
  if (!obj) return obj;

  const newObj = { ...obj };

  for (const key in newObj) {
    if (newObj[key] instanceof Timestamp) {
      newObj[key] = (newObj[key] as unknown as Timestamp).toDate();
    } else if (typeof newObj[key] === "object" && newObj[key] !== null) {
      newObj[key] = convertTimestampToDate(newObj[key]);
    }
  }

  return newObj;
}
