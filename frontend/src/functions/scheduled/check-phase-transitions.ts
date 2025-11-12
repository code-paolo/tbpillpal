import {
  doc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  addDoc,
  serverTimestamp,
  Timestamp,
  DocumentReference,
  getDoc,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import {
  TREATMENT_PHASES_COLLECTION,
  TREATMENT_PLANS_COLLECTION,
  NOTIFICATIONS_COLLECTION,
  PATIENT_TIMELINE_COLLECTION,
} from "../../constants/collections";
import { ErrorHandler } from "../../utilities/error-handler";

/**
 * Automatically checks for treatment phase transitions
 * This function should be scheduled to run daily
 *
 * Cloud Function Implementation:
 * exports.checkPhaseTransitions = functions.pubsub
 *   .schedule("every 24 hours")
 *   .onRun(async (context) => {
 *     // The function code below would be used in the Cloud Function
 *     // But this is implemented in the frontend for development
 *   });
 */
export async function checkPhaseTransitions() {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get phases that are ending today (or have already ended)
    const phasesToCheck = await findPhasesEndingToday(today);
    console.log(
      `Found ${phasesToCheck.length} phases potentially ready for transition`
    );

    let transitionedCount = 0;

    for (const phase of phasesToCheck) {
      // For each phase ending today, check if it should transition
      const shouldTransition = await shouldPhaseTransition(
        phase.id,
        phase.patientRef,
        phase.tbCode
      );

      if (shouldTransition) {
        if (phase.phaseName === "Intensive") {
          // Transition from intensive to continuation
          const treatmentAutomation = await import(
            "../../features/workflow/tb-treatment-automation"
          );

          await treatmentAutomation.createContinuationPhase(
            phase.patientRef,
            phase.tbCode
          );
          await treatmentAutomation.updateMedicationRegimen(
            phase.patientRef,
            phase.tbCode,
            "HR"
          ); // Transition to HR regimen
          await treatmentAutomation.notifyPhaseTransition(
            phase.patientRef,
            phase.tbCode
          );

          transitionedCount++;
        } else if (phase.phaseName === "Continuation") {
          // Complete the treatment if continuation phase is ending
          await completeTreatment(
            phase.treatmentPlanRef,
            phase.patientRef,
            phase.tbCode
          );
          transitionedCount++;
        }
      }
    }

    console.log(`Processed ${transitionedCount} phase transitions`);
    return { processed: transitionedCount };
  } catch (error) {
    await ErrorHandler.handleCriticalError(error, {
      category: "treatment",
      message: "Error in automated phase transition check",
    });
    throw error;
  }
}

/**
 * Find phases that are ending today or have already ended
 */
async function findPhasesEndingToday(today: Date): Promise<
  Array<{
    id: string;
    phaseName: string;
    treatmentPlanRef: DocumentReference;
    patientRef: DocumentReference;
    tbCode: string;
  }>
> {
  try {
    // Get the timestamp for today
    const todayTimestamp = Timestamp.fromDate(today);

    // Find phases that should be ending (today or earlier)
    const phasesQuery = query(
      collection(db, TREATMENT_PHASES_COLLECTION),
      where("end_date", "<=", todayTimestamp),
      where("treatment_status", "==", "Ongoing")
    );

    const querySnapshot = await getDocs(phasesQuery);

    return querySnapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        phaseName: data.phase_name,
        treatmentPlanRef: data.treatment_plan_ref,
        patientRef: data.patient_ref || null,
        tbCode: data.tb_code,
      };
    });
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error finding phases ending today",
    });
    throw error;
  }
}

/**
 * Determine if a phase should transition
 */
async function shouldPhaseTransition(
  phaseId: string,
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  try {
    // Import the functions from treatment automation
    const treatmentAutomation = await import(
      "../../features/workflow/tb-treatment-automation"
    );

    // First check if duration requirement is met
    const durationMet = await treatmentAutomation.checkPhaseDuration(
      patientRef,
      tbCode
    );

    if (!durationMet) {
      return false;
    }

    // For intensive phase, also check sputum conversion
    const phaseDocRef = doc(db, TREATMENT_PHASES_COLLECTION, phaseId);
    const phaseDoc = await getDoc(phaseDocRef);

    if (!phaseDoc.exists()) {
      throw new Error(`Phase with ID ${phaseId} not found`);
    }

    const phaseData = phaseDoc.data();

    if (phaseData.phase_name === "Intensive") {
      // Check sputum conversion
      const sputumResult = await treatmentAutomation.getLatestSputumResult(
        patientRef,
        tbCode
      );

      // Should be negative to transition
      return sputumResult.isNegative;
    }

    // For continuation phase, just check duration
    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error checking if phase should transition",
      metadata: { phaseId, tbCode },
    });
    return false;
  }
}

/**
 * Complete a treatment plan
 */
async function completeTreatment(
  treatmentPlanRef: DocumentReference,
  patientRef: DocumentReference,
  tbCode: string
): Promise<boolean> {
  try {
    // Mark the treatment plan as completed
    await updateDoc(treatmentPlanRef, {
      status: "Completed",
      end_date: new Date(),
      updated_at: serverTimestamp(),
    });

    // Add to patient timeline
    await addDoc(collection(db, PATIENT_TIMELINE_COLLECTION), {
      patient_ref: patientRef,
      tb_code: tbCode,
      info: "Treatment successfully completed!",
      created_at: serverTimestamp(),
    });

    // Create notification for healthcare workers
    const notification = {
      patient_ref: patientRef,
      tb_code: tbCode,
      triggered_by: "system",
      notification_type: "TreatmentCompleted",
      message: `Patient with TB Code ${tbCode} has successfully completed the full treatment course!`,
      severity: "medium",
      status: "Unread",
      created_at: serverTimestamp(),
    };

    // Get all healthcare workers and notify them
    const { HEALTHCARE_WORKERS_COLLECTION } = await import(
      "../../constants/collections"
    );
    const healthcareWorkersQuery = query(
      collection(db, HEALTHCARE_WORKERS_COLLECTION)
    );
    const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

    for (const hwDoc of healthcareWorkersSnapshot.docs) {
      const hwData = hwDoc.data();
      if (hwData.user_ref) {
        await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
          ...notification,
          notified_user_ref: hwData.user_ref,
        });
      }
    }

    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error completing treatment",
      tbCode,
    });
    throw error;
  }
}
