/**
 * Notification Types and Constants
 * This file contains all the constants related to the notification system
 */

export const NOTIFICATION_TYPES = {
  // Medication related
  MISSED_DOSE: "MISSED_DOSE",
  MEDICATION_REMINDER: "MEDICATION_REMINDER",
  MEDICATION_REFILL: "MEDICATION_REFILL",

  // Weight and dosing related
  WEIGHT_BAND_CHANGE: "WEIGHT_BAND_CHANGE",
  WEIGHT_CHANGE: "WEIGHT_CHANGE",

  // Treatment phase related
  PHASE_COMPLETED: "PHASE_COMPLETED",
  PHASE_EVALUATION: "PHASE_EVALUATION",
  PHASE_TRANSITION: "PHASE_TRANSITION",
  TREATMENT_PHASE_CHANGE: "TREATMENT_PHASE_CHANGE",

  // Checkup related
  UPCOMING_CHECKUP: "UPCOMING_CHECKUP",
  MISSED_CHECKUP: "MISSED_CHECKUP",
  CHECKUP_REMINDER: "CHECKUP_REMINDER",
  CHECKUP_COMPLETE: "CHECKUP_COMPLETE",

  // Lab results related
  LAB_RESULTS: "LAB_RESULTS",
  LAB_RESULTS_AVAILABLE: "LAB_RESULTS_AVAILABLE",
  LAB_RESULT_AVAILABLE: "LAB_RESULT_AVAILABLE",
  SPUTUM_TEST_REQUIRED: "SPUTUM_TEST_REQUIRED",

  // Adverse reactions
  ADVERSE_REACTION: "ADVERSE_REACTION",
  CRITICAL_ALERT: "CRITICAL_ALERT",
  ADHERENCE_CONCERN: "ADHERENCE_CONCERN",
  ADHERENCE_ISSUE: "ADHERENCE_ISSUE",

  // Administrative
  TREATMENT_PLAN_CREATED: "TREATMENT_PLAN_CREATED",
  TREATMENT_COMPLETED: "TREATMENT_COMPLETED",
  TREATMENT_MILESTONE: "TREATMENT_MILESTONE",
  TREATMENT_PHASE_COMPLETE: "TREATMENT_PHASE_COMPLETE",
  SYSTEM_MESSAGE: "SYSTEM_MESSAGE",
  SYSTEM_ANNOUNCEMENT: "SYSTEM_ANNOUNCEMENT",
  SYSTEM_UPDATE: "SYSTEM_UPDATE",

  // Progress related
  PATIENT_PROGRESS: "PATIENT_PROGRESS",

  // Drug resistance related
  DR_TB_DETECTION: "DR_TB_DETECTION",
  DR_TB_REFERRAL: "DR_TB_REFERRAL",
} as const;

// Add camelCase versions of the notification types for compatibility
export const NOTIFICATION_TYPES_CAMEL_CASE = {
  MissedDose: "MissedDose",
  MedicationReminder: "MedicationReminder",
  MedicationRefill: "MedicationRefill",
  WeightBandChange: "WeightBandChange",
  WeightChange: "WeightChange",
  PhaseCompleted: "PhaseCompleted",
  PhaseEvaluation: "PhaseEvaluation",
  PhaseTransition: "PhaseTransition",
  TreatmentPhaseChange: "TreatmentPhaseChange",
  UpcomingCheckup: "UpcomingCheckup",
  UpcomingAppointment: "UpcomingAppointment",
  MissedCheckup: "MissedCheckup",
  CheckupReminder: "CheckupReminder",
  CheckupComplete: "CheckupComplete",
  LabResults: "LabResults",
  LabResultsAvailable: "LabResultsAvailable",
  LabResultAvailable: "LabResultAvailable",
  SputumTestRequired: "SputumTestRequired",
  SputumReEvaluation: "SputumReEvaluation",
  AdverseReaction: "AdverseReaction",
  CriticalAlert: "CriticalAlert",
  AdherenceConcern: "AdherenceConcern",
  AdherenceIssue: "AdherenceIssue",
  TreatmentPlanCreated: "TreatmentPlanCreated",
  TreatmentPlanUpdated: "TreatmentPlanUpdated",
  TreatmentCompleted: "TreatmentCompleted",
  TreatmentMilestone: "TreatmentMilestone",
  TreatmentPhaseComplete: "TreatmentPhaseComplete",
  SystemMessage: "SystemMessage",
  SystemUpdate: "SystemUpdate",
  SystemAnnouncement: "SystemAnnouncement",
  PatientProgress: "PatientProgress",
  DrTbDetection: "DrTbDetection",
  DrTbReferral: "DrTbReferral",
  RefillReminder: "RefillReminder",
} as const;

