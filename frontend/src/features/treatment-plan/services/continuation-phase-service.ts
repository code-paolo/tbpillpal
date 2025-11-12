/**
 * Continuation Phase Management Service
 * Handles creation and management of continuation treatment phases
 * Only created after successful Month 2 sputum evaluation
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  updateDoc,
  serverTimestamp,
  Timestamp,
  DocumentReference,
  orderBy,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  addDays,
  addMonths,
  differenceInDays,
  format,
  isSameDay,
} from "date-fns";
import {
  adjustToBusinessDayEnhanced,
  getNextBusinessDayEnhanced,
  isHolidayOrWeekendEnhanced,
  adjustToBusinessDayForCheckupEnhanced,
} from "@/utils/enhanced-philippine-holidays";
import {
  calculateStandardDosing,
  getWeightBandForWeight,
} from "../utils/dosing-calculations";
import {
  createTreatmentPhase,
  generateMedicationIntakesForPhase,
} from "../utils/treatment-phase-utils";
import { ReminderService } from "../../reminders/services/reminder-service";
import { monthlyCheckupService } from "../../monthly-checkups/monthly-checkup-service";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { TreatmentPlan, Regimen } from "../types";
import {
  ReminderType,
  ReminderStatus,
  ReminderPriority,
} from "../../common/types/models";
import { treatmentPlanService } from "../treatment-plan-service";

const reminderService = new ReminderService();

export const continuationPhaseService = {
  /**
   * Creates a new continuation phase based on a negative Month 2 sputum result
   *
   * @param treatmentPlanId ID of the treatment plan
   * @param patientRef Reference to patient document
   * @param tbCode TB Code
   * @param triggeringCheckupDate Date of the negative Month 2 checkup
   * @param sputumResult Result of sputum test
   * @param endingPhaseName Name of the phase being completed (intensive or intensive_extension)
   */
  async createContinuationPhase(
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    triggeringCheckupDate: Date, // Renamed for clarity
    sputumResult: "negative" | "positive",
    endingPhaseName: string = "intensive" // Default to intensive for backward compatibility
  ): Promise<{
    success: boolean;
    message: string;
    continuationPhaseId?: string;
  }> {
    console.log(
      `🔄 Creating continuation phase after ${endingPhaseName} phase with sputum result: ${sputumResult}`
    );

    if (sputumResult !== "negative") {
      return {
        success: false,
        message:
          "Continuation phase can only be created with negative sputum result",
      };
    }

    // PROTECTION: Check if continuation phase already exists to prevent duplication
    try {
      // Query for existing continuation phase
      const continuationPhaseQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where(
          "treatment_plan_ref",
          "==",
          doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
        ),
        where("patient_ref", "==", patientRef),
        where("phase_name", "==", "Continuation")
      );

      const continuationPhaseSnap = await getDocs(continuationPhaseQuery);

      if (!continuationPhaseSnap.empty) {
        console.log(
          "⚠️ PROTECTION: Attempted to create duplicate continuation phase. Continuation phase already exists."
        );

        // Use console.error instead of returning an error message to avoid alarming users
        console.error(
          "Continuation phase already exists for this treatment plan. Prevented duplicate creation."
        );

        // Return success to prevent error messages to users
        return {
          success: true,
          message: "Continuation phase is already set up.",
        };
      }
    } catch (error) {
      console.error("Error checking for existing continuation phase:", error);
      // Continue with the process if the check fails
    }

    // 🚀 IMMEDIATE UX IMPROVEMENT: Start overlay right away
    console.log(
      "🚀 Starting continuation phase creation overlay immediately for better UX"
    );
    try {
      // Try to import the loading store to trigger overlay immediately
      const { useLoadingStore } = await import(
        "../../../features/reminders/stores/loading-store"
      );
      const loadingStore = useLoadingStore.getState();

      // Start intensive operation immediately
      loadingStore.startIntensiveOperation("starting_continuation_phase", 8);
      loadingStore.updateIntensiveOperation(1, "starting_continuation_phase");

      console.log("✅ Overlay started successfully");
    } catch (overlayError) {
      console.error("❌ Could not start overlay immediately:", overlayError);
      // Continue with the process even if overlay fails
    }

    try {
      const batch = writeBatch(db);

      // Update overlay step 2
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(2, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      const treatmentPlan = await treatmentPlanService.getTreatmentPlanById(
        treatmentPlanId
      );
      if (!treatmentPlan) {
        throw new Error("Treatment plan not found");
      }

      // Get patient weight for dosing
      const currentWeight = await this._getPatientWeight(patientRef, tbCode);

      // Get regimen name
      const regimenDoc = await getDoc(treatmentPlan.regimen_ref);
      const regimenName = regimenDoc.exists()
        ? regimenDoc.data().name
        : "2HRZE/4HR"; // Standard regimen if not specified

      // Update overlay step 3
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(3, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      // Calculate continuation phase start/end dates
      // CRITICAL FIX: Ensure continuationStartDate is EXACTLY the day after the previous phase ends
      let continuationStartDate: Date;

      // If we are transitioning from an intensive_extension phase, we need to find its exact end date
      if (endingPhaseName.toLowerCase() === "intensive_extension") {
        console.log(
          "Transitioning from intensive_extension phase - finding the exact end date..."
        );

        // Get the intensive_extension phase document to find its end date
        const extensionPhaseQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PHASES),
          where(
            "treatment_plan_ref",
            "==",
            doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
          ),
          where("phase_name", "==", "intensive_extension"),
          where("treatment_status", "==", "Ongoing") // Only get active extension phase
        );
        const extensionPhaseSnap = await getDocs(extensionPhaseQuery);

        if (!extensionPhaseSnap.empty) {
          const extensionPhase = extensionPhaseSnap.docs[0].data();
          // Set continuation start date to the day after intensive_extension ends
          // CRITICAL FIX: We must be absolutely certain this is a business day
          const rawNextDay = addDays(
            (extensionPhase.end_date as Timestamp).toDate(),
            1
          );

          // First ensure the raw date is properly identified as a business day
          continuationStartDate = await adjustToBusinessDayEnhanced(rawNextDay);

          console.log(
            `Found intensive_extension phase end date: ${(
              extensionPhase.end_date as Timestamp
            )
              .toDate()
              .toISOString()}`
          );
          console.log(
            `Setting continuation phase start date to the next BUSINESS day: Raw date ${format(
              rawNextDay,
              "yyyy-MM-dd"
            )}, Adjusted date: ${format(continuationStartDate, "yyyy-MM-dd")}`
          );

          // CRITICAL: Double-check that our date is actually a business day
          if (await isHolidayOrWeekendEnhanced(continuationStartDate)) {
            console.error(
              `ERROR: Date still falls on weekend/holiday after adjustment: ${format(
                continuationStartDate,
                "yyyy-MM-dd"
              )}`
            );
            continuationStartDate = await getNextBusinessDayEnhanced(
              continuationStartDate
            );
            console.log(
              `Forced next business day: ${format(
                continuationStartDate,
                "yyyy-MM-dd"
              )}`
            );
          }
        } else {
          // Fallback to using triggering checkup date if we couldn't find the extension phase
          const rawNextDay = addDays(triggeringCheckupDate, 1);
          continuationStartDate = await adjustToBusinessDayEnhanced(rawNextDay);
          console.log(
            `Could not find intensive_extension phase. Using triggering checkup date + 1 as business day: ${continuationStartDate.toISOString()}`
          );
        }
      } else {
        // Standard case: the BUSINESS day after the triggering checkup
        const rawNextDay = addDays(triggeringCheckupDate, 1);
        continuationStartDate = await adjustToBusinessDayEnhanced(rawNextDay);
      }

      // Final safety check - ensure it's absolutely a business day
      if (await isHolidayOrWeekendEnhanced(continuationStartDate)) {
        console.error(
          `CRITICAL: Start date still falls on weekend/holiday: ${format(
            continuationStartDate,
            "yyyy-MM-dd"
          )}`
        );
        continuationStartDate = await getNextBusinessDayEnhanced(
          continuationStartDate
        );
        console.log(
          `Emergency fix - forced to next business day: ${format(
            continuationStartDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      console.log(
        `FINAL continuation phase start date (verified business day): ${format(
          continuationStartDate,
          "yyyy-MM-dd"
        )}`
      );

      // Calculate the end date (4 months after start)
      const continuationEndDate = addMonths(continuationStartDate, 4);

      // 1. Mark previous phase as completed
      try {
        // Try multiple phase name variations to handle case inconsistencies
        const possiblePhaseNames = [
          endingPhaseName, // Original case (e.g., "intensive", "intensive_extension")
          endingPhaseName.toLowerCase(), // Lowercase version
          endingPhaseName.charAt(0).toUpperCase() +
            endingPhaseName.slice(1).toLowerCase(), // Capitalized version (e.g., "Intensive")
        ].filter((name, index, arr) => arr.indexOf(name) === index); // Remove duplicates

        console.log(
          `Looking for active phase with possible names: ${possiblePhaseNames.join(
            ", "
          )}`
        );

        let previousPhaseSnap;
        let foundPhase = false;
        let foundPhaseName = "";

        // Try each possible phase name until we find a match
        for (const phaseName of possiblePhaseNames) {
          const previousPhaseQuery = query(
            collection(db, COLLECTIONS.TREATMENT_PHASES),
            where(
              "treatment_plan_ref",
              "==",
              doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
            ),
            where("phase_name", "==", phaseName),
            where("treatment_status", "==", "Ongoing")
          );

          previousPhaseSnap = await getDocs(previousPhaseQuery);

          if (!previousPhaseSnap.empty) {
            console.log(`✅ Found ongoing phase with name: "${phaseName}"`);
            foundPhase = true;
            foundPhaseName = phaseName;
            break;
          }
        }

        if (foundPhase && previousPhaseSnap && !previousPhaseSnap.empty) {
          const previousPhaseRef = previousPhaseSnap.docs[0].ref;
          batch.update(previousPhaseRef, {
            treatment_status: "Completed",
            end_date: Timestamp.fromDate(triggeringCheckupDate),
            updated_at: serverTimestamp(),
          });
          console.log(
            `✅ Marked ${foundPhaseName} phase as Completed for continuation transition`
          );
        } else {
          console.warn(
            `❌ Could not find active phase with any of these names: ${possiblePhaseNames.join(
              ", "
            )}`
          );
        }
      } catch (err) {
        console.error(`❌ Error updating previous phase status:`, err);
      }

      // Create continuation phase
      const continuationPhaseRef = await createTreatmentPhase({
        treatmentPlanRef: doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId),
        patientRef,
        tbCode,
        phaseName: "Continuation",
        phaseNumber: 2,
        startDate: continuationStartDate,
        endDate: continuationEndDate,
        treatmentStatus: "Ongoing",
        regimenName,
        tabletCount: calculateStandardDosing(currentWeight, "continuation")
          .tabletCount,
        weightBand: getWeightBandForWeight(currentWeight),
        requiresSputumEvaluation: false, // Generally not required during continuation
        notes: "Continuation phase started after negative Month 2 sputum",
      });

      // Update overlay step 4
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(4, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      // Determine preceding phase duration
      const precedingPhaseDurationMonths = endingPhaseName
        .toLowerCase()
        .includes("extension")
        ? 4
        : 2;

      // FIXED: Create continuation phase checkups FIRST to get actual final checkup date
      const { checkupIds, finalCheckupDate } =
        await this.createContinuationPhaseCheckups(
          patientRef,
          tbCode,
          treatmentPlan.healthcare_worker_ref,
          continuationStartDate,
          continuationEndDate,
          doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId),
          precedingPhaseDurationMonths // Pass the calculated duration
        );

      // Update overlay step 5
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(5, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      console.log(
        `🎯 Final checkup scheduled for: ${format(
          finalCheckupDate,
          "yyyy-MM-dd"
        )}`
      );

      // NOW create continuation phase medications with the actual final checkup date
      await this.createContinuationPhaseMedications(
        patientRef,
        tbCode,
        continuationPhaseRef,
        continuationStartDate,
        continuationEndDate,
        currentWeight,
        regimenName,
        finalCheckupDate // Pass the actual final checkup date
      );

      // Update overlay step 6
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(6, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      // Update treatment plan
      batch.update(doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId), {
        end_date: Timestamp.fromDate(continuationEndDate),
        notes: `${
          treatmentPlan.notes || ""
        } | Continuation phase started on ${continuationStartDate.toISOString()} after negative Month 2 sputum`.trim(),
        updated_at: serverTimestamp(),
      });

      // Update overlay step 7
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(7, "starting_continuation_phase");
      } catch (e) {
        /* ignore overlay errors */
      }

      // Log to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRef,
          tb_code: tbCode,
          info: `Started continuation phase. Treatment will continue for 4 months until ${continuationEndDate.toLocaleDateString()}.`,
        });
      } catch (timelineError) {
        console.warn(
          "Failed to log continuation phase start to timeline:",
          timelineError
        );
      }

      await batch.commit();

      // Update overlay step 8 (final step)
      try {
        const { useLoadingStore } = await import(
          "../../../features/reminders/stores/loading-store"
        );
        const loadingStore = useLoadingStore.getState();
        loadingStore.updateIntensiveOperation(8, "starting_continuation_phase");

        // Stop the overlay after a brief delay
        setTimeout(() => {
          loadingStore.stopIntensiveOperation();
        }, 500);
      } catch (e) {
        /* ignore overlay errors */
      }

      console.log(
        "ContinuationPhaseService: Continuation phase created successfully"
      );

      return {
        success: true,
        message: `Continuation phase created successfully. Treatment will end on ${continuationEndDate.toLocaleDateString()}`,
        continuationPhaseId: continuationPhaseRef.id,
      };
    } catch (error: any) {
      console.error(
        "ContinuationPhaseService: Error creating continuation phase:",
        error
      );
      return {
        success: false,
        message: `Failed to create continuation phase: ${error.message}`,
      };
    }
  },

  /**
   * Creates medication intakes for the continuation phase
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param continuationPhaseRef Reference to the continuation phase document
   * @param startDate Continuation phase start date
   * @param endDate Continuation phase end date
   * @param currentWeight Patient's current weight
   * @param regimenName Name of the regimen
   * @returns Promise with created medication intake IDs
   */
  async createContinuationPhaseMedications(
    patientRef: DocumentReference,
    tbCode: string,
    continuationPhaseRef: DocumentReference,
    startDate: Date,
    endDate: Date,
    currentWeight: number,
    regimenName: string,
    actualFinalCheckupDate?: Date // NEW: Pass the actual final checkup date
  ): Promise<
    Array<{ id: string; intake_time: Timestamp; day_number: number }>
  > {
    console.log(
      "ContinuationPhaseService: Creating continuation phase medications..."
    );
    console.log(
      `Medication period: ${format(startDate, "yyyy-MM-dd")} to ${format(
        endDate,
        "yyyy-MM-dd"
      )}`
    );

    // CRITICAL: Verify that the medication period is valid
    if (endDate <= startDate) {
      const errorMsg = `CRITICAL ERROR: Invalid medication period - end date ${format(
        endDate,
        "yyyy-MM-dd"
      )} is not after start date ${format(startDate, "yyyy-MM-dd")}`;
      console.error(errorMsg);
      throw new Error(errorMsg);
    }

    const continuationDosing = calculateStandardDosing(
      currentWeight,
      "continuation"
    );
    if (
      !continuationDosing ||
      continuationDosing.tabletCount === undefined ||
      continuationDosing.tabletCount === null
    ) {
      throw new Error(
        `Unable to calculate continuation dosing for medication creation. Weight: ${currentWeight}kg`
      );
    }

    // Additional strict validation for tablet count
    if (
      typeof continuationDosing.tabletCount !== "number" ||
      continuationDosing.tabletCount <= 0
    ) {
      throw new Error(
        `Invalid tablet count for continuation phase medication creation: ${continuationDosing.tabletCount}. Tablet count must be a positive number.`
      );
    }

    // FIXED: Calculate medication duration to continue RIGHT UP TO checkup dates with NO GAPS
    let medicationEndDate: Date;
    let continuationPhaseDurationDays: number;

    if (actualFinalCheckupDate) {
      // Medications should continue until the day before the final checkup
      // This ensures NO GAPS between medication and checkup
      medicationEndDate = addDays(actualFinalCheckupDate, -1);

      // If the day before checkup is a weekend/holiday, continue medications until the last business day before
      while (await isHolidayOrWeekendEnhanced(medicationEndDate)) {
        medicationEndDate = addDays(medicationEndDate, -1);
      }

      continuationPhaseDurationDays =
        differenceInDays(medicationEndDate, startDate) + 1;

      console.log("🎯 CALCULATED TO ELIMINATE GAPS:");
      console.log(
        `   - Final checkup: ${format(actualFinalCheckupDate, "yyyy-MM-dd")}`
      );
      console.log(
        `   - Medications end: ${format(medicationEndDate, "yyyy-MM-dd")}`
      );
      console.log(
        `   - Gap before checkup: ${differenceInDays(
          actualFinalCheckupDate,
          medicationEndDate
        )} days (minimized to eliminate treatment gaps)`
      );
    } else {
      // Fallback to original calculation if no final checkup date provided
      continuationPhaseDurationDays = Math.ceil(
        (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      medicationEndDate = addDays(startDate, continuationPhaseDurationDays - 1);

      console.log("⚠️ FALLBACK CALCULATION (no final checkup date provided):");
    }

    console.log("📊 CONTINUATION PHASE MEDICATION SCHEDULING:");
    console.log(
      `   - Phase runs from: ${format(startDate, "yyyy-MM-dd")} to ${format(
        endDate,
        "yyyy-MM-dd"
      )}`
    );
    console.log(
      `   - Medications duration: ${continuationPhaseDurationDays} days (ends ${format(
        medicationEndDate,
        "yyyy-MM-dd"
      )})`
    );
    console.log(`   - NO GAPS: Medications continue right up to checkup day`);

    // Get the highest day number from existing intakes to continue numbering
    const existingIntakesQuery = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("day_number", "desc"),
      limit(1)
    );
    const existingIntakesSnap = await getDocs(existingIntakesQuery);
    const lastDayNumber = existingIntakesSnap.empty
      ? 0
      : existingIntakesSnap.docs[0].data().day_number || 0;

    console.log(`Last day number from previous phase: ${lastDayNumber}`);

    // Generate medication intakes using our standardized function
    const createdIntakes = await generateMedicationIntakesForPhase({
      patientRef,
      tbCode,
      phaseRef: continuationPhaseRef,
      phaseName: "Continuation",
      dosingInfo: {
        isAdult: continuationDosing.isAdult,
        weightBand: continuationDosing.weightBand,
        tabletCount: continuationDosing.tabletCount,
        formulation: continuationDosing.formulation,
        medications: continuationDosing.medications,
      },
      durationDays: continuationPhaseDurationDays,
      startDate,
      startingDayNumber: lastDayNumber,
    });

    console.log(
      `Generated ${createdIntakes.length} medication intakes from ${format(
        startDate,
        "yyyy-MM-dd"
      )} to ${format(medicationEndDate, "yyyy-MM-dd")}`
    );

    // Verify the last intake date matches our calculation
    if (createdIntakes.length > 0) {
      const lastIntakeDate =
        createdIntakes[createdIntakes.length - 1].intake_time.toDate();

      console.log(`✅ Medication scheduling verification:`, {
        lastIntakeDate: format(lastIntakeDate, "yyyy-MM-dd"),
        expectedMedicationEndDate: format(medicationEndDate, "yyyy-MM-dd"),
        finalCheckupDate: actualFinalCheckupDate
          ? format(actualFinalCheckupDate, "yyyy-MM-dd")
          : "Not provided",
        gapBeforeCheckup: actualFinalCheckupDate
          ? differenceInDays(actualFinalCheckupDate, lastIntakeDate)
          : "Unknown",
      });

      // Verify the gap is minimal (0-1 days before checkup to eliminate treatment gaps)
      if (actualFinalCheckupDate) {
        const gapDays = differenceInDays(
          actualFinalCheckupDate,
          lastIntakeDate
        );
        if (gapDays < 0) {
          console.error(
            `❌ ERROR: Medications extend PAST the checkup date! Gap: ${gapDays} days`
          );
        } else if (gapDays > 2) {
          console.warn(
            `⚠️ WARNING: Gap between medication end and checkup is too large: ${gapDays} days - should be 0-1 days to eliminate treatment gaps`
          );
        } else {
          console.log(
            `✅ Excellent: ${gapDays} day minimal gap - no treatment interruption before checkup`
          );
        }
      }
    }

    // Create medication reminders for continuation phase
    console.log("Creating medication reminders...");
    for (const intake of createdIntakes) {
      await reminderService.createReminder({
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "MedicationIntake" as ReminderType,
        due_date: intake.intake_time,
        status: "Pending" as ReminderStatus,
        priority: "High" as ReminderPriority,
        notes: `Continuation phase medication for day ${intake.day_number}`,
        medication_intake_ref: doc(
          db,
          COLLECTIONS.MEDICATION_INTAKES,
          intake.id
        ),
        linked_table: COLLECTIONS.MEDICATION_INTAKES,
        linked_id: intake.id,
      });
    }
    console.log(
      `✅ ContinuationPhaseService: Created ${createdIntakes.length} medication intakes and reminders`
    );
    return createdIntakes.map((intake) => ({
      id: intake.id,
      intake_time: intake.intake_time,
      day_number: intake.day_number || 1,
    }));
  },

  /**
   * Creates monthly checkups for continuation phase (Months 3, 4, 5, 6)
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param healthcareWorkerRef Reference to the healthcare worker
   * @param startDate Continuation phase start date
   * @param endDate Continuation phase end date
   * @param treatmentPlanRef Reference to the treatment plan
   * @returns Promise with created checkup IDs
   */
  async createContinuationPhaseCheckups(
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef: DocumentReference,
    continuationStartDate: Date, // This is the actual start date of the continuation phase
    continuationEndDate: Date, // This is the actual end date of the continuation phase
    treatmentPlanRef: DocumentReference,
    precedingPhaseDurationMonths: number // Duration of phase(s) before this continuation phase (e.g., 2 for intensive, 4 for intensive + extension)
  ): Promise<{ checkupIds: string[]; finalCheckupDate: Date }> {
    console.log(
      "ContinuationPhaseService: Creating continuation phase checkups..."
    );
    console.log(
      `Continuation phase runs from ${format(
        continuationStartDate,
        "yyyy-MM-dd"
      )} to ${format(continuationEndDate, "yyyy-MM-dd")}`
    );
    console.log(
      `Previous phase duration: ${precedingPhaseDurationMonths} months`
    );

    const checkupIds: string[] = [];
    const continuationPhaseDurationMonths = 4; // Standard duration
    const totalPhaseDurationDays =
      differenceInDays(continuationEndDate, continuationStartDate) + 1;

    console.log(
      `Total continuation phase duration: ${totalPhaseDurationDays} days`
    );

    // CRITICAL FIX: Calculate optimally spaced checkup dates that NEVER fall on weekends/holidays
    const checkupDates: Date[] = [];

    // PRE-CALCULATE TARGET DATES: We want checkups at days 30, 60, 90, and just before the end
    const targetDayOffsets = [
      Math.floor(totalPhaseDurationDays * 0.25), // ~25% into the phase
      Math.floor(totalPhaseDurationDays * 0.5), // ~50% into the phase
      Math.floor(totalPhaseDurationDays * 0.75), // ~75% into the phase
      totalPhaseDurationDays - 5, // 5 days before the end (to allow time for results)
    ];

    console.log(
      `Target day offsets for checkups: ${targetDayOffsets.join(
        ", "
      )} days into the phase`
    );

    // Generate and adjust each checkup date
    for (let i = 0; i < targetDayOffsets.length; i++) {
      // Calculate the target date based on offset from phase start
      let targetDate = addDays(continuationStartDate, targetDayOffsets[i]);

      // Ensure minimum spacing (at least 25 days) from previous checkup
      if (i > 0 && checkupDates.length > 0) {
        const previousCheckupDate = checkupDates[i - 1];
        const minNextDate = addDays(previousCheckupDate, 25);
        if (targetDate < minNextDate) {
          console.log(
            `Adjusting target date to ensure minimum 25-day spacing from previous checkup`
          );
          targetDate = minNextDate;
        }
      }

      // CRITICAL: Ensure checkup isn't after phase end (could happen with minimum spacing adjustment)
      if (targetDate >= continuationEndDate) {
        // Place it 5 days before the end
        targetDate = addDays(continuationEndDate, -5);
        console.log(
          `Target date was after phase end. Adjusted to 5 days before phase end: ${format(
            targetDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      // Convert to business day - NEVER schedule on weekend or holiday
      let adjustedDate = await adjustToBusinessDayForCheckupEnhanced(
        targetDate
      );

      // Log the adjustment
      console.log(
        `Checkup ${i + 1}: Target=${format(
          targetDate,
          "yyyy-MM-dd"
        )}, Adjusted=${format(adjustedDate, "yyyy-MM-dd")}`
      );

      // URGENT SAFETY CHECK: Double-check that the adjustment actually worked
      if (await isHolidayOrWeekendEnhanced(adjustedDate)) {
        console.error(
          `CRITICAL ERROR: adjustToBusinessDayForCheckup failed! ${format(
            adjustedDate,
            "yyyy-MM-dd"
          )} is still a weekend/holiday!`
        );
        adjustedDate = await getNextBusinessDayEnhanced(adjustedDate);
        console.log(
          `Emergency fix - Forced to next business day: ${format(
            adjustedDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      // Last check: Ensure no same-day checkups and keep within phase bounds
      const alreadyHasCheckupOnDate = checkupDates.some((d) =>
        isSameDay(d, adjustedDate)
      );
      if (alreadyHasCheckupOnDate) {
        adjustedDate = addDays(adjustedDate, 1);
        adjustedDate = await adjustToBusinessDayForCheckupEnhanced(
          adjustedDate
        ); // Ensure it's still a business day
        console.log(
          `Collision detected! Moved checkup to next day: ${format(
            adjustedDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      // Final verification that date is within phase bounds
      if (adjustedDate > continuationEndDate) {
        adjustedDate = addDays(continuationEndDate, -1);
        adjustedDate = await adjustToBusinessDayForCheckupEnhanced(
          adjustedDate
        );
        console.log(
          `Adjusted date was after phase end. Final adjustment: ${format(
            adjustedDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      checkupDates.push(adjustedDate);
    }

    // Sort the dates to ensure chronological order
    checkupDates.sort((a, b) => a.getTime() - b.getTime());

    // Final verification of spacing and bounds
    const spacingOK = checkupDates.every((date, i) => {
      if (i === 0) return true;
      const daysSincePrevious = differenceInDays(date, checkupDates[i - 1]);
      return daysSincePrevious >= 20; // At least 20 days between checkups
    });

    const withinBounds = checkupDates.every(
      (date) => date >= continuationStartDate && date <= continuationEndDate
    );

    console.log(
      `VALIDATION: Spacing OK: ${spacingOK}, All dates within phase bounds: ${withinBounds}`
    );

    if (!spacingOK || !withinBounds) {
      console.error(
        "CRITICAL: Checkup dates validation failed! Recalculating..."
      );
      // Emergency recalculation using simpler algorithm - one checkup per month, adjusted to business days
      checkupDates.length = 0; // Clear array
      for (let i = 1; i <= 4; i++) {
        // Place checkup approximately at end of each month
        let emergencyDate = addDays(
          addMonths(continuationStartDate, i - 1),
          28
        );
        if (emergencyDate > continuationEndDate)
          emergencyDate = addDays(continuationEndDate, -2);
        emergencyDate = await adjustToBusinessDayForCheckupEnhanced(
          emergencyDate
        );
        checkupDates.push(emergencyDate);
      }
      console.log("Emergency recalculation complete");
    }

    // FINAL SCHEDULING: Log all scheduled checkup dates
    console.log("✅ FINAL scheduled continuation phase checkup dates:");
    checkupDates.forEach((date, index) => {
      console.log(`Checkup ${index + 1}: ${format(date, "yyyy-MM-dd")}`);
    });

    // Create the actual checkups
    for (let i = 0; i < checkupDates.length; i++) {
      const checkupDate = checkupDates[i];
      const relativeMonth = i + 1; // Month number within continuation phase
      const overallTreatmentMonth =
        precedingPhaseDurationMonths + relativeMonth;

      let sputumRequired = false;
      let notes = `Month ${overallTreatmentMonth} Checkup (Continuation Phase)`;

      // Sputum logic for a 4-month continuation phase:
      // - Month 3 of continuation phase (needed to evaluate progress)
      // - Month 4 of continuation phase (final evaluation to determine if treatment successful)
      if (relativeMonth === 3) {
        // 3rd month of continuation phase
        sputumRequired = true;
        notes = `Month ${overallTreatmentMonth} Checkup - Sputum evaluation for treatment progress (Continuation)`;
      } else if (relativeMonth === 4) {
        // 4th month of continuation phase (final)
        sputumRequired = true;
        notes = `Month ${overallTreatmentMonth} Checkup - Final sputum evaluation for treatment completion (Continuation)`;
      }

      const checkupId = await monthlyCheckupService.createSingleCheckup({
        patient_ref: patientRef,
        tb_code: tbCode,
        healthcare_worker_ref: healthcareWorkerRef,
        checkup_date: Timestamp.fromDate(checkupDate),
        treatment_plan_ref: treatmentPlanRef,
        checkup_month: overallTreatmentMonth, // Store the correct overall treatment month
        phase_relative_month: relativeMonth, // Store the month relative to this continuation phase
        phase: "continuation",
        sputum_required: sputumRequired,
        status: "Pending",
        notes: notes,
        transition_point: relativeMonth === 4, // Last checkup of continuation is a transition point (to completed/failed)
        is_critical_checkpoint: relativeMonth === 3 || relativeMonth === 4, // Months 3 and 4 of continuation are critical
        metadata: {
          // Add metadata for clarity
          overall_treatment_month: overallTreatmentMonth,
          phase_relative_month: relativeMonth,
          phase_name_at_creation: "continuation",
          phase_start_date: Timestamp.fromDate(continuationStartDate),
          phase_end_date: Timestamp.fromDate(continuationEndDate),
        },
      });

      // Create reminder for this monthly checkup
      try {
        console.log(
          `Creating reminder for continuation phase checkup #${relativeMonth}, overall month ${overallTreatmentMonth}`
        );

        // FIXED: Set reminder due date to the SAME day as checkup, not 1 day before
        // This ensures the calendar display matches the actual checkup date
        let reminderDueDate = checkupDate;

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

        // First create the reminder with only the properties accepted by createReminder
        const reminderId = await reminderService.createReminder({
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "MonthlyCheckup" as ReminderType,
          due_date: Timestamp.fromDate(reminderDueDate), // Use adjusted reminder date, not checkup date
          status: "Pending" as ReminderStatus,
          priority: "High" as ReminderPriority,
          notes: `${notes} - Reminder due on ${format(
            reminderDueDate,
            "yyyy-MM-dd"
          )} for checkup on ${format(checkupDate, "yyyy-MM-dd")}`,
          monthly_checkup_ref: doc(db, COLLECTIONS.MONTHLY_CHECKUP, checkupId),
          linked_table: COLLECTIONS.MONTHLY_CHECKUP,
          linked_id: checkupId,
        });

        // Then update the reminder to add metadata
        await updateDoc(doc(db, COLLECTIONS.REMINDERS, reminderId), {
          metadata: {
            phase_relative_month: relativeMonth,
            overall_month: overallTreatmentMonth,
            checkup_month: overallTreatmentMonth,
            phase: "continuation",
            sputum_required: sputumRequired,
            is_critical_checkpoint: relativeMonth === 3 || relativeMonth === 4,
            transition_point: relativeMonth === 4,
            checkup_date: Timestamp.fromDate(checkupDate),
            reminder_due_date: Timestamp.fromDate(reminderDueDate),
          },
        });

        console.log(
          `✅ Created reminder ${reminderId} due ${format(
            reminderDueDate,
            "yyyy-MM-dd"
          )} for checkup on ${format(checkupDate, "yyyy-MM-dd")}`
        );
      } catch (reminderError) {
        console.error(
          `Failed to create reminder for checkup #${relativeMonth}:`,
          reminderError
        );
        // Continue with other checkups even if one fails
      }

      checkupIds.push(checkupId);
    }

    console.log(
      `ContinuationPhaseService: Created ${checkupIds.length} continuation phase checkups with reminders`
    );

    // Get the final checkup date (last scheduled checkup)
    const finalCheckupDate =
      checkupDates.length > 0
        ? checkupDates[checkupDates.length - 1]
        : new Date(); // Fallback, though this should never happen

    // CRITICAL VERIFICATION: Ensure final checkup is after all medications
    if (checkupDates.length > 0) {
      console.log("📊 FINAL VERIFICATION - Phase scheduling:");
      console.log(
        `   - Phase starts: ${format(continuationStartDate, "yyyy-MM-dd")}`
      );
      console.log(
        `   - Phase ends: ${format(continuationEndDate, "yyyy-MM-dd")}`
      );
      console.log(
        `   - Final checkup: ${format(finalCheckupDate, "yyyy-MM-dd")}`
      );
      console.log(
        `   - Final checkup will be used to calculate medication end dates`
      );
    }

    return { checkupIds, finalCheckupDate };
  },

  /**
   * Evaluates if continuation phase can be started based on Month 2 results
   * @param treatmentPlanId ID of the treatment plan
   * @param sputumResult Result of the Month 2 sputum test
   * @returns Promise with evaluation result
   */
  async evaluateForContinuationPhase(
    treatmentPlanId: string,
    sputumResult: "negative" | "positive"
  ): Promise<{
    canProceed: boolean;
    recommendation: string;
    nextAction: "create_continuation" | "extend_intensive" | "evaluate_further";
  }> {
    console.log(
      "ContinuationPhaseService: Evaluating for continuation phase..."
    );

    if (sputumResult === "negative") {
      return {
        canProceed: true,
        recommendation:
          "Sputum conversion achieved. Patient can proceed to continuation phase.",
        nextAction: "create_continuation",
      };
    } else {
      return {
        canProceed: false,
        recommendation:
          "Sputum still positive at Month 2. Intensive phase extension required.",
        nextAction: "extend_intensive",
      };
    }
  },

  /**
   * Get patient's current weight from either patient_weights collection or patient document
   * @param patientRef Reference to the patient document
   * @param tbCode TB Code
   * @returns Current weight or default value of 50
   */
  async _getPatientWeight(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<number> {
    try {
      // Try to get latest weight from patient_weights collection
      const weightsQuery = query(
        collection(db, COLLECTIONS.PATIENT_WEIGHTS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limit(1)
      );
      const weightsSnap = await getDocs(weightsQuery);

      if (!weightsSnap.empty) {
        const latestWeight = weightsSnap.docs[0].data();
        return latestWeight.weight || 50; // Default if weight is invalid
      }

      // Fallback to patient document
      const patientDoc = await getDoc(patientRef);
      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        return patientData.weight || patientData.current_weight || 50;
      }

      return 50; // Default weight
    } catch (error) {
      console.warn("Error getting patient weight:", error);
      return 50; // Default weight
    }
  },
};
