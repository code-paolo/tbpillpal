import {
  DocumentReference,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  serverTimestamp,
  addDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

/**
 * Manually complete treatment for a patient who meets the criteria
 */
export async function manuallyCompleteTreatment(
  patientRef: DocumentReference,
  tbCode: string,
  reason: string = "Manual completion after meeting all criteria",
  onCompletionCallback?: (patientData: {
    tbCode: string;
    patientName?: string;
    treatmentStartDate?: Date;
    treatmentEndDate?: Date;
    finalSputumResult?: string;
    treatmentDuration?: number;
  }) => void
): Promise<{
  success: boolean;
  message: string;
  error?: string;
  patientData?: {
    tbCode: string;
    patientName?: string;
    treatmentStartDate?: Date;
    treatmentEndDate?: Date;
    finalSputumResult?: string;
    treatmentDuration?: number;
  };
}> {
  console.log(`🎯 MANUALLY COMPLETING TREATMENT for TB ${tbCode}`);
  console.log(`Reason: ${reason}`);

  try {
    const batch = writeBatch(db);

    // 1. Update treatment plan to completed
    const treatmentPlanQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const planSnapshot = await getDocs(treatmentPlanQuery);
    if (!planSnapshot.empty) {
      const planDoc = planSnapshot.docs[0];
      batch.update(planDoc.ref, {
        status: "Completed",
        completion_date: serverTimestamp(),
        final_outcome: "Cured",
        completion_reason: reason,
        updated_at: serverTimestamp(),
      });
      console.log(`✅ Treatment plan will be marked as completed`);
    } else {
      console.log(`⚠️ No ongoing treatment plan found to update`);
    }

    // 2. Update continuation phase to completed
    const continuationPhaseQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("phase_name", "==", "Continuation"),
      where("treatment_status", "==", "Ongoing"),
      limit(1)
    );

    const phaseSnapshot = await getDocs(continuationPhaseQuery);
    if (!phaseSnapshot.empty) {
      const phaseDoc = phaseSnapshot.docs[0];
      batch.update(phaseDoc.ref, {
        treatment_status: "Completed",
        outcome: "cured",
        outcome_definition:
          "Treatment completed successfully with negative sputum result",
        completion_date: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      console.log(`✅ Continuation phase will be marked as completed`);
    } else {
      console.log(`⚠️ No ongoing continuation phase found to update`);
    }

    // 3. Update patient status to "Cured"
    batch.update(patientRef, {
      status: "Cured",
      treatment_status: "Cured",
      treatment_phase_status: "completed",
      cure_date: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    console.log(`✅ Patient status will be updated to "Cured"`);

    // 4. Cancel pending medication reminders
    const pendingRemindersQuery = query(
      collection(db, COLLECTIONS.REMINDERS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Pending")
    );

    const remindersSnapshot = await getDocs(pendingRemindersQuery);
    remindersSnapshot.docs.forEach((reminderDoc) => {
      batch.update(reminderDoc.ref, {
        status: "Cancelled",
        cancellation_reason: "Treatment completed successfully",
        updated_at: serverTimestamp(),
      });
    });
    console.log(
      `✅ ${remindersSnapshot.docs.length} pending reminders will be cancelled`
    );

    // Commit all the updates
    await batch.commit();

    // 5. Add to patient timeline (separate from batch for better error handling)
    try {
      await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `🎉 Treatment completed successfully! Patient has been cured of tuberculosis. ${reason}`,
        created_at: serverTimestamp(),
      });
      console.log(`✅ Added to patient timeline`);
    } catch (timelineError) {
      console.error(`⚠️ Failed to add to timeline:`, timelineError);
    }

    // 6. Create completion notification
    try {
      const { notificationService } = await import(
        "../notifications/notification-service"
      );
      await notificationService.createNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "SystemUpdate",
        message: `🎉 Treatment completed successfully! Patient ${tbCode} has been manually cured of tuberculosis.`,
        status: "Unread",
      });
      console.log(`✅ Completion notification created`);
    } catch (notificationError) {
      console.error(`⚠️ Failed to create notification:`, notificationError);
    }

    // 7. Gather patient data for the completion modal
    let patientData: {
      tbCode: string;
      patientName?: string;
      treatmentStartDate?: Date;
      treatmentEndDate?: Date;
      finalSputumResult?: string;
      treatmentDuration?: number;
    } = { tbCode };

    try {
      // Get patient information
      const patientDoc = await getDoc(patientRef);
      if (patientDoc.exists()) {
        const patientInfo = patientDoc.data();
        const userRef = patientInfo.user_ref as DocumentReference;

        if (userRef) {
          const userDoc = await getDoc(userRef);
          if (userDoc.exists()) {
            const userData = userDoc.data();
            patientData.patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }
      }

      // Get treatment plan dates
      if (!planSnapshot.empty) {
        const planData = planSnapshot.docs[0].data();
        patientData.treatmentStartDate = planData.start_date?.toDate();
        patientData.treatmentEndDate = new Date();

        if (patientData.treatmentStartDate) {
          patientData.treatmentDuration = Math.floor(
            (patientData.treatmentEndDate.getTime() -
              patientData.treatmentStartDate.getTime()) /
              (1000 * 60 * 60 * 24)
          );
        }
      }

      // Get latest sputum result
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("test_type", "==", "Sputum"),
        orderBy("test_date", "desc"),
        limit(1)
      );

      const labSnapshot = await getDocs(labResultsQuery);
      if (!labSnapshot.empty) {
        patientData.finalSputumResult = labSnapshot.docs[0].data().result;
      } else {
        // Check monthly checkups for sputum results
        const checkupsQuery = query(
          collection(db, COLLECTIONS.MONTHLY_CHECKUP),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode),
          orderBy("checkup_date", "desc"),
          limit(1)
        );

        const checkupsSnapshot = await getDocs(checkupsQuery);
        if (!checkupsSnapshot.empty) {
          const checkupData = checkupsSnapshot.docs[0].data();
          const labResults = checkupData.lab_results_summary;
          if (labResults) {
            patientData.finalSputumResult = labResults;
          }
        }
      }

      console.log(
        `✅ Patient data gathered for completion modal:`,
        patientData
      );
    } catch (dataError) {
      console.error(`⚠️ Error gathering patient data:`, dataError);
    }

    // 8. Trigger completion callback if provided
    if (onCompletionCallback) {
      onCompletionCallback(patientData);
    }

    console.log(`🎉 TREATMENT COMPLETION SUCCESSFUL!`);
    return {
      success: true,
      message: `Treatment completed successfully for TB ${tbCode}. Patient has been cured.`,
      patientData,
    };
  } catch (error) {
    console.error(`❌ Error completing treatment:`, error);
    return {
      success: false,
      message: `Failed to complete treatment for TB ${tbCode}`,
      error: String(error),
    };
  }
}