// Combined type for both UPPERCASE and camelCase notification types
export type NotificationType =
  | (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES]
  | (typeof NOTIFICATION_TYPES_CAMEL_CASE)[keyof typeof NOTIFICATION_TYPES_CAMEL_CASE]
  | "SYSTEM_MESSAGE"; // Explicitly add SYSTEM_MESSAGE to fix type error

/**
 * Priority levels for notifications
 */
export const NOTIFICATION_PRIORITY = {
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
} as const;

export type NotificationPriority =
  (typeof NOTIFICATION_PRIORITY)[keyof typeof NOTIFICATION_PRIORITY];

/**
 * Map notification types to priority levels
 */
export const NOTIFICATION_TYPE_TO_PRIORITY: Record<
  string,
  NotificationPriority
> = {
  // High priority
  MISSED_DOSE: NOTIFICATION_PRIORITY.HIGH,
  ADVERSE_REACTION: NOTIFICATION_PRIORITY.HIGH,
  CRITICAL_ALERT: NOTIFICATION_PRIORITY.HIGH,
  DR_TB_DETECTION: NOTIFICATION_PRIORITY.HIGH,
  ADHERENCE_CONCERN: NOTIFICATION_PRIORITY.HIGH,

  // Medium priority
  WEIGHT_BAND_CHANGE: NOTIFICATION_PRIORITY.MEDIUM,
  PHASE_EVALUATION: NOTIFICATION_PRIORITY.MEDIUM,
  PHASE_TRANSITION: NOTIFICATION_PRIORITY.MEDIUM,
  MISSED_CHECKUP: NOTIFICATION_PRIORITY.MEDIUM,
  SPUTUM_TEST_REQUIRED: NOTIFICATION_PRIORITY.MEDIUM,
  DR_TB_REFERRAL: NOTIFICATION_PRIORITY.MEDIUM,
  TREATMENT_MILESTONE: NOTIFICATION_PRIORITY.MEDIUM,
  PATIENT_PROGRESS: NOTIFICATION_PRIORITY.MEDIUM,

  // Low priority
  MEDICATION_REMINDER: NOTIFICATION_PRIORITY.LOW,
  MEDICATION_REFILL: NOTIFICATION_PRIORITY.LOW,
  PHASE_COMPLETED: NOTIFICATION_PRIORITY.LOW,
  UPCOMING_CHECKUP: NOTIFICATION_PRIORITY.LOW,
  CHECKUP_REMINDER: NOTIFICATION_PRIORITY.LOW,
  LAB_RESULTS: NOTIFICATION_PRIORITY.LOW,
  LAB_RESULTS_AVAILABLE: NOTIFICATION_PRIORITY.LOW,
  TREATMENT_PLAN_CREATED: NOTIFICATION_PRIORITY.LOW,
  TREATMENT_COMPLETED: NOTIFICATION_PRIORITY.LOW,
  CHECKUP_COMPLETE: NOTIFICATION_PRIORITY.LOW,
  TREATMENT_PHASE_COMPLETE: NOTIFICATION_PRIORITY.LOW,
  SYSTEM_MESSAGE: NOTIFICATION_PRIORITY.LOW,

  // CamelCase versions
  MissedDose: NOTIFICATION_PRIORITY.HIGH,
  AdherenceIssue: NOTIFICATION_PRIORITY.HIGH,
  AdherenceConcern: NOTIFICATION_PRIORITY.HIGH,
  AdverseReaction: NOTIFICATION_PRIORITY.HIGH,
  CriticalAlert: NOTIFICATION_PRIORITY.HIGH,
  DrTbDetection: NOTIFICATION_PRIORITY.HIGH,

  WeightChange: NOTIFICATION_PRIORITY.MEDIUM,
  PhaseEvaluation: NOTIFICATION_PRIORITY.MEDIUM,
  PhaseTransition: NOTIFICATION_PRIORITY.MEDIUM,
  MissedCheckup: NOTIFICATION_PRIORITY.MEDIUM,
  SputumTestRequired: NOTIFICATION_PRIORITY.MEDIUM,
  DrTbReferral: NOTIFICATION_PRIORITY.MEDIUM,
  TreatmentMilestone: NOTIFICATION_PRIORITY.MEDIUM,
  PatientProgress: NOTIFICATION_PRIORITY.MEDIUM,

  MedicationReminder: NOTIFICATION_PRIORITY.LOW,
  MedicationRefill: NOTIFICATION_PRIORITY.LOW,
  PhaseCompleted: NOTIFICATION_PRIORITY.LOW,
  UpcomingCheckup: NOTIFICATION_PRIORITY.LOW,
  CheckupReminder: NOTIFICATION_PRIORITY.LOW,
  LabResults: NOTIFICATION_PRIORITY.LOW,
  LabResultsAvailable: NOTIFICATION_PRIORITY.LOW,
  TreatmentPlanCreated: NOTIFICATION_PRIORITY.LOW,
  TreatmentCompleted: NOTIFICATION_PRIORITY.LOW,
  CheckupComplete: NOTIFICATION_PRIORITY.LOW,
  TreatmentPhaseComplete: NOTIFICATION_PRIORITY.LOW,
  SystemMessage: NOTIFICATION_PRIORITY.LOW,
};

