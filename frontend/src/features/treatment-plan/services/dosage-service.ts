/**
 * Dosage Service
 * Handles initial dosage setup and dosage-related operations
 */

import { writeBatch, DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  calculateStandardDosing,
  getWeightBandForWeight,
  DOSING_GUIDELINES,
} from "../utils/dosing-calculations";

export const dosageService = {
  /**
   * Sets initial dosage for treatment plan
   * This is a placeholder for the original implementation
   */
  async setInitialDosageBatch(
    patientRef: DocumentReference,
    tbCode: string,
    startDate: Date,
    currentWeight: number,
    isAdult: boolean,
    batch: any
  ): Promise<void> {
    try {
      console.log("Setting initial dosage batch...");
      console.log("Patient:", patientRef.id);
      console.log("TB Code:", tbCode);
      console.log("Start Date:", startDate);
      console.log("Weight:", currentWeight);
      console.log("Is Adult:", isAdult);

      // TODO: Implement the actual dosage setting logic
      // This method should handle the initial dosage setting logic
      // from the original _setInitialDosageBatch method

      // For now, this is a placeholder that doesn't break existing functionality
      // The actual implementation should be moved here from the main service
    } catch (error) {
      console.error("Error setting initial dosage:", error);
      throw error;
    }
  },

  /**
   * Creates a new batch for dosage operations
   */
  createDosageBatch() {
    return writeBatch(db);
  },
};

// Exported functions for standardized dosing calculations
export const getStandardizedDosing = (
  weight: number,
  phase: "intensive" | "continuation"
) => {
  return calculateStandardDosing(weight, phase);
};

export const getPatientWeightBand = (weight: number) => {
  return getWeightBandForWeight(weight);
};

// Export dosing tables for reference
export { DOSING_GUIDELINES };
