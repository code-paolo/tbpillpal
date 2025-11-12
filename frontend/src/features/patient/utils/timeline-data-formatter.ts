import { format } from "date-fns";

/**
 * Types of events in a patient's TB treatment journey
 */
export type TimelineEventType =
  | "Screening"
  | "Treatment"
  | "Checkup"
  | "Lab"
  | "MedicationChange"
  | "AdverseReaction";

/**
 * Status of the patient's condition at a timeline event
 */
export type ProgressStatus =
  | "Stable"
  | "Getting Better"
  | "Improving"
  | "Nothing Changed"
  | "Worse"
  | "Declining";

/**
 * A single event in the patient's treatment timeline
 */
export interface TimelineEvent {
  date: string;
  time?: string;
  type: TimelineEventType;
  description: string;
  status: ProgressStatus;
  flag?: "Start" | "Latest" | string;
}

/**
 * Format a date object for display in the timeline
 */
export function formatTimelineDate(date: Date): string {
  return format(date, "MMM d, yyyy");
}

/**
 * Format a time for display in the timeline
 */
export function formatTimelineTime(date: Date): string {
  return format(date, "h:mm a");
}

/**
 * Generate a formatted screening event for the timeline
 */
export function createScreeningEvent(
  date: Date,
  symptoms: string[],
  status: ProgressStatus = "Stable"
): TimelineEvent {
  return {
    date: formatTimelineDate(date),
    time: formatTimelineTime(date),
    type: "Screening",
    description: `Initial TB screening: ${
      symptoms.length
    } symptoms detected (${symptoms.join(", ")}).`,
    status,
    flag: "Start",
  };
}

/**
 * Generate a formatted treatment initiation event
 */
export function createTreatmentStartEvent(
  date: Date,
  regimen: string,
  duration: string,
  status: ProgressStatus = "Stable"
): TimelineEvent {
  return {
    date: formatTimelineDate(date),
    time: formatTimelineTime(date),
    type: "Treatment",
    description: `Treatment initiated with ${regimen}. Expected duration: ${duration}.`,
    status,
  };
}

/**
 * Generate a formatted checkup event
 */
export function createCheckupEvent(
  date: Date,
  checkupNumber: number,
  weight: number,
  symptoms: string,
  labResults: string,
  status: ProgressStatus,
  isLatest = false
): TimelineEvent {
  return {
    date: formatTimelineDate(date),
    time: formatTimelineTime(date),
    type: "Checkup",
    description: `Monthly checkup #${checkupNumber}: Weight: ${weight} kg | Symptoms: ${
      symptoms || "None reported"
    } | Lab results: ${labResults || "None available"}`,
    status,
    flag: isLatest ? "Latest" : undefined,
  };
}

/**
 * Generate a formatted lab result event
 */
export function createLabResultEvent(
  date: Date,
  testType: string,
  result: string,
  status: ProgressStatus
): TimelineEvent {
  return {
    date: formatTimelineDate(date),
    time: formatTimelineTime(date),
    type: "Lab",
    description: `${testType} test result: ${result}`,
    status,
  };
}

/**
 * Generate a formatted adverse reaction event
 */
export function createAdverseReactionEvent(
  date: Date,
  reaction: string,
  severity: string,
  status: ProgressStatus = "Worse"
): TimelineEvent {
  return {
    date: formatTimelineDate(date),
    time: formatTimelineTime(date),
    type: "AdverseReaction",
    description: `Adverse reaction reported: ${reaction}. Severity: ${severity}`,
    status,
  };
}

/**
 * Determine a status based on weight change
 */
export function determineWeightStatus(
  previousWeight: number,
  currentWeight: number,
  isInitialPhase: boolean
): ProgressStatus {
  if (!previousWeight) return "Stable";

  const weightChange = currentWeight - previousWeight;

  // For initial phase, any weight gain is positive
  if (isInitialPhase) {
    if (weightChange > 1) return "Improving";
    if (weightChange > 0) return "Getting Better";
    if (weightChange < -1) return "Declining";
    if (weightChange < 0) return "Worse";
    return "Stable";
  }

  // For continuation phase, expect more weight gain
  if (weightChange > 2) return "Improving";
  if (weightChange > 0.5) return "Getting Better";
  if (weightChange < -1) return "Declining";
  if (weightChange < 0) return "Worse";
  return "Nothing Changed";
}

/**
 * Determine overall status based on combined factors (symptoms, weight, lab results)
 */
export function determineOverallStatus(factors: {
  weightStatus?: ProgressStatus;
  symptomsImproved?: boolean;
  labResultsPositive?: boolean;
}): ProgressStatus {
  const { weightStatus, symptomsImproved, labResultsPositive } = factors;

  // If all factors are positive
  if (
    (weightStatus === "Improving" || weightStatus === "Getting Better") &&
    symptomsImproved &&
    labResultsPositive
  ) {
    return "Improving";
  }

  // If all factors are negative
  if (
    (weightStatus === "Declining" || weightStatus === "Worse") &&
    !symptomsImproved &&
    !labResultsPositive
  ) {
    return "Declining";
  }

  // If weight is improving but other factors aren't clearly positive
  if (weightStatus === "Improving" || weightStatus === "Getting Better") {
    return "Getting Better";
  }

  // If weight is declining but other factors aren't clearly negative
  if (weightStatus === "Declining" || weightStatus === "Worse") {
    return "Worse";
  }

  // Default to stable
  return "Stable";
}
