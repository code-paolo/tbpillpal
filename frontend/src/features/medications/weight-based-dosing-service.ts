import {
  DocumentReference,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  addDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { notificationService } from "../notifications/notification-service";
import { NOTIFICATION_TYPES } from "../notifications/notification-constants";
import { treatmentProgressService } from "../treatment-plan/treatment-progress-service";

// Weight bands for adults (DS-TB) with exact ranges per protocol
export const ADULT_WEIGHT_BANDS = {
  BAND_1: { min: 25, max: 37, tablets: 2 },
  BAND_2: { min: 38, max: 54, tablets: 3 },
  BAND_3: { min: 55, max: 70, tablets: 4 },
  BAND_4: { min: 71, max: 999, tablets: 5 }, // Over 70 kg
};

// Weight bands for pediatric patients with exact ranges per protocol
export const PEDIATRIC_WEIGHT_BANDS = {
  BAND_1: { min: 4, max: 7, tablets: 1 },
  BAND_2: { min: 8, max: 11, tablets: 2 },
  BAND_3: { min: 12, max: 15, tablets: 3 },
  BAND_4: { min: 16, max: 24, tablets: 4 },
  // Children 25kg and above follow adult dosing
};

/**
 * Service for managing weight-based dosing of TB medications
 */
export const weightBasedDosingService = {
  /**
   * Calculate the correct number of tablets based on weight and age
   * @param weight Patient weight in kg
   * @param isAdult Whether the patient is an adult (≥18 years or ≥25kg)
   * @returns Number of tablets per dose
   */
  calculateDosage(weight: number, isAdult: boolean): number {
    if (weight < 4) {
      throw new Error("Weight must be at least 4kg for TB treatment");
    }

    if (isAdult || weight >= 25) {
      // Adult dosing (includes children ≥25kg)
      if (weight >= 25 && weight <= 37) {
        return ADULT_WEIGHT_BANDS.BAND_1.tablets; // 2 tablets
      } else if (weight >= 38 && weight <= 54) {
        return ADULT_WEIGHT_BANDS.BAND_2.tablets; // 3 tablets
      } else if (weight >= 55 && weight <= 70) {
        return ADULT_WEIGHT_BANDS.BAND_3.tablets; // 4 tablets
      } else if (weight >= 71) {
        return ADULT_WEIGHT_BANDS.BAND_4.tablets; // 5 tablets
      }
    } else {
      // Pediatric dosing (<25kg)
      if (weight >= 4 && weight <= 7) {
        return PEDIATRIC_WEIGHT_BANDS.BAND_1.tablets; // 1 tablet
      } else if (weight >= 8 && weight <= 11) {
        return PEDIATRIC_WEIGHT_BANDS.BAND_2.tablets; // 2 tablets
      } else if (weight >= 12 && weight <= 15) {
        return PEDIATRIC_WEIGHT_BANDS.BAND_3.tablets; // 3 tablets
      } else if (weight >= 16 && weight <= 24) {
        return PEDIATRIC_WEIGHT_BANDS.BAND_4.tablets; // 4 tablets
      }
    }

    // This should never happen with the above ranges, but included for safety
    throw new Error(`Unable to determine dosage for weight: ${weight}kg`);
  },

  /**
   * Get the weight band description based on weight
   * @param weight Patient weight in kg
   * @param isAdult Whether the patient is an adult
   * @returns Weight band description (e.g., "25-37kg")
   */
  getWeightBand(weight: number, isAdult: boolean): string {
    if (weight < 4) {
      throw new Error("Weight must be at least 4kg for TB treatment");
    }

    if (isAdult || weight >= 25) {
      // Adult weight bands
      if (weight >= 25 && weight <= 37) return "25-37kg";
      if (weight >= 38 && weight <= 54) return "38-54kg";
      if (weight >= 55 && weight <= 70) return "55-70kg";
      if (weight >= 71) return "71+kg";
    } else {
      // Pediatric weight bands
      if (weight >= 4 && weight <= 7) return "4-7kg";
      if (weight >= 8 && weight <= 11) return "8-11kg";
      if (weight >= 12 && weight <= 15) return "12-15kg";
      if (weight >= 16 && weight <= 24) return "16-24kg";
    }

    throw new Error(`Unable to determine weight band for weight: ${weight}kg`);
  },

  /**
   * Check if a weight change requires dosage adjustment
   * @param previousWeight The previous weight in kg
   * @param newWeight The new weight in kg
   * @param isAdult Whether the patient is an adult
   * @returns Boolean indicating if dosage adjustment is needed
   */
  requiresDosageAdjustment(
    previousWeight: number,
    newWeight: number,
    isAdult: boolean
  ): boolean {
    // Get weight bands
    const previousWeightBand = this.getWeightBand(previousWeight, isAdult);
    const newWeightBand = this.getWeightBand(newWeight, isAdult);

    // If weight band changed, dosage needs adjustment
    return previousWeightBand !== newWeightBand;
  },

  /**
   * Record a new weight measurement and update dosage if needed
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param newWeight The new weight in kg
   * @param previousWeight The previous weight in kg
   * @param isAdult Whether the patient is an adult
   * @param recordedBy Reference to the healthcare worker who recorded the weight
   * @returns Object with dosage change information
   */
  async recordWeightMeasurement(
    patientRef: DocumentReference,
    tbCode: string,
    newWeight: number,
    previousWeight: number,
    isAdult: boolean,
    recordedBy: DocumentReference
  ): Promise<{
    weightChanged: boolean;
    dosageChanged: boolean;
    previousDosage?: number;
    newDosage?: number;
    previousWeightBand?: string;
    newWeightBand?: string;
  }> {
    try {
      // Record the new weight measurement
      await addDoc(collection(db, "patient_weights"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        weight: newWeight,
        recorded_by: recordedBy,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      // Update the treatment progress with the new weight gain
      await treatmentProgressService.updateWeightGain(patientRef, tbCode);

      // Check if dosage adjustment is needed
      const requiresAdjustment = this.requiresDosageAdjustment(
        previousWeight,
        newWeight,
        isAdult
      );

      // If no adjustment needed, return early
      if (!requiresAdjustment) {
        return { weightChanged: true, dosageChanged: false };
      }

      // Get the weight bands and dosages
      const previousWeightBand = this.getWeightBand(previousWeight, isAdult);
      const newWeightBand = this.getWeightBand(newWeight, isAdult);
      const previousDosage = this.calculateDosage(previousWeight, isAdult);
      const newDosage = this.calculateDosage(newWeight, isAdult);

      // Update medication dosage based on the new weight
      await this.updateMedicationDosage(
        patientRef,
        tbCode,
        newWeight,
        previousWeight,
        isAdult
      );

      return {
        weightChanged: true,
        dosageChanged: true,
        previousDosage,
        newDosage,
        previousWeightBand,
        newWeightBand,
      };
    } catch (error) {
      console.error("Error recording weight measurement:", error);
      throw new Error("Failed to record weight measurement");
    }
  },

  /**
   * Update medication dosage based on a new weight measurement
   * @param patientRef Reference to the patient document
   * @param tbCode The patient's TB code
   * @param newWeight The new weight in kg
   * @param previousWeight The previous weight in kg
   * @param isAdult Whether the patient is an adult
   */
  async updateMedicationDosage(
    patientRef: DocumentReference,
    tbCode: string,
    newWeight: number,
    previousWeight: number,
    isAdult: boolean
  ): Promise<void> {
    try {
      // Get the weight bands
      const newWeightBand = this.getWeightBand(newWeight, isAdult);
      const previousWeightBand = this.getWeightBand(previousWeight, isAdult);

      // If weight band hasn't changed, no need to update
      if (newWeightBand === previousWeightBand) {
        console.log(
          `Weight band unchanged (${newWeightBand}). No dosage update needed.`
        );
        return;
      }

      // Get the tablet count for the new weight
      const newTabletCount = this.calculateDosage(newWeight, isAdult);

      // Get current active treatment plan
      const treatmentPlansQuery = query(
        collection(db, "treatment_plans"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("status", "==", "Ongoing")
      );

      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);
      if (treatmentPlansSnapshot.empty) {
        console.log("No active treatment plan found. Skipping dosage update.");
        return;
      }

      // Update the treatment plan with new weight band
      const treatmentPlanDoc = treatmentPlansSnapshot.docs[0];
      await updateDoc(doc(db, "treatment_plans", treatmentPlanDoc.id), {
        weight_band: newWeightBand,
        tablet_count: newTabletCount,
        current_weight: newWeight,
        updated_at: serverTimestamp(),
      });

      // Get current active treatment phase
      const treatmentPhaseQuery = query(
        collection(db, "treatment_phases"),
        where(
          "treatment_plan_ref",
          "==",
          doc(db, "treatment_plans", treatmentPlanDoc.id)
        ),
        where("treatment_status", "==", "Ongoing")
      );

      const phasesSnapshot = await getDocs(treatmentPhaseQuery);
      if (phasesSnapshot.empty) {
        console.log("No active treatment phase found.");
        return;
      }

      const phaseDoc = phasesSnapshot.docs[0];
      const phaseData = phaseDoc.data();
      const phaseName = phaseData.phase_name;

      // Update the treatment phase with new weight band
      await updateDoc(doc(db, "treatment_phases", phaseDoc.id), {
        weight_band: newWeightBand,
        tablet_count: newTabletCount,
        updated_at: serverTimestamp(),
      });

      // Get all future medication intakes and update their dosage
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const intakesQuery = query(
        collection(db, "medication_intakes"),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where(
          "treatment_phase_ref",
          "==",
          doc(db, "treatment_phases", phaseDoc.id)
        ),
        where("adherence_status", "==", "Pending")
      );

      const intakesSnapshot = await getDocs(intakesQuery);

      // Update each future intake with new dosage info
      const updatePromises = intakesSnapshot.docs.map((intakeDoc) => {
        const intakeData = intakeDoc.data();
        // Only update if the intake is in the future
        if (intakeData.intake_time?.toDate() > today) {
          return updateDoc(doc(db, "medication_intakes", intakeDoc.id), {
            dosage: `${newTabletCount} tablet${newTabletCount > 1 ? "s" : ""}`,
            updated_at: serverTimestamp(),
          });
        }
        return Promise.resolve();
      });

      await Promise.all(updatePromises);

      // Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Weight change from ${previousWeight}kg to ${newWeight}kg. Dosage adjusted from ${this.calculateDosage(
          previousWeight,
          isAdult
        )} to ${newTabletCount} tablets daily.`,
        created_at: serverTimestamp(),
      });

      // Create a notification about the dosage change
      await this.notifyDosageChange(
        patientRef,
        tbCode,
        previousWeight,
        newWeight,
        previousWeightBand,
        newWeightBand,
        newTabletCount,
        phaseName
      );

      console.log(
        `Updated medication dosage for ${tbCode}: ${previousWeightBand} -> ${newWeightBand}`
      );
    } catch (error) {
      console.error("Error updating medication dosage:", error);
      throw new Error("Failed to update medication dosage");
    }
  },

  /**
   * Notify healthcare workers about a dosage change
   */
  async notifyDosageChange(
    patientRef: DocumentReference,
    tbCode: string,
    previousWeight: number,
    newWeight: number,
    previousWeightBand: string,
    newWeightBand: string,
    newTabletCount: number,
    phaseName: string
  ): Promise<void> {
    try {
      // Get patient details
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        console.log("Patient not found for notification");
        return;
      }

      const patientData = patientDoc.data();
      let patientName = `Patient ${tbCode}`;

      // Get user name if available
      if (patientData.user_ref) {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data();
          patientName = `${userData.first_name || ""} ${
            userData.last_name || ""
          }`.trim();
          if (!patientName) patientName = `Patient ${tbCode}`;
        }
      }

      // Create notification message
      const message = `Weight band change for ${patientName}: ${previousWeight}kg (${previousWeightBand}) -> ${newWeight}kg (${newWeightBand}). New dosage: ${newTabletCount} tablet${
        newTabletCount > 1 ? "s" : ""
      } per dose in ${phaseName} phase.`;

      // Notify healthcare workers
      const healthcareWorkersQuery = collection(db, "healthcare_workers");
      const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

      const notificationPromises = healthcareWorkersSnapshot.docs.map(
        (hwDoc) => {
          const healthcareWorkerRef = doc(db, "healthcare_workers", hwDoc.id);

          return notificationService.createNotification({
            patient_ref: patientRef,
            tb_code: tbCode,
            triggered_by: "system",
            notification_type: NOTIFICATION_TYPES.WEIGHT_BAND_CHANGE,
            notified_user_ref: healthcareWorkerRef,
            message,
            status: "Unread",
          });
        }
      );

      await Promise.all(notificationPromises);
      console.log(
        `Sent ${notificationPromises.length} notifications about dosage change`
      );
    } catch (error) {
      console.error("Error notifying about dosage change:", error);
    }
  },
};
