/**
 * Phase Transition Engine Service
 *
 * This service handles the logic for TB treatment phase transitions.
 * It evaluates when a patient should transition from one phase to another
 * based on checkup results and executes the appropriate transition actions.
 */

import {
  DocumentReference,
  Timestamp,
  doc,
  getDoc,
  getDocs,
  query,
  collection,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  TREATMENT_PHASE_CONFIG,
  PhaseTransitionResult,
} from "../config/phase-transition-config";

// Import necessary services
import { continuationPhaseService } from "./continuation-phase-service";
import { intensivePhaseExtensionService } from "./intensive-phase-extension-service";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { treatmentPlanService } from "../treatment-plan-service";

// Treatment completion and failure services will need to be implemented
import { treatmentCompletionService } from "../treatment-completion/treatment-completion-service";
import { treatmentFailureService } from "../treatment-failure/treatment-failure-service";

/**
 * Phase Transition Engine
 *
 * Evaluates and executes treatment phase transitions based on checkup results
 */
export class PhaseTransitionEngine {
  /**
   * Helper method to evaluate phase transition with a given config
   * Used for case-insensitive fallback matching
   */
  private _evaluateWithConfig(
    phaseConfig: any,
    phaseName: string,
    checkupMonth: number,
    sputumResult?: "negative" | "positive"
  ): PhaseTransitionResult {
    console.log(
      `Evaluating phase transition for ${phaseName}, month ${checkupMonth} with config:`,
      phaseConfig
    );

    // Special case for Month 6 in continuation phase
    if (phaseName.toLowerCase() === "continuation" && checkupMonth === 6) {
      console.log("🔍 SPECIAL CASE: Month 6 in continuation phase detected");

      if (sputumResult === "negative") {
        console.log("✅ Month 6 negative sputum result - treatment completion");
        return {
          transitionRequired: true,
          nextPhase: "completed",
          action: "completeTreatment",
          message:
            "Treatment completed successfully with negative sputum at Month 6",
        };
      } else if (sputumResult === "positive") {
        console.log("❌ Month 6 positive sputum result - treatment failure");
        return {
          transitionRequired: true,
          nextPhase: "treatment_failure",
          action: "markTreatmentFailure",
          message: "Treatment failed due to positive sputum at Month 6",
        };
      }
    }

    // Find the checkup configuration for this month
    const checkupConfig = phaseConfig.requiredCheckups?.find(
      (c: any) => c.month === checkupMonth
    );

    if (!checkupConfig) {
      console.log(
        `No checkup config found for month ${checkupMonth} in phase ${phaseName}`
      );
      return {
        transitionRequired: false,
        message: `Month ${checkupMonth} is not a transition point for ${phaseName} phase`,
      };
    }

    // If no transition criteria defined, no transition needed
    if (!checkupConfig.transitionCriteria) {
      return {
        transitionRequired: false,
        message: `No transition criteria defined for month ${checkupMonth} in ${phaseName} phase`,
      };
    }

    // If sputum result is provided and transition criteria exist for that result
    if (
      sputumResult &&
      checkupConfig.transitionCriteria &&
      checkupConfig.transitionCriteria[sputumResult]
    ) {
      const criteria = checkupConfig.transitionCriteria[sputumResult];
      return {
        transitionRequired: true,
        nextPhase: criteria.nextPhase,
        action: criteria.action,
        message: `Transition to ${criteria.nextPhase} required based on ${sputumResult} sputum result at month ${checkupMonth} in ${phaseName} phase`,
      };
    }

    console.log(
      `No transition criteria matched for ${phaseName}, month ${checkupMonth}`
    );
    return {
      transitionRequired: false,
      message: "No phase transition needed at this time",
    };
  }

