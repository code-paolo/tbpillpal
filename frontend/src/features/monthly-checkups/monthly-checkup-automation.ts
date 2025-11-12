import {
  DocumentReference,
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { weightBasedDosingService } from "../medications/weight-based-dosing-service";
import { notificationService } from "../notifications/notification-service";
import { medicationIntakeService } from "../medication-intake/medication-intake-service";
import { format } from "date-fns";
import {
  adjustToBusinessDay,
  getNextBusinessDay,
} from "@/utils/philippine-holidays";
import { processMonthlyCheckupAutomation } from "../workflow/tb-treatment-automation";
import {
  patientRecoveryService,
  RECOVERY_MILESTONES,
} from "../patient/patient-recovery-service";
import { addDays } from "date-fns";
import { isHolidayOrWeekend } from "@/utils/philippine-holidays";

// Interfaces for type safety
interface WeightRecord {
  id: string;
  weight: number;
  patient_ref: DocumentReference;
  tb_code: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

interface PatientData extends DocumentData {
  user_ref?: DocumentReference;
}

interface UserData extends DocumentData {
  birth_date?: Timestamp;
  first_name?: string;
  last_name?: string;
}

interface TreatmentPhaseData extends DocumentData {
  phase_name: string;
  end_date?: Timestamp;
  treatment_status: string;
}

interface TreatmentProgressData extends DocumentData {
  patient_ref: DocumentReference;
  tb_code: string;
  current_phase: string;
  total_expected_duration: number;
  days_completed: number;
  adherence_rate: number;
  adherence_streak?: number;
  weight_gain: number;
  lab_conversion: boolean;
  recovery_percentage: number;
  last_updated: Timestamp;
}

/**
 * Service for handling automated actions after a monthly checkup is completed
 */
export const monthlyCheckupAutomationService = {
  /**
   * Process a completed monthly checkup and run all necessary automations
   * @param checkupId The ID of the completed monthly checkup
   * @param checkupData The completed checkup data
   * @returns Object with the results of the automation steps
   */
  async processCompletedCheckup(
    checkupId: string,
    checkupData: {
      patient_ref: DocumentReference;
      tb_code: string;
      healthcare_worker_ref?: DocumentReference;
      weight?: number;
      side_effects?: string;
      symptom_review?: string;
      checkup_date: Date | Timestamp;
      next_checkup_date?: Date | Timestamp;
    }
  ): Promise<{
    success: boolean;
    results: Record<string, any>;
    phaseTransition?: {
      transitioned: boolean;
      fromPhase?: string;
      toPhase?: string;
      reason?: string;
    };
    error?: string;
  }> {
    try {
      console.log(`Processing automations for checkup ${checkupId}`);
      const results: Record<string, any> = {};

      const patientRef = checkupData.patient_ref;
      const tbCode = checkupData.tb_code;

      // Run all automation tasks in parallel for efficiency
      const tasks = [];

      // 1. If weight has changed, update dosages
      if (checkupData.weight) {
        tasks.push(
          this.handleWeightChange(
            patientRef,
            tbCode,
            checkupData.weight,
            checkupData.healthcare_worker_ref
          )
        );
      }

      // 2. Update treatment progress with the latest checkup data
      tasks.push(this.updateTreatmentProgress(patientRef, tbCode, checkupData));

      // 3. Check if patient is near the end of the intensive phase and needs a sputum re-examination
      tasks.push(
        this.checkPhaseTransition(
          patientRef,
          tbCode,
          checkupData.healthcare_worker_ref
        )
      );

      // 4. Schedule the next monthly checkup reminder
      tasks.push(this.scheduleNextCheckup(patientRef, tbCode, checkupData));

      // 5. If there are side effects, record them
      if (checkupData.side_effects && checkupData.side_effects.trim() !== "") {
        tasks.push(this.handleSideEffects(patientRef, tbCode, checkupData));
      }

      // 6. Create recovery journey entries based on checkup data
      tasks.push(
        this.createRecoveryJourneyEntries(patientRef, tbCode, checkupData)
      );

      // Wait for all tasks to complete
      const taskResults = await Promise.allSettled(tasks);

      // Process the results
      taskResults.forEach((result, index) => {
        if (result.status === "fulfilled") {
          results[`task${index + 1}`] = result.value;
        } else {
          console.error(`Task ${index + 1} failed:`, result.reason);
          results[`task${index + 1}_error`] = result.reason;
        }
      });

      // Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Monthly checkup processed with automations. Weight: ${
          checkupData.weight || "Not recorded"
        }kg.`,
        created_at: serverTimestamp(),
      });

      // Run additional automation for phase transitions
      let phaseTransitionResult;
      try {
        const automationResult = await processMonthlyCheckupAutomation(
          checkupId,
          patientRef,
          tbCode,
          {
            weight: checkupData.weight || 0,
            side_effects: checkupData.side_effects || "",
            lab_results_summary: "",
            symptom_review: checkupData.symptom_review,
          }
        );
        phaseTransitionResult = automationResult.phaseTransition;
      } catch (automationError) {
        console.error("Error in additional automation:", automationError);
        // Don't fail the whole operation if automation fails
      }

      return {
        success: true,
        results,
        phaseTransition: phaseTransitionResult,
      };
    } catch (error) {
      console.error("Error processing completed checkup:", error);
      return {
        success: false,
        results: {},
        phaseTransition: { transitioned: false },
        error: String(error),
      };
    }
  },

  /**
   * Handle weight change and update medication dosages if needed
   */
  async handleWeightChange(
    patientRef: DocumentReference,
    tbCode: string,
    newWeight: number,
    healthcareWorkerRef?: DocumentReference
  ): Promise<{
    weightChanged: boolean;
    dosageChanged: boolean;
    previousWeight?: number;
  }> {
    try {
      // Get patient details to determine if adult
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }
      const patientData = patientDoc.data() as PatientData;

      // Get user details for age calculation
      let isAdult = true; // Default to adult if can't determine
      if (patientData.user_ref) {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as UserData;
          if (userData.birth_date) {
            const birthDate = userData.birth_date.toDate();
            const ageInYears =
              (new Date().getTime() - birthDate.getTime()) /
              (1000 * 60 * 60 * 24 * 365);
            isAdult = ageInYears >= 18;
          }
        }
      }

      // Get previous weight from the latest weight record
      const weightsQuery = query(
        collection(db, "patient_weights"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode)
      );

      const weightsSnapshot = await getDocs(weightsQuery);
      let previousWeight = newWeight; // Default if no previous weight found

      if (weightsSnapshot.size > 1) {
        // Sort by created_at in descending order
        const sortedWeights = weightsSnapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() } as WeightRecord))
          .sort((a, b) => {
            const dateA = a.created_at?.toDate?.() || new Date(0);
            const dateB = b.created_at?.toDate?.() || new Date(0);
            return dateB.getTime() - dateA.getTime();
          });

        // The second record is the previous weight
        if (sortedWeights.length > 1) {
          previousWeight = sortedWeights[1].weight;
        }
      }

      // Check if the weight change requires dosage adjustment
      const requiresAdjustment =
        weightBasedDosingService.requiresDosageAdjustment(
          previousWeight,
          newWeight,
          isAdult
        );

      // If no adjustment needed, return early
      if (!requiresAdjustment) {
        return { weightChanged: true, dosageChanged: false, previousWeight };
      }

      // Update medication dosage based on the new weight
      await weightBasedDosingService.updateMedicationDosage(
        patientRef,
        tbCode,
        newWeight,
        previousWeight,
        isAdult
      );

      return {
        weightChanged: true,
        dosageChanged: true,
        previousWeight,
      };
    } catch (error) {
      console.error("Error handling weight change:", error);
      throw error;
    }
  },

  /**
   * Update treatment progress with the latest checkup data
   */
  async updateTreatmentProgress(
    patientRef: DocumentReference,
    tbCode: string,
    checkupData: {
      weight?: number;
      symptom_review?: string;
    }
  ): Promise<{
    updated: boolean;
    message: string;
  }> {
    try {
      // Find current treatment progress document
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        return {
          updated: false,
          message: "No treatment progress document found to update",
        };
      }

      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data() as TreatmentProgressData;

      // Update the weight gain if we have a new weight
      if (checkupData.weight) {
        // Get the initial weight (from first weight record)
        const initialWeightsQuery = query(
          collection(db, "patient_weights"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode)
        );

        const weightsSnapshot = await getDocs(initialWeightsQuery);

        if (!weightsSnapshot.empty) {
          // Sort by created_at in ascending order to get initial weight
          const sortedWeights = weightsSnapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as WeightRecord))
            .sort((a, b) => {
              const dateA = a.created_at?.toDate?.() || new Date(0);
              const dateB = b.created_at?.toDate?.() || new Date(0);
              return dateA.getTime() - dateB.getTime();
            });

          if (sortedWeights.length > 0) {
            const initialWeight = sortedWeights[0].weight;
            const weightGain = checkupData.weight - initialWeight;

            // Update the progress document with the new weight gain
            await updateDoc(progressDoc.ref, {
              weight_gain: weightGain,
              updated_at: serverTimestamp(),
            });

            // Also recalculate adherence and update recovery percentage
            await medicationIntakeService.recalculateTreatmentProgress(
              tbCode,
              patientRef
            );
          }
        }
      }

      return {
        updated: true,
        message: "Treatment progress updated with latest checkup data",
      };
    } catch (error) {
      console.error("Error updating treatment progress:", error);
      throw error;
    }
  },

  /**
   * Check if patient is near the end of the intensive phase and needs a sputum re-examination
   */
  async checkPhaseTransition(
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef?: DocumentReference
  ): Promise<{
    phaseNearEnd: boolean;
    scheduledLabTest: boolean;
  }> {
    try {
      // Get current active phase
      const phaseQuery = query(
        collection(db, "treatment_phases"),
        where("tb_code", "==", tbCode),
        where("treatment_status", "==", "Ongoing")
      );

      const phaseSnapshot = await getDocs(phaseQuery);

      if (phaseSnapshot.empty) {
        return {
          phaseNearEnd: false,
          scheduledLabTest: false,
        };
      }

      const phaseDoc = phaseSnapshot.docs[0];
      const phaseData = phaseDoc.data() as TreatmentPhaseData;

      // If phase is not intensive, return early
      if (phaseData.phase_name !== "Intensive") {
        return {
          phaseNearEnd: false,
          scheduledLabTest: false,
        };
      }

      // Check if we're in the last month of the intensive phase
      const endDate = phaseData.end_date?.toDate();
      if (!endDate) {
        return { phaseNearEnd: false, scheduledLabTest: false };
      }

      const today = new Date();
      const daysUntilEnd = Math.floor(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );

      // If more than 30 days left, return early
      if (daysUntilEnd > 30) {
        return { phaseNearEnd: false, scheduledLabTest: false };
      }

      // Phase is nearing end, schedule sputum re-examination
      // Check if we already have a scheduled lab test
      const reminderQuery = query(
        collection(db, "reminders"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("reminder_type", "==", "SputumTest"),
        where("status", "==", "Pending")
      );

      const reminderSnapshot = await getDocs(reminderQuery);

      // If no reminder exists, create one
      if (reminderSnapshot.empty) {
        // Schedule 5 days before phase ends
        const dueDate = new Date(endDate);
        dueDate.setDate(dueDate.getDate() - 5);

        await addDoc(collection(db, "reminders"), {
          patient_ref: patientRef,
          tb_code: tbCode,
          reminder_type: "SputumTest",
          due_date: Timestamp.fromDate(dueDate),
          status: "Pending",
          notes:
            "Sputum re-examination needed for phase transition assessment.",
          created_at: serverTimestamp(),
          sent_at: null,
          acknowledged_at: null,
        });

        // Also create a notification for the healthcare worker
        if (healthcareWorkerRef) {
          await notificationService.createNotification({
            patient_ref: patientRef,
            tb_code: tbCode,
            triggered_by: "system",
            notification_type: "SputumReEvaluation",
            notified_user_ref: healthcareWorkerRef,
            message: `Patient ${tbCode} will need a sputum re-examination before the end of the intensive phase (${format(
              endDate,
              "PP"
            )}).`,
            status: "Unread",
          });
        }

        return {
          phaseNearEnd: true,
          scheduledLabTest: true,
        };
      }

      return {
        phaseNearEnd: true,
        scheduledLabTest: false, // Already scheduled
      };
    } catch (error) {
      console.error("Error checking phase transition:", error);
      throw error;
    }
  },

  /**
   * Schedule the next monthly checkup reminder
   */
  async scheduleNextCheckup(
    patientRef: DocumentReference,
    tbCode: string,
    checkupData: {
      next_checkup_date?: Date | Timestamp;
    }
  ): Promise<{
    scheduled: boolean;
  }> {
    try {
      // Use provided next checkup date or default to 30 days from now
      let nextCheckupDate: Date;

      if (checkupData.next_checkup_date) {
        if (checkupData.next_checkup_date instanceof Date) {
          nextCheckupDate = checkupData.next_checkup_date;
        } else if (typeof checkupData.next_checkup_date.toDate === "function") {
          nextCheckupDate = checkupData.next_checkup_date.toDate();
        } else {
          // Default if invalid date format
          nextCheckupDate = new Date();
          nextCheckupDate.setDate(nextCheckupDate.getDate() + 30);
        }
      } else {
        nextCheckupDate = new Date();
        nextCheckupDate.setDate(nextCheckupDate.getDate() + 30);
      }

      // Adjust the date to ensure it's not a holiday or weekend
      const initialDate = nextCheckupDate;
      nextCheckupDate = adjustToBusinessDay(nextCheckupDate);

      // Log if the date was adjusted
      if (initialDate.getTime() !== nextCheckupDate.getTime()) {
        console.log(
          `Next checkup date adjusted from ${initialDate.toDateString()} to ${nextCheckupDate.toDateString()} to avoid weekend or holiday`
        );
      }

      // Create a reminder for the next checkup
      // FIXED: Set reminder due date to the SAME day as checkup, not 1 day before
      // This ensures the calendar display matches the actual checkup date
      let reminderDueDate = nextCheckupDate;

      // Ensure the reminder date is a business day (should already be, but double-check)
      if (isHolidayOrWeekend(reminderDueDate)) {
        console.warn(
          `Reminder date ${format(
            reminderDueDate,
            "yyyy-MM-dd"
          )} falls on weekend/holiday, adjusting to next business day`
        );
        reminderDueDate = getNextBusinessDay(reminderDueDate);
      }

      await addDoc(collection(db, "reminders"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "MonthlyCheckup",
        linked_table: "monthly_checkup",
        linked_id: null, // Will be filled when the checkup is created
        due_date: Timestamp.fromDate(reminderDueDate),
        status: "Pending",
        notes: "Monthly checkup needed for TB treatment monitoring.",
        created_at: serverTimestamp(),
        sent_at: null,
        acknowledged_at: null,
      });

      return {
        scheduled: true,
      };
    } catch (error) {
      console.error("Error scheduling next checkup:", error);
      throw error;
    }
  },

  /**
   * Handle side effects reported during the checkup
   */
  async handleSideEffects(
    patientRef: DocumentReference,
    tbCode: string,
    checkupData: {
      side_effects?: string;
      healthcare_worker_ref?: DocumentReference;
    }
  ): Promise<{
    recorded: boolean;
    severeSideEffects: boolean;
  }> {
    try {
      if (!checkupData.side_effects || checkupData.side_effects.trim() === "") {
        return {
          recorded: false,
          severeSideEffects: false,
        };
      }

      // Check for severe side effects by looking for key phrases
      const severeKeywords = [
        "severe",
        "intense",
        "extreme",
        "unbearable",
        "jaundice",
        "yellow",
        "vomiting",
        "bleeding",
        "rash",
        "cannot",
        "unable",
        "hospitalization",
      ];

      const hasSevereSymptoms = severeKeywords.some((keyword) =>
        checkupData.side_effects?.toLowerCase().includes(keyword)
      );

      // Create entry in adverse reactions collection
      await addDoc(collection(db, "adverse_reaction"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        medication_name: "TB Medication", // Generic since we don't know which medication
        reaction_description: checkupData.side_effects,
        severity: hasSevereSymptoms ? "Severe" : "Moderate",
        reported_by: checkupData.healthcare_worker_ref || null,
        reported_at: serverTimestamp(),
      });

      // If severe, also create a critical alert notification
      if (hasSevereSymptoms && checkupData.healthcare_worker_ref) {
        await notificationService.createCriticalAlert(
          patientRef,
          tbCode,
          checkupData.healthcare_worker_ref,
          "adverse_reaction",
          `URGENT: Patient ${tbCode} reported potentially severe side effects: "${checkupData.side_effects}"`
        );
      }

      return {
        recorded: true,
        severeSideEffects: hasSevereSymptoms,
      };
    } catch (error) {
      console.error("Error handling side effects:", error);
      throw error;
    }
  },

  /**
   * Create recovery journey entries based on checkup data
   */
  async createRecoveryJourneyEntries(
    patientRef: DocumentReference,
    tbCode: string,
    checkupData: {
      weight?: number;
      symptom_review?: string;
      side_effects?: string;
    }
  ): Promise<{
    entries: string[];
  }> {
    try {
      const recoveryEntries: string[] = [];

      // 1. Check for weight change (significant weight gain is positive)
      if (checkupData.weight) {
        console.log(
          `Processing weight milestone for patient ${tbCode} - current weight: ${checkupData.weight}kg`
        );

        // Get ALL previous weights to sort by date
        const weightsQuery = query(
          collection(db, "patient_weights"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode)
        );

        const weightsSnapshot = await getDocs(weightsQuery);
        console.log(
          `Found ${weightsSnapshot.size} weight records for patient ${tbCode}`
        );

        // If there are previous weights, compare with the most recent one
        if (!weightsSnapshot.empty && weightsSnapshot.size > 1) {
          // Sort by created_at in descending order to get all weights chronologically
          const sortedWeights = weightsSnapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() } as WeightRecord))
            .sort((a, b) => {
              const dateA = a.created_at?.toDate?.() || new Date(0);
              const dateB = b.created_at?.toDate?.() || new Date(0);
              return dateB.getTime() - dateA.getTime();
            });

          console.log(`Sorted ${sortedWeights.length} weight records by date`);
          sortedWeights.slice(0, 3).forEach((w, i) => {
            const date = w.created_at?.toDate?.() || new Date(0);
            console.log(
              `Weight #${i}: ${w.weight}kg on ${format(
                date,
                "yyyy-MM-dd HH:mm"
              )}`
            );
          });

          // The current weight should be the most recent one, and previous weight is the second most recent
          if (sortedWeights.length > 1) {
            const previousWeight = sortedWeights[1].weight;
            const weightGain = checkupData.weight - previousWeight;

            // Only record if it's been at least 2 weeks since the last weight record
            // to avoid duplicate entries in a short time period
            const currentDate = new Date();
            const previousDate =
              sortedWeights[1].created_at?.toDate() || new Date(0);
            const daysSinceLastWeight = Math.floor(
              (currentDate.getTime() - previousDate.getTime()) /
                (1000 * 60 * 60 * 24)
            );

            // Validate weight gain - max 10kg per month (roughly scaled to the time period)
            const maxReasonableGain = Math.min(
              10 * (daysSinceLastWeight / 30),
              15
            );

            console.log(
              `Weight comparison: current=${checkupData.weight}kg, previous=${previousWeight}kg, ` +
                `gain=${weightGain.toFixed(
                  1
                )}kg, days since last weight=${daysSinceLastWeight}, ` +
                `max reasonable gain=${maxReasonableGain.toFixed(1)}kg`
            );

            // If weight gain is significant (more than 0.5 kg) and reasonable
            if (
              weightGain >= 0.5 &&
              weightGain <= maxReasonableGain &&
              daysSinceLastWeight >= 14
            ) {
              // Calculate score based on weight gain (1-5 kg = 3-8 score)
              const gainScore = Math.min(
                Math.max(Math.round(weightGain) + 2, 3),
                8
              );

              console.log(
                `Creating weight gain milestone with score ${gainScore}`
              );
              const entryId = await patientRecoveryService.createMilestone(
                patientRef,
                tbCode,
                RECOVERY_MILESTONES.WEIGHT_GAIN.subject,
                `Patient gained ${weightGain.toFixed(
                  1
                )}kg since last check, from ${previousWeight}kg to ${
                  checkupData.weight
                }kg.`,
                gainScore
              );

              recoveryEntries.push(entryId);
              console.log(`Weight gain milestone created with ID ${entryId}`);
            } else {
              console.log(
                `Skipping weight gain milestone: insufficient gain (${weightGain.toFixed(
                  1
                )}kg), ` +
                  `outside reasonable range (max ${maxReasonableGain.toFixed(
                    1
                  )}kg), or too soon ` +
                  `(${daysSinceLastWeight} days since last weight)`
              );
            }
          }
        } else {
          console.log(
            `Insufficient weight records to calculate weight gain for patient ${tbCode}`
          );
        }
      }

      // 2. Check for symptom improvement based on symptom review
      if (checkupData.symptom_review) {
        const symptomText = checkupData.symptom_review.toLowerCase();

        // Look for positive symptom indicators
        const positiveSymptomKeywords = [
          "improved",
          "better",
          "reduced",
          "less",
          "improvement",
          "resolving",
          "gone",
          "cleared",
          "no longer",
          "stopped",
          "breathing better",
          "more energy",
        ];

        const hasPositiveSymptoms = positiveSymptomKeywords.some((keyword) =>
          symptomText.includes(keyword)
        );

        if (hasPositiveSymptoms) {
          // Create a symptom improvement entry with a score of 4-7 depending on how many positive keywords match
          const matchCount = positiveSymptomKeywords.filter((keyword) =>
            symptomText.includes(keyword)
          ).length;

          const symptomScore = Math.min(3 + matchCount, 7);

          const entryId = await patientRecoveryService.createMilestone(
            patientRef,
            tbCode,
            RECOVERY_MILESTONES.SYMPTOMS_IMPROVING.subject,
            `Patient reports symptom improvement: "${checkupData.symptom_review}"`,
            symptomScore
          );

          recoveryEntries.push(entryId);
        }
      }

      // 3. Check if no side effects or reduced side effects
      if (
        checkupData.side_effects === "" ||
        checkupData.side_effects?.toLowerCase().includes("none")
      ) {
        // Create a recovery entry for tolerating medication well
        const entryId = await patientRecoveryService.createMilestone(
          patientRef,
          tbCode,
          "Medication Tolerance",
          "Patient is tolerating medication well with minimal or no side effects.",
          6
        );

        recoveryEntries.push(entryId);
      }

      // 4. Check treatment adherence
      try {
        // Get current treatment progress to check adherence rate
        const progressQuery = query(
          collection(db, "treatment_progress"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode)
        );

        const progressSnapshot = await getDocs(progressQuery);

        if (!progressSnapshot.empty) {
          const progressData =
            progressSnapshot.docs[0].data() as TreatmentProgressData;

          // If adherence rate is excellent (>90%)
          if (progressData.adherence_rate >= 90) {
            const entryId = await patientRecoveryService.createMilestone(
              patientRef,
              tbCode,
              RECOVERY_MILESTONES.PERFECT_ADHERENCE.subject,
              `Patient has maintained excellent medication adherence (${progressData.adherence_rate.toFixed(
                1
              )}%).`,
              progressData.adherence_rate >= 95 ? 5 : 4
            );

            recoveryEntries.push(entryId);
          }
        }
      } catch (error) {
        console.warn(
          "Error checking treatment progress for recovery entry:",
          error
        );
      }

      return {
        entries: recoveryEntries,
      };
    } catch (error) {
      console.error("Error creating recovery journey entries:", error);
      throw error;
    }
  },
};
