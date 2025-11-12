import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  DocumentReference,
  Timestamp,
  updateDoc,
  doc,
  orderBy,
  limit,
  serverTimestamp,
  addDoc,
  getDoc,
} from "firebase/firestore";
import { rankTriggers } from "../rank/rank-triggers";

export interface TreatmentProgress {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  current_phase: string;
  total_expected_duration: number;
  days_completed: number;
  adherence_rate: number;
  weight_gain: number;
  lab_conversion: boolean;
  recovery_percentage: number;
  adherence_streak: number;
  last_updated: Timestamp;
  [key: string]: any;
}

const treatmentProgressCollection = collection(db, "treatment_progress");
const patientWeightsCollection = collection(db, "patient_weights");

// Export service with methods
export const treatmentProgressService = {
  /**
   * Get treatment progress for a specific TB code
   * @param tbCode The TB code to filter by
   * @returns Array of treatment progress entries
   */
  async getTreatmentProgressByTbCode(
    tbCode: string
  ): Promise<TreatmentProgress[]> {
    try {
      const q = query(
        treatmentProgressCollection,
        where("tb_code", "==", tbCode),
        orderBy("last_updated", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as TreatmentProgress[];
    } catch (error) {
      console.error("Error fetching treatment progress by TB code:", error);
      throw error;
    }
  },

  /**
   * Get treatment progress for a specific patient
   * @param patientRef Reference to the patient document
   * @returns The treatment progress entry or null if not found
   */
  async getTreatmentProgressByPatient(
    patientRef: DocumentReference
  ): Promise<TreatmentProgress | null> {
    try {
      const q = query(
        treatmentProgressCollection,
        where("patient_ref", "==", patientRef),
        orderBy("last_updated", "desc"),
        limit(1)
      );

      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return null;
      }

      const doc = querySnapshot.docs[0];
      return {
        id: doc.id,
        ...doc.data(),
      } as TreatmentProgress;
    } catch (error) {
      console.error("Error fetching treatment progress by patient:", error);
      throw error;
    }
  },

  /**
   * Calculate and update weight gain in treatment progress
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @returns Object with updated weight gain information
   */
  async updateWeightGain(patientRef: DocumentReference, tbCode: string) {
    try {
      // Get patient weights ordered by timestamp
      const weightsQuery = query(
        patientWeightsCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "asc")
      );

      const weightsSnapshot = await getDocs(weightsQuery);

      // If there are less than 2 weight records, we can't calculate weight gain
      if (weightsSnapshot.size < 2) {
        console.log("Not enough weight records to calculate weight gain");
        return {
          success: false,
          message: "Not enough weight records",
          weightGain: 0,
        };
      }

      // Get initial and latest weight
      const initialWeight = weightsSnapshot.docs[0].data().weight;
      const latestWeight =
        weightsSnapshot.docs[weightsSnapshot.size - 1].data().weight;

      // Calculate weight gain
      const weightGain = latestWeight - initialWeight;

      // Get the treatment progress document
      const progressQuery = query(
        treatmentProgressCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        limit(1)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        console.error("No treatment progress document found");
        return {
          success: false,
          message: "No treatment progress document found",
          weightGain,
        };
      }

      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data();

      // Update the weight gain and recalculate recovery percentage
      // Weight gain contributes up to 15% of recovery
      const adherenceContribution =
        ((progressData.adherence_rate || 0) / 100) * 70;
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

      // Update treatment progress document
      await updateDoc(doc(treatmentProgressCollection, progressDoc.id), {
        weight_gain: weightGain,
        recovery_percentage: newRecoveryPercentage,
        last_updated: serverTimestamp(),
      });

      // Trigger rank update for weight gain if positive
      if (
        weightGain > 0 &&
        rankTriggers &&
        typeof rankTriggers.onWeightGain === "function"
      ) {
        await rankTriggers.onWeightGain(patientRef.id, weightGain);
      }

      return {
        success: true,
        message: "Weight gain updated",
        weightGain,
        newRecoveryPercentage,
      };
    } catch (error) {
      console.error("Error updating weight gain:", error);
      throw error;
    }
  },

  /**
   * Update the adherence rate in the treatment progress
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param adherenceRate New adherence rate percentage
   * @param streak Current streak of consecutive days with adherence
   * @returns Object with updated adherence information
   */
  async updateAdherenceRate(
    patientRef: DocumentReference,
    tbCode: string,
    adherenceRate: number,
    streak: number = 0
  ) {
    try {
      // Get the treatment progress document
      const progressQuery = query(
        treatmentProgressCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        limit(1)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        console.error("No treatment progress document found");
        return {
          success: false,
          message: "No treatment progress document found",
        };
      }

      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data();

      // Update the adherence rate and recalculate recovery percentage
      // Adherence contributes up to 70% of recovery
      const adherenceContribution = (adherenceRate / 100) * 70;
      const labContribution = progressData.lab_conversion ? 15 : 0;

      // Weight gain contribution (up to 15%)
      const weightGain = progressData.weight_gain || 0;
      const normalizedWeightGain = Math.min(weightGain, 5);
      const weightContribution =
        normalizedWeightGain > 0 ? (normalizedWeightGain / 5) * 15 : 0;

      const newRecoveryPercentage = Math.min(
        adherenceContribution + labContribution + weightContribution,
        100
      );

      // Update treatment progress document
      await updateDoc(doc(treatmentProgressCollection, progressDoc.id), {
        adherence_rate: adherenceRate,
        adherence_streak: streak,
        recovery_percentage: newRecoveryPercentage,
        last_updated: serverTimestamp(),
      });

      return {
        success: true,
        message: "Adherence rate updated",
        newRecoveryPercentage,
      };
    } catch (error) {
      console.error("Error updating adherence rate:", error);
      throw error;
    }
  },

  /**
   * Update the lab conversion status in the treatment progress
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param labConverted Whether lab results show conversion
   * @returns Object with updated lab conversion information
   */
  async updateLabConversion(
    patientRef: DocumentReference,
    tbCode: string,
    labConverted: boolean
  ) {
    try {
      // Get the treatment progress document
      const progressQuery = query(
        treatmentProgressCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        limit(1)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        console.error("No treatment progress document found");
        return {
          success: false,
          message: "No treatment progress document found",
        };
      }

      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data();

      // Update the lab conversion and recalculate recovery percentage
      // Lab conversion contributes 15% of recovery
      const adherenceContribution =
        ((progressData.adherence_rate || 0) / 100) * 70;
      const labContribution = labConverted ? 15 : 0;

      // Weight gain contribution (up to 15%)
      const weightGain = progressData.weight_gain || 0;
      const normalizedWeightGain = Math.min(weightGain, 5);
      const weightContribution =
        normalizedWeightGain > 0 ? (normalizedWeightGain / 5) * 15 : 0;

      const newRecoveryPercentage = Math.min(
        adherenceContribution + labContribution + weightContribution,
        100
      );

      // Update treatment progress document
      await updateDoc(doc(treatmentProgressCollection, progressDoc.id), {
        lab_conversion: labConverted,
        recovery_percentage: newRecoveryPercentage,
        last_updated: serverTimestamp(),
      });

      // Trigger rank update for lab conversion if converted
      if (
        labConverted &&
        rankTriggers &&
        typeof rankTriggers.onLabConversion === "function"
      ) {
        await rankTriggers.onLabConversion(patientRef.id);
      }

      return {
        success: true,
        message: "Lab conversion updated",
        newRecoveryPercentage,
      };
    } catch (error) {
      console.error("Error updating lab conversion:", error);
      throw error;
    }
  },

  /**
   * Create a new treatment progress entry for a patient
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param initialPhase Initial treatment phase
   * @param durationDays Expected treatment duration in days
   * @returns The newly created treatment progress entry
   */
  async createTreatmentProgress(
    patientRef: DocumentReference,
    tbCode: string,
    initialPhase: string = "Intensive",
    durationDays: number = 180
  ): Promise<TreatmentProgress> {
    try {
      // Check if a progress entry already exists
      const existingQuery = query(
        treatmentProgressCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode)
      );

      const existingSnapshot = await getDocs(existingQuery);

      if (!existingSnapshot.empty) {
        const existingDoc = existingSnapshot.docs[0];
        return {
          id: existingDoc.id,
          ...existingDoc.data(),
        } as TreatmentProgress;
      }

      // Create new progress entry
      const progressData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        current_phase: initialPhase,
        total_expected_duration: durationDays,
        days_completed: 0,
        adherence_rate: 0,
        weight_gain: 0,
        lab_conversion: false,
        recovery_percentage: 0,
        adherence_streak: 0,
        last_updated: serverTimestamp(),
      };

      const progressRef = await addDoc(
        treatmentProgressCollection,
        progressData
      );
      const progressDoc = await getDoc(progressRef);

      return {
        id: progressRef.id,
        ...progressDoc.data(),
      } as TreatmentProgress;
    } catch (error) {
      console.error("Error creating treatment progress:", error);
      throw error;
    }
  },

  /**
   * Calculate and update adherence rate based on medication reminders and medication intakes
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @returns Updated adherence rate information
   */
  async calculateAdherenceRateFromReminders(
    patientRef: DocumentReference,
    tbCode: string
  ) {
    try {
      // Query reminders for this patient and TB code that are of type Medication
      // and are due on or before the current date.
      const remindersQuery = query(
        collection(db, "reminders"), // Should use COLLECTIONS.REMINDERS ideally
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("due_date", "<=", Timestamp.now()) // Only consider past or due reminders
      );

      const remindersSnapshot = await getDocs(remindersQuery);

      if (remindersSnapshot.empty) {
        console.log(
          `No past/due medication reminders found for ${tbCode} to calculate adherence.`
        );
        // If no reminders are due yet, adherence could be considered 100% or 0%,
        // or simply not updatable. Returning 0 for rate, 0 for streak.
        await this.updateAdherenceRate(patientRef, tbCode, 0, 0); // Default to 0% if no relevant reminders
        return { adherenceRate: 0, streak: 0 }; // Or handle as per clinical/programmatic rule
      }

      let completedCount = 0;
      let missedCount = 0;
      // Denominator will be completed + missed. Future pending reminders are excluded by the query.

      // Filter for medication-related reminders in JavaScript instead of Firestore
      // This allows us to catch all variations of medication reminder types
      const medicationReminders = remindersSnapshot.docs.filter((doc) => {
        const reminder = doc.data();
        const reminderType = reminder.reminder_type?.toLowerCase() || "";
        return reminderType.includes("medication") || reminderType === "pill";
      });

      if (medicationReminders.length === 0) {
        console.log(
          `No medication-related reminders found for ${tbCode} to calculate adherence.`
        );
        await this.updateAdherenceRate(patientRef, tbCode, 0, 0);
        return { adherenceRate: 0, streak: 0 };
      }

      medicationReminders.forEach((doc) => {
        const reminder = doc.data();
        // Assuming reminder statuses are 'Completed', 'Missed', 'Pending', 'For Review', 'Invalid'
        // 'Taken' in medication_intake maps to 'Completed' in reminders.
        if (reminder.status === "Completed") {
          completedCount++;
        } else if (reminder.status === "Missed") {
          missedCount++;
        }
        // Other statuses like 'Pending' (if past due), 'For Review', 'Invalid' might also count towards the denominator
        // depending on rules. For a simple adherence (Taken / (Taken + Missed)), this is okay.
        // If 'Pending' past due reminders should count as missed, the logic would need adjustment or prior update of their status.
      });

      const totalRelevantReminders = completedCount + missedCount;
      const adherenceRate =
        totalRelevantReminders > 0
          ? Math.round((completedCount / totalRelevantReminders) * 100)
          : 0; // Avoid division by zero; if no completed/missed, rate is 0 or 100 depending on policy.
      // Current: if no relevant actions, rate is 0. This might be 100 if no opportunity to miss yet.

      // Streak calculation would typically require ordered reminders by due_date
      // and iterating backwards from the most recent. This is a simplified placeholder.
      // For true streak, you'd query ordered by due_date desc.
      let currentStreak = 0;
      if (adherenceRate === 100 && totalRelevantReminders > 0) {
        // Basic streak indication
        currentStreak = totalRelevantReminders; // This isn't a true streak but count of all completed if 100%
      } else {
        // More complex streak logic needed here based on chronological sequence of 'Completed'
        // This part is a placeholder and needs actual implementation based on ordered data.
        const sortedReminders = medicationReminders
          .map((doc) => ({ id: doc.id, ...doc.data() } as any))
          .sort((a, b) => b.due_date.toMillis() - a.due_date.toMillis()); // Sort descending by due_date

        for (const reminder of sortedReminders) {
          if (reminder.status === "Completed") {
            currentStreak++;
          } else if (reminder.status === "Missed") {
            // Break streak on a Missed one
            break;
          }
          // Not breaking on Pending/For Review/Invalid for streak unless defined by rules
        }
      }

      console.log(
        `Calculated adherence for ${tbCode}: ${adherenceRate}%, Streak: ${currentStreak} (Note: streak logic is basic)`
      );

      await this.updateAdherenceRate(
        patientRef,
        tbCode,
        adherenceRate,
        currentStreak
      );

      return { adherenceRate, streak: currentStreak };
    } catch (error) {
      console.error("Error calculating adherence from reminders:", error);
      throw error;
    }
  },

  /**
   * Updates the overall recovery percentage by combining adherence rate, lab conversion, and weight gain
   * @param patientRef Patient document reference
   * @param tbCode TB code
   * @returns Updated treatment progress
   */
  async updateOverallRecoveryPercentage(
    patientRef: DocumentReference,
    tbCode: string
  ) {
    try {
      // Get the current treatment progress document
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode)
      );

      const progressSnapshot = await getDocs(progressQuery);

      if (progressSnapshot.empty) {
        console.error("No treatment progress document found for this patient");
        return {
          success: false,
          message: "No treatment progress document found",
        };
      }

      const progressDoc = progressSnapshot.docs[0];
      const progressData = progressDoc.data();

      // 1. Get adherence rate (70% weight)
      const adherenceRate = progressData.adherence_rate || 0;
      const adherenceWeight = 0.7;

      // 2. Check lab conversion status (15% weight)
      const hasLabConversion = progressData.lab_conversion || false;
      const labConversionScore = hasLabConversion ? 100 : 0;
      const labConversionWeight = 0.15;

      // 3. Calculate weight gain percentage (15% weight)
      let weightGainPercentage = 0;
      const weightGainWeight = 0.15;

      // Get initial weight from patient_weights
      const weightQuery = query(
        collection(db, "patient_weights"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "asc"),
        limit(1)
      );

      const weightSnapshot = await getDocs(weightQuery);

      if (!weightSnapshot.empty) {
        const initialWeightDoc = weightSnapshot.docs[0];
        const initialWeight = initialWeightDoc.data().weight || 0;

        // Get the latest weight
        const latestWeightQuery = query(
          collection(db, "patient_weights"),
          where("patient_ref", "==", patientRef),
          where("tb_code", "==", tbCode),
          orderBy("created_at", "desc"),
          limit(1)
        );

        const latestWeightSnapshot = await getDocs(latestWeightQuery);

        if (!latestWeightSnapshot.empty) {
          const latestWeightDoc = latestWeightSnapshot.docs[0];
          const latestWeight = latestWeightDoc.data().weight || 0;

          if (initialWeight > 0 && latestWeight > initialWeight) {
            // Aim for a 5% weight gain as a good indicator of recovery
            const weightGain = (latestWeight - initialWeight) / initialWeight;
            weightGainPercentage = Math.min(
              100,
              Math.round(weightGain * 100 * 20)
            ); // 5% gain = 100% score
          }
        }
      }

      // Calculate the overall recovery percentage
      const overallRecovery = Math.round(
        adherenceRate * adherenceWeight +
          labConversionScore * labConversionWeight +
          weightGainPercentage * weightGainWeight
      );

      // Update the treatment progress document
      await updateDoc(doc(db, "treatment_progress", progressDoc.id), {
        recovery_percentage: overallRecovery,
        last_updated: Timestamp.now(),
      });

      return {
        success: true,
        message: "Recovery percentage updated successfully",
        recovery_percentage: overallRecovery,
        adherence_component: Math.round(adherenceRate * adherenceWeight),
        lab_conversion_component: Math.round(
          labConversionScore * labConversionWeight
        ),
        weight_gain_component: Math.round(
          weightGainPercentage * weightGainWeight
        ),
      };
    } catch (error) {
      console.error("Error updating overall recovery percentage:", error);
      throw error;
    }
  },
};