  /**
   * Evaluates if a phase transition is required based on the checkup results
   *
   * @param treatmentPlanId ID of the treatment plan
   * @param currentPhase Current phase of treatment
   * @param checkupMonth Month number of the checkup (relative to phase start)
   * @param sputumResult Result of the sputum test (if performed)
   * @returns Phase transition evaluation result
   */
  async evaluatePhaseTransition(
    treatmentPlanId: string,
    currentPhase: string,
    checkupMonth: number,
    sputumResult?: "negative" | "positive"
  ): Promise<PhaseTransitionResult> {
    console.log(
      `Evaluating phase transition for ${currentPhase}, month ${checkupMonth}`
    );

    try {
      // CRITICAL FIX: Detect Month 2 positive result which should ONLY trigger intensive_extension
      // This prevents the immediate transition to treatment_failure issue
      if (checkupMonth === 2 && sputumResult === "positive") {
        // Get the treatment plan to check its current phase
        const treatmentPlanDoc = await getDoc(
          doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
        );

        if (treatmentPlanDoc.exists()) {
          const freshTreatmentPlanData = treatmentPlanDoc.data();
          const storedCurrentPhase = freshTreatmentPlanData.current_phase;

          console.log(
            `⚠️ PHASE DEBUG: treatmentPlan.current_phase in database: "${storedCurrentPhase}", parameter passed: "${currentPhase}"`
          );

          // If the current phase is intensive, we should ONLY transition to intensive_extension
          if (
            storedCurrentPhase?.toLowerCase() === "intensive" ||
            currentPhase.toLowerCase() === "intensive"
          ) {
            console.log(
              "🚨 Month 2 positive during intensive phase detected - this should ONLY transition to intensive_extension"
            );

            return {
              transitionRequired: true,
              nextPhase: "intensive_extension",
              action: "extendIntensivePhase",
              message:
                "Intensive phase should be extended due to positive Month 2 sputum result",
            };
          }

          // CRITICAL PROTECTION: If we just created intensive_extension, block the transition to treatment_failure
          if (storedCurrentPhase === "intensive_extension") {
            console.log(
              "🛡️ PROTECTION: Blocking transition to treatment_failure - intensive_extension phase was just created"
            );

            // Return no transition required to prevent the incorrect transition
            return {
              transitionRequired: false,
              message:
                "Recent transition to intensive_extension detected. No additional transition needed at this time.",
            };
          }

          // Always use the most current phase from database
          if (storedCurrentPhase && storedCurrentPhase !== currentPhase) {
            console.log(
              `⚠️ Using database current_phase "${storedCurrentPhase}" instead of parameter "${currentPhase}"`
            );
            currentPhase = storedCurrentPhase;
          }
        }
      }

      // Get phase configuration (continue with existing logic)
      const phaseConfigs = Object.keys(TREATMENT_PHASE_CONFIG);
      console.log("Available phase configurations: ", phaseConfigs);

      console.log(
        "Looking for phase config with exact key:",
        JSON.stringify(currentPhase)
      );

      // Get configuration for current phase
      const phaseConfig = TREATMENT_PHASE_CONFIG[currentPhase];
      if (!phaseConfig) {
        console.log(`No phase config found for ${currentPhase}`);

        // Try case-insensitive match as fallback
        const phaseKey = Object.keys(TREATMENT_PHASE_CONFIG).find(
          (key) => key.toLowerCase() === currentPhase.toLowerCase()
        );

        if (phaseKey) {
          console.log(
            `Found phase config using case-insensitive match: ${phaseKey}`
          );
          const fallbackConfig = TREATMENT_PHASE_CONFIG[phaseKey];

          // Continue with fallback config
          return this._evaluateWithConfig(
            fallbackConfig,
            phaseKey,
            checkupMonth,
            sputumResult
          );
        }

        return {
          transitionRequired: false,
          message: `No transition configuration available for phase: ${currentPhase}`,
        };
      }

      // Use the helper method for consistent evaluation
      return this._evaluateWithConfig(
        phaseConfig,
        currentPhase,
        checkupMonth,
        sputumResult
      );
    } catch (error) {
      console.error("Error evaluating phase transition:", error);
      return {
        transitionRequired: false,
        message: `Failed to evaluate phase transition: ${error.message}`,
      };
    }
  }