/**
 * Status types for notifications
 */
export const NOTIFICATION_STATUS = {
  UNREAD: "Unread",
  READ: "Read",
  RESOLVED: "Resolved",
};

export type NotificationStatus = "Unread" | "Read" | "Resolved";

/**
 * Convert snake_case notification type to camelCase
 */
export function snakeToCamelNotificationType(type: string): string {
  // If already camelCase, return as is
  if (Object.values(NOTIFICATION_TYPES_CAMEL_CASE).includes(type as any)) {
    return type;
  }

  // Convert SNAKE_CASE to CamelCase
  const camelCase = type
    .toLowerCase()
    .replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

  // Capitalize first letter
  return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
}

/**
 * Convert camelCase notification type to SNAKE_CASE
 */
export function camelToSnakeNotificationType(type: string): string {
  // If already SNAKE_CASE, return as is
  if (Object.values(NOTIFICATION_TYPES).includes(type as any)) {
    return type;
  }

  // Convert CamelCase to SNAKE_CASE
  return type
    .replace(/([A-Z])/g, "_$1")
    .toUpperCase()
    .replace(/^_/, "");
}

/**
 * Get a safe notification type that's guaranteed to be in NOTIFICATION_TYPES or NOTIFICATION_TYPES_CAMEL_CASE
 */