/**
 * Complete treatment by TB code (convenience function)
 */
export async function completeTreatmentByTbCode(
  tbCode: string,
  reason?: string,
  onCompletionCallback?: (patientData: {
    tbCode: string;
    patientName?: string;
    treatmentStartDate?: Date;
    treatmentEndDate?: Date;
    finalSputumResult?: string;
    treatmentDuration?: number;
  }) => void
): Promise<{
  success: boolean;
  message: string;
  error?: string;
  patientData?: {
    tbCode: string;
    patientName?: string;
    treatmentStartDate?: Date;
    treatmentEndDate?: Date;
    finalSputumResult?: string;
    treatmentDuration?: number;
  };
}> {
  try {
    // Find patient by TB code
    const patientsQuery = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("tb_code", "==", tbCode),
      limit(1)
    );

    const patientsSnapshot = await getDocs(patientsQuery);
    if (patientsSnapshot.empty) {
      return {
        success: false,
        message: `No patient found with TB code: ${tbCode}`,
      };
    }

    const patientDoc = patientsSnapshot.docs[0];
    const patientRef = patientDoc.ref;

    return await manuallyCompleteTreatment(
      patientRef,
      tbCode,
      reason || "Manual completion via TB code",
      onCompletionCallback
    );
  } catch (error) {
    console.error(`❌ Error completing treatment by TB code:`, error);
    return {
      success: false,
      message: `Failed to complete treatment for TB ${tbCode}`,
      error: String(error),
    };
  }
}

