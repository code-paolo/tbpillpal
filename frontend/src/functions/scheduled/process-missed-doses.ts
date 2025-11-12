import * as functions from "firebase-functions";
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
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import {
  MEDICATION_INTAKES_COLLECTION,
  NOTIFICATIONS_COLLECTION,
  HEALTHCARE_WORKERS_COLLECTION,
  ADMIN_COLLECTION,
  PATIENT_TIMELINE_COLLECTION,
  TREATMENT_PROGRESS_COLLECTION,
} from "../../constants/collections";
import { ErrorHandler } from "../../utilities/error-handler";
import { createDocRef } from "../../utilities/reference-utils";

/**
 * Automatically processes missed doses
 * This function should be scheduled to run every few hours
 *
 * Cloud Function Implementation:
 * exports.processMissedDoses = functions.pubsub
 *   .schedule("every 2 hours")
 *   .onRun(async (context) => {
 *     // The function code below would be used in the Cloud Function
 *     // But this is implemented in the frontend for development
 *   });
 */
export async function processMissedDoses() {
  try {
    // Calculate the timeframe - check doses that should have been taken
    // between 2 hours ago and now
    const endTime = new Date();
    const startTime = new Date(endTime);
    startTime.setHours(startTime.getHours() - 2);

    // Find missed doses
    const missedDoses = await findMissedDoses(startTime, endTime);
    let processedCount = 0;

    // Process each missed dose
    for (const dose of missedDoses) {
      // Mark as missed
      await markDoseAsMissed(dose.id);

      // Create critical alerts
      await createMissedDoseCriticalAlerts(
        dose.patient_ref,
        dose.tb_code,
        createDocRef(MEDICATION_INTAKES_COLLECTION, dose.id),
        dose.medication_name
      );

      processedCount++;
    }

    console.log(`Processed ${processedCount} missed doses`);
    return { processed: processedCount };
  } catch (error) {
    await ErrorHandler.handleCriticalError(error, {
      category: "medication",
      message: "Error in automated missed dose processing",
    });
    throw error;
  }
}

/**
 * Find doses that should have been taken but weren't
 */
async function findMissedDoses(startTime: Date, endTime: Date) {
  try {
    // Query medication intakes that:
    // 1. Were scheduled between the start and end times
    // 2. Still have "Pending" status
    const startTimestamp = Timestamp.fromDate(startTime);
    const endTimestamp = Timestamp.fromDate(endTime);

    const intakesQuery = query(
      collection(db, MEDICATION_INTAKES_COLLECTION),
      where("intake_time", ">=", startTimestamp),
      where("intake_time", "<=", endTimestamp),
      where("adherence_status", "==", "Pending")
    );

    const querySnapshot = await getDocs(intakesQuery);

    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
      patient_ref: doc.data().patient_ref,
      tb_code: doc.data().tb_code,
      medication_name: doc.data().medication_name,
    }));
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "medication",
      message: "Error finding missed doses",
    });
    throw error;
  }
}

/**
 * Mark a dose as missed
 */
async function markDoseAsMissed(intakeId: string) {
  try {
    const intakeRef = doc(db, MEDICATION_INTAKES_COLLECTION, intakeId);

    await updateDoc(intakeRef, {
      adherence_status: "Missed",
      updated_at: serverTimestamp(),
    });

    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "medication",
      message: "Error marking dose as missed",
      metadata: { intakeId },
    });
    throw error;
  }
}

/**
 * Create critical alerts for healthcare workers and admins about missed doses
 */
