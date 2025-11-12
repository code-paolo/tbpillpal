import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  updateDoc,
  doc,
  addDoc,
  DocumentReference,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { notificationService } from "../notifications/notification-service";

// Define the MedicationIntake interface
interface MedicationIntake {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  treatment_phase_ref: DocumentReference;
  medication_name: string;
  dosage: string;
  intake_time: Date | Timestamp;
  adherence_status: string; // "Pending", "Missed", "Taken"
  video_url?: string;
  recorded_by?: DocumentReference;
  created_at: Date | Timestamp;
  updated_at: Date | Timestamp;
}

/**
 * Service for handling missed medication doses and related alerts
 */
export const missedDoseService = {
  /**
   * Find all missed doses for a specific timeframe
   * @param startTime - Start of the timeframe to check
   * @param endTime - End of the timeframe to check
   * @returns Promise with array of missed medication intakes
   */
  async findMissedDoses(
    startTime: Date,
    endTime: Date
  ): Promise<MedicationIntake[]> {
    try {
      // Query medication intakes that are:
      // 1. Within the specified time range
      // 2. Have "Pending" adherence status (not taken yet)
      const q = query(
        collection(db, "medication_intakes"),
        where("intake_time", ">=", startTime),
        where("intake_time", "<=", endTime),
        where("adherence_status", "==", "Pending")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as MedicationIntake[];
    } catch (error) {
      console.error("Error finding missed doses:", error);
      throw error;
    }
  },

  /**
   * Mark a medication intake as missed
   * @param intakeId - The medication intake document ID
   * @returns Promise void
   */
  async markAsMissed(intakeId: string) {
    try {
      const intakeRef = doc(db, "medication_intakes", intakeId);
      await updateDoc(intakeRef, {
        adherence_status: "Missed",
        updated_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error marking dose as missed:", error);
      throw error;
    }
  },

  /**
   * Create critical alerts for all healthcare workers and admins about missed doses
   * @param patientRef - Reference to the patient document
   * @param tbCode - Patient's TB code
   * @param intakeRef - Reference to the medication intake document
   * @param medicationName - Name of the medication that was missed
   * @returns Promise void
   */
  async createMissedDoseCriticalAlerts(
    patientRef: DocumentReference,
    tbCode: string,
    intakeRef: DocumentReference,
    medicationName: string
  ) {
    try {
      // Get all healthcare workers
      const healthcareWorkersQuery = collection(db, "healthcare_workers");
      const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

      // Notify each healthcare worker
      for (const hwDoc of healthcareWorkersSnapshot.docs) {
        const hwData = hwDoc.data();
        if (hwData.user_ref) {
          const message = `Patient with TB Code ${tbCode} missed a critical dose of ${medicationName}. Immediate follow-up required.`;
          await notificationService.createCriticalAlert(
            patientRef,
            tbCode,
            hwData.user_ref,
            "missed_dose",
            message,
            intakeRef
          );
        }
      }

      // Get all admins
      const adminsQuery = collection(db, "admin");
      const adminsSnapshot = await getDocs(adminsQuery);

      // Notify each admin
      for (const adminDoc of adminsSnapshot.docs) {
        const adminData = adminDoc.data();
        if (adminData.user_ref) {
          const message = `Patient with TB Code ${tbCode} missed a critical dose of ${medicationName}. Immediate follow-up required.`;
          await notificationService.createCriticalAlert(
            patientRef,
            tbCode,
            adminData.user_ref,
            "missed_dose",
            message,
            intakeRef
          );
        }
      }

      // Log in patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Critical missed dose logged: ${medicationName}`,
        created_at: serverTimestamp(),
      });

      // Update treatment progress (lower adherence rate)
      // This could trigger further notifications if adherence drops below threshold
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("tb_code", "==", tbCode)
      );

      const progressSnapshot = await getDocs(progressQuery);
      if (!progressSnapshot.empty) {
        const progressDoc = progressSnapshot.docs[0];
        const currentData = progressDoc.data();

        // Recalculate adherence rate
        const totalDoses = currentData.total_doses || 0;
        const takenDoses = currentData.taken_doses || 0;

        // Only update if we have the data
        if (totalDoses > 0) {
          const newAdherenceRate = (takenDoses / totalDoses) * 100;

          await updateDoc(progressDoc.ref, {
            adherence_rate: newAdherenceRate,
            last_updated: serverTimestamp(),
          });

          // Create a critical alert if adherence falls below 80%
          if (newAdherenceRate < 80) {
            // Get healthcare workers and admins again (could be optimized)
            for (const hwDoc of healthcareWorkersSnapshot.docs) {
              const hwData = hwDoc.data();
              if (hwData.user_ref) {
                const message = `Patient with TB Code ${tbCode} has poor medication adherence (${newAdherenceRate.toFixed(
                  1
                )}%). Treatment may be at risk.`;
                await notificationService.createCriticalAlert(
                  patientRef,
                  tbCode,
                  hwData.user_ref,
                  "poor_adherence",
                  message
                );
              }
            }
          }
        }
      }
    } catch (error) {
      console.error("Error creating missed dose critical alerts:", error);
      throw error;
    }
  },

  /**
   * Process missed doses for a specific timeframe and create critical alerts
   * This would typically be run by a scheduled function
   * @param timeframeHours - Number of hours in the past to check for missed doses
   * @returns Promise with the number of processed missed doses
   */
  async processMissedDoses(timeframeHours: number = 2) {
    try {
      // Calculate the timeframe
      const endTime = new Date();
      const startTime = new Date(endTime);
      startTime.setHours(startTime.getHours() - timeframeHours);

      // Find missed doses
      const missedDoses = await this.findMissedDoses(startTime, endTime);
      let processedCount = 0;

      // Process each missed dose
      for (const dose of missedDoses) {
        // Mark as missed
        await this.markAsMissed(dose.id);

        // Create critical alerts
        await this.createMissedDoseCriticalAlerts(
          dose.patient_ref,
          dose.tb_code,
          doc(db, "medication_intakes", dose.id),
          dose.medication_name
        );

        processedCount++;
      }

      return {
        processed: processedCount,
        timeframe: `${timeframeHours} hours`,
      };
    } catch (error) {
      console.error("Error processing missed doses:", error);
      throw error;
    }
  },
};