  /**
   * Executes a phase transition based on the evaluation result
   *
   * @param transitionResult Result from evaluatePhaseTransition
   * @param treatmentPlanId ID of the treatment plan
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param checkupDate Date of the checkup
   * @param currentPhaseName The name of the current phase
   * @returns Result of the transition execution
   */
  async executeTransition(
    transitionResult: PhaseTransitionResult,
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    checkupDate: Date,
    currentPhaseName: string
  ): Promise<{ success: boolean; message: string }> {
    if (!transitionResult.transitionRequired) {
      return {
        success: false,
        message: "No transition required",
      };
    }

    console.log(
      `Executing phase transition action: ${transitionResult.action} (${currentPhaseName} → ${transitionResult.nextPhase})`
    );

    try {
      // Get healthcare worker reference from treatment plan
      const treatmentPlan = await treatmentPlanService.getTreatmentPlanById(
        treatmentPlanId
      );
      if (!treatmentPlan) {
        throw new Error("Treatment plan not found");
      }

      const healthcareWorkerRef = treatmentPlan.healthcare_worker_ref;

      // Execute the appropriate action based on transition requirements
      switch (transitionResult.action) {
        case "createContinuationPhase":
          console.log("🔄 Creating continuation phase...");
          const continuationResult =
            await continuationPhaseService.createContinuationPhase(
              treatmentPlanId,
              patientRef,
              tbCode,
              checkupDate,
              "negative",
              currentPhaseName
            );
          return {
            success: continuationResult.success,
            message: continuationResult.message,
          };

        case "extendIntensivePhase":
          console.log(
            "🔄 Extending intensive phase due to positive Month 2 sputum..."
          );

          // Check if an intensive_extension phase already exists before attempting to create a new one
          try {
            const existingExtensionQuery = query(
              collection(db, COLLECTIONS.TREATMENT_PHASES),
              where(
                "treatment_plan_ref",
                "==",
                doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
              ),
              where("phase_name", "==", "intensive_extension")
            );
            const existingExtensionSnap = await getDocs(existingExtensionQuery);

            if (!existingExtensionSnap.empty) {
              console.log(
                "⚠️ An intensive_extension phase already exists - preventing duplicate creation"
              );

              // Check if any of the existing extensions are still ongoing
              const ongoingExtensions = existingExtensionSnap.docs.filter(
                (doc) => doc.data().treatment_status === "Ongoing"
              );

              if (ongoingExtensions.length > 0) {
                console.log(
                  "⚠️ There is already an ONGOING intensive_extension phase. No need to create another one."
                );
                return {
                  success: false,
                  message:
                    "An ongoing intensive extension phase already exists for this treatment plan. Cannot create duplicate extensions.",
                };
              }
            }
          } catch (err) {
            console.error(
              "Error checking for existing intensive_extension phases:",
              err
            );
            // Continue with extension attempt even if check fails
          }

          // Convert treatmentPlanId string to DocumentReference
          const treatmentPlanRef = doc(
            db,
            COLLECTIONS.TREATMENT_PLAN,
            treatmentPlanId
          );

          const extensionResult =
            await intensivePhaseExtensionService.extendIntensivePhase({
              treatment_plan_ref: treatmentPlanRef,
              patient_ref: patientRef,
              tbCode,
              currentCheckupDate: checkupDate,
              sputumResult: "positive", // Sputum result must be positive to extend intensive phase
              healthcare_worker_ref: healthcareWorkerRef,
              reason:
                "Positive sputum result requiring intensive phase extension",
            });
          console.log("🔄 Intensive phase extension result:", extensionResult);
          return {
            success: extensionResult.success,
            message: extensionResult.message,
          };

        case "completeTreatment":
          // This service has been implemented
          const completionResult =
            await treatmentCompletionService.completeTreatment(
              treatmentPlanId,
              patientRef,
              tbCode,
              checkupDate,
              "Successful completion of treatment with negative sputum result"
            );
          return {
            success: completionResult.success,
            message: completionResult.message,
          };

        case "markTreatmentFailure":
          // This service would need to be implemented
          const failureResult =
            await treatmentFailureService.markTreatmentFailure(
              treatmentPlanId,
              patientRef,
              tbCode,
              checkupDate,
              "Continued positive sputum results indicating treatment failure"
            );
          return {
            success: failureResult.success,
            message: failureResult.message,
          };

        default:
          return {
            success: false,
            message: `Unknown transition action: ${transitionResult.action}`,
          };
      }
    } catch (error) {
      console.error("Error executing phase transition:", error);
      return {
        success: false,
        message: `Failed to execute transition: ${error.message}`,
      };
    }
  }

  /**
   * Records a phase transition in the patient timeline
   *
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param fromPhase The phase being transitioned from
   * @param toPhase The phase being transitioned to
   * @param checkupId ID of the checkup that triggered the transition
   * @param notes Additional notes about the transition
   */
  async recordPhaseTransition(
    patientRef: DocumentReference,
    tbCode: string,
    fromPhase: string,
    toPhase: string,
    checkupId: string,
    notes?: string
  ): Promise<void> {
    await patientTimelineService.addTimelineEntry({
      patient_ref: patientRef,
      tb_code: tbCode,
      info: `Treatment phase changed from ${fromPhase} to ${toPhase}: ${
        notes || ""
      }`,
      event_type: "phase_transition",
      event_data: {
        from_phase: fromPhase,
        to_phase: toPhase,
        triggered_by_checkup: checkupId,
        notes: notes,
      },
    });

    console.log(
      `Recorded phase transition from ${fromPhase} to ${toPhase} in timeline`
    );
  }
}

// Create and export the singleton instance
export const phaseTransitionEngine = new PhaseTransitionEngine();