/**
 * Check if a patient is eligible for treatment completion
 */
export async function checkTreatmentCompletionEligibility(
  patientRef: DocumentReference,
  tbCode: string
): Promise<{
  eligible: boolean;
  reasons: string[];
  blockers: string[];
}> {
  try {
    const reasons: string[] = [];
    const blockers: string[] = [];

    // Check treatment plan
    const treatmentPlanQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PLAN),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("status", "==", "Ongoing"),
      limit(1)
    );

    const planSnapshot = await getDocs(treatmentPlanQuery);
    if (planSnapshot.empty) {
      blockers.push("No ongoing treatment plan found");
    } else {
      const planData = planSnapshot.docs[0].data();
      const startDate = planData.start_date?.toDate();
      const endDate = planData.end_date?.toDate();
      const today = new Date();

      if (startDate) {
        const daysInTreatment = Math.floor(
          (today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysInTreatment >= 180) {
          reasons.push(
            `Treatment duration sufficient (${daysInTreatment} days)`
          );
        } else {
          blockers.push(
            `Treatment duration insufficient (${daysInTreatment}/180 days)`
          );
        }
      }

      if (endDate && today >= endDate) {
        reasons.push("Treatment end date reached");
      }
    }

    // Check current phase
    const phasesQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("treatment_status", "==", "Ongoing"),
      limit(1)
    );

    const phasesSnapshot = await getDocs(phasesQuery);
    if (phasesSnapshot.empty) {
      blockers.push("No ongoing treatment phase found");
    } else {
      const phaseData = phasesSnapshot.docs[0].data();
      if (phaseData.phase_name === "Continuation") {
        reasons.push("Patient is in continuation phase");
      } else {
        blockers.push(
          `Patient not in continuation phase (currently: ${phaseData.phase_name})`
        );
      }
    }

    // Check latest sputum result
    const labResultsQuery = query(
      collection(db, COLLECTIONS.LAB_RESULTS),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      where("test_type", "==", "Sputum"),
      orderBy("test_date", "desc"),
      limit(1)
    );

    const labSnapshot = await getDocs(labResultsQuery);
    let hasSputumResult = false;

    if (!labSnapshot.empty) {
      const labData = labSnapshot.docs[0].data();
      const result = labData.result?.toLowerCase() || "";

      if (result.includes("negative") || result.includes("not detected")) {
        reasons.push(`Latest sputum result is negative: "${labData.result}"`);
        hasSputumResult = true;
      } else {
        blockers.push(
          `Latest sputum result is not negative: "${labData.result}"`
        );
      }
    }

    // Also check monthly checkups for sputum results
    if (!hasSputumResult) {
      const checkupsQuery = query(
        collection(db, COLLECTIONS.MONTHLY_CHECKUP),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("checkup_date", "desc"),
        limit(3)
      );

      const checkupsSnapshot = await getDocs(checkupsQuery);

      for (const checkupDoc of checkupsSnapshot.docs) {
        const checkupData = checkupDoc.data();
        const labResults = checkupData.lab_results_summary?.toLowerCase() || "";
        const labsRequested = checkupData.labs_requested?.toLowerCase() || "";

        if (labsRequested.includes("sputum") && labResults) {
          if (
            labResults.includes("negative") ||
            labResults.includes("not detected")
          ) {
            reasons.push(
              `Monthly checkup sputum result is negative: "${checkupData.lab_results_summary}"`
            );
            hasSputumResult = true;
            break;
          } else {
            blockers.push(
              `Monthly checkup sputum result is not negative: "${checkupData.lab_results_summary}"`
            );
            break;
          }
        }
      }
    }

    if (!hasSputumResult) {
      blockers.push("No recent sputum test results found");
    }

    const eligible = blockers.length === 0;

    return {
      eligible,
      reasons,
      blockers,
    };
  } catch (error) {
    console.error("Error checking treatment completion eligibility:", error);
    return {
      eligible: false,
      reasons: [],
      blockers: [`Error checking eligibility: ${error}`],
    };
  }
}
