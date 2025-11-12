import {
  collection,
  query,
  where,
  getDocs,
  writeBatch,
  DocumentReference,
  Timestamp,
  doc,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

export interface ReminderCleanupOptions {
  patientRef: DocumentReference;
  tbCode: string;
  fromDate?: Date; // Only delete reminders from this date onwards
  reminderTypes?: string[]; // Optional filter for specific reminder types
  dryRun?: boolean; // If true, only return what would be deleted without actually deleting
}

export interface ReminderCleanupResult {
  success: boolean;
  message: string;
  deletedReminders: number;
  deletedMedicationIntakes: number;
  deletedMonthlyCheckups: number;
  errors: string[];
  dryRunResults?: {
    remindersToDelete: any[];
    medicationIntakesToDelete: any[];
    monthlyCheckupsToDelete: any[];
  };
}

// Add interface for selective data type deletion
interface DataTypeSelection {
  treatmentPlans?: boolean;
  treatmentPhases?: boolean;
  reminders?: boolean;
  medicationIntakes?: boolean;
  monthlyCheckups?: boolean;
  labResults?: boolean;
  patientWeights?: boolean;
  treatmentProgress?: boolean;
}

class ReminderCleanupService {
  /**
   * Delete future reminders and their referenced documents
   */
  async deleteFutureRemindersWithReferences(
    options: ReminderCleanupOptions
  ): Promise<ReminderCleanupResult> {
    const {
      patientRef,
      tbCode,
      fromDate = new Date(),
      reminderTypes,
      dryRun = false,
    } = options;

    console.log("🧹 Starting reminder cleanup process...", {
      patientId: patientRef.id,
      tbCode,
      fromDate: fromDate.toISOString(),
      reminderTypes,
      dryRun,
    });

    try {
      // Step 1: Find all future reminders
      let remindersQuery = query(
        collection(db, COLLECTIONS.REMINDERS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("status", "==", "Pending"),
        where("due_date", ">=", Timestamp.fromDate(fromDate))
      );

      const remindersSnap = await getDocs(remindersQuery);
      const reminders = remindersSnap.docs.map((doc) => ({
        id: doc.id,
        ref: doc.ref,
        data: doc.data(),
      }));

      console.log(`📋 Found ${reminders.length} future reminders`);

      // Filter by reminder types if specified
      const filteredReminders = reminderTypes
        ? reminders.filter((reminder) =>
            reminderTypes.includes(reminder.data.reminder_type)
          )
        : reminders;

      console.log(
        `📋 After filtering: ${filteredReminders.length} reminders to process`
      );

      // Step 2: Collect referenced documents
      const medicationIntakesToDelete: any[] = [];
      const monthlyCheckupsToDelete: any[] = [];
      const errors: string[] = [];

      for (const reminder of filteredReminders) {
        try {
          // Check for medication intake reference
          if (reminder.data.medication_intake_ref) {
            const intakeDoc = await getDoc(reminder.data.medication_intake_ref);
            if (intakeDoc.exists()) {
              medicationIntakesToDelete.push({
                id: intakeDoc.id,
                ref: intakeDoc.ref,
                data: intakeDoc.data(),
                reminderRef: reminder.ref,
              });
            }
          }

          // Check for monthly checkup reference
          if (reminder.data.monthly_checkup_ref) {
            const checkupDoc = await getDoc(reminder.data.monthly_checkup_ref);
            if (checkupDoc.exists()) {
              monthlyCheckupsToDelete.push({
                id: checkupDoc.id,
                ref: checkupDoc.ref,
                data: checkupDoc.data(),
                reminderRef: reminder.ref,
              });
            }
          }
        } catch (error) {
          console.error(`Error processing reminder ${reminder.id}:`, error);
          errors.push(
            `Failed to process reminder ${reminder.id}: ${error.message}`
          );
        }
      }

      console.log("📊 Cleanup summary:", {
        reminders: filteredReminders.length,
        medicationIntakes: medicationIntakesToDelete.length,
        monthlyCheckups: monthlyCheckupsToDelete.length,
        errors: errors.length,
      });

      // If dry run, return what would be deleted
      if (dryRun) {
        return {
          success: true,
          message: `Dry run completed. Would delete ${filteredReminders.length} reminders, ${medicationIntakesToDelete.length} medication intakes, and ${monthlyCheckupsToDelete.length} monthly checkups.`,
          deletedReminders: 0,
          deletedMedicationIntakes: 0,
          deletedMonthlyCheckups: 0,
          errors,
          dryRunResults: {
            remindersToDelete: filteredReminders,
            medicationIntakesToDelete,
            monthlyCheckupsToDelete,
          },
        };
      }

      // Step 3: Execute deletions using batch operations
      return await this._executeCleanupBatch(
        filteredReminders,
        medicationIntakesToDelete,
        monthlyCheckupsToDelete,
        errors
      );
    } catch (error) {
      console.error("❌ Error in reminder cleanup:", error);
      return {
        success: false,
        message: `Cleanup failed: ${error.message}`,
        deletedReminders: 0,
        deletedMedicationIntakes: 0,
        deletedMonthlyCheckups: 0,
        errors: [error.message],
      };
    }
  }

  /**
   * Execute the actual deletion using batch operations
   */
  private async _executeCleanupBatch(
    reminders: any[],
    medicationIntakes: any[],
    monthlyCheckups: any[],
    errors: string[]
  ): Promise<ReminderCleanupResult> {
    let deletedReminders = 0;
    let deletedMedicationIntakes = 0;
    let deletedMonthlyCheckups = 0;

    try {
      // Calculate total operations
      const totalOperations =
        reminders.length + medicationIntakes.length + monthlyCheckups.length;

      console.log(`🔥 Executing ${totalOperations} delete operations...`);

      // Firestore batch limit is 500 operations
      const BATCH_SIZE = 450; // Leave some buffer
      let currentBatch = writeBatch(db);
      let operationsInBatch = 0;

      // Add reminders to batch
      for (const reminder of reminders) {
        currentBatch.delete(reminder.ref);
        operationsInBatch++;
        deletedReminders++;

        if (operationsInBatch >= BATCH_SIZE) {
          await currentBatch.commit();
          console.log(
            `📦 Committed batch with ${operationsInBatch} operations`
          );
          currentBatch = writeBatch(db);
          operationsInBatch = 0;
        }
      }

      // Add medication intakes to batch
      for (const intake of medicationIntakes) {
        currentBatch.delete(intake.ref);
        operationsInBatch++;
        deletedMedicationIntakes++;

        if (operationsInBatch >= BATCH_SIZE) {
          await currentBatch.commit();
          console.log(
            `📦 Committed batch with ${operationsInBatch} operations`
          );
          currentBatch = writeBatch(db);
          operationsInBatch = 0;
        }
      }

      // Add monthly checkups to batch
      for (const checkup of monthlyCheckups) {
        currentBatch.delete(checkup.ref);
        operationsInBatch++;
        deletedMonthlyCheckups++;

        if (operationsInBatch >= BATCH_SIZE) {
          await currentBatch.commit();
          console.log(
            `📦 Committed batch with ${operationsInBatch} operations`
          );
          currentBatch = writeBatch(db);
          operationsInBatch = 0;
        }
      }

      // Commit final batch if there are remaining operations
      if (operationsInBatch > 0) {
        await currentBatch.commit();
        console.log(
          `📦 Committed final batch with ${operationsInBatch} operations`
        );
      }

      console.log("✅ Cleanup completed successfully:", {
        deletedReminders,
        deletedMedicationIntakes,
        deletedMonthlyCheckups,
      });

      return {
        success: true,
        message: `Successfully deleted ${deletedReminders} reminders, ${deletedMedicationIntakes} medication intakes, and ${deletedMonthlyCheckups} monthly checkups.`,
        deletedReminders,
        deletedMedicationIntakes,
        deletedMonthlyCheckups,
        errors,
      };
    } catch (error) {
      console.error("❌ Error executing cleanup batch:", error);
      return {
        success: false,
        message: `Batch deletion failed: ${error.message}`,
        deletedReminders,
        deletedMedicationIntakes,
        deletedMonthlyCheckups,
        errors: [...errors, error.message],
      };
    }
  }

  /**
   * Delete all future reminders for a patient (convenience method)
   */
  async deleteAllFutureReminders(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate?: Date
  ): Promise<ReminderCleanupResult> {
    return this.deleteFutureRemindersWithReferences({
      patientRef,
      tbCode,
      fromDate,
    });
  }

  /**
   * Delete only medication-related future reminders (convenience method)
   */
  async deleteFutureMedicationReminders(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate?: Date
  ): Promise<ReminderCleanupResult> {
    return this.deleteFutureRemindersWithReferences({
      patientRef,
      tbCode,
      fromDate,
      reminderTypes: ["Medication", "MedicationIntake"],
    });
  }

  /**
   * Delete only checkup-related future reminders (convenience method)
   */
  async deleteFutureCheckupReminders(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate?: Date
  ): Promise<ReminderCleanupResult> {
    return this.deleteFutureRemindersWithReferences({
      patientRef,
      tbCode,
      fromDate,
      reminderTypes: ["MonthlyCheckup"],
    });
  }

  /**
   * Preview what would be deleted (dry run convenience method)
   */
  async previewCleanup(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate?: Date
  ): Promise<ReminderCleanupResult> {
    return this.deleteFutureRemindersWithReferences({
      patientRef,
      tbCode,
      fromDate,
      dryRun: true,
    });
  }

  /**
   * Helper method for batch deletion of document references
   */
  private async _batchDelete(docRefs: DocumentReference[]): Promise<void> {
    if (docRefs.length === 0) return;

    const BATCH_SIZE = 450; // Leave buffer for 500 limit

    for (let i = 0; i < docRefs.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      const batchRefs = docRefs.slice(i, i + BATCH_SIZE);

      batchRefs.forEach((ref) => batch.delete(ref));

      await batch.commit();
      console.log(`📦 Deleted batch of ${batchRefs.length} documents`);
    }
  }

  /**
   * DANGER: Complete patient treatment data wipe
   * Deletes ALL treatment-related data for a patient including:
   * - Treatment plans
   * - Treatment phases
   * - Reminders
   * - Medication intakes
   * - Monthly checkups
   * - Lab results
   * - Patient weights
   * - Treatment progress entries
   */
  async wipePatientTreatmentData({
    patientRef,
    tbCode,
    dryRun = false,
    selectedDataTypes,
  }: {
    patientRef: DocumentReference;
    tbCode?: string;
    dryRun?: boolean;
    selectedDataTypes?: DataTypeSelection;
  }): Promise<{
    success: boolean;
    deletedCounts: {
      treatmentPlans: number;
      treatmentPhases: number;
      reminders: number;
      medicationIntakes: number;
      monthlyCheckups: number;
      labResults: number;
      patientWeights: number;
      treatmentProgress: number;
    };
    errors: string[];
  }> {
    console.log(
      `${dryRun ? "🔍 DRY RUN - " : "🗑️ "}Wiping treatment data for patient:`,
      {
        patientId: patientRef.id,
        tbCode,
        dryRun,
        selectedDataTypes: selectedDataTypes || "all",
      }
    );

    const deletedCounts = {
      treatmentPlans: 0,
      treatmentPhases: 0,
      reminders: 0,
      medicationIntakes: 0,
      monthlyCheckups: 0,
      labResults: 0,
      patientWeights: 0,
      treatmentProgress: 0,
    };
    const errors: string[] = [];

    // If no selectedDataTypes provided, select all (backwards compatibility)
    const dataTypesToDelete = selectedDataTypes || {
      treatmentPlans: true,
      treatmentPhases: true,
      reminders: true,
      medicationIntakes: true,
      monthlyCheckups: true,
      labResults: true,
      patientWeights: true,
      treatmentProgress: true,
    };

    try {
      let treatmentPlanRefs: DocumentReference[] = [];

      // 1. Get all treatment plans for this patient (needed for phases deletion)
      if (
        dataTypesToDelete.treatmentPlans ||
        dataTypesToDelete.treatmentPhases
      ) {
        let treatmentPlansQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          treatmentPlansQuery = query(
            treatmentPlansQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const treatmentPlansSnap = await getDocs(treatmentPlansQuery);
        console.log(`Found ${treatmentPlansSnap.docs.length} treatment plans`);

        treatmentPlanRefs = treatmentPlansSnap.docs.map((doc) => doc.ref);

        if (dataTypesToDelete.treatmentPlans) {
          deletedCounts.treatmentPlans = treatmentPlanRefs.length;
        }
      }

      // 2. Delete treatment phases
      if (dataTypesToDelete.treatmentPhases) {
        for (const treatmentPlanRef of treatmentPlanRefs) {
          const phasesQuery = query(
            collection(db, COLLECTIONS.TREATMENT_PHASES),
            where("treatment_plan_ref", "==", treatmentPlanRef)
          );

          const phasesSnap = await getDocs(phasesQuery);
          console.log(
            `Found ${phasesSnap.docs.length} treatment phases for plan ${treatmentPlanRef.id}`
          );

          if (!dryRun) {
            await this._batchDelete(phasesSnap.docs.map((doc) => doc.ref));
          }
          deletedCounts.treatmentPhases += phasesSnap.docs.length;
        }
      }

      // 3. Delete reminders
      if (dataTypesToDelete.reminders) {
        let remindersQuery = query(
          collection(db, COLLECTIONS.REMINDERS),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          remindersQuery = query(
            remindersQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const remindersSnap = await getDocs(remindersQuery);
        console.log(`Found ${remindersSnap.docs.length} reminders to delete`);

        if (!dryRun) {
          await this._batchDelete(remindersSnap.docs.map((doc) => doc.ref));
        }
        deletedCounts.reminders = remindersSnap.docs.length;
      }

      // 4. Delete medication intakes
      if (dataTypesToDelete.medicationIntakes) {
        let medicationIntakesQuery = query(
          collection(db, COLLECTIONS.MEDICATION_INTAKES),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          medicationIntakesQuery = query(
            medicationIntakesQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const medicationIntakesSnap = await getDocs(medicationIntakesQuery);
        console.log(
          `Found ${medicationIntakesSnap.docs.length} medication intakes to delete`
        );

        if (!dryRun) {
          await this._batchDelete(
            medicationIntakesSnap.docs.map((doc) => doc.ref)
          );
        }
        deletedCounts.medicationIntakes = medicationIntakesSnap.docs.length;
      }

      // 5. Delete monthly checkups
      if (dataTypesToDelete.monthlyCheckups) {
        let monthlyCheckupsQuery = query(
          collection(db, COLLECTIONS.MONTHLY_CHECKUP),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          monthlyCheckupsQuery = query(
            monthlyCheckupsQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const monthlyCheckupsSnap = await getDocs(monthlyCheckupsQuery);
        console.log(
          `Found ${monthlyCheckupsSnap.docs.length} monthly checkups to delete`
        );

        if (!dryRun) {
          await this._batchDelete(
            monthlyCheckupsSnap.docs.map((doc) => doc.ref)
          );
        }
        deletedCounts.monthlyCheckups = monthlyCheckupsSnap.docs.length;
      }

      // 6. Delete lab results
      if (dataTypesToDelete.labResults) {
        let labResultsQuery = query(
          collection(db, COLLECTIONS.LAB_RESULTS),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          labResultsQuery = query(
            labResultsQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const labResultsSnap = await getDocs(labResultsQuery);
        console.log(
          `Found ${labResultsSnap.docs.length} lab results to delete`
        );

        if (!dryRun) {
          await this._batchDelete(labResultsSnap.docs.map((doc) => doc.ref));
        }
        deletedCounts.labResults = labResultsSnap.docs.length;
      }

      // 7. Delete patient weights
      if (dataTypesToDelete.patientWeights) {
        let patientWeightsQuery = query(
          collection(db, COLLECTIONS.PATIENT_WEIGHTS),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          patientWeightsQuery = query(
            patientWeightsQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const patientWeightsSnap = await getDocs(patientWeightsQuery);
        console.log(
          `Found ${patientWeightsSnap.docs.length} patient weights to delete`
        );

        if (!dryRun) {
          await this._batchDelete(
            patientWeightsSnap.docs.map((doc) => doc.ref)
          );
        }
        deletedCounts.patientWeights = patientWeightsSnap.docs.length;
      }

      // 8. Delete treatment progress entries
      if (dataTypesToDelete.treatmentProgress) {
        let treatmentProgressQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PROGRESS),
          where("patient_ref", "==", patientRef)
        );

        if (tbCode) {
          treatmentProgressQuery = query(
            treatmentProgressQuery,
            where("tb_code", "==", tbCode)
          );
        }

        const treatmentProgressSnap = await getDocs(treatmentProgressQuery);
        console.log(
          `Found ${treatmentProgressSnap.docs.length} treatment progress entries to delete`
        );

        if (!dryRun) {
          await this._batchDelete(
            treatmentProgressSnap.docs.map((doc) => doc.ref)
          );
        }
        deletedCounts.treatmentProgress = treatmentProgressSnap.docs.length;
      }

      // 9. Finally, delete treatment plans (must be last due to dependencies)
      if (dataTypesToDelete.treatmentPlans && !dryRun) {
        await this._batchDelete(treatmentPlanRefs);
      }

      console.log(
        `${dryRun ? "🔍 DRY RUN SUMMARY" : "✅ WIPE COMPLETED"}:`,
        deletedCounts
      );

      return {
        success: true,
        deletedCounts,
        errors,
      };
    } catch (error) {
      console.error("❌ Error wiping patient treatment data:", error);
      errors.push(`Wipe failed: ${error.message}`);
      return {
        success: false,
        deletedCounts,
        errors,
      };
    }
  }
}

export const reminderCleanupService = new ReminderCleanupService();
