import { DocumentReference, Timestamp } from "firebase/firestore";

/**
 * Base entity interface with common fields
 */
export interface BaseEntity {
  id?: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

/**
 * Enum types for domain models
 */
export type UserType = "admin" | "healthcare_worker" | "patient" | "guest";
export type PatientType = "new" | "returning" | "referred";
export type TreatmentStatus = "Ongoing" | "Completed" | "Abandoned" | "Failed";
export type ScreeningStatus = "Scheduled" | "Completed" | "Cancelled";
export type PhaseName = "Intensive" | "Continuation";
export type PhaseStatus = "Ongoing" | "Completed" | "Pending";
export type AdherenceStatus = "Pending" | "Missed" | "Taken";
export type TestType = "Sputum" | "GeneXpert" | "LFT" | "CBC" | "HIV";
export type ReactionSeverity = "Mild" | "Moderate" | "Severe";
export type TBClassification =
  | "new"
  | "relapse"
  | "treatment_after_failure"
  | "treatment_after_loss_to_followup"
  | "other";
export type TBType = "pulmonary" | "extrapulmonary";
export type HIVStatus = "Positive" | "Negative" | "Unknown";
export type ReminderType =
  | "Medication"
  | "MonthlyCheckup"
  | "Screening"
  | "Sputum"
  | "PillRefill"
  | "ModificationFollowup"
  | "MedicationRefill"
  | "MedicationIntake"
  | "PhaseTransition";
export type ReminderStatus =
  | "Pending"
  | "For Review"
  | "Completed"
  | "Invalid"
  | "Missed";
export type ReminderPriority = "Normal" | "High" | "Critical";
export type NotificationTrigger = "system" | "healthcare_worker" | "admin";
export type NotificationType =
  | "MISSED_DOSE"
  | "CHECKUP_REMINDER"
  | "CHECKUP_COMPLETE"
  | "ADVERSE_REACTION"
  | "CRITICAL_ALERT"
  | "TREATMENT_PHASE_COMPLETE"
  | "SYSTEM_MESSAGE";
export type NotificationStatus = "Unread" | "Read" | "Resolved";

export type TBDiagnosisStatus =
  | "presumptive"
  | "confirmed"
  | "ruled_out"
  | "dr_tb_detected";

export type TreatmentPhaseStatus =
  | "not_started"
  | "2HRZE"
  | "4HR"
  | "modified"
  | "paused"
  | "completed";

export type ReferralStatus =
  | "not_referred"
  | "referred_to_dr_tb_center"
  | "referred_to_specialized_care"
  | "referral_complete";

export type MonitoringStatus =
  | "stable"
  | "non_adherent"
  | "adr_monitoring"
  | "follow_up_missed"
  | "sputum_conversion_pending"
  | "critical";

export type SpecialPopulation =
  | "pediatric"
  | "elderly"
  | "pregnant"
  | "comorbid_diabetes"
  | "comorbid_hiv"
  | "comorbid_renal"
  | "comorbid_hepatic"
  | "comorbid_other";

export type TreatmentOutcome =
  | "cured"
  | "treatment_completed"
  | "treatment_failed"
  | "died"
  | "lost_to_follow_up"
  | "not_evaluated"
  | "ongoing";

/**
 * User entity
 */
export interface User extends BaseEntity {
  first_name: string;
  middle_name?: string;
  last_name: string;
  suffix?: string;
  sex: string;
  birth_date: Timestamp;
  email_address: string;
  contact_number?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  user_type: UserType;
}

/**
 * Patient entity
 */
export interface Patient extends BaseEntity {
  user_ref: DocumentReference;
  patient_type: string;
  tb_code: string;
  rank_ref?: DocumentReference;
  experience: number;

  // New fields for DS-TB workflow
  ds_tb_status: TBDiagnosisStatus;
  treatment_phase_status: TreatmentPhaseStatus;
  referral_status: ReferralStatus;
  monitoring_status: MonitoringStatus;
  special_population_flag?: SpecialPopulation;
  special_population_details?: string;

  // Symptoms tracking
  symptoms?: string[];

  // Additional diagnostic test results
  diagnostic_tests?: {
    smear?: { date: Timestamp; result: string };
    genexpert?: { date: Timestamp; result: string };
    cxr?: { date: Timestamp; result: string };
  };

