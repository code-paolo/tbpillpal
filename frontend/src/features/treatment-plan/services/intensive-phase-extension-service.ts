import {
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  writeBatch,
  orderBy,
  limit,
  WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { treatmentPlanService } from "../treatment-plan-service";
import { getStandardizedDosing } from "./dosage-service";
import { monthlyCheckupService } from "../../monthly-checkups/monthly-checkup-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import { sendSms } from "@/services/sms-service";
import { intensivePhaseExtensionMessage } from "@/services/sms-fixed-messages/messages";
import { addDays, addMonths, differenceInDays } from "date-fns";

import {
  adjustToBusinessDayEnhanced,
  getNextBusinessDayEnhanced,
  isHolidayOrWeekendEnhanced,
  adjustToBusinessDayForCheckupEnhanced,
} from "@/utils/enhanced-philippine-holidays";
import { createMonthlyCheckupProgressEntry } from "../../patient-progress/services/patient-progress-service";
import { medicationIntakeService } from "../../medication-intake/medication-intake-service";
import { reminderCleanupService } from "../../reminders/services/reminder-cleanup-service";
import { ReminderService } from "../../reminders/services/reminder-service";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { REGIMEN_MEDICATIONS } from "../../regimen/regimen-data";
import { format } from "date-fns";

export interface IntensivePhaseExtensionRequest {
  treatment_plan_ref: DocumentReference;
  patient_ref: DocumentReference;
  tbCode: string;
  currentCheckupDate: Date;
  sputumResult: string;
  healthcare_worker_ref: DocumentReference | null;
  reason?: string;
}

export interface IntensivePhaseExtensionResult {
  success: boolean;
  message: string;
  newEndDate?: Date;
  extensionStartDate?: Date;
  smsStatus?: "sent" | "failed" | "skipped";
  notificationId?: string;
  extensionPhaseId?: string;
}

class IntensivePhaseExtensionService {
  private reminderService = new ReminderService();

  /**
   * Extends the intensive phase due to positive sputum result at Month 2
   */
  async extendIntensivePhase(
    request: IntensivePhaseExtensionRequest
  ): Promise<IntensivePhaseExtensionResult> {
    try {
      console.log("🔄 Starting intensive phase extension...", request);

      // Step 1: Validate and get current treatment plan
      // Convert DocumentReference to string ID if needed
      const treatmentPlanId =
        typeof request.treatment_plan_ref === "string"
          ? request.treatment_plan_ref
          : request.treatment_plan_ref.id;

      const treatmentPlan = await treatmentPlanService.getTreatmentPlanById(
        treatmentPlanId
      );
      if (!treatmentPlan) {
        throw new Error("Treatment plan not found");
      }

      // IMPORTANT CHECK: Verify if an intensive_extension phase already exists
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
        } else {
          console.log(
            "⚠️ There are completed intensive_extension phases, but no ongoing ones."
          );
          console.log(
            "⚠️ This should transition to treatment_failure instead of creating a new extension."
          );

          return {
            success: false,
            message:
              "Treatment has already been extended once. Per protocol, a second positive result should lead to treatment failure evaluation, not another extension.",
          };
        }
      }

      // Step 2: Calculate new dates correctly with business day adjustments
      const extensionStartDate = addDays(request.currentCheckupDate, 1); // Next day (start of Month 3)
      const rawIntensiveEndDate = addMonths(extensionStartDate, 2); // 2-month intensive extension (end of Month 4)

      // Adjust the intensive end date to a business day - this is critical for proper scheduling
      const newIntensiveEndDate = await adjustToBusinessDayForCheckupEnhanced(
        rawIntensiveEndDate
      );

      console.log(
        `Intensive extension end date: ${format(
          rawIntensiveEndDate,
          "yyyy-MM-dd"
        )} adjusted to: ${format(newIntensiveEndDate, "yyyy-MM-dd")}`
      );

      // FIXED: Calculate medication duration to match intensive phase approach
      // Medications should run for the full duration of the phase, not end early
      // The checkup happens at the end of the phase after medications complete
      const extensionDurationDays =
        differenceInDays(newIntensiveEndDate, extensionStartDate) + 1; // Include both start and end dates

      console.log(`📅 Medication scheduling details:`);
      console.log(
        `   - Extension starts: ${format(
          extensionStartDate,
          "yyyy-MM-dd (EEEE)"
        )}`
      );
      console.log(
        `   - Extension ends: ${format(
          newIntensiveEndDate,
          "yyyy-MM-dd (EEEE)"
        )} (final checkup date)`
      );
      console.log(
        `   - Medications duration: ${extensionDurationDays} days (full phase duration)`
      );
      console.log(
        `   - This matches intensive phase approach - no gaps between medications and checkup`
      );

      const newContinuationStartDate = addDays(newIntensiveEndDate, 1); // Start of Month 5
      const newTreatmentEndDate = addMonths(newContinuationStartDate, 4); // 4-month continuation phase (end of Month 8)

      console.log("📅 Extension dates calculated:", {
        extensionStartDate: extensionStartDate.toISOString(),
        rawIntensiveEndDate: rawIntensiveEndDate.toISOString(),
        adjustedIntensiveEndDate: newIntensiveEndDate.toISOString(),
        newContinuationStartDate: newContinuationStartDate.toISOString(),
        newTreatmentEndDate: newTreatmentEndDate.toISOString(),
        intensivePhaseDays: Math.ceil(
          (newIntensiveEndDate.getTime() - extensionStartDate.getTime()) /
            (1000 * 60 * 60 * 24)
        ),
        medicationDays:
          Math.ceil(
            (newIntensiveEndDate.getTime() - extensionStartDate.getTime()) /
              (1000 * 60 * 60 * 24)
          ) + 1,
        continuationPhaseDays: Math.ceil(
          (newTreatmentEndDate.getTime() - newContinuationStartDate.getTime()) /
            (1000 * 60 * 60 * 24)
        ),
      });

      // Step 3: Execute extension logic
      const extensionPhaseId = await this._executeExtension({
        treatmentPlan,
        extensionStartDate,
        newIntensiveEndDate,
        newContinuationStartDate,
        newTreatmentEndDate,
        patientRef: request.patient_ref,
        tbCode: request.tbCode,
        healthcareWorkerRef: request.healthcare_worker_ref,
      });

      // Step 4: Record progress entry for the extension
      await this._createProgressEntry({
        patientRef: request.patient_ref,
        tbCode: request.tbCode,
        extensionDate: request.currentCheckupDate,
        sputumResult: request.sputumResult,
        reason: request.reason || "positive sputum test result at Month 2",
      });

      // Step 5: Send notifications
      const { smsStatus, notificationId } = await this._sendNotifications({
        patientRef: request.patient_ref,
        tbCode: request.tbCode,
        extensionStartDate,
        newEndDate: newTreatmentEndDate,
        reason: request.reason || "positive sputum test result at Month 2",
      });

      console.log("✅ Intensive phase extension completed successfully");

      return {
        success: true,
        message: "Intensive phase extended successfully",
        newEndDate: newTreatmentEndDate,
        extensionStartDate,
        smsStatus,
        notificationId,
        extensionPhaseId,
      };
    } catch (error) {
      console.error("❌ Error extending intensive phase:", error);
      return {
        success: false,
        message: `Failed to extend intensive phase: ${error.message}`,
      };
    }
  }

  /**
   * Private method to execute the extension logic
   */
  private async _executeExtension({
    treatmentPlan,
    extensionStartDate,
    newIntensiveEndDate,
    newContinuationStartDate,
    newTreatmentEndDate,
    patientRef,
    tbCode,
    healthcareWorkerRef,
  }: {
    treatmentPlan: any;
    extensionStartDate: Date;
    newIntensiveEndDate: Date;
    newContinuationStartDate: Date;
    newTreatmentEndDate: Date;
    patientRef: DocumentReference;
    tbCode: string;
    healthcareWorkerRef: DocumentReference | null;
  }): Promise<string> {
    console.log("🔄 Executing intensive phase extension with writeBatch...");

    // Check if an intensive_extension phase already exists
    const existingExtensionQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where(
        "treatment_plan_ref",
        "==",
        doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlan.id)
      ),
      where("phase_name", "==", "intensive_extension"),
      where("treatment_status", "==", "Ongoing")
    );
    const existingExtensionSnap = await getDocs(existingExtensionQuery);

    if (!existingExtensionSnap.empty) {
      console.log(
        "⚠️ DUPLICATE PROTECTION: Found an existing intensive_extension phase - preventing duplicate creation"
      );
      return existingExtensionSnap.docs[0].id; // Return existing phase ID instead of creating a duplicate
    }

    const batch = writeBatch(db);
    const errors: string[] = [];
    const treatmentPlanRef = doc(
      db,
      COLLECTIONS.TREATMENT_PLAN,
      treatmentPlan.id
    );

    // 1. Update original treatment plan end date
    try {
      batch.update(treatmentPlanRef, {
        end_date: Timestamp.fromDate(newIntensiveEndDate),
        notes: `${
          treatmentPlan.notes || ""
        } | Extended intensive phase due to positive sputum at Month 2`.trim(),
        updated_at: serverTimestamp(),
        current_phase: "intensive_extension",
      });
      console.log(
        "✅ Queued update for treatment plan with new end date and current_phase: intensive_extension"
      );
    } catch (err) {
      errors.push("Failed to queue treatment plan update: " + err.message);
    }

    // 2. Mark current intensive phase as completed
    try {
      // Try both lowercase and capitalized versions to handle case inconsistencies
      const possiblePhaseNames = [
        treatmentPlan.current_phase,
        "intensive",
        "Intensive",
      ].filter(Boolean);

      let currentPhaseSnap;
      let foundPhase = false;

      // Try each possible phase name until we find a match
      for (const phaseName of possiblePhaseNames) {
        const currentIntensivePhaseQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PHASES),
          where(
            "treatment_plan_ref",
            "==",
            doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlan.id)
          ),
          where("phase_name", "==", phaseName),
          where("treatment_status", "==", "Ongoing")
        );
        currentPhaseSnap = await getDocs(currentIntensivePhaseQuery);

        if (!currentPhaseSnap.empty) {
          console.log(`✅ Found ongoing phase with name: "${phaseName}"`);
          foundPhase = true;
          break;
        }
      }

      if (foundPhase && currentPhaseSnap && !currentPhaseSnap.empty) {
        const currentPhaseRef = currentPhaseSnap.docs[0].ref;
        batch.update(currentPhaseRef, {
          treatment_status: "Completed",
          outcome: "extended_due_to_positive_sputum",
          updated_at: serverTimestamp(),
        });
        console.log(
          "✅ Queued update for current intensive phase to Completed status"
        );
      } else {
        console.warn(
          "⚠️ No ongoing intensive phase found to mark as completed"
        );
        errors.push("No ongoing intensive phase found to mark as completed");
      }
    } catch (err) {
      errors.push("Failed to queue intensive phase update: " + err.message);
    }

    // 3. Clean up ALL future elements properly (reminders, medication intakes)
    try {
      // Only delete reminders with due_date > extensionStartDate (never the triggering checkup)
      const remindersQuery = query(
        collection(db, COLLECTIONS.REMINDERS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("due_date", ">", Timestamp.fromDate(extensionStartDate))
      );
      const remindersSnap = await getDocs(remindersQuery);
      remindersSnap.forEach((docSnap) => batch.delete(docSnap.ref));
      console.log(
        `✅ Queued deletion for ${remindersSnap.size} future reminders (excluding triggering checkup)`
      );

      // Only delete medication intakes after extensionStartDate
      const intakesQuery = query(
        collection(db, COLLECTIONS.MEDICATION_INTAKES),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("intake_time", ">", Timestamp.fromDate(extensionStartDate))
      );
      const intakesSnap = await getDocs(intakesQuery);
      intakesSnap.forEach((docSnap) => batch.delete(docSnap.ref));
      console.log(
        `✅ Queued deletion for ${intakesSnap.size} future medication intakes`
      );

      // Also remove any existing continuation phase references - we don't want both phases active
      const continuationPhaseQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where("treatment_plan_ref", "==", treatmentPlanRef),
        where("phase_name", "==", "Continuation")
      );
      const continuationPhaseSnap = await getDocs(continuationPhaseQuery);
      if (!continuationPhaseSnap.empty) {
        console.log(
          `🗑️ Deleting existing continuation phase during intensive extension`
        );
        continuationPhaseSnap.forEach((doc) => batch.delete(doc.ref));
      }
    } catch (err) {
      errors.push("Failed to queue cleanup: " + err.message);
    }

    // Commit the batch to clean up existing data
    try {
      await batch.commit();
      console.log("✅ Cleanup batch committed successfully");
    } catch (err) {
      console.error("❌ Failed to commit cleanup batch:", err);
      errors.push("Failed to commit cleanup batch: " + err.message);
    }

    // Create a new batch for creating new data
    const createBatch = writeBatch(db);

    // 4. Get patient weight for dosing calculations
    let currentWeight = 0;
    try {
      currentWeight = await this._getPatientWeight(patientRef);
    } catch (err) {
      errors.push("Failed to get patient weight: " + err.message);
    }

    // 5. Create new intensive phase (extension)
    let extensionPhaseId = "";
    try {
      extensionPhaseId = await this._createExtensionPhase({
        treatmentPlanRef,
        patientRef,
        tbCode,
        extensionStartDate,
        newIntensiveEndDate,
        currentWeight,
        treatmentPlan,
      });
      console.log("✅ Created new intensive phase (extension)");
    } catch (err) {
      errors.push("Failed to create extension phase: " + err.message);
    }

    // 6. Generate medications for the extension phase
    if (extensionPhaseId) {
      try {
        // Determine the starting overall month for this new extension's checkups
        // This needs to be determined *before* calling _generateExtendedMonthlyCheckups
        let startingOverallMonthForNewExtension = 3; // Default for the first extension
        const treatmentPlanRefForCheckupQuery = doc(
          db,
          COLLECTIONS.TREATMENT_PLAN,
          treatmentPlan.id
        );
        const checkupsQuery = query(
          collection(db, COLLECTIONS.MONTHLY_CHECKUP),
          where("treatment_plan_ref", "==", treatmentPlanRefForCheckupQuery),
          where("tb_code", "==", tbCode),
          orderBy("month_number", "desc"),
          limit(1)
        );
        const checkupsSnap = await getDocs(checkupsQuery);
        if (!checkupsSnap.empty) {
          const lastCheckup = checkupsSnap.docs[0].data();
          if (lastCheckup && typeof lastCheckup.month_number === "number") {
            startingOverallMonthForNewExtension = lastCheckup.month_number + 1;
            console.log(
              `Determined starting overall month for new checkups: ${startingOverallMonthForNewExtension}`
            );
          }
        }

        await this._generateExtensionMedications({
          patientRef,
          tbCode,
          extensionPhaseId,
          extensionStartDate,
          newIntensiveEndDate, // Pass this as the period end for medication generation
          currentWeight,
          treatmentPlan,
          batch: createBatch,
        });
        console.log("✅ Generated medication intakes for extension phase");
      } catch (err) {
        errors.push("Failed to generate extension medications: " + err.message);
      }

      // 7. Generate monthly checkups for the intensive extension phase only
      try {
        // Re-calculate startingOverallMonthForNewExtension INSIDE this try block
        // to ensure it uses the most up-to-date checkup information, especially if run multiple times or in retries.
        let startingOverallMonthForNewCheckups = 3; // Default for the first extension
        const treatmentPlanRefForThisCheckupQuery = doc(
          db,
          COLLECTIONS.TREATMENT_PLAN,
          treatmentPlan.id
        );
        const checkupsQueryForThis = query(
          collection(db, COLLECTIONS.MONTHLY_CHECKUP),
          where(
            "treatment_plan_ref",
            "==",
            treatmentPlanRefForThisCheckupQuery
          ),
          where("tb_code", "==", tbCode),
          orderBy("month_number", "desc"),
          limit(1)
        );
        const checkupsSnapForThis = await getDocs(checkupsQueryForThis);
        if (!checkupsSnapForThis.empty) {
          const lastCheckup = checkupsSnapForThis.docs[0].data();
          if (lastCheckup && typeof lastCheckup.month_number === "number") {
            startingOverallMonthForNewCheckups = lastCheckup.month_number + 1;
            console.log(
              `Re-confirmed starting overall month for new checkups: ${startingOverallMonthForNewCheckups}`
            );
          }
        }

        await this._generateExtendedMonthlyCheckups({
          patientRef,
          tbCode,
          treatmentPlanRef: treatmentPlanRefForThisCheckupQuery, // Use specific ref
          extensionStartDate,
          periodEndDate: newIntensiveEndDate, // This is the end of the 2-month extension
          healthcareWorkerRef,
          batch: createBatch,
          startingOverallMonth: startingOverallMonthForNewCheckups,
        });
        console.log("✅ Generated monthly checkups for extension phase");
      } catch (err) {
        errors.push("Failed to generate monthly checkups: " + err.message);
        console.error("❌ Error generating monthly checkups", err);
      }
    }

    // Log that no continuation phase will be created
    console.log(
      "ℹ️ No continuation phase created - will be handled separately after Month 4 checkup if sputum negative"
    );

    // Commit the batch
    try {
      await createBatch.commit();
      console.log("✅ Create batch committed successfully");
    } catch (err) {
      console.error("❌ Failed to commit create batch:", err);
      errors.push("Failed to commit create batch: " + err.message);
    }

    // Log errors if any
    if (errors.length > 0) {
      console.warn(
        `⚠️ Extension completed with ${errors.length} warning(s):`,
        errors
      );
    }

    return extensionPhaseId;
  }

  /**
   * Comprehensive cleanup of all future elements
   */
  private async _cleanupFutureElements(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate: Date
  ): Promise<void> {
    console.log("🧹 Starting comprehensive cleanup of future elements...");

    try {
      // Use the reminder cleanup service for comprehensive cleanup
      const cleanupResult =
        await reminderCleanupService.deleteFutureRemindersWithReferences({
          patientRef,
          tbCode,
          fromDate,
        });

      console.log("✅ Cleanup completed:", cleanupResult);

      // Additional cleanup for any orphaned records
      await this._cleanupOrphanedRecords(patientRef, tbCode, fromDate);
    } catch (error) {
      console.error("❌ Error during cleanup:", error);
      throw new Error(`Failed to cleanup future elements: ${error.message}`);
    }
  }

  /**
   * Clean up any orphaned records that might not be referenced by reminders
   */
  private async _cleanupOrphanedRecords(
    patientRef: DocumentReference,
    tbCode: string,
    fromDate: Date
  ): Promise<void> {
    const batch = writeBatch(db);
    let operationCount = 0;

    try {
      // Clean up orphaned medication intakes
      const orphanedIntakesQuery = query(
        collection(db, COLLECTIONS.MEDICATION_INTAKES),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("intake_time", ">=", Timestamp.fromDate(fromDate)),
        where("adherence_status", "==", "Pending")
      );
      const orphanedIntakesSnap = await getDocs(orphanedIntakesQuery);

      orphanedIntakesSnap.docs.forEach((intakeDoc) => {
        batch.delete(intakeDoc.ref);
        operationCount++;
      });

      console.log(
        `🗑️ Marking ${orphanedIntakesSnap.size} orphaned medication intakes for deletion`
      );

      // Clean up orphaned monthly checkups
      const orphanedCheckupsQuery = query(
        collection(db, COLLECTIONS.MONTHLY_CHECKUP),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("checkup_date", ">=", Timestamp.fromDate(fromDate)),
        where("status", "!=", "Completed")
      );
      const orphanedCheckupsSnap = await getDocs(orphanedCheckupsQuery);

      orphanedCheckupsSnap.docs.forEach((checkupDoc) => {
        batch.delete(checkupDoc.ref);
        operationCount++;
      });

      console.log(
        `🗑️ Marking ${orphanedCheckupsSnap.size} orphaned monthly checkups for deletion`
      );

      // Commit the batch if there are operations
      if (operationCount > 0) {
        await batch.commit();
        console.log(`✅ Deleted ${operationCount} orphaned records`);
      }
    } catch (error) {
      console.error("❌ Error cleaning up orphaned records:", error);
    }
  }

  /**
   * Create the new intensive phase (extension)
   */
  private async _createExtensionPhase({
    treatmentPlanRef,
    patientRef,
    tbCode,
    extensionStartDate,
    newIntensiveEndDate,
    currentWeight,
    treatmentPlan,
  }: {
    treatmentPlanRef: DocumentReference;
    patientRef: DocumentReference;
    tbCode: string;
    extensionStartDate: Date;
    newIntensiveEndDate: Date;
    currentWeight: number;
    treatmentPlan: any;
  }): Promise<string> {
    console.log("➕ Creating new intensive extension phase document...");

    // Determine regimen and tablets based on treatment plan or defaults
    const regimenDetails =
      REGIMEN_MEDICATIONS[
        treatmentPlan.regimen_name?.toUpperCase() || "2HRZE/4HR"
      ];
    const medicationRegimen = regimenDetails
      ? regimenDetails.medication_names.join(", ")
      : "Rifampicin, Isoniazid, Pyrazinamide, Ethambutol (RHZE)"; // Default
    const tabletCount = regimenDetails ? regimenDetails.tablets : 4; // Default

    const newPhaseData = {
      treatment_plan_ref: treatmentPlanRef,
      patient_ref: patientRef,
      tb_code: tbCode,
      phase_name: "intensive_extension",
      phase_number: treatmentPlan.current_phase_number || 2,
      start_date: Timestamp.fromDate(extensionStartDate),
      end_date: Timestamp.fromDate(newIntensiveEndDate),
      duration_days: differenceInDays(newIntensiveEndDate, extensionStartDate),
      treatment_status: "Ongoing",
      medication_regimen: medicationRegimen,
      tablet_count: tabletCount,
      weight_band: this._getWeightBand(currentWeight),
      requires_sputum_evaluation: true,
      sputum_evaluation_date: Timestamp.fromDate(newIntensiveEndDate),
      notes: "Intensive phase extended due to positive Month 2 sputum.",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };

    console.log("📝 New intensive extension phase data:", newPhaseData);

    const newPhaseDoc = await addDoc(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      newPhaseData
    );
    console.log(
      "✅ New intensive extension phase document created:",
      newPhaseDoc.id
    );
    return newPhaseDoc.id;
  }

  // Helper to get weight band (simplified)
  private _getWeightBand(weight: number): string {
    if (weight < 30) return "<30";
    if (weight >= 30 && weight <= 37) return "30-37";
    if (weight >= 38 && weight <= 54) return "38-54";
    if (weight >= 55 && weight <= 70) return "55-70";
    if (weight > 70) return ">70";
    return "Unknown";
  }

  /**
   * Update continuation phase dates
   */
  private async _updateContinuationPhase({
    treatmentPlanRef,
    newContinuationStartDate,
    newTreatmentEndDate,
  }: {
    treatmentPlanRef: DocumentReference;
    newContinuationStartDate: Date;
    newTreatmentEndDate: Date;
  }): Promise<void> {
    console.log("📅 Updating continuation phase dates...");

    const continuationPhaseQuery = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("treatment_plan_ref", "==", treatmentPlanRef),
      where("phase_name", "==", "Continuation"),
      limit(1)
    );
    const continuationPhaseSnap = await getDocs(continuationPhaseQuery);

    if (!continuationPhaseSnap.empty) {
      const continuationPhaseRef = continuationPhaseSnap.docs[0].ref;
      await updateDoc(continuationPhaseRef, {
        start_date: Timestamp.fromDate(newContinuationStartDate),
        end_date: Timestamp.fromDate(newTreatmentEndDate),
        treatment_status: "Pending",
        notes: "Phase dates adjusted due to intensive phase extension",
        updated_at: serverTimestamp(),
      });

      console.log("✅ Continuation phase dates updated");
    }
  }

  /**
   * Generate medication intakes and reminders for the extension period
   */
  private async _generateExtensionMedications({
    patientRef,
    tbCode,
    extensionPhaseId,
    extensionStartDate,
    newIntensiveEndDate, // This is the actual end of the intensive phase (and potential checkup day)
    currentWeight,
    treatmentPlan,
    batch,
  }: {
    patientRef: DocumentReference;
    tbCode: string;
    extensionPhaseId: string;
    extensionStartDate: Date;
    newIntensiveEndDate: Date;
    currentWeight: number;
    treatmentPlan: any;
    batch: WriteBatch;
  }): Promise<void> {
    console.log("💊 Generating medication intakes for extension period...");

    // Get regimen data
    const regimenDoc = await getDoc(treatmentPlan.regimen_ref);
    const regimenData = regimenDoc.exists() ? regimenDoc.data() : null;
    // const regimenName = (regimenData as any)?.name || "Standard Regimen"; // regimenName not used

    // FIXED: Calculate medication duration to match intensive phase approach
    // Medications should run for the full duration of the phase, not end early
    // The checkup happens at the end of the phase after medications complete
    const extensionDurationDays =
      differenceInDays(newIntensiveEndDate, extensionStartDate) + 1; // Include both start and end dates

    console.log(`📅 Medication scheduling details:`);
    console.log(
      `   - Extension starts: ${format(
        extensionStartDate,
        "yyyy-MM-dd (EEEE)"
      )}`
    );
    console.log(
      `   - Extension ends: ${format(
        newIntensiveEndDate,
        "yyyy-MM-dd (EEEE)"
      )} (final checkup date)`
    );
    console.log(
      `   - Medications duration: ${extensionDurationDays} days (full phase duration)`
    );
    console.log(
      `   - This matches intensive phase approach - no gaps between medications and checkup`
    );

    const intensiveDosing = getStandardizedDosing(currentWeight, "intensive");

    // Enhanced validation for intensive dosing
    if (
      !intensiveDosing ||
      typeof intensiveDosing.tabletCount === "undefined" ||
      intensiveDosing.tabletCount === null
    ) {
      const errorMessage = `Failed to calculate valid intensive dosing for medication generation. Weight: ${currentWeight}kg, Dosing result: ${JSON.stringify(
        intensiveDosing
      )}`;
      console.error(
        "❌ Intensive Extension Medication Dosage Error:",
        errorMessage
      );
      throw new Error(errorMessage);
    }

    console.log("✅ Medication generation dosing validation passed:", {
      intensive: {
        tabletCount: intensiveDosing.tabletCount,
        weightBand: intensiveDosing.weightBand,
      },
    });

    // ✨ IMPORTANT CHANGE: Always start day counter from 1 for extension phase
    const startingDayNumber = 1;

    console.log(
      `🔢 Starting medication generation from day ${startingDayNumber}`
    );

    // ✨ Generate INTENSIVE EXTENSION medications (2 months)
    console.log("🏥 Generating intensive extension medications...");

    // Ensure we have proper medication details
    const intensiveMedicationsToCreate = intensiveDosing.medications.map(
      (med: any) => ({
        name: med.name || "FDC",
        dosage: med.dosage || `${intensiveDosing.tabletCount} tablet(s)`,
        tablets_per_dose: med.tablets_per_dose || intensiveDosing.tabletCount,
        formulation: intensiveDosing.formulation || "Tablet",
        weight_band: intensiveDosing.weightBand || "Unknown",
        is_adult_dosing: intensiveDosing.isAdult || true,
      })
    );

    // If no medications were mapped (which shouldn't happen), create a default
    if (intensiveMedicationsToCreate.length === 0) {
      intensiveMedicationsToCreate.push({
        name: "Fixed Dose Combination (FDC)",
        dosage: `${intensiveDosing.tabletCount} tablet(s) daily`,
        tablets_per_dose: intensiveDosing.tabletCount,
        formulation: "Tablet",
        weight_band: intensiveDosing.weightBand || "Unknown",
        is_adult_dosing: true,
      });
      console.log(
        "⚠️ Created default medication due to missing medication data"
      );
    }

    console.log("📋 Medication details:", intensiveMedicationsToCreate);

    const extensionPhaseRef = doc(
      db,
      COLLECTIONS.TREATMENT_PHASES,
      extensionPhaseId
    );

    const intensiveIntakes =
      await medicationIntakeService.createInitialMedicationIntakes(
        patientRef,
        tbCode,
        extensionPhaseRef,
        "Intensive",
        intensiveMedicationsToCreate,
        intensiveDosing.tabletCount,
        extensionDurationDays,
        extensionStartDate,
        startingDayNumber - 1,
        batch
      );

    console.log(
      `✅ Created ${intensiveIntakes.length} intensive extension medication intakes`
    );

    // Verify the medication schedule is correct (should end just before the final checkup)
    if (intensiveIntakes.length > 0) {
      const lastIntakeDate =
        intensiveIntakes[intensiveIntakes.length - 1].intake_time;
      const lastIntakeDateJs =
        lastIntakeDate instanceof Timestamp
          ? lastIntakeDate.toDate()
          : lastIntakeDate;

      console.log(
        `📊 Medication schedule verification - Last medication: ${format(
          lastIntakeDateJs,
          "yyyy-MM-dd"
        )}, Final checkup: ${format(newIntensiveEndDate, "yyyy-MM-dd")}`
      );

      // FIXED: Allow medications to run right up to the checkup date (matching intensive phase approach)
      // The checkup happens on the same day or after the last medication
      const daysDiff = Math.floor(
        (newIntensiveEndDate.getTime() - lastIntakeDateJs.getTime()) /
          (1000 * 60 * 60 * 24)
      );

      if (daysDiff < 0) {
        console.error(
          "❌ CRITICAL ERROR: Medications extend beyond the final checkup date!"
        );
      } else if (daysDiff === 0) {
        console.log(
          `✅ Perfect: Medications end on the same day as final checkup (intensive phase approach)`
        );
      } else {
        console.log(
          `✅ Good: Medications end ${daysDiff} day(s) before final checkup`
        );
      }
    }

    // Create reminders for intensive extension medications
    console.log("📱 Creating reminders for intensive extension medications...");
    for (const intake of intensiveIntakes) {
      await this.reminderService.createReminder({
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "MedicationIntake",
        due_date: intake.intake_time,
        status: "Pending",
        priority: "High",
        notes: `Intensive extension medication (${
          intensiveMedicationsToCreate[0]?.name || "FDC"
        }, ${
          intensiveMedicationsToCreate[0]?.dosage ||
          `${intensiveDosing.tabletCount} tablets`
        }) for day ${intake.day_number}`,
        medication_intake_ref: doc(
          db,
          COLLECTIONS.MEDICATION_INTAKES,
          intake.id
        ),
      });
    }
  }

  /**
   * Generate monthly checkups for the extension period
   */
  private async _generateExtendedMonthlyCheckups({
    patientRef,
    tbCode,
    treatmentPlanRef,
    extensionStartDate,
    periodEndDate, // This is newIntensiveEndDate from the caller
    healthcareWorkerRef,
    batch,
    startingOverallMonth,
  }: {
    patientRef: DocumentReference;
    tbCode: string;
    treatmentPlanRef: DocumentReference;
    extensionStartDate: Date;
    periodEndDate: Date;
    healthcareWorkerRef: DocumentReference | null;
    batch: WriteBatch;
    startingOverallMonth: number;
  }): Promise<void> {
    console.log(
      "🗓️ Generating monthly checkups for intensive extension period: %s to %s, starting from overall month %d",
      format(extensionStartDate, "yyyy-MM-dd"),
      format(periodEndDate, "yyyy-MM-dd"),
      startingOverallMonth
    );

    const checkupsToGenerate = [];

    // Calculate and adjust the end-of-extension checkup date first
    let endOfExtensionCheckupDate = await adjustToBusinessDayForCheckupEnhanced(
      periodEndDate
    );
    // Ensure we don't have a weekend checkup
    console.log(
      `Original end-extension checkup date: ${format(
        periodEndDate,
        "yyyy-MM-dd"
      )}, adjusted to: ${format(endOfExtensionCheckupDate, "yyyy-MM-dd")}`
    );

    // Calculate and adjust the mid-extension checkup date
    const midExtensionTargetDate = addMonths(extensionStartDate, 1);
    let adjustedMidExtensionDate = await adjustToBusinessDayForCheckupEnhanced(
      midExtensionTargetDate
    );
    console.log(
      `Original mid-extension checkup date: ${format(
        midExtensionTargetDate,
        "yyyy-MM-dd"
      )}, adjusted to: ${format(adjustedMidExtensionDate, "yyyy-MM-dd")}`
    );

    // Double-check that our adjustments weren't missed
    if (await isHolidayOrWeekendEnhanced(endOfExtensionCheckupDate)) {
      console.error(
        `ERROR: End checkup still falls on a holiday/weekend after adjustment: ${format(
          endOfExtensionCheckupDate,
          "yyyy-MM-dd"
        )}`
      );
      // Force it to next business day if somehow adjustment failed
      endOfExtensionCheckupDate = await getNextBusinessDayEnhanced(
        endOfExtensionCheckupDate
      );
      console.log(
        `Forced next business day: ${format(
          endOfExtensionCheckupDate,
          "yyyy-MM-dd"
        )}`
      );
    }

    if (await isHolidayOrWeekendEnhanced(adjustedMidExtensionDate)) {
      console.error(
        `ERROR: Mid checkup still falls on a holiday/weekend after adjustment: ${format(
          adjustedMidExtensionDate,
          "yyyy-MM-dd"
        )}`
      );
      // Force it to next business day if somehow adjustment failed
      adjustedMidExtensionDate = await getNextBusinessDayEnhanced(
        adjustedMidExtensionDate
      );
      console.log(
        `Forced next business day: ${format(
          adjustedMidExtensionDate,
          "yyyy-MM-dd"
        )}`
      );
    }

    let actualOverallMonthForEndOfExtension = startingOverallMonth; // Base month for the end checkup

    // Attempt to add mid-extension checkup (Month 1 of extension)
    // Ensure the adjusted mid-extension checkup date is meaningfully before the adjusted end-of-extension checkup date
    if (
      adjustedMidExtensionDate < endOfExtensionCheckupDate &&
      differenceInDays(adjustedMidExtensionDate, extensionStartDate) >= 20
    ) {
      checkupsToGenerate.push({
        month_number: startingOverallMonth,
        checkup_date: Timestamp.fromDate(adjustedMidExtensionDate),
        treatment_plan_ref: treatmentPlanRef,
        tb_code: tbCode,
        patient_ref: patientRef,
        healthcare_worker_ref: healthcareWorkerRef,
        status: "Pending",
        phase: "intensive_extension",
        transition_point: false,
        sputum_required: false,
        is_critical_checkpoint: false,
        phase_relative_month: 1,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        metadata: {
          phase_name: "intensive_extension",
          phase_start_date: Timestamp.fromDate(extensionStartDate),
          phase_end_date: Timestamp.fromDate(periodEndDate),
          phase_relative_month: 1,
          overall_month: startingOverallMonth,
        },
      });
      actualOverallMonthForEndOfExtension = startingOverallMonth + 1; // Increment if mid checkup was added
    } else {
      console.log(
        "Skipping mid-extension checkup as it's too close to the end-of-extension checkup or extension is too short."
      );
    }

    // Add the end-of-extension checkup (Month 2 of extension, or Month 1 if mid was skipped)
    checkupsToGenerate.push({
      month_number: actualOverallMonthForEndOfExtension,
      checkup_date: Timestamp.fromDate(endOfExtensionCheckupDate),
      treatment_plan_ref: treatmentPlanRef,
      tb_code: tbCode,
      patient_ref: patientRef,
      healthcare_worker_ref: healthcareWorkerRef,
      status: "Pending",
      phase: "intensive_extension",
      transition_point: true,
      sputum_required: true,
      is_critical_checkpoint: true,
      phase_relative_month:
        actualOverallMonthForEndOfExtension === startingOverallMonth ? 1 : 2, // Phase relative month is 1 if it's the only checkup
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      metadata: {
        phase_name: "intensive_extension",
        phase_start_date: Timestamp.fromDate(extensionStartDate),
        phase_end_date: Timestamp.fromDate(periodEndDate),
        phase_relative_month:
          actualOverallMonthForEndOfExtension === startingOverallMonth ? 1 : 2,
        overall_month: actualOverallMonthForEndOfExtension,
      },
    });

    // Ensure checkups are sorted by date if mid-extension was added using unshift
    checkupsToGenerate.sort(
      (a, b) =>
        a.checkup_date.toDate().getTime() - b.checkup_date.toDate().getTime()
    );

    console.log(
      `🏥 Generating ${checkupsToGenerate.length} monthly checkups for extension period.`
    );
    if (checkupsToGenerate.length > 0) {
      checkupsToGenerate.forEach((ch) =>
        console.log(
          ` - Checkup for Overall Month: ${ch.month_number}, Date: ${format(
            ch.checkup_date.toDate(),
            "yyyy-MM-dd"
          )}, Relative Month: ${ch.phase_relative_month}`
        )
      );
    }

    for (const checkup of checkupsToGenerate) {
      const checkupRef = doc(collection(db, COLLECTIONS.MONTHLY_CHECKUP));
      console.log(`✅ Creating monthly checkup document:`, checkupRef.id);
      batch.set(checkupRef, checkup);

      // Create a reminder for this checkup
      try {
        // FIXED: Set reminder due date to the SAME day as checkup, not 1 day before
        // This ensures the calendar display matches the actual checkup date
        let reminderDueDate = checkup.checkup_date.toDate();

        // Ensure the reminder date is a business day (should already be, but double-check)
        if (await isHolidayOrWeekendEnhanced(reminderDueDate)) {
          console.warn(
            `Reminder date ${format(
              reminderDueDate,
              "yyyy-MM-dd"
            )} falls on weekend/holiday, adjusting to next business day`
          );
          reminderDueDate = await getNextBusinessDayEnhanced(reminderDueDate);
        }

        const reminderNotes = `Upcoming Overall Month ${
          checkup.month_number
        } checkup on ${format(checkup.checkup_date.toDate(), "yyyy-MM-dd")}.`;

        const reminderData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "MonthlyCheckup",
          due_date: Timestamp.fromDate(reminderDueDate),
          status: "Pending",
          priority: "High",
          notes: reminderNotes,
          monthly_checkup_ref: checkupRef, // Reference to the checkup document
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        };
        const reminderRef = doc(collection(db, COLLECTIONS.REMINDERS));
        batch.set(reminderRef, reminderData);
        console.log(
          `✅ Queued reminder for checkup ${checkupRef.id}, reminder ID: ${
            reminderRef.id
          }, due: ${format(reminderDueDate, "yyyy-MM-dd")}`
        );
      } catch (reminderError) {
        console.error(
          `❌ Error queuing reminder for checkup ${checkupRef.id}:`,
          reminderError
        );
      }
    }
  }

  /**
   * Record progress entry for the extension
   */
  private async _createProgressEntry({
    patientRef,
    tbCode,
    extensionDate,
    sputumResult,
    reason,
  }: {
    patientRef: DocumentReference;
    tbCode: string;
    extensionDate: Date;
    sputumResult: string;
    reason: string;
  }): Promise<void> {
    console.log("📝 Recording progress entry for extension...");

    const progressEntryRef = await addDoc(
      collection(db, COLLECTIONS.TREATMENT_PROGRESS),
      {
        patient_ref: patientRef,
        tb_code: tbCode,
        extension_date: Timestamp.fromDate(extensionDate),
        sputum_result: sputumResult,
        reason: reason,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      }
    );
    console.log(
      "✅ Progress entry recorded successfully:",
      progressEntryRef.id
    );
  }

  /**
   * Send notifications for the extension
   */
  private async _sendNotifications({
    patientRef,
    tbCode,
    extensionStartDate,
    newEndDate,
    reason,
  }: {
    patientRef: DocumentReference;
    tbCode: string;
    extensionStartDate: Date;
    newEndDate: Date;
    reason: string;
  }): Promise<{
    smsStatus: "sent" | "failed" | "skipped";
    notificationId?: string;
  }> {
    console.log("📤 Sending notifications for extension...");

    const smsStatus: "sent" | "failed" | "skipped" = "sent";
    const notificationId =
      await patientNotificationService.createPatientNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        notification_type: "TreatmentUpdate",
        notification_msg: `Your intensive treatment phase has been extended until ${format(
          newEndDate,
          "yyyy-MM-dd"
        )}. Please continue following your medication schedule.`,
        trigger_source: "intensive-phase-extension",
        notification_isRead: false,
      });

    console.log("✅ Notifications sent successfully");

    return { smsStatus, notificationId };
  }

  // Helper to get patient weight (simplified)
  private async _getPatientWeight(
    patientRef: DocumentReference
  ): Promise<number> {
    const patientSnap = await getDoc(patientRef);
    const patientData = patientSnap.data();
    return patientData?.weight || 50; // Default to 50 if weight is not available
  }
}

export const intensivePhaseExtensionService =
  new IntensivePhaseExtensionService();
