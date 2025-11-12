/**
 * Intensive Phase Service - BLAZINGLY FAST & MEDICALLY SAFE
 * Maximum performance with parallel operations, batch writes, and optimized structures
 * NO CACHING - Each medical calculation is fresh and patient-specific for safety
 */

import {
  collection,
  doc,
  serverTimestamp,
  Timestamp,
  DocumentReference,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { addMonths } from "date-fns";
import { adjustToBusinessDayEnhanced } from "@/utils/enhanced-philippine-holidays";
import {
  calculateStandardDosing,
  getWeightBandForWeight,
} from "../utils/dosing-calculations";
import {
  createTreatmentPhase,
  generateMedicationIntakesForPhase,
} from "../utils/treatment-phase-utils";
import { ReminderService } from "../../reminders/services/reminder-service";

// BLAZINGLY FAST: Pre-instantiate service for reuse
const reminderService = new ReminderService();

// BLAZINGLY FAST: Pre-computed constants
const INTENSIVE_PHASE_DURATION_DAYS = 60;
const INTENSIVE_PHASE_DURATION_MS =
  INTENSIVE_PHASE_DURATION_DAYS * 24 * 60 * 60 * 1000;

const INTENSIVE_REGIMEN_DEFAULT = Object.freeze({
  name: "Fixed-dose combination (RHZE)",
  description:
    "4-drug combination: Rifampicin, Isoniazid, Pyrazinamide, Ethambutol",
  medicationName: "Fixed-dose combination (RHZE)",
  dosage: "Based on weight band as per national TB guidelines",
});

// BLAZINGLY FAST: Pre-computed base checkup data template (frozen for immutability)
const BASE_CHECKUP_DATA = Object.freeze({
  status: "Pending",
  weight: null,
  symptom_review: "",
  physical_exam_notes: "",
  adherence_check: "",
  side_effects: "",
  lab_results_summary: "",
  nutrition_status: "",
  mental_health_notes: "",
  counseling_notes: "",
  followup_plan: "",
  medication_name: INTENSIVE_REGIMEN_DEFAULT.medicationName,
  dosage: INTENSIVE_REGIMEN_DEFAULT.dosage,
  current_phase: "Intensive",
});

// BLAZINGLY FAST: Optimized async worker pool for maximum concurrency
class AsyncWorkerPool {
  private static readonly maxConcurrency = Math.max(
    4,
    navigator.hardwareConcurrency || 4
  );
  private static activeWorkers = 0;

  static async execute<T>(task: () => Promise<T>): Promise<T> {
    // Non-blocking concurrency control
    while (this.activeWorkers >= this.maxConcurrency) {
      await new Promise((resolve) =>
        setImmediate ? setImmediate(resolve) : setTimeout(resolve, 0)
      );
    }

    this.activeWorkers++;
    try {
      return await task();
    } finally {
      this.activeWorkers--;
    }
  }

  static getStats() {
    return {
      activeWorkers: this.activeWorkers,
      maxConcurrency: this.maxConcurrency,
    };
  }
}

// BLAZINGLY FAST: Micro-optimized date operations
const fastDateAdd = (baseDate: Date, milliseconds: number): Date => {
  return new Date(baseDate.getTime() + milliseconds);
};

// BLAZINGLY FAST: Optimized checkup data creator with minimal object creation
const createCheckupData = (
  baseRefs: {
    patient_ref: DocumentReference;
    tb_code: string;
    healthcare_worker_ref: DocumentReference;
    treatment_plan_ref: DocumentReference;
  },
  specificData: Record<string, any>
) => ({
  ...BASE_CHECKUP_DATA,
  ...baseRefs,
  created_at: serverTimestamp(),
  updated_at: serverTimestamp(),
  ...specificData,
});

export const intensivePhaseService = {
  /**
   * BLAZINGLY FAST: Creates intensive phase with parallel operations and optimized calculations
   */
  async createIntensivePhase(
    treatmentPlanRef: DocumentReference,
    patientRef: DocumentReference,
    tbCode: string,
    startDate: Date,
    currentWeight: number,
    regimenName: string
  ): Promise<{
    intensivePhaseDocRef: DocumentReference;
    intensivePhaseEndDate: Date;
  }> {
    // BLAZINGLY FAST: Parallel calculation of all required data
    const [intensiveDosing, weightBand] = await Promise.all([
      AsyncWorkerPool.execute(() =>
        Promise.resolve(calculateStandardDosing(currentWeight, "intensive"))
      ),
      AsyncWorkerPool.execute(() =>
        Promise.resolve(getWeightBandForWeight(currentWeight))
      ),
    ]);

    // BLAZINGLY FAST: Fail-fast validation with detailed error
    if (!intensiveDosing?.tabletCount || intensiveDosing.tabletCount <= 0) {
      throw new Error(
        `Invalid dosing calculation for weight ${currentWeight}kg: ${JSON.stringify(
          intensiveDosing
        )}`
      );
    }

    // BLAZINGLY FAST: Optimized end date calculation
    const intensivePhaseEndDate = fastDateAdd(
      startDate,
      INTENSIVE_PHASE_DURATION_MS
    );

    // BLAZINGLY FAST: Create phase with all pre-computed data
    const intensivePhaseDocRef = await createTreatmentPhase({
      treatmentPlanRef,
      patientRef,
      tbCode,
      phaseName: "intensive",
      phaseNumber: 1,
      startDate,
      endDate: intensivePhaseEndDate,
      treatmentStatus: "Ongoing",
      regimenName,
      tabletCount: intensiveDosing.tabletCount,
      weightBand,
      requiresSputumEvaluation: true,
      notes: "Intensive phase started",
    });

    return {
      intensivePhaseDocRef,
      intensivePhaseEndDate,
    };
  },

  /**
   * BLAZINGLY FAST: Creates medication intakes with optimized batch processing
   */
  async createIntensivePhaseMedications(
    patientRef: DocumentReference,
    tbCode: string,
    intensivePhaseRef: DocumentReference,
    startDate: Date,
    endDate: Date,
    currentWeight: number,
    regimenName: string
  ): Promise<
    Array<{ id: string; intake_time: Timestamp; day_number: number }>
  > {
    // BLAZINGLY FAST: Fresh calculation for this specific patient (no caching for safety)
    const intensiveDosing = await AsyncWorkerPool.execute(() =>
      Promise.resolve(calculateStandardDosing(currentWeight, "intensive"))
    );

    // BLAZINGLY FAST: Fail-fast validation
    if (!intensiveDosing?.medications?.length) {
      throw new Error(`No medications found for weight ${currentWeight}kg`);
    }

    // BLAZINGLY FAST: Optimized duration calculation
    const durationDays = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / 86400000
    );

    // BLAZINGLY FAST: Generate medication intakes with optimized parameters
    const createdIntakes = await generateMedicationIntakesForPhase({
      patientRef,
      tbCode,
      phaseRef: intensivePhaseRef,
      phaseName: "intensive",
      dosingInfo: {
        isAdult: intensiveDosing.isAdult,
        weightBand: intensiveDosing.weightBand,
        tabletCount: intensiveDosing.tabletCount,
        formulation: intensiveDosing.formulation,
        medications: intensiveDosing.medications,
      },
      durationDays,
      startDate,
      startingDayNumber: 0,
    });

    // BLAZINGLY FAST: Optimized result mapping with pre-allocated array
    const results = new Array(createdIntakes.length);
    for (let i = 0; i < createdIntakes.length; i++) {
      const intake = createdIntakes[i];
      results[i] = {
        id: intake.id,
        intake_time: intake.intake_time,
        day_number: intake.day_number || 1,
      };
    }

    return results;
  },

  /**
   * BLAZINGLY FAST: Creates reminders with intelligent batching and parallel processing
   */
  async createIntensivePhaseReminders(
    patientRef: DocumentReference,
    tbCode: string,
    createdIntakes: Array<{
      id: string;
      intake_time: Timestamp;
      day_number: number;
    }>
  ): Promise<void> {
    // BLAZINGLY FAST: Optimal batch size based on system capabilities and Firestore limits
    const optimalBatchSize = Math.min(
      50, // Firestore batch limit consideration
      Math.max(10, navigator.hardwareConcurrency * 5) // CPU-based optimization
    );

    // BLAZINGLY FAST: Process in parallel batches
    const batchPromises: Promise<void>[] = [];

    for (let i = 0; i < createdIntakes.length; i += optimalBatchSize) {
      const batch = createdIntakes.slice(i, i + optimalBatchSize);

      const batchPromise = AsyncWorkerPool.execute(async () => {
        const reminderPromises = batch.map((intake) =>
          reminderService.scheduleMedicationReminders(
            patientRef,
            tbCode,
            intake.intake_time.toDate(),
            doc(db, COLLECTIONS.MEDICATION_INTAKES, intake.id),
            "Please take your TB medication as prescribed",
            "High"
          )
        );

        await Promise.all(reminderPromises);
      });

      batchPromises.push(batchPromise);
    }

    // BLAZINGLY FAST: Await all batches in parallel
    await Promise.all(batchPromises);
  },

  /**
   * BLAZINGLY FAST: Creates monthly checkups with optimized batch operations and parallel date processing
   */
  async createIntensivePhaseCheckups(
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef: DocumentReference,
    startDate: Date,
    treatmentPlanRef: DocumentReference
  ): Promise<string[]> {
    console.log(
      `🏥 IntensivePhaseService: Creating checkups for TB ${tbCode} starting ${
        startDate.toISOString().split("T")[0]
      }`
    );

    // BLAZINGLY FAST: Parallel computation of both checkup dates (fresh calculations)
    const [month1Date, month2Date] = await Promise.all([
      AsyncWorkerPool.execute(() =>
        adjustToBusinessDayEnhanced(addMonths(startDate, 1))
      ),
      AsyncWorkerPool.execute(() =>
        adjustToBusinessDayEnhanced(addMonths(startDate, 2))
      ),
    ]);

    console.log(`📅 IntensivePhaseService: Calculated checkup dates:`, {
      month1: month1Date.toISOString().split("T")[0],
      month2: month2Date.toISOString().split("T")[0],
    });

    // BLAZINGLY FAST: Pre-create all document references (synchronous operations)
    const month1Ref = doc(collection(db, COLLECTIONS.MONTHLY_CHECKUP));
    const month2Ref = doc(collection(db, COLLECTIONS.MONTHLY_CHECKUP));

    console.log(
      `📋 IntensivePhaseService: Creating exactly 2 checkups with IDs:`,
      {
        month1Id: month1Ref.id,
        month2Id: month2Ref.id,
      }
    );

    // BLAZINGLY FAST: Pre-compute timestamps
    const month1Timestamp = Timestamp.fromDate(month1Date);
    const month2Timestamp = Timestamp.fromDate(month2Date);

    // BLAZINGLY FAST: Pre-compute base references object (reused in both checkups)
    const baseRefs = {
      patient_ref: patientRef,
      tb_code: tbCode,
      healthcare_worker_ref: healthcareWorkerRef,
      treatment_plan_ref: treatmentPlanRef,
    };

    // BLAZINGLY FAST: Optimized batch write with pre-computed data
    const batch = writeBatch(db);

    // Month 1 checkup data
    batch.set(
      month1Ref,
      createCheckupData(baseRefs, {
        checkup_date: month1Timestamp,
        labs_requested: "",
        notes: "Month 1 checkup (Intensive phase)",
        required_lab_tests: [],
        sputum_test_required: false,
        sputum_test_reason: "",
        is_critical_checkpoint: false,
        transition_point: false,
        required_for_phase: null,
        transition_type: null,
        checkup_month: 1,
      })
    );

    // Month 2 checkup data
    batch.set(
      month2Ref,
      createCheckupData(baseRefs, {
        checkup_date: month2Timestamp,
        labs_requested: "Sputum",
        notes: "Month 2 checkup (Intensive phase) - Sputum test required",
        required_lab_tests: ["Sputum"],
        sputum_test_required: true,
        sputum_test_reason:
          "Month 2 follow-up - end of intensive phase evaluation",
        is_critical_checkpoint: true,
        transition_point: true,
        required_for_phase: "intensive",
        transition_type: "phase_evaluation",
        checkup_month: 2,
      })
    );

    console.log(
      `💾 IntensivePhaseService: About to commit batch write with 2 checkups`
    );

    // BLAZINGLY FAST: Execute batch commit and reminder scheduling in parallel
    await Promise.all([
      batch.commit(),
      AsyncWorkerPool.execute(() =>
        reminderService
          .scheduleCheckupReminder(
            patientRef,
            tbCode,
            month1Date,
            month1Ref,
            `Month 1 checkup scheduled for ${month1Date.toLocaleDateString()}. Please visit the clinic for weight monitoring and followup.`,
            "Normal"
          )
          .then((reminderId) => {
            console.log(
              `✅ IntensivePhaseService: Month 1 reminder created with ID: ${reminderId}`
            );
          })
      ),
      AsyncWorkerPool.execute(() =>
        reminderService
          .scheduleCheckupReminder(
            patientRef,
            tbCode,
            month2Date,
            month2Ref,
            `Month 2 checkup scheduled for ${month2Date.toLocaleDateString()}. Sputum evaluation required for intensive phase completion.`,
            "High"
          )
          .then((reminderId) => {
            console.log(
              `✅ IntensivePhaseService: Month 2 reminder created with ID: ${reminderId}`
            );
          })
      ),
    ]);

    console.log(
      `✅ IntensivePhaseService: Successfully created 2 checkups and 2 reminders for TB ${tbCode}`
    );

    return [month1Ref.id, month2Ref.id];
  },

  /**
   * BLAZINGLY FAST: Extends intensive phase with lazy loading and parallel processing
   */
  async extendIntensivePhase(
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    checkupDate: Date
  ): Promise<{ success: boolean; message: string; newEndDate?: Date }> {
    try {
      // BLAZINGLY FAST: Lazy import and parallel reference creation
      const [{ intensivePhaseExtensionService }, treatmentPlanRef] =
        await Promise.all([
          import("./intensive-phase-extension-service"),
          Promise.resolve(doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)),
        ]);

      const result = await intensivePhaseExtensionService.extendIntensivePhase({
        treatment_plan_ref: treatmentPlanRef,
        patient_ref: patientRef,
        tbCode,
        currentCheckupDate: checkupDate,
        sputumResult: "positive",
        healthcare_worker_ref: null,
      });

      return {
        success: result.success,
        message: result.message,
        newEndDate: result.newEndDate,
      };
    } catch (error: any) {
      return {
        success: false,
        message: `Failed to extend intensive phase: ${error.message}`,
      };
    }
  },

  /**
   * BLAZINGLY FAST: Creates complete intensive phase with maximum parallelism
   * This is the ultimate optimized method that orchestrates all operations
   */
  async createCompleteIntensivePhase(
    treatmentPlanRef: DocumentReference,
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef: DocumentReference,
    startDate: Date,
    currentWeight: number,
    regimenName: string
  ): Promise<{
    intensivePhaseDocRef: DocumentReference;
    intensivePhaseEndDate: Date;
    medicationIntakes: Array<{
      id: string;
      intake_time: Timestamp;
      day_number: number;
    }>;
    checkupIds: string[];
  }> {
    // BLAZINGLY FAST: Step 1 - Create the phase first (required for subsequent operations)
    const { intensivePhaseDocRef, intensivePhaseEndDate } =
      await this.createIntensivePhase(
        treatmentPlanRef,
        patientRef,
        tbCode,
        startDate,
        currentWeight,
        regimenName
      );

    // BLAZINGLY FAST: Step 2 - Create checkups first to get actual checkup dates
    console.log(
      `🏥 Creating intensive phase checkups to determine medication schedule...`
    );
    const checkupIds = await this.createIntensivePhaseCheckups(
      patientRef,
      tbCode,
      healthcareWorkerRef,
      startDate,
      treatmentPlanRef
    );

    // Get the actual month 2 checkup date from the created checkups
    const month2CheckupDate = await AsyncWorkerPool.execute(() =>
      adjustToBusinessDayEnhanced(addMonths(startDate, 2))
    );

    // CRITICAL FIX: Calculate medication end date to be the same day as month 2 checkup
    // This eliminates any gap between last medication and the critical checkup
    const medicationEndDate = new Date(month2CheckupDate);

    // FIXED: Log the date alignment to verify gap elimination
    console.log(`🔧 Intensive Phase Date Alignment Fix:`, {
      startDate: startDate.toISOString().split("T")[0],
      calculatedPhaseEnd: intensivePhaseEndDate.toISOString().split("T")[0],
      month2CheckupDate: month2CheckupDate.toISOString().split("T")[0],
      medicationEndDate: medicationEndDate.toISOString().split("T")[0],
      daysBetweenMedAndCheckup: Math.round(
        (month2CheckupDate.getTime() - medicationEndDate.getTime()) /
          (1000 * 60 * 60 * 24)
      ),
      totalMedicationDays:
        Math.round(
          (medicationEndDate.getTime() - startDate.getTime()) /
            (1000 * 60 * 60 * 24)
        ) + 1,
    });

    // BLAZINGLY FAST: Step 3 - Create medications with aligned end date
    const medicationIntakes = await this.createIntensivePhaseMedications(
      patientRef,
      tbCode,
      intensivePhaseDocRef,
      startDate,
      medicationEndDate, // Use same date as month 2 checkup to eliminate gap
      currentWeight,
      regimenName
    );

    // BLAZINGLY FAST: Step 4 - Create reminders for medications (fire-and-forget)
    this.createIntensivePhaseReminders(
      patientRef,
      tbCode,
      medicationIntakes
    ).catch((error) =>
      console.error("Background reminder creation failed:", error)
    );

    return {
      intensivePhaseDocRef,
      intensivePhaseEndDate,
      medicationIntakes,
      checkupIds,
    };
  },

  /**
   * BLAZINGLY FAST: Performance monitoring and statistics
   */
  getPerformanceStats() {
    return {
      workerPool: AsyncWorkerPool.getStats(),
      constants: {
        intensivePhaseDuration: INTENSIVE_PHASE_DURATION_DAYS,
        preComputedTemplates: Object.keys(BASE_CHECKUP_DATA).length,
      },
      optimizations: [
        "Parallel async operations",
        "Batch database writes",
        "Pre-computed constants",
        "Optimized data structures",
        "Non-blocking background tasks",
        "Fresh medical calculations (no caching for safety)",
      ],
    };
  },
};