  // Comorbidity information
  comorbidities?: {
    hiv?: { status: string; on_art: boolean; cd4_count?: number };
    diabetes?: { status: string; controlled: boolean; hba1c?: number };
    renal_disease?: { status: string; egfr?: number };
    hepatic_disease?: { status: string; details?: string };
  };

  // Treatment adherence summary
  adherence_summary?: {
    overall_rate: number;
    missed_doses_count: number;
    intervention_needed: boolean;
    last_intervention_date?: Timestamp;
  };

  // Dynamic populated fields
  patient_name?: string;
  rank_name?: string;
}

/**
 * Admin entity
 */
export interface Admin extends BaseEntity {
  user_ref: DocumentReference;
}

/**
 * Healthcare Worker entity
 */
export interface HealthcareWorker extends BaseEntity {
  user_ref: DocumentReference;
  facility_ref: DocumentReference;

  // Populated fields
  facility_name?: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Facility entity
 */
export interface Facility extends BaseEntity {
  name: string;
  address: string;
  city: string;
  province: string;
  contact_number: string;
}

/**
 * Screening entity
 */
export interface Screening extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  healthcare_worker_ref: DocumentReference;
  has_cough: boolean;
  has_unexplained_fever: boolean;
  has_unexplained_weightloss: boolean;
  has_nightsweats: boolean;
  additional_info?: string;
  scheduled_date: Timestamp;
  status: ScreeningStatus;
}

/**
 * Treatment Plan entity
 */
export interface TreatmentPlan extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  start_date: Timestamp;
  end_date: Timestamp;
  status: TreatmentStatus;
  prescribed_by?: DocumentReference; // Made optional as we now use prescribed_by_name
  notes?: string;
  relapse_reference_ref?: DocumentReference;
  current_weight: number;
  weight_band?: string;
  tablet_count?: number;
  is_adult_dosing?: boolean;
  outcome?: string;
  outcome_details?: Record<string, any>;
  // New prescription fields
  prescribed_by_name?: string;
  prescription_proof_url?: string;
  // Populated fields
  patient_name?: string;
  regimen_name?: string;
}

/**
 * Regimen entity
 */
export interface Regimen extends BaseEntity {
  name: string;
  description: string;
  recommended_duration_days: number;
  intensive_phase_duration_months: number;
  intensive_phase_medication_name: string;
}

/**
 * Treatment Phase entity
 */
export interface TreatmentPhase extends BaseEntity {
  treatment_plan_ref: DocumentReference;
  tb_code: string;
  phase_name: PhaseName;
  phase_number: number;
  start_date: Timestamp;
  end_date: Timestamp;
  treatment_status: PhaseStatus;
  description: string;
  outcome?: string;
  outcome_definition?: string;
}

/**
 * Medication Intake entity
 */
export interface MedicationIntake extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_phase_ref: DocumentReference;
  medication_name: string;
  dosage: string;
  intake_time: Timestamp;
  adherence_status: AdherenceStatus;
  video_url?: string;
  recorded_by?: DocumentReference;
}

/**
 * Lab Results entity
 */
export interface LabResult extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  test_type: TestType;
  result: string;
  test_date: Timestamp;
  tested_by: string;
  file_upload?: string;
}

/**
 * Adverse Reaction entity
 */
export interface AdverseReaction extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  medication_name: string;
  reaction_description: string;
  severity: ReactionSeverity;
  reported_by: DocumentReference;
  reported_at: Timestamp;
  action_taken?: string;
  resolution?: string;

  // New fields for enhanced adverse reaction handling
  triggered_regimen_modification: boolean;
  alternative_medication?: string;
  follow_up_date?: Timestamp;
  clinician_notes?: string;
  severity_grade?: number; // 1-5 based on CTCAE
  requires_hospitalization?: boolean;
  is_serious_adverse_event?: boolean;
}

/**
 * Patient Recovery Journey entity
 */
export interface PatientRecoveryJourney extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  recovery_score: number;
  recovery_subject: string;
  recovery_description: string;
}

/**
 * Patient Weights entity
 */
export interface PatientWeight extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  weight: number;
}

/**
 * Monthly Checkup entity
 */
