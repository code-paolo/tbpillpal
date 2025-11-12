/**
 * Monthly Checkup Processor Service
 *
 * This service handles the processing of completed monthly checkups,
 * determining if phase transitions are needed and executing them.
 */
import { DocumentReference, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { getDoc, doc } from "firebase/firestore";
import { MonthlyCheckup } from "@/features/monthly-checkups/types/monthly-checkup-types";

import { phaseTransitionEngine } from "../treatment-plan/services/phase-transition-engine";
import { monthlyCheckupService } from "./monthly-checkup-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";

export interface CompletedCheckupData {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  checkup_month: number;
  checkup_date: Timestamp;
  sputum_result?: "negative" | "positive";
  treatment_plan_ref: DocumentReference;
  healthcare_worker_ref?: DocumentReference;
  weight?: number;
  is_critical_checkpoint?: boolean;
  required_for_phase?: string;
}

/**
 * Service for processing completed monthly checkups
 */
export const monthlyCheckupProcessorService = {
  /**
   * Process a completed monthly checkup and execute any needed phase transitions
   *
   * @param checkupId ID of the completed checkup
   * @returns Result of the processing operation
   */
  async processCompletedCheckup(checkupId: string): Promise<{
    success: boolean;
    message: string;
    phaseTransition?: {
      occurred: boolean;
      fromPhase?: string;
      toPhase?: string;
    };
  }> {
    try {
      console.log(`Processing completed checkup: ${checkupId}`);

      // Get the checkup data
      const checkup = await monthlyCheckupService.getMonthlyCheckupById(
        checkupId
      );
      if (!checkup) {
        return {
          success: false,
          message: "Checkup not found",
        };
      }

      // Skip if checkup is not completed
      if (checkup.status !== "Completed") {
        return {
          success: false,
          message: `Checkup is not completed, current status: ${checkup.status}`,
        };
      }

      // Get treatment plan data
      const treatmentPlanRef = checkup.treatment_plan_ref;
      if (!treatmentPlanRef) {
        return {
          success: false,
          message: "Checkup has no associated treatment plan",
        };
      }

      const treatmentPlanDoc = await getDoc(treatmentPlanRef);
      if (!treatmentPlanDoc.exists()) {
        return {
          success: false,
          message: "Associated treatment plan not found",
        };
      }

      const treatmentPlan = treatmentPlanDoc.data();

      // Get the current phase information
      const currentPhaseName = treatmentPlan.current_phase || "intensive";
      const checkupDoc = checkup as MonthlyCheckup;

      const phaseMonth = this._calculatePhaseRelativeMonth(
        checkupDoc,
        currentPhaseName,
        treatmentPlan.phases || [],
        treatmentPlan.start_date.toDate()
      );

      console.log(
        `Current phase: ${currentPhaseName}, Phase relative month: ${phaseMonth}`
      );

      // Evaluate if phase transition is needed
      const transitionResult =
        await phaseTransitionEngine.evaluatePhaseTransition(
          treatmentPlanDoc.id,
          currentPhaseName,
          phaseMonth,
          (checkup as any).sputum_result as "negative" | "positive" | undefined
        );

      console.log("Phase transition evaluation result:", transitionResult);

      // If transition is required, execute it
      if (transitionResult.transitionRequired && transitionResult.nextPhase) {
        console.log(
          `Executing phase transition to: ${transitionResult.nextPhase}`
        );

        const executionResult = await phaseTransitionEngine.executeTransition(
          transitionResult,
          treatmentPlanDoc.id,
          checkup.patient_ref,
          checkup.tb_code,
          checkup.checkup_date.toDate(),
          currentPhaseName
        );

        if (executionResult.success) {
          // Record the transition in the timeline
          await phaseTransitionEngine.recordPhaseTransition(
            checkup.patient_ref,
            checkup.tb_code,
            currentPhaseName,
            transitionResult.nextPhase,
            checkupId,
            executionResult.message
          );

          return {
            success: true,
            message: executionResult.message,
            phaseTransition: {
              occurred: true,
              fromPhase: currentPhaseName,
              toPhase: transitionResult.nextPhase,
            },
          };
        } else {
          return {
            success: false,
            message: executionResult.message,
            phaseTransition: {
              occurred: false,
            },
          };
        }
      }

      // No transition needed
      return {
        success: true,
        message:
          transitionResult.message ||
          "Checkup processed, no phase transition required",
        phaseTransition: {
          occurred: false,
        },
      };
    } catch (error) {
      console.error("Error processing completed checkup:", error);
      return {
        success: false,
        message: `Failed to process checkup: ${error.message}`,
      };
    }
  },

  /**
   * Calculate the month number relative to the current phase
   * This helps determine where we are in the phase for transition decisions
   *
   * @param checkupDoc The full checkup document
   * @param currentPhaseName The current treatment phase
   * @param phases Array of treatment phases
   * @param overallTreatmentStartDate The overall treatment start date
   * @returns The month number relative to the current phase
   */
  _calculatePhaseRelativeMonth(
    checkupDoc: MonthlyCheckup,
    currentPhaseName: string,
    phases: Array<{
      phase_name: string;
      start_date: Timestamp;
      end_date: Timestamp;
      status?: string;
    }>,
    overallTreatmentStartDate: Date
  ): number {
    // Priority 1: Use metadata if available (most reliable for new checkups)
    if (checkupDoc.metadata?.phase_relative_month) {
      console.log(
        "Calculating phase month using checkup.metadata.phase_relative_month: %d",
        checkupDoc.metadata.phase_relative_month
      );
      return checkupDoc.metadata.phase_relative_month;
    }

    // Priority 2: Use direct field if available (for slightly older checkups where metadata might not have it yet)
    if (checkupDoc.phase_relative_month) {
      console.log(
        "Calculating phase month using checkup.phase_relative_month: %d",
        checkupDoc.phase_relative_month
      );
      return checkupDoc.phase_relative_month;
    }

    console.log(
      "Falling back to date-based phase month calculation for phase: %s",
      currentPhaseName
    );

    // Find the most recent instance of the current phase that has started before or on the checkup date
    const relevantPhaseInstances = phases
      .filter(
        (p) =>
          p.phase_name === currentPhaseName &&
          p.start_date.toDate() <= checkupDoc.checkup_date.toDate()
      )
      .sort(
        (a, b) =>
          b.start_date.toDate().getTime() - a.start_date.toDate().getTime()
      );

    let phaseStartDate: Date;

    if (relevantPhaseInstances.length > 0) {
      phaseStartDate = relevantPhaseInstances[0].start_date.toDate();
      console.log(
        "Found active phase instance '%s' starting on: %s",
        currentPhaseName,
        phaseStartDate.toISOString()
      );
    } else {
      // Fallback for cases where phase might not be in the array (e.g., initial intensive phase before array is populated)
      // Or if it's a very old record prior to detailed phase tracking in the treatmentPlan.phases array.
      console.warn(
        "Could not find a specific start date for phase '%s' in treatmentPlan.phases. Using overall treatment start date as a fallback or checkup creation date if very old.",
        currentPhaseName
      );
      // If the current phase is the very first phase (e.g. 'intensive' and no history), its start date is the treatment plan start date.
      // For other phases, this fallback might be less accurate.
      phaseStartDate = overallTreatmentStartDate;
      // A more robust fallback could be to use the checkup's creation date if it's an old record and phaseStartDate seems off,
      // but that adds complexity. For now, overallTreatmentStartDate is a simpler fallback.
      if (phases.length === 0 && currentPhaseName === "intensive") {
        phaseStartDate = overallTreatmentStartDate;
      } else if (relevantPhaseInstances.length === 0 && phases.length > 0) {
        // If there are phases, but not for the current one, it implies an issue or an older record.
        // Defaulting to the overall treatment start date might be the best guess.
        phaseStartDate = overallTreatmentStartDate;
        console.log(
          "No specific phase instance, using overall treatment start: %s",
          phaseStartDate.toISOString()
        );
      } else {
        // If no phases and not initial intensive, this is an edge case.
        // Default to the checkup date itself, resulting in month 1. This is a last resort.
        phaseStartDate = checkupDoc.checkup_date.toDate();
        console.log(
          "No phase instance and not initial intensive, using checkup date as phase start: %s",
          phaseStartDate.toISOString()
        );
      }
    }

    const checkupDate = checkupDoc.checkup_date.toDate();

    // Calculate difference in days, then convert to months (approx 30 days/month)
    // Add 1 because months are 1-indexed
    const diffInMilliseconds = checkupDate.getTime() - phaseStartDate.getTime();
    const diffInDays = diffInMilliseconds / (1000 * 60 * 60 * 24);
    const relativeMonth = Math.floor(diffInDays / 30) + 1; // Simple 30-day month approximation

    console.log(
      "Calculated relative month: %d (Days diff: %d)",
      relativeMonth,
      diffInDays
    );
    return relativeMonth > 0 ? relativeMonth : 1; // Ensure at least 1
  },
};

/**
 * Hook up to the existing checkup submission workflow
 */
export async function processMonthlyCheckupSubmission(
  checkupId: string
): Promise<void> {
  const result = await monthlyCheckupProcessorService.processCompletedCheckup(
    checkupId
  );

  console.log(`Checkup processing result: ${result.message}`);

  if (result.phaseTransition?.occurred) {
    console.log(
      `Phase transition occurred: ${result.phaseTransition.fromPhase} → ${result.phaseTransition.toPhase}`
    );
  }
}