async function createMissedDoseCriticalAlerts(
  patientRef: any,
  tbCode: string,
  intakeRef: any,
  medicationName: string
) {
  try {
    // Get all healthcare workers
    const healthcareWorkersQuery = query(
      collection(db, HEALTHCARE_WORKERS_COLLECTION)
    );
    const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

    // Notify each healthcare worker
    for (const hwDoc of healthcareWorkersSnapshot.docs) {
      const hwData = hwDoc.data();
      if (hwData.user_ref) {
        const message = `Patient with TB Code ${tbCode} missed a critical dose of ${medicationName}. Immediate follow-up required.`;

        await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
          patient_ref: patientRef,
          tb_code: tbCode,
          triggered_by: "system",
          notification_type: "missed_dose",
          notified_user_ref: hwData.user_ref,
          message,
          related_intake_ref: intakeRef,
          severity: "critical",
          status: "Unread",
          created_at: serverTimestamp(),
        });
      }
    }

    // Get all admins
    const adminsQuery = query(collection(db, ADMIN_COLLECTION));
    const adminsSnapshot = await getDocs(adminsQuery);

    // Notify each admin
    for (const adminDoc of adminsSnapshot.docs) {
      const adminData = adminDoc.data();
      if (adminData.user_ref) {
        const message = `Patient with TB Code ${tbCode} missed a critical dose of ${medicationName}. Immediate follow-up required.`;

        await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
          patient_ref: patientRef,
          tb_code: tbCode,
          triggered_by: "system",
          notification_type: "missed_dose",
          notified_user_ref: adminData.user_ref,
          message,
          related_intake_ref: intakeRef,
          severity: "critical",
          status: "Unread",
          created_at: serverTimestamp(),
        });
      }
    }

    // Log in patient timeline
    await addDoc(collection(db, PATIENT_TIMELINE_COLLECTION), {
      patient_ref: patientRef,
      tb_code: tbCode,
      info: `Critical missed dose logged: ${medicationName}`,
      created_at: serverTimestamp(),
    });

    // Update treatment progress (lower adherence rate)
    await updateAdherenceRate(tbCode);

    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "notification",
      message: "Error creating missed dose critical alerts",
      tbCode,
      metadata: { medicationName },
    });
    throw error;
  }
}

/**
 * Update adherence rate in the treatment progress
 */
async function updateAdherenceRate(tbCode: string) {
  try {
    // Get the treatment progress document
    const progressQuery = query(
      collection(db, TREATMENT_PROGRESS_COLLECTION),
      where("tb_code", "==", tbCode)
    );

    const progressSnapshot = await getDocs(progressQuery);
    if (progressSnapshot.empty) return;

    const progressDoc = progressSnapshot.docs[0];
    const progressData = progressDoc.data();

    // Count total and taken doses
    const intakesQuery = query(
      collection(db, MEDICATION_INTAKES_COLLECTION),
      where("tb_code", "==", tbCode)
    );

    const intakesSnapshot = await getDocs(intakesQuery);

    const totalDoses = intakesSnapshot.size;
    const takenDoses = intakesSnapshot.docs.filter(
      (doc) => doc.data().adherence_status === "Taken"
    ).length;

    // Only update if we have data
    if (totalDoses === 0) return;

    // Calculate new adherence rate
    const newAdherenceRate = (takenDoses / totalDoses) * 100;

    // Update the progress document
    await updateDoc(progressDoc.ref, {
      adherence_rate: newAdherenceRate,
      total_doses: totalDoses,
      taken_doses: takenDoses,
      last_updated: serverTimestamp(),
    });

    // Create alert if adherence falls below threshold (80%)
    if (newAdherenceRate < 80) {
      await createLowAdherenceAlert(tbCode, newAdherenceRate);
    }

    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "treatment",
      message: "Error updating adherence rate",
      tbCode,
    });
    throw error;
  }
}

/**
 * Create an alert for low medication adherence
 */
async function createLowAdherenceAlert(tbCode: string, adherenceRate: number) {
  try {
    // Get all healthcare workers
    const healthcareWorkersQuery = query(
      collection(db, HEALTHCARE_WORKERS_COLLECTION)
    );
    const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

    // Find the patient reference
    const patientQuery = query(
      collection(db, "patients"),
      where("tb_code", "==", tbCode)
    );
    const patientSnapshot = await getDocs(patientQuery);

    if (patientSnapshot.empty) return;

    const patientRef = patientSnapshot.docs[0].ref;

    // Notify healthcare workers
    for (const hwDoc of healthcareWorkersSnapshot.docs) {
      const hwData = hwDoc.data();
      if (hwData.user_ref) {
        const message = `Patient with TB Code ${tbCode} has poor medication adherence (${adherenceRate.toFixed(
          1
        )}%). Treatment may be at risk.`;

        await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
          patient_ref: patientRef,
          tb_code: tbCode,
          triggered_by: "system",
          notification_type: "poor_adherence",
          notified_user_ref: hwData.user_ref,
          message,
          severity: "high",
          status: "Unread",
          created_at: serverTimestamp(),
        });
      }
    }

    return true;
  } catch (error) {
    ErrorHandler.logError(error, {
      category: "notification",
      message: "Error creating low adherence alert",
      tbCode,
    });
    throw error;
  }
}
