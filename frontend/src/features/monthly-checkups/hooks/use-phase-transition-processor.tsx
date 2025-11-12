import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";
import { phaseTransitionEngine } from "../../treatment-plan/services/phase-transition-engine";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { toast as toastFunc } from "@/components/ui/use-toast";

/**
 * Standalone function for phase transition processing that can be imported and used directly
 * without the need for React hooks.
 */
export async function processPhaseTransition({
  patientId,
  tbCode,
  treatmentPlanId,
  currentPhase,
  checkupMonth,
  checkupDate,
  sputumResult,
  isCriticalCheckpoint,
  showToasts = false,
  onProgress,
}: {
  patientId: string;
  tbCode: string;
  treatmentPlanId: string;
  currentPhase: string;
  checkupMonth: number;
  checkupDate: Date;
  sputumResult?: "negative" | "positive";
  isCriticalCheckpoint?: boolean;
  showToasts?: boolean;
  onProgress?: (step: number, message?: string) => void;
}) {
  // Only process if this is a critical checkpoint
  if (!isCriticalCheckpoint) {
    return { processed: false, message: "Not a critical checkpoint" };
  }

  // Convert currentPhase to lowercase to match config keys
  const normalizedPhase = currentPhase.toLowerCase();
  console.log("🔍 PHASE TRANSITION - Input parameters:", {
    originalPhase: currentPhase,
    normalizedPhase,
    checkupMonth,
    sputumResult,
    patientId,
    treatmentPlanId,
    checkupDate: checkupDate.toISOString(),
  });

  try {
    // SPECIAL CASE: Month 6 in continuation phase with negative sputum result should complete treatment
    if (
      normalizedPhase === "continuation" &&
      (checkupMonth === 6 || checkupMonth === 4) &&
      sputumResult === "negative"
    ) {
      console.log(
        "🏁 TREATMENT COMPLETION: Month 6 or Month 4 of continuation phase with negative sputum detected"
      );

      // Get patient reference
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      try {
        onProgress?.(1, "Verifying treatment completion criteria...");

        // Import required Firestore functions
        const { getDoc, updateDoc, serverTimestamp } = await import(
          "firebase/firestore"
        );

        onProgress?.(2, "Processing final sputum results...");

        // Get the treatment plan document
        const treatmentPlanRef = doc(
          db,
          COLLECTIONS.TREATMENT_PLAN,
          treatmentPlanId
        );
        const treatmentPlanDoc = await getDoc(treatmentPlanRef);

        if (treatmentPlanDoc.exists()) {
          const treatmentPlanData = treatmentPlanDoc.data();

          // Find the continuation phase in the phases array
          if (
            treatmentPlanData.phases &&
            Array.isArray(treatmentPlanData.phases)
          ) {
            const continuationPhase = treatmentPlanData.phases.find(
              (phase: any) => phase.phase_name?.toLowerCase() === "continuation"
            );

            // If we found the continuation phase and it's not already completed
            if (continuationPhase && continuationPhase.status !== "Completed") {
              console.log("📋 Marking Continuation phase as Completed");
              onProgress?.(3, "Completing continuation phase...");

              // Update the phase status to Completed
              await updateDoc(treatmentPlanRef, {
                phases: treatmentPlanData.phases.map((phase: any) => {
                  if (phase.phase_name === "Continuation") {
                    return {
                      ...phase,
                      status: "Completed",
                      completed_at: serverTimestamp(),
                      completion_reason: "treatment_success",
                    };
                  }
                  return phase;
                }),
                status: "Completed",
                outcome: "Cured",
                completed_at: serverTimestamp(),
                updated_at: serverTimestamp(),
              });

              console.log(
                "✅ Successfully marked Continuation phase and treatment plan as Completed"
              );

              onProgress?.(4, "Finalizing treatment plan...");

              // Update patient record
              await updateDoc(patientRef, {
                treatment_status: "Completed",
                treatment_outcome: "Cured",
                status: "cured",
                treatment_completed_at: serverTimestamp(),
                updated_at: serverTimestamp(),
              });

              console.log(
                "✅ Successfully updated patient treatment status to Completed and outcome to Cured"
              );

              onProgress?.(5, "Recording treatment outcome...");

              return {
                processed: true,
                success: true,
                fromPhase: currentPhase,
                toPhase: "completed",
                message:
                  "Treatment completed successfully. Patient marked as cured.",
                notification: {
                  title: "Treatment Completed Successfully",
                  description:
                    "Patient has completed the full TB treatment course with negative sputum result. Patient marked as CURED.",
                  variant: "default",
                },
              };
            }
          }
        }
      } catch (error) {
        console.error("❌ Error completing treatment:", error);
      }
    }

    // PROTECTION: Check if we're trying to create a duplicate intensive_extension
    if (
      normalizedPhase === "intensive_extension" &&
      checkupMonth === 2 &&
      sputumResult === "positive"
    ) {
      console.log(
        "⚠️ PROTECTION: Attempted to trigger intensive_extension from an existing intensive_extension"
      );

      // Use console.error instead of toast to avoid alarming users
      console.error(
        "The intensive phase has already been extended once. Per protocol, a second positive result at Month 2 should lead to treatment failure evaluation, not another extension."
      );

      return {
        processed: true,
        success: false,
        message:
          "The intensive phase has already been extended once. Cannot extend again.",
        notification: null, // Remove notification to prevent toast
      };
    }

    // PROTECTION: Check if continuation phase already exists to prevent duplication
    if (
      normalizedPhase === "intensive" &&
      checkupMonth === 2 &&
      sputumResult === "negative"
    ) {
      // Check if continuation phase already exists for this treatment plan
      try {
        const { collection, query, where, getDocs } = await import(
          "firebase/firestore"
        );
        const db = await import("@/lib/firebase").then((m) => m.db);
        const COLLECTIONS = await import("@/lib/constants/collections").then(
          (m) => m.COLLECTIONS
        );

        const treatmentPlanRef = doc(
          db,
          COLLECTIONS.TREATMENT_PLAN,
          treatmentPlanId
        );
        const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

        // Query for existing continuation phase
        const continuationPhaseQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PHASES),
          where("treatment_plan_ref", "==", treatmentPlanRef),
          where("patient_ref", "==", patientRef),
          where("phase_name", "==", "Continuation")
        );

        const continuationPhaseSnap = await getDocs(continuationPhaseQuery);

        if (!continuationPhaseSnap.empty) {
          console.log(
            "⚠️ PROTECTION: Attempted to create duplicate continuation phase. Continuation phase already exists."
          );

          // Use console.error instead of toast to avoid alarming users
          console.error(
            "Continuation phase already exists for this patient. Preventing duplicate creation."
          );

          return {
            processed: true,
            success: false,
            message:
              "Continuation phase already exists. Prevented duplicate creation.",
            notification: null, // Remove notification to prevent toast
          };
        }
      } catch (error) {
        console.error("Error checking for existing continuation phase:", error);
        // Continue with the process if the check fails
      }
    }

    // First evaluate if phase transition is needed
    onProgress?.(1, "Evaluating phase transition requirements...");

    const transitionResult =
      await phaseTransitionEngine.evaluatePhaseTransition(
        treatmentPlanId,
        normalizedPhase, // Always use normalized lowercase phase
        checkupMonth,
        sputumResult
      );

    console.log("🔍 PHASE TRANSITION - Evaluation result:", transitionResult);

    // If a transition is required, execute it
    if (transitionResult.transitionRequired && transitionResult.nextPhase) {
      // CRITICAL FIX: Prevent transition to treatment_failure immediately after intensive → intensive_extension
      if (
        normalizedPhase === "intensive" &&
        transitionResult.nextPhase === "intensive_extension" &&
        transitionResult.action === "extendIntensivePhase"
      ) {
        console.log(
          "🛑 Detected transition to intensive_extension - preventing any subsequent transitions in this execution cycle"
        );

        // Get patient reference
        const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

        onProgress?.(2, "Updating treatment plan records...");
        onProgress?.(3, "Completing current phase...");
        onProgress?.(4, "Cleaning up existing schedules...");
        onProgress?.(5, "Creating intensive extension phase...");
        onProgress?.(6, "Generating medication schedule...");
        onProgress?.(7, "Creating monthly checkups...");
        onProgress?.(8, "Recording progress...");

        // Execute the transition to intensive_extension
        const executionResult = await phaseTransitionEngine.executeTransition(
          transitionResult,
          treatmentPlanId,
          patientRef,
          tbCode,
          checkupDate,
          normalizedPhase
        );

        // Return result for intensive_extension transition only
        return {
          processed: true,
          success: executionResult.success,
          fromPhase: currentPhase,
          toPhase: transitionResult.nextPhase,
          message: executionResult.message,
          notification: executionResult.success
            ? {
                title: "Treatment Phase Updated",
                description: `Patient is now in ${transitionResult.nextPhase} phase. ${executionResult.message}`,
                variant: "default",
              }
            : {
                title: "Phase Transition Issue",
                description: executionResult.message,
                variant: "destructive",
              },
        };
      }

      // Normal transition flow for other cases
      // Get patient reference
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Provide generic progress updates for other transitions
      onProgress?.(2, "Processing phase transition...");

      // Execute the transition
      const executionResult = await phaseTransitionEngine.executeTransition(
        transitionResult,
        treatmentPlanId,
        patientRef,
        tbCode,
        checkupDate,
        normalizedPhase
      );

      // Show appropriate toast notification only if requested
      if (showToasts) {
        if (executionResult.success) {
          toastFunc({
            title: "Treatment Phase Updated",
            description: `Patient is now in ${transitionResult.nextPhase} phase. ${executionResult.message}`,
            variant: "default",
            duration: 10000,
          });
        } else {
          toastFunc({
            title: "Phase Transition Issue",
            description: executionResult.message,
            variant: "destructive",
            duration: 10000,
          });
        }
      }

      // Return result
      const result = {
        processed: true,
        success: executionResult.success,
        fromPhase: currentPhase,
        toPhase: transitionResult.nextPhase,
        message: executionResult.message,
        notification: executionResult.success
          ? {
              title: "Treatment Phase Updated",
              description: `Patient is now in ${transitionResult.nextPhase} phase. ${executionResult.message}`,
              variant: "default",
            }
          : {
              title: "Phase Transition Issue",
              description: executionResult.message,
              variant: "destructive",
            },
      };

      return result;
    }

    // No transition needed or no criteria matched
    return {
      processed: true,
      success: true,
      message: transitionResult.message || "No phase transition required",
    };
  } catch (error) {
    console.error("Error processing phase transition:", error);
    return {
      processed: false,
      success: false,
      message: `Error processing phase transition: ${error.message}`,
    };
  }
}

