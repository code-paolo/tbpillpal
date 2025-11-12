import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  DocumentReference,
  Timestamp,
  doc,
  updateDoc,
  serverTimestamp,
  addDoc,
  limit,
  startAfter,
  getDoc,
  WriteBatch,
  writeBatch,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";

import { patientTimelineService } from "../patient-timeline/patient-timeline-service";

// Define interfaces
export interface MedicationIntake {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_phase_ref: DocumentReference;
  medication_name: string;
  dosage: string;
  intake_time: Timestamp;
  intake_time_end: Timestamp; // End time for medication intake (1 hour window)
  adherence_status: string; // "Pending" | "Missed" | "Taken"
  video_url?: string;
  recorded_by?: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface MedicationIntakeUpdate {
  id: string;
  adherence_status: string;
  updated_at: Timestamp;
}

const medicationIntakesCollection = collection(
  db,
  COLLECTIONS.MEDICATION_INTAKES
);
const treatmentProgressCollection = collection(
  db,
  COLLECTIONS.TREATMENT_PROGRESS
);

// Export service with methods
export const medicationIntakeService = {
  /**
   * Get all medication intakes for a specific TB code
   * @param tbCode The TB code to filter by
   * @returns Array of medication intakes
   */
  async getMedicationIntakesByTbCode(tbCode: string) {
    try {
      const q = query(
        medicationIntakesCollection,
        where("tb_code", "==", tbCode),
        orderBy("intake_time", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
    } catch (error) {
      console.error("Error fetching medication intakes by TB code:", error);
      throw error;
    }
  },

  /**
   * Get recent medication intakes for a specific TB code in a date range
   * @param tbCode The TB code to filter by
   * @param startDate The start date of the range
   * @param endDate The end date of the range
   * @returns Array of medication intakes
   */
  async getRecentMedicationIntakes(
    tbCode: string,
    startDate: Date = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Default to last 30 days
    endDate: Date = new Date()
  ) {
    try {
      const q = query(
        medicationIntakesCollection,
        where("tb_code", "==", tbCode),
        where("intake_time", ">=", Timestamp.fromDate(startDate)),
        where("intake_time", "<=", Timestamp.fromDate(endDate)),
        orderBy("intake_time", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
    } catch (error) {
      console.error("Error fetching recent medication intakes:", error);
      throw error;
    }
  },

  /**
   * Get medication intakes by patient reference
   * @param patientRef Reference to the patient
   * @param pageSize Number of records to fetch per page
   * @param lastDoc Last document for pagination
   * @returns Array of medication intakes and the last document for pagination
   */
  async getMedicationIntakesByPatient(
    patientRef: DocumentReference,
    pageSize: number = 20,
    lastDoc?: any
  ) {
    try {
      let q = query(
        medicationIntakesCollection,
        where("patient_ref", "==", patientRef),
        orderBy("intake_time", "desc"),
        limit(pageSize)
      );

      if (lastDoc) {
        q = query(q, startAfter(lastDoc));
      }

      const querySnapshot = await getDocs(q);
      const medicationIntakes = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      const newLastDoc =
        querySnapshot.docs.length > 0
          ? querySnapshot.docs[querySnapshot.docs.length - 1]
          : null;

      return { medicationIntakes, lastDoc: newLastDoc };
    } catch (error) {
      console.error("Error fetching medication intakes by patient:", error);
      throw error;
    }
  },

  /**
   * Update multiple medication intakes and recalculate treatment progress
   * @param tbCode The TB code for the patient
   * @param patientRef Reference to the patient
   * @param updates Array of medication intake updates
   * @param updatedBy Reference to the user making the update
   * @returns Object with success status and number of records updated
   */
  async bulkUpdateMedicationIntakes(
    tbCode: string,
    patientRef: DocumentReference,
    updates: MedicationIntakeUpdate[]
  ) {
    // Ultra-fast validation - single check
    if (!updates?.length) {
      return { success: false, message: "No updates provided" };
    }

    try {
      // Use writeBatch for atomic operations (blazingly fast)
      const batch = writeBatch(db);
      const now = serverTimestamp();

      // Process all updates in batch (no individual promises)
      for (let i = 0, len = updates.length; i < len; i++) {
        const update = updates[i];
        const intakeRef = doc(medicationIntakesCollection, update.id);
        batch.update(intakeRef, {
          adherence_status: update.adherence_status,
          updated_at: now,
        });
      }

      // Execute batch commit
      await batch.commit();

      // Parallel execution of non-critical operations
      const parallelOperations = [
        // Timeline entry (non-blocking)
        patientTimelineService
          .addTimelineEntry({
            patient_ref: patientRef,
            tb_code: tbCode,
            info: `Medication intake adherence updated for ${updates.length} record(s) by healthcare worker.`,
          })
          .catch(() => {}), // Silent fail for non-critical operation

        // Treatment progress recalculation (non-blocking)
        this.recalculateTreatmentProgress(tbCode, patientRef).catch(() => {}),
      ];

      // Fire and forget parallel operations (don't wait)
      Promise.allSettled(parallelOperations);

      return {
        success: true,
        updatedCount: updates.length,
        message: `Successfully updated ${updates.length} medication records`,
      };
    } catch (error) {
      console.error("Error updating medication intakes:", error);
      throw error;
    }
  },

  /**
   * Calculate the current adherence streak based on consecutive "Taken" medication intakes
   * @param tbCode The TB code to filter by
   * @returns Number of consecutive days with adherence
   */
  async calculateAdherenceStreak(tbCode: string): Promise<number> {
    try {
      console.log("Calculating adherence streak for TB code:", tbCode);

      // Get all medication intakes for this TB code, ordered by intake time (newest first)
      const q = query(
        medicationIntakesCollection,
        where("tb_code", "==", tbCode),
        orderBy("intake_time", "desc")
      );

      const snapshot = await getDocs(q);
      const intakes = snapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as any)
      ); // Type assertion to avoid TypeScript errors

      console.log(`Found ${intakes.length} medication intakes`);

      if (intakes.length === 0) return 0;

      // Group intakes by date (YYYY-MM-DD)
      const intakesByDate = new Map<string, any[]>();

      intakes.forEach((intake) => {
        let intakeTime: Date;

        if (
          intake.intake_time &&
          typeof intake.intake_time.toDate === "function"
        ) {
          intakeTime = intake.intake_time.toDate();
        } else if (intake.intake_time instanceof Date) {
          intakeTime = intake.intake_time;
        } else {
          // Default to current date if invalid
          intakeTime = new Date();
        }

        const dateKey = intakeTime.toISOString().split("T")[0]; // Get YYYY-MM-DD

        if (!intakesByDate.has(dateKey)) {
          intakesByDate.set(dateKey, []);
        }

        intakesByDate.get(dateKey)!.push(intake);
      });

      // Convert to array of daily intakes, sorted by date (newest first)
      const dailyIntakes = Array.from(intakesByDate.entries())
        .map(([date, dayIntakes]) => ({
          date,
          intakes: dayIntakes,
          // A day is considered adherent if ALL intakes for that day are marked as "Taken"
          isAdherent: dayIntakes.every(
            (intake) => intake.adherence_status === "Taken"
          ),
        }))
        .sort((a, b) => b.date.localeCompare(a.date));

      console.log(
        "Daily intakes processed:",
        dailyIntakes.map((d) => ({ date: d.date, isAdherent: d.isAdherent }))
      );

      // Calculate streak starting from most recent day
      let streak = 0;

      for (const day of dailyIntakes) {
        if (day.isAdherent) {
          streak++;
        } else {
          // Break the streak at the first non-adherent day
          break;
        }
      }

      console.log(`Current adherence streak: ${streak} days`);
      return streak;
    } catch (error) {
      console.error("Error calculating adherence streak:", error);
      return 0;
    }
  },

  /**
   * Recalculate treatment progress based on medication intake data
   * @param tbCode The TB code for the patient
   * @param patientRef Reference to the patient
   * @returns Updated treatment progress data
   */
  async recalculateTreatmentProgress(
    tbCode: string,
    patientRef: DocumentReference
  ) {
    try {
      // Calculate the adherence rate
      const totalIntakesQuery = query(
        medicationIntakesCollection,
        where("tb_code", "==", tbCode)
      );
      const takenIntakesQuery = query(
        medicationIntakesCollection,
        where("tb_code", "==", tbCode),
        where("adherence_status", "==", "Taken")
      );

      const [totalSnapshot, takenSnapshot] = await Promise.all([
        getDocs(totalIntakesQuery),
        getDocs(takenIntakesQuery),
      ]);

      const totalIntakes = totalSnapshot.size;
      const takenIntakes = takenSnapshot.size;

      // Calculate days completed based on medication taken
      // Each day typically has 1 intake entry
      const daysCompleted = takenIntakes;

      // Calculate adherence rate as a percentage
      const adherenceRate =
        totalIntakes > 0 ? (takenIntakes / totalIntakes) * 100 : 0;

      // Calculate adherence streak
      const adherenceStreak = await this.calculateAdherenceStreak(tbCode);

      // Find any existing treatment progress document
      const progressQuery = query(
        treatmentProgressCollection,
        where("tb_code", "==", tbCode),
        where("patient_ref", "==", patientRef)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        // Create a new treatment progress document if none exists
        const newProgressData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          current_phase: "Intensive", // Default, should be updated based on actual phase
          total_expected_duration: 180, // 6 months in days (default)
          days_completed: daysCompleted,
          adherence_rate: adherenceRate,
          adherence_streak: adherenceStreak, // Add the new streak value
          weight_gain: 0, // Will need weight data to calculate
          lab_conversion: false, // Will need lab data to determine
          recovery_percentage: (adherenceRate / 100) * 70, // Base recovery on adherence (70% weight)
          last_updated: serverTimestamp(),
        };

        await addDoc(treatmentProgressCollection, newProgressData);
        return {
          success: true,
          message: "Created new treatment progress with updated adherence",
          adherenceRate,
          adherenceStreak,
        };
      }

      // Update existing treatment progress
      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data();

      // Calculate new recovery percentage
      // Adherence contributes up to 70% of recovery
      const adherenceContribution = (adherenceRate / 100) * 70;

      // Other factors (lab conversion, weight gain) contribute the rest
      // Preserve their contribution if it exists
      const weightGain = progressData.weight_gain || 0;
      const labContribution = progressData.lab_conversion ? 15 : 0;

      // Weight gain contribution (up to 15%)
      // Normalize weight gain: 5kg or more is considered excellent (full 15%)
      const normalizedWeightGain = Math.min(weightGain, 5);
      const weightContribution =
        normalizedWeightGain > 0 ? (normalizedWeightGain / 5) * 15 : 0;

      const newRecoveryPercentage = Math.min(
        adherenceContribution + labContribution + weightContribution,
        100
      );

      // Update the document
      await updateDoc(doc(treatmentProgressCollection, progressDoc.id), {
        days_completed: daysCompleted,
        adherence_rate: adherenceRate,
        adherence_streak: adherenceStreak, // Update the streak value
        recovery_percentage: newRecoveryPercentage,
        last_updated: serverTimestamp(),
      });

      console.log(
        `Treatment progress updated: adherence_rate=${adherenceRate}%, adherence_streak=${adherenceStreak} days`
      );

      return {
        success: true,
        message: "Treatment progress updated with new adherence rate",
        adherenceRate,
        adherenceStreak,
        newRecoveryPercentage,
      };
    } catch (error) {
      console.error("Error recalculating treatment progress:", error);
      return {
        success: false,
        message: "Failed to update treatment progress",
        error: String(error),
      };
    }
  },

  /**
   * Create initial medication intakes for a treatment phase
   * @param patientRef Reference to the patient
   * @param tbCode TB code for the patient
   * @param phaseRef Reference to the treatment phase
   * @param phaseName Phase name (Intensive or Continuation)
   * @param medications Array of medications for the phase
   * @param tabletCount Number of tablets to take
   * @param daysToCreate Number of days to create intakes for (default 30)
   * @param phaseStartDate Start date of the treatment phase
   * @param startingDayOffset Optional offset for day numbering to continue from previous phase
   * @param batch Optional WriteBatch parameter
   * @returns Array of created medication intake IDs
   */
  async createInitialMedicationIntakes(
    patientRef: DocumentReference,
    tbCode: string,
    phaseRef: DocumentReference,
    phaseName: "intensive" | "Continuation",
    medications: { name: string; dosage: string }[],
    tabletCount: number,
    daysToCreate: number = 30,
    phaseStartDate: Date,
    startingDayOffset: number = 0, // New parameter to continue day numbering
    batch?: WriteBatch // Optional WriteBatch parameter
  ): Promise<
    Array<{ id: string; intake_time: Timestamp; day_number: number }>
  > {
    console.log(
      `Creating initial medication intakes for ${daysToCreate} days. Phase: ${phaseName}. Starting from: ${phaseStartDate.toISOString()}. Day numbering starts from: ${
        startingDayOffset + 1
      }`
    );
    const createdIntakesInfo: Array<{
      id: string;
      intake_time: Timestamp;
      day_number: number;
    }> = [];

    const preferredHour = 8; // Default to 8 AM
    let localBatch: WriteBatch | null = null;

    try {
      // If no batch is provided, create a local one to commit at the end of this function
      if (!batch) {
        localBatch = writeBatch(db);
      }
      const currentBatch = batch || localBatch;

      for (let i = 0; i < daysToCreate; i++) {
        const intakeDate = new Date(phaseStartDate);
        intakeDate.setDate(phaseStartDate.getDate() + i);
        intakeDate.setHours(preferredHour, 0, 0, 0);

        const intakeTimestamp = Timestamp.fromDate(intakeDate);
        const intakeEndTimestamp = Timestamp.fromDate(
          new Date(intakeDate.getTime() + 60 * 60 * 1000) // 1 hour window
        );

        const medicationDetail = medications[0] || {
          name: "FDC",
          dosage: `${tabletCount} tablet(s)`,
        };

        const intakeData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          treatment_phase_ref: phaseRef,
          medication_name: medicationDetail.name,
          dosage: medicationDetail.dosage,
          intake_time: intakeTimestamp,
          intake_time_end: intakeEndTimestamp,
          adherence_status: "Pending",
          video_url: null,
          recorded_by: null,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        };

        const newIntakeRef = doc(medicationIntakesCollection); // Generate new ref
        currentBatch.set(newIntakeRef, intakeData); // Use batch.set

        createdIntakesInfo.push({
          id: newIntakeRef.id,
          intake_time: intakeTimestamp,
          day_number: startingDayOffset + i + 1,
        });
      }

      // If a local batch was created, commit it now
      if (localBatch) {
        await localBatch.commit();
        console.log(
          `Finished creating ${
            createdIntakesInfo.length
          } initial medication intakes (committed locally). Day numbers: ${
            startingDayOffset + 1
          } to ${startingDayOffset + daysToCreate}`
        );
      } else {
        console.log(
          `Queued ${
            createdIntakesInfo.length
          } initial medication intakes to the provided batch. Day numbers: ${
            startingDayOffset + 1
          } to ${startingDayOffset + daysToCreate}`
        );
      }
      return createdIntakesInfo;
    } catch (error) {
      console.error("Error creating initial medication intakes:", error);
      throw error;
    }
  },
};

// Function to update a single medication intake and recalculate treatment progress
export const updateMedicationIntake = async (
  intakeId: string,
  updateData: Partial<
    Omit<MedicationIntake, "id" | "created_at" | "patient_ref" | "tb_code">
  >,
  tbCodeForLog?: string,
  patientRefForLog?: DocumentReference
) => {
  try {
    const intakeRef = doc(medicationIntakesCollection, intakeId);
    const dataToUpdate = {
      ...updateData,
      updated_at: serverTimestamp(),
    };
    await updateDoc(intakeRef, dataToUpdate);

    // Timeline logging
    if (updateData.adherence_status) {
      let finalPatientRef = patientRefForLog;
      let finalTbCode = tbCodeForLog;
      let medicationName = "Unknown Medication";

      if (!finalPatientRef || !finalTbCode) {
        try {
          const intakeSnap = await getDoc(intakeRef);
          if (intakeSnap.exists()) {
            const intakeData = intakeSnap.data() as MedicationIntake;

            if (!finalPatientRef && intakeData.patient_ref) {
              finalPatientRef = intakeData.patient_ref;
            }
            finalTbCode = finalTbCode || intakeData.tb_code;
            medicationName = intakeData.medication_name || medicationName;
          } else {
            console.error(
              "Failed to fetch intake details for timeline logging - intake not found."
            );
            // Cannot log without patient_ref and tb_code
            return {
              success: true,
              id: intakeId,
              message:
                "Intake updated, but timeline log skipped (details missing).",
            };
          }
        } catch (fetchError) {
          console.error(
            "Error fetching intake details for timeline logging:",
            fetchError
          );
          // Cannot log reliably
          return {
            success: true,
            id: intakeId,
            message: "Intake updated, timeline log skipped (fetch error).",
          };
        }
      }

      if (finalPatientRef && finalTbCode) {
        try {
          await patientTimelineService.addTimelineEntry({
            patient_ref: finalPatientRef,
            tb_code: finalTbCode,
            info: `Medication Dose: ${medicationName} - Status changed to: ${updateData.adherence_status}. Intake ID: ${intakeId}.`,
          });
        } catch (timelineError) {
          console.error(
            "Error logging medication intake status update to timeline:",
            timelineError
          );
        }
      }
    }

    // After updating, recalculate treatment progress if tbCode and patientRef are available
    if (tbCodeForLog && patientRefForLog) {
      await medicationIntakeService.recalculateTreatmentProgress(
        tbCodeForLog,
        patientRefForLog
      );
    } else {
      // If tbCode or patientRefForLog is not directly passed, try to get them from the document
      // This path might be taken if the caller doesn't have tbCode/patientRef readily available
      // However, for recalculateTreatmentProgress, they are essential.
      // Fetching them again here if not available might be redundant if already fetched for timeline.
      // Consider if this logic should ensure they are fetched once if needed for either timeline or recalculation.
      try {
        const intakeSnap = await getDoc(intakeRef);
        if (intakeSnap.exists()) {
          const intakeData = intakeSnap.data() as MedicationIntake;
          const patientRefFromData = intakeData.patient_ref;
          await medicationIntakeService.recalculateTreatmentProgress(
            intakeData.tb_code,
            patientRefFromData
          );
        }
      } catch (recalcError) {
        console.error(
          "Error during secondary attempt to recalculate treatment progress:",
          recalcError
        );
      }
    }

    return {
      success: true,
      id: intakeId,
      message: "Medication intake updated successfully",
    };
  } catch (error) {
    console.error("Error updating medication intake:", error);
    throw error;
  }
};
