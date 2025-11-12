/**
 * Collection Names Update Script
 *
 * This script helps standardize Firestore collection names across the codebase.
 * It provides a reference for developers to ensure consistent usage of collection names.
 */

// Standard collection names to use throughout the application
const STANDARD_COLLECTIONS = {
  ADMIN: "admin",
  ADVERSE_REACTION: "adverse_reaction",
  ADVERSE_REACTION_STATS: "adverse_reaction_stats",
  DASHBOARD_STATS: "dashboard_stats",
  DOTS_SESSION: "dots_session",
  FACILITY: "facility",
  HEALTHCARE_WORKER: "healthcare_worker",
  LAB_RESULTS: "lab_results",
  MEDICATION_INTAKES: "medication_intakes",
  MEDICATION_REFILLS: "medication_refills",
  MONTHLY_CHECKUP: "monthly_checkup",
  NOTIFICATIONS: "notifications",
  PATIENT_TIMELINE: "patient_timeline",
  PATIENT_WEIGHTS: "patient_weights",
  PATIENTS: "patients",
  RANK: "rank",
  REGIMENS: "regimens",
  REGIONAL_TB_DATA: "regional_tb_data",
  REMINDERS: "reminders",
  SCREENING: "screening",
  TB_CASE_HISTORY: "tb_case_history",
  TB_NOTIFICATION_FORM: "tb_notification_form",
  TREATMENT_PHASES: "treatment_phases",
  TREATMENT_PLAN: "treatment_plan",
  TREATMENT_PROGRESS: "treatment_progress",
  USERS: "users",
};

// Map of incorrect collection names to their standardized versions
const COLLECTION_NAME_MAPPING = {
  // Singular vs plural inconsistencies
  patient: "patients",
  patients: "patients",
  healthcare_workers: "healthcare_worker",
  healthcare_worker: "healthcare_worker",
  users: "users",
  user: "users",
  treatment_plans: "treatment_plan",
  treatment_plan: "treatment_plan",
  medication_intake: "medication_intakes",
  medication_intakes: "medication_intakes",
  reminders: "reminders",
  reminder: "reminders",
  regimen: "regimens",
  regimens: "regimens",
  rank: "rank",
  ranks: "rank",
  treatment_phases: "treatment_phases",
  treatment_phase: "treatment_phases",
  tb_notification_forms: "tb_notification_form",
  tb_notification_form: "tb_notification_form",
  patient_timeline: "patient_timeline",
  timeline: "patient_timeline",
  screening_results: "screening", // Mapping non-standard collection
  patient_weights: "patient_weights",
  patient_weight: "patient_weights",
  screening: "screening",
  lab_results: "lab_results",
  doctors_session: "dots_session", // Correcting typo
  dots_session: "dots_session",
  facility: "facility",
  facilities: "facility",
  monthly_checkup: "monthly_checkup",
  monthly_checkups: "monthly_checkup",
  adverse_reaction: "adverse_reaction",
  adverse_reactions: "adverse_reaction",
  notifications: "notifications",
  notification: "notifications",
  admin: "admin",
  admins: "admin",
  tb_case_history: "tb_case_history",
  treatment_progress: "treatment_progress",
  medication_refills: "medication_refills",
  medication_refill: "medication_refills",
};

/**
 * Usage Instructions:
 *
 * 1. Import the COLLECTIONS constant from @/lib/constants/collections.ts
 *    Example: import { COLLECTIONS } from "@/lib/constants/collections";
 *
 * 2. Replace direct collection string references with constant:
 *    Before: collection(db, "patient")
 *    After:  collection(db, COLLECTIONS.PATIENTS)
 *
 * 3. Standardize collection references in doc() calls:
 *    Before: doc(db, "treatment_plans", planId)
 *    After:  doc(db, COLLECTIONS.TREATMENT_PLAN, planId)
 *
 * 4. Ensure collection name constants are used consistently in queries:
 *    Example: query(collection(db, COLLECTIONS.MEDICATION_INTAKES), where(...))
 *
 * This script is a reference only. The actual updates must be made in source files.
 */

// Export for reference by other tools
module.exports = {
  STANDARD_COLLECTIONS,
  COLLECTION_NAME_MAPPING,
};