export interface MonthlyCheckup extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  healthcare_worker_ref: DocumentReference;
  treatment_plan_ref?: DocumentReference;
  checkup_date: Timestamp;
  status: string; // "Pending", "Completed", etc.
  weight: number;
  symptom_review?: string;
  physical_exam_notes?: string;
  adherence_check?: string;
  side_effects?: string;
  labs_requested?: string;
  lab_results_summary?: string;
  nutrition_status?: string;
  mental_health_notes?: string;
  counseling_notes?: string;
  followup_plan?: string;
  next_checkup_date?: Timestamp;
  notes?: string;
  linked_reminder_id?: string;
  // New fields for required lab tests
  required_lab_tests?: string[];
  sputum_test_required?: boolean;
  sputum_test_reason?: string;
}

/**
 * Patient Timeline entity
 */
export interface PatientTimeline extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  info: string;
}

/**
 * TB Notification Form entity
 */
export interface TBNotificationForm extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  date_reported: Timestamp;
  reporting_unit: string;
  province: string;
  facility_ref: DocumentReference;
  classification: TBClassification;
  type_of_tb: TBType;
  method_of_diagnosis: string;
  hiv_status: HIVStatus;
  remarks?: string;
  reported_by: DocumentReference;
}

/**
 * TB Case History entity
 */
export interface TBCaseHistory extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  episode_number: number;
  classification: TBClassification;
  diagnosis_date: Timestamp;
  treatment_plan_ref: DocumentReference;
  outcome?: string;
  notes?: string;
}

/**
 * Reminder entity
 */
export interface Reminder extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  reminder_type: ReminderType;
  status: ReminderStatus;
  screening_ref?: DocumentReference;
  monthly_checkup_ref?: DocumentReference;
  medication_intake_ref?: DocumentReference;
  treatment_plan_ref?: DocumentReference;
  treatment_phase_ref?: DocumentReference;
  lab_result_ref?: DocumentReference;
  due_date: Timestamp;
  repeat_interval?: string;
  priority: ReminderPriority;
  message?: string;
  notes?: string;
  sent_at?: Timestamp;
  acknowledged_at?: Timestamp;
  completed_at?: Timestamp;
  medication_refill_ref?: DocumentReference;
  linked_table?: string;
  linked_id?: string;
}

/**
 * Rank entity
 */
export interface Rank extends BaseEntity {
  name: string;
  description: string;
  criteria: number;
}

/**
 * Voucher entity
 */
export interface Voucher extends BaseEntity {
  code: string;
  description: string;
  patient_ref: DocumentReference;
  reward_type: string;
  rank_ref: DocumentReference;
  is_redeemed: boolean;
  issued_at: Timestamp;
  redeemed_at?: Timestamp;
  remarks?: string;
}

/**
 * Treatment Progress entity
 */
export interface TreatmentProgress extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_plan_ref: DocumentReference;
  current_phase: PhaseName;
  total_expected_duration: number;
  days_completed: number;
  adherence_rate: number;
  weight_gain: number;
  lab_conversion: boolean;
  recovery_percentage: number;
  last_updated: Timestamp;
}

/**
 * Notification entity
 */
export interface Notification extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  triggered_by: NotificationTrigger;
  notification_type: NotificationType;
  related_intake_ref?: DocumentReference;
  notified_user_ref: DocumentReference;
  message: string;
  status: NotificationStatus;
  read_at?: Timestamp;
  resolved_at?: Timestamp;
}

/**
 * Regimen Modification entity
 */
export interface RegimenModification extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  previous_regimen_ref: DocumentReference;
  new_regimen_ref: DocumentReference;
  modification_reason: string;
  adverse_reaction_ref?: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  modification_date: Timestamp;
  notes: string;

  // Specific modification details
  drugs_removed?: string[];
  drugs_added?: string[];
  doses_adjusted?: {
    drug_name: string;
    previous_dose: string;
    new_dose: string;
  }[];
  duration_extended?: number; // Additional days

  // Populated fields
  patient_name?: string;
  healthcare_worker_name?: string;
  previous_regimen_name?: string;
  new_regimen_name?: string;
}

export interface MedicationRefill extends BaseEntity {
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_plan_ref: DocumentReference;
  healthcare_worker_ref: DocumentReference; // HW who scheduled or approved refill
  refill_date: Timestamp; // Date when the refill is due or was provided
  status: "Pending" | "Completed" | "Cancelled";
  medication_name: string;
  dosage: string;
  quantity_dispensed?: number;
  dispensed_by?: DocumentReference; // HW who dispensed
  dispensed_at?: Timestamp;
  notes?: string;
  image_proof_url?: string | null;
}