export function getSafeNotificationType(
  type: string | undefined
): NotificationType {
  if (!type) return NOTIFICATION_TYPES.SYSTEM_MESSAGE;

  // Check if the type exists in NOTIFICATION_TYPES
  const notificationTypeValues = Object.values(NOTIFICATION_TYPES);
  if (notificationTypeValues.includes(type as any)) {
    return type as NotificationType;
  }

  // Check if the type exists in NOTIFICATION_TYPES_CAMEL_CASE
  const camelCaseValues = Object.values(NOTIFICATION_TYPES_CAMEL_CASE);
  if (camelCaseValues.includes(type as any)) {
    return type as NotificationType;
  }

  // Try to convert from snake_case to camelCase and check again
  const camelType = snakeToCamelNotificationType(type);
  if (camelCaseValues.includes(camelType as any)) {
    return camelType as NotificationType;
  }

  // Try to convert from camelCase to snake_case and check again
  const snakeType = camelToSnakeNotificationType(type);
  if (notificationTypeValues.includes(snakeType as any)) {
    return snakeType as NotificationType;
  }

  // Special case for "SystemUpdate" which might be used in the codebase
  if (type === "SystemUpdate" || type === "SYSTEM_UPDATE") {
    return "SystemUpdate" as NotificationType;
  }

  // Special case for "AdherenceIssue" which might be used in the codebase
  if (type === "AdherenceIssue" || type === "ADHERENCE_ISSUE") {
    return "AdherenceIssue" as NotificationType;
  }

  // Return a default type if not found
  console.warn(
    `Unknown notification type: ${type}, defaulting to SYSTEM_MESSAGE`
  );
  return NOTIFICATION_TYPES.SYSTEM_MESSAGE;
}

/**
 * Get a human-readable label from a notification type
 */
export function getNotificationTypeLabel(
  type: NotificationType | string | undefined
): string {
  if (!type) return "System Message";

  // Remove leading underscore if present
  const cleanType =
    typeof type === "string" && type.startsWith("_") ? type.substring(1) : type;

  // Map known types to friendly labels
  const typeMap: Record<string, string> = {
    // SNAKE_CASE versions
    MISSED_DOSE: "Missed Dose",
    MEDICATION_REMINDER: "Medication Reminder",
    MEDICATION_REFILL: "Medication Refill",
    WEIGHT_BAND_CHANGE: "Weight Band Change",
    PHASE_COMPLETED: "Phase Completed",
    PHASE_EVALUATION: "Phase Evaluation",
    PHASE_TRANSITION: "Phase Transition",
    TREATMENT_PHASE_CHANGE: "Phase Transition",
    UPCOMING_CHECKUP: "Upcoming Checkup",
    MISSED_CHECKUP: "Missed Checkup",
    CHECKUP_REMINDER: "Checkup Reminder",
    LAB_RESULTS: "Lab Results",
    LAB_RESULT_AVAILABLE: "Lab Results",
    SPUTUM_TEST_REQUIRED: "Sputum Test Required",
    ADVERSE_REACTION: "Adverse Reaction",
    CRITICAL_ALERT: "Critical Alert",
    TREATMENT_PLAN_CREATED: "Treatment Plan Created",
    TREATMENT_COMPLETED: "Treatment Completed",
    DR_TB_DETECTION: "Drug-Resistant TB Detection",
    DR_TB_REFERRAL: "Drug-Resistant TB Referral",
    SYSTEM_MESSAGE: "System Message",
    SYSTEM_ANNOUNCEMENT: "System Announcement",
    ADHERENCE_ISSUE: "Adherence Issue",

    // camelCase versions
    MissedDose: "Missed Dose",
    MedicationReminder: "Medication Reminder",
    RefillReminder: "Medication Refill",
    WeightBandChange: "Weight Band Change",
    PhaseCompleted: "Phase Completed",
    PhaseEvaluation: "Phase Evaluation",
    TreatmentPhaseChange: "Phase Transition",
    UpcomingAppointment: "Upcoming Checkup",
    MissedCheckup: "Missed Checkup",
    CheckupReminder: "Checkup Reminder",
    LabResultAvailable: "Lab Results",
    SputumReEvaluation: "Sputum Test Required",
    AdverseReaction: "Adverse Reaction",
    CriticalAlert: "Critical Alert",
    TreatmentPlanCreated: "Treatment Plan Created",
    TreatmentPlanUpdated: "Treatment Plan Updated",
    TreatmentCompleted: "Treatment Completed",
    SystemUpdate: "System Message",
    SystemAnnouncement: "System Announcement",
    AdherenceIssue: "Adherence Issue",
    WeightChange: "Weight Change",
  };

  // Try to find the label in the type map (case-insensitive search)
  const upperCaseType =
    typeof cleanType === "string" ? cleanType.toUpperCase() : "";
  for (const [key, value] of Object.entries(typeMap)) {
    if (key.toUpperCase() === upperCaseType) {
      return value;
    }
  }

  // Otherwise, prettify the string (e.g., camelCase or SNAKE_CASE)
  if (typeof cleanType === "string") {
    return cleanType
      .replace(/_/g, " ")
      .replace(/([A-Z])/g, " $1")
      .replace(/\s+/g, " ")
      .replace(/^./, (str) => str.toUpperCase())
      .trim();
  }

  return "Unknown";
}

