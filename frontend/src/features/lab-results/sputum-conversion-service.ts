import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  DocumentReference,
  Timestamp,
  addDoc,
  serverTimestamp,
  getDoc,
  updateDoc,
  limit,
} from "firebase/firestore";
import { notificationService } from "../notifications/notification-service";
import { workflowOrchestrator } from "../workflow/workflow-orchestrator";

/**
 * Service for monitoring and managing sputum conversion
 * Sputum conversion is a critical marker of treatment success
 * - Patients should convert from positive to negative by the end of the intensive phase
 * - Failure to convert may require extension of intensive phase
 * - Regular monitoring is essential for treatment decision-making
 */
export const sputumConversionService = {
  /**
   * Check if a patient has achieved sputum conversion
   * @param tbCode The TB code for the patient
   * @returns Conversion status with details
   */
  async checkSputumConversion(tbCode: string) {
    try {
      // Get all sputum test results for this patient
      const sputumQuery = query(
        collection(db, "lab_results"),
        where("tb_code", "==", tbCode),
        where("test_type", "==", "Sputum"),
        orderBy("test_date", "asc")
      );

      const sputumResults = await getDocs(sputumQuery);

      if (sputumResults.empty) {
        return {
          success: false,
          message: "No sputum test results found",
          hasInitialPositive: false,
          hasConversionToNegative: false,
          eligibleForPhaseTransition: false,
        };
      }

      // Check for initial positive result
      const initialResults = sputumResults.docs.slice(0, 2); // First 1-2 results
      const hasInitialPositive = initialResults.some((doc) => {
        const result = doc.data().result || "";
        return this.isPositiveResult(result);
      });

      // Check most recent two results for conversion to negative
      const recentResults = sputumResults.docs.slice(-2); // Last 2 results
      const hasConversionToNegative = recentResults.every((doc) => {
        const result = doc.data().result || "";
        return this.isNegativeResult(result);
      });

      // Determine if patient is eligible for phase transition
      const eligibleForPhaseTransition =
        hasInitialPositive && hasConversionToNegative;

      return {
        success: true,
        message: eligibleForPhaseTransition
          ? "Patient has converted from positive to negative"
          : "Patient has not achieved sputum conversion",
        hasInitialPositive,
        hasConversionToNegative,
        eligibleForPhaseTransition,
        results: sputumResults.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })),
      };
    } catch (error) {
      console.error("Error checking sputum conversion:", error);
      throw error;
    }
  },

  /**
   * Schedule sputum test reminders at key timepoints in treatment
   * @param patientRef Patient document reference
   * @param tbCode The TB code for the patient
   * @param startDate Treatment start date
   */
  async scheduleKeyTimePointTests(
    patientRef: DocumentReference,
    tbCode: string,
    startDate: Date
  ) {
    try {
      const remindersCollection = collection(db, "reminders");
      const today = new Date();

      // Intensive phase end (2 months)
      const intensivePhaseEnd = new Date(startDate);
      intensivePhaseEnd.setDate(startDate.getDate() + 60);

      // Pre-intensive phase end reminder (1 week before end)
      const preIntensiveReminder = new Date(intensivePhaseEnd);
      preIntensiveReminder.setDate(intensivePhaseEnd.getDate() - 7);

      // Treatment end (6 months)
      const treatmentEnd = new Date(startDate);
      treatmentEnd.setDate(startDate.getDate() + 180);

      // Month 5 test
      const month5Test = new Date(startDate);
      month5Test.setDate(startDate.getDate() + 150);

      // Create appropriate reminders based on current date
      const reminderDates = [
        {
          description: "Sputum test before completion of intensive phase",
          date: preIntensiveReminder,
          notes:
            "Schedule sputum test to assess conversion status before completing intensive phase.",
        },
        {
          description: "Month 5 sputum test",
          date: month5Test,
          notes: "Schedule month 5 sputum test to ensure continued conversion.",
        },
        {
          description: "End of treatment sputum test",
          date: treatmentEnd,
          notes:
            "Schedule final sputum test to confirm cure at treatment completion.",
        },
      ];

      // Only create reminders for future dates
      const futureReminders = reminderDates.filter((r) => r.date > today);

      for (const reminder of futureReminders) {
        await addDoc(remindersCollection, {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "SputumTest",
          due_date: reminder.date,
          status: "Pending",
          notes: reminder.notes,
          priority: "High",
          created_at: serverTimestamp(),
        });
      }

      console.log(
        `Created ${futureReminders.length} sputum test reminders for TB code ${tbCode}`
      );
      return true;
    } catch (error) {
      console.error("Error scheduling sputum tests:", error);
      return false;
    }
  },

  /**
   * Process a new sputum test result and determine if phase transition is appropriate
   * @param patientRef Patient document reference
   * @param tbCode The TB code for the patient
   * @param testDate Test date
   * @param result Test result string
   */
  async processSputumResult(
    patientRef: DocumentReference,
    tbCode: string,
    testDate: Date,
    result: string
  ) {
    try {
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }

      const patientData = patientDoc.data();
      const currentPhase = patientData.treatment_phase_status;

      // Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Sputum test result: ${result}`,
        created_at: serverTimestamp(),
      });

      // If not in intensive phase, just record the result
      if (currentPhase !== "2HRZE") {
        return {
          success: true,
          message: "Sputum result recorded",
          actionTaken: "None",
        };
      }

      // For smear-positive TB patients in intensive phase, check if conversion achieved
      const conversionCheck = await this.checkSputumConversion(tbCode);

      // If conversion achieved and close to end of intensive phase (>45 days)
      const treatmentPlanQuery = query(
        collection(db, "treatment_plan"),
        where("tb_code", "==", tbCode),
        where("status", "==", "Ongoing"),
        limit(1)
      );

      const treatmentPlanSnap = await getDocs(treatmentPlanQuery);
      if (treatmentPlanSnap.empty) {
        return {
          success: true,
          message: "No active treatment plan found",
          actionTaken: "None",
        };
      }

      const treatmentPlan = treatmentPlanSnap.docs[0].data();
      const treatmentStart = treatmentPlan.start_date?.toDate() || new Date();
      const daysSinceTreatmentStart = Math.floor(
        (new Date().getTime() - treatmentStart.getTime()) /
          (1000 * 60 * 60 * 24)
      );

      if (
        conversionCheck.eligibleForPhaseTransition &&
        daysSinceTreatmentStart >= 45
      ) {
        // Get current phase
        const phaseQuery = query(
          collection(db, "treatment_phase"),
          where("tb_code", "==", tbCode),
          where("phase_name", "==", "Intensive"),
          where("treatment_status", "==", "Ongoing"),
          limit(1)
        );

        const phaseSnap = await getDocs(phaseQuery);
        if (!phaseSnap.empty) {
          const phaseDoc = phaseSnap.docs[0];

          // Patient ready for transition to continuation phase
          await updateDoc(patientRef, {
            treatment_phase_status: "4HR",
            monitoring_status: "stable",
            updated_at: serverTimestamp(),
          });

          // Update current phase as completed
          await updateDoc(phaseDoc.ref, {
            treatment_status: "Completed",
            outcome: "Converted",
            outcome_definition:
              "Achieved sputum conversion, ready for continuation phase",
            updated_at: serverTimestamp(),
          });

          // Create notification about phase transition
          await notificationService.createNotification({
            patient_ref: patientRef,
            tb_code: tbCode,
            triggered_by: "system",
            notification_type: "PhaseCompleted",
            message: `Patient ${tbCode} has achieved sputum conversion and completed intensive phase. Transition to continuation phase recommended.`,
            status: "Unread",
          });

          return {
            success: true,
            message: "Patient achieved sputum conversion",
            actionTaken: "Phase transition initiated",
          };
        }
      }
      // If approaching end of intensive phase but no conversion
      else if (
        !conversionCheck.hasConversionToNegative &&
        daysSinceTreatmentStart >= 50
      ) {
        // Update patient status to indicate monitoring
        await updateDoc(patientRef, {
          monitoring_status: "sputum_conversion_pending",
          updated_at: serverTimestamp(),
        });

        // Create high priority notification
        await notificationService.createNotification({
          patient_ref: patientRef,
          tb_code: tbCode,
          triggered_by: "system",
          notification_type: "CriticalAlert",
          message: `Patient ${tbCode} has NOT achieved sputum conversion at end of intensive phase. Consider extending intensive phase or consultation with specialist.`,
          status: "Unread",
          priority: "High",
        });

        return {
          success: true,
          message: "Patient has NOT achieved sputum conversion",
          actionTaken: "High priority alert created",
        };
      }

      return {
        success: true,
        message: "Sputum result recorded, continuing current phase",
        actionTaken: "Monitoring",
      };
    } catch (error) {
      console.error("Error processing sputum result:", error);
      throw error;
    }
  },

  /**
   * Helper function to determine if a result string indicates a positive test
   * @param result The test result string
   * @returns True if the result is positive
   */
  isPositiveResult(result: string): boolean {
    const positiveIndicators = [
      "positive",
      "+",
      "1+",
      "2+",
      "3+",
      "scanty",
      "acid-fast bacilli",
      "afb",
      "detected",
    ];

    const lowerResult = result.toLowerCase();
    return positiveIndicators.some((indicator) =>
      lowerResult.includes(indicator)
    );
  },

  /**
   * Helper function to determine if a result string indicates a negative test
   * @param result The test result string
   * @returns True if the result is negative
   */
  isNegativeResult(result: string): boolean {
    const negativeIndicators = ["negative", "not detected", "no afb", "0"];

    const lowerResult = result.toLowerCase();
    return negativeIndicators.some((indicator) =>
      lowerResult.includes(indicator)
    );
  },
};
