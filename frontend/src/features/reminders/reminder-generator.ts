import { doc, DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ReminderService } from "./services/reminder-service";
import { weightBasedDosingService } from "../medications/weight-based-dosing-service";
import {
  collection,
  addDoc,
  Timestamp as FirestoreTimestamp,
  writeBatch,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { medicationIntakeService } from "../medication-intake/medication-intake-service";

// Create an instance of the service to use
const reminderService = new ReminderService();

// Maximum number of operations per batch (Firestore limit is 500)
const MAX_BATCH_SIZE = 450;

/**
 * Service for generating and managing reminders based on treatment plans
 */
export const reminderGenerator = {
  /**
   * Generate all reminders for a new treatment plan
   *
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param startDate Start date of the treatment
   * @param endDate End date of the treatment
   * @param intensivePhaseEndDate End date of the intensive phase
   * @param weight Patient's current weight
   * @param isAdult Whether the patient is an adult
   */
  async generateRemindersForTreatmentPlan(
    patientRef: DocumentReference,
    tbCode: string,
    startDate: Date,
    endDate: Date,
    intensivePhaseEndDate: Date,
    weight: number,
    isAdult: boolean
  ): Promise<void> {
    try {
      // Calculate weight-based dosage (do this only once)
      const tabletCount = weightBasedDosingService.calculateDosage(
        weight,
        isAdult
      );
      const weightBand = weightBasedDosingService.getWeightBand(
        weight,
        isAdult
      );
      const doses = this.getDrugDoses(weight, isAdult);

      console.log(
        `Generating reminders for ${tbCode} with ${tabletCount} tablets (${weightBand})`
      );

      // Create batches for Firestore operations (up to 500 operations per batch)
      let reminderBatch = writeBatch(db);
      let operationCount = 0;

      // 1. Create reminders for existing medication intakes
      // NOTE: We no longer create medication intakes here. They are created by treatment-plan-service.createInitialMedications
      const medicationIntakesCollection = collection(db, "medication_intakes");

      // Get all existing medication intakes for this patient/TB code
      const intakesQuery = query(
        medicationIntakesCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("adherence_status", "==", "Pending")
      );

      const intakesSnapshot = await getDocs(intakesQuery);
      console.log(
        `Found ${intakesSnapshot.docs.length} existing intakes to create reminders for`
      );

      for (const intakeDoc of intakesSnapshot.docs) {
        const intakeId = intakeDoc.id;
        const intakeData = intakeDoc.data();
        const intakeTime = intakeData.intake_time.toDate();

        // Calculate next day for setting reminder end time
        const nextDay = new Date(intakeTime);
        nextDay.setDate(nextDay.getDate() + 1);

        // Create the reminder for this intake
        const reminderDocRef = doc(collection(db, "reminders"));
        const reminderData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "Medication",
          linked_table: "medication_intakes",
          linked_id: intakeId,
          linked_ref: doc(medicationIntakesCollection, intakeId),
          due_date: FirestoreTimestamp.fromDate(intakeTime),
          end_date: FirestoreTimestamp.fromDate(nextDay),
          status: "Pending",
          notes: `Take your ${intakeData.medication_name} medication`,
          created_at: FirestoreTimestamp.now(),
        };
        reminderBatch.set(reminderDocRef, reminderData);
        operationCount++;

        // If batch is getting too large, commit it and start a new one
        if (operationCount >= MAX_BATCH_SIZE) {
          await reminderBatch.commit();
          operationCount = 0;
          reminderBatch = writeBatch(db);
        }
      }

      // 2. Generate monthly checkup reminders (using batch)
      // Use a different batch to avoid overflowing the operation limit
      let checkupBatch = writeBatch(db);
      let checkupCount = 0;

      const monthlyCheckupsCollection = collection(db, "monthly_checkup");
      const checkupDate = new Date(startDate);
      const treatmentDurationMonths = this.calculateTreatmentDurationInMonths(
        startDate,
        endDate
      );

      for (let i = 0; i < treatmentDurationMonths; i++) {
        checkupDate.setMonth(checkupDate.getMonth() + 1);

        // Create the monthly checkup document
        const checkupDocRef = doc(collection(db, "monthly_checkup"));
        const checkupData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          checkup_date: FirestoreTimestamp.fromDate(new Date(checkupDate)),
          status: "Pending",
          created_at: FirestoreTimestamp.now(),
          updated_at: FirestoreTimestamp.now(),
        };
        checkupBatch.set(checkupDocRef, checkupData);

        // Calculate next day for setting reminder end time
        const nextDay = new Date(checkupDate);
        nextDay.setDate(nextDay.getDate() + 1);

        // Create reminder for this checkup
        const reminderDocRef = doc(collection(db, "reminders"));
        const reminderData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "MonthlyCheckup",
          linked_table: "monthly_checkup",
          linked_id: checkupDocRef.id,
          linked_ref: checkupDocRef,
          due_date: FirestoreTimestamp.fromDate(new Date(checkupDate)),
          end_date: FirestoreTimestamp.fromDate(nextDay),
          status: "Pending",
          notes: `Monthly checkup scheduled for ${checkupDate.toLocaleDateString()}`,
          created_at: FirestoreTimestamp.now(),
        };
        checkupBatch.set(reminderDocRef, reminderData);
        checkupCount += 2;

        // If batch is getting too large, commit it and start a new one
        if (checkupCount >= MAX_BATCH_SIZE) {
          await checkupBatch.commit();
          checkupCount = 0;
          checkupBatch = writeBatch(db);
        }
      }

      // 3. Generate medicine refill reminders using batch
      let refillBatch = writeBatch(db);
      let refillCount = 0;

      const refillStartDate = new Date(startDate);
      refillStartDate.setDate(refillStartDate.getDate() + 14); // First refill 14 days after start
      const refillDate = new Date(refillStartDate);

      while (refillDate < endDate) {
        // Calculate next day for setting reminder end time
        const nextDay = new Date(refillDate);
        nextDay.setDate(nextDay.getDate() + 1);

        // Create the reminder for medicine refill
        const refillDocRef = doc(collection(db, "reminders"));
        const refillData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "MedicineRefill",
          linked_table: "medication_intakes",
          linked_id: "", // No specific linked document
          due_date: FirestoreTimestamp.fromDate(new Date(refillDate)),
          end_date: FirestoreTimestamp.fromDate(nextDay),
          status: "Pending",
          notes: `Medicine refill due on ${refillDate.toLocaleDateString()}. Please visit your healthcare facility to get your medicines refilled before you run out.`,
          created_at: FirestoreTimestamp.now(),
        };
        refillBatch.set(refillDocRef, refillData);
        refillCount++;

        // If batch is getting too large, commit it and start a new one
        if (refillCount >= MAX_BATCH_SIZE) {
          await refillBatch.commit();
          refillCount = 0;
          refillBatch = writeBatch(db);
        }

        // Set next refill date (every 30 days)
        refillDate.setDate(refillDate.getDate() + 30);
      }

      // Commit any remaining batches
      if (operationCount > 0) {
        await reminderBatch.commit();
      }

      if (checkupCount > 0) {
        await checkupBatch.commit();
      }

      if (refillCount > 0) {
        await refillBatch.commit();
      }

      console.log(`Successfully generated all reminders for ${tbCode}`);
    } catch (error) {
      console.error("Error generating reminders:", error);
      throw new Error("Failed to generate reminders for treatment plan");
    }
  },

  /**
   * Get medication doses based on weight
   *
   * @param weight Patient's weight
   * @param isAdult Whether the patient is an adult
   * @returns Object with doses for each medication (H, R, Z, E)
   */
  getDrugDoses(weight: number, isAdult: boolean) {
    // H: Isoniazid, R: Rifampicin, Z: Pyrazinamide, E: Ethambutol
    if (weight < 30) {
      return { H: "75mg", R: "150mg", Z: "400mg", E: "275mg" };
    } else if (weight < 40) {
      return { H: "150mg", R: "300mg", Z: "800mg", E: "550mg" };
    } else if (weight < 55) {
      return { H: "225mg", R: "450mg", Z: "1200mg", E: "825mg" };
    } else {
      return { H: "300mg", R: "600mg", Z: "1600mg", E: "1100mg" };
    }
  },

  /**
   * Regenerate reminders when a treatment plan regimen changes
   *
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param newStartDate New start date of the treatment
   * @param newEndDate New end date of the treatment
   * @param newIntensivePhaseEndDate New end date of the intensive phase
   * @param weight Current weight of the patient
   * @param isAdult Whether the patient is an adult
   */
  async regenerateRemindersForRegimenChange(
    patientRef: DocumentReference,
    tbCode: string,
    newStartDate: Date,
    newEndDate: Date,
    newIntensivePhaseEndDate: Date,
    weight: number,
    isAdult: boolean
  ): Promise<void> {
    try {
      // 1. Cancel all existing pending reminders
      await reminderService.cancelAllPendingReminders(tbCode);

      // 2. Generate new reminders based on updated treatment plan
      await this.generateRemindersForTreatmentPlan(
        patientRef,
        tbCode,
        newStartDate,
        newEndDate,
        newIntensivePhaseEndDate,
        weight,
        isAdult
      );

      console.log(
        `Successfully regenerated all reminders for ${tbCode} after regimen change`
      );
    } catch (error) {
      console.error("Error regenerating reminders:", error);
      throw new Error("Failed to regenerate reminders after regimen change");
    }
  },

  /**
   * Auto-populate monthly checkup form data based on the next scheduled checkup
   *
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @returns Monthly checkup data or null if no pending checkup
   */
  async getNextCheckupData(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<any | null> {
    try {
      // Get pending reminders for the patient
      const pendingReminders = await reminderService.getRemindersByPatient(
        patientRef.id,
        tbCode
      );

      // Filter for monthly checkup reminders
      const checkupReminders = pendingReminders.filter(
        (reminder) =>
          reminder.reminder_type === "MonthlyCheckup" &&
          reminder.status === "Pending"
      );

      if (checkupReminders.length === 0) {
        return null;
      }

      // Sort by due date and get the next one
      checkupReminders.sort(
        (a, b) => a.due_date.toDate().getTime() - b.due_date.toDate().getTime()
      );
      const nextCheckup = checkupReminders[0];

      // Extract checkup date
      const checkupDate = nextCheckup.due_date.toDate();

      // Calculate next checkup date (30 days after this one)
      const nextCheckupDate = new Date(checkupDate);
      nextCheckupDate.setDate(nextCheckupDate.getDate() + 30);

      return {
        patient_id: patientRef.id,
        tb_code: tbCode,
        checkup_date: checkupDate,
        next_checkup_date: nextCheckupDate,
        reminder_id: nextCheckup.id,
      };
    } catch (error) {
      console.error("Error getting next checkup data:", error);
      return null;
    }
  },

  /**
   * Calculate the treatment duration in months
   *
   * @param startDate Start date of the treatment
   * @param endDate End date of the treatment
   * @returns Number of months in the treatment
   */
  calculateTreatmentDurationInMonths(startDate: Date, endDate: Date): number {
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    // Round to nearest month (assuming 30 days per month)
    return Math.ceil(diffDays / 30);
  },

  /**
   * Convert doses to the array format needed by medicationIntakeService
   *
   * @param weight Patient's weight
   * @param isAdult Whether the patient is an adult
   * @returns Array of medication objects
   */
  getDrugDosesAsArray(weight: number, isAdult: boolean) {
    const doses = this.getDrugDoses(weight, isAdult);
    let medications = [];

    // Create array for intensive phase (HRZE)
    if (weight < 30) {
      medications = [
        { name: "Isoniazid (H)", dosage: "75mg" },
        { name: "Rifampicin (R)", dosage: "150mg" },
        { name: "Pyrazinamide (Z)", dosage: "400mg" },
        { name: "Ethambutol (E)", dosage: "275mg" },
      ];
    } else if (weight < 40) {
      medications = [
        { name: "Isoniazid (H)", dosage: "150mg" },
        { name: "Rifampicin (R)", dosage: "300mg" },
        { name: "Pyrazinamide (Z)", dosage: "800mg" },
        { name: "Ethambutol (E)", dosage: "550mg" },
      ];
    } else if (weight < 55) {
      medications = [
        { name: "Isoniazid (H)", dosage: "225mg" },
        { name: "Rifampicin (R)", dosage: "450mg" },
        { name: "Pyrazinamide (Z)", dosage: "1200mg" },
        { name: "Ethambutol (E)", dosage: "825mg" },
      ];
    } else {
      medications = [
        { name: "Isoniazid (H)", dosage: "300mg" },
        { name: "Rifampicin (R)", dosage: "600mg" },
        { name: "Pyrazinamide (Z)", dosage: "1600mg" },
        { name: "Ethambutol (E)", dosage: "1100mg" },
      ];
    }

    return medications;
  },
};