/**
 * Get a human-readable description for a notification type
 */
export function getNotificationTypeDescription(
  type: NotificationType | string | undefined
): string {
  if (!type) return "System notification";

  // Remove leading underscore if present
  const cleanType =
    typeof type === "string" && type.startsWith("_") ? type.substring(1) : type;

  // First, try to match against known types in NOTIFICATION_TYPES
  if (typeof cleanType === "string") {
    switch (cleanType) {
      case NOTIFICATION_TYPES.MISSED_DOSE:
        return "Patient missed a scheduled medication dose";
      case NOTIFICATION_TYPES.CRITICAL_ALERT:
        return "Critical situation requiring immediate attention";
      case NOTIFICATION_TYPES.ADVERSE_REACTION:
        return "Patient reported an adverse reaction to medication";
      case NOTIFICATION_TYPES.CHECKUP_REMINDER:
        return "Reminder for an upcoming monthly checkup";
      case NOTIFICATION_TYPES.PHASE_COMPLETED:
        return "A treatment phase has been completed";
      case NOTIFICATION_TYPES.WEIGHT_BAND_CHANGE:
        return "Patient weight has changed requiring dosage adjustment";
      case NOTIFICATION_TYPES.PHASE_EVALUATION:
        return "Sputum re-evaluation required for phase transition";
      case NOTIFICATION_TYPES.PHASE_TRANSITION:
        return "Treatment phase has changed";
      case NOTIFICATION_TYPES.LAB_RESULTS:
        return "New lab results are available";
      case NOTIFICATION_TYPES.MISSED_CHECKUP:
        return "Missed checkup reminder";
      case NOTIFICATION_TYPES.UPCOMING_CHECKUP:
        return "Upcoming checkup reminder";
      case NOTIFICATION_TYPES.SPUTUM_TEST_REQUIRED:
        return "Sputum test required";
      case NOTIFICATION_TYPES.TREATMENT_PLAN_CREATED:
        return "Treatment plan created";
      case NOTIFICATION_TYPES.TREATMENT_COMPLETED:
        return "Treatment completed";
      case NOTIFICATION_TYPES.DR_TB_DETECTION:
        return "TB detection";
      case NOTIFICATION_TYPES.DR_TB_REFERRAL:
        return "TB referral";
    }

    // Additional types not in NOTIFICATION_TYPES
    const upperCaseType = cleanType.toUpperCase();
    switch (upperCaseType) {
      case "TREATMENT_PHASE_CHANGE":
        return "Treatment phase has changed";
      case "LAB_RESULT_AVAILABLE":
        return "New lab results are available";
      case "SYSTEM_ANNOUNCEMENT":
        return "System announcement";
      case "ADHERENCE_ISSUE":
        return "Patient has medication adherence issues";
      case "MEDICATION_REMINDER":
        return "Reminder to take scheduled medication";
    }
  }

  return "Unknown notification type";
}
