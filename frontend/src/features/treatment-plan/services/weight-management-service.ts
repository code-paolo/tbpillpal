/**
 * Weight Management Service
 * Handles patient weight records and dosing calculations
 */

import {
  collection,
  addDoc,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  calculateStandardDosing,
  getWeightBandForWeight,
} from "../utils/dosing-calculations";
import { DosingInfo } from "../utils/treatment-phase-utils";

export interface WeightRecord {
  patient_ref: DocumentReference;
  tb_code: string;
  weight: number;
  created_at: any;
  updated_at: any;
}

export const weightManagementService = {
  /**
   * Creates a patient weight record
   */
  async createWeightRecord(
    patientRef: DocumentReference,
    tbCode: string,
    weight: number
  ): Promise<string> {
    try {
      const patientWeightsCollection = collection(
        db,
        COLLECTIONS.PATIENT_WEIGHTS
      );

      const weightRecord: WeightRecord = {
        patient_ref: patientRef,
        tb_code: tbCode,
        weight: weight,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      const docRef = await addDoc(patientWeightsCollection, weightRecord);
      console.log("Weight record created:", docRef.id);
      return docRef.id;
    } catch (error) {
      console.error("Error creating weight record:", error);
      throw new Error("Failed to create weight record: " + error.message);
    }
  },
  /**
   * Calculates dosing information based on weight
   */
  calculateDosingInfo(weight: number): DosingInfo {
    const intensiveDosing = calculateStandardDosing(weight, "intensive");
    if (!intensiveDosing) {
      throw new Error("Unable to calculate dosing for given weight: " + weight);
    }

    return {
      isAdult: intensiveDosing.isAdult,
      weightBand: getWeightBandForWeight(weight),
      tabletCount: intensiveDosing.tabletCount,
      formulation: intensiveDosing.formulation,
      medications: intensiveDosing.medications,
    };
  },
  /**
   * Validates weight value
   */
  validateWeight(weight: number): { isValid: boolean; error?: string } {
    if (typeof weight !== "number" || isNaN(weight) || weight <= 0) {
      return { isValid: false, error: "Weight must be a positive number" };
    }

    if (weight < 4) {
      return {
        isValid: false,
        error: "Weight must be at least 4kg for TB treatment",
      };
    }

    if (weight > 200) {
      return { isValid: false, error: "Weight seems unusually high" };
    }

    return { isValid: true };
  },

  /**
   * Gets weight band for display purposes
   */
  getWeightBandDisplay(weight: number): string {
    return getWeightBandForWeight(weight);
  },
};