/**
 * Hook to handle phase transitions when a critical checkup is completed
 */
export function usePhaseTransitionProcessor() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [phaseTransitionResult, setPhaseTransitionResult] = useState<any>(null);
  const { toast } = useToast();

  /**
   * Process a completed checkup for potential phase transitions
   */
  const processPhaseTransitionHook = async ({
    patientId,
    tbCode,
    treatmentPlanId,
    currentPhase,
    checkupMonth,
    checkupDate,
    sputumResult,
    isCriticalCheckpoint,
  }: {
    patientId: string;
    tbCode: string;
    treatmentPlanId: string;
    currentPhase: string;
    checkupMonth: number;
    checkupDate: Date;
    sputumResult?: "negative" | "positive";
    isCriticalCheckpoint?: boolean;
  }) => {
    try {
      setIsProcessing(true);

      const result = await processPhaseTransition({
        patientId,
        tbCode,
        treatmentPlanId,
        currentPhase,
        checkupMonth,
        checkupDate,
        sputumResult,
        isCriticalCheckpoint,
        showToasts: false, // Don't show toasts in the function itself
      });

      // Show toast from the result
      if (result.notification) {
        toast({
          title: result.notification.title,
          description: result.notification.description,
          variant: result.notification.variant as any,
          duration: 10000,
        });
      }

      setPhaseTransitionResult(result);
      return result;
    } finally {
      setIsProcessing(false);
    }
  };

  return {
    processPhaseTransition: processPhaseTransitionHook,
    isProcessing,
    phaseTransitionResult,
  };
}
