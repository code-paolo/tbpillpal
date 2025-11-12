/**
 * Treatment Plan Validation Service
 * Handles all validation logic for treatment plan creation
 */

import { getDoc, Timestamp, DocumentReference } from "firebase/firestore";
import { TreatmentPlan, Regimen } from "../types";

/**
 * Validates a date to ensure it's a valid Date object
 */
function isValidDate(date: any): boolean {
  if (!date) return false;
  if (date instanceof Date) return !isNaN(date.getTime());
  if (date instanceof Timestamp) return true;
  try {
    const dateObj = new Date(date);
    return !isNaN(dateObj.getTime());
  } catch (e) {
    console.error("Invalid date value:", date, e);
    return false;
  }
}

export interface ValidationResult {
  isValid: boolean;
  patientData?: any;
  regimenData?: Regimen;
  errors: string[];
}

export const validationService = {
  /**
   * Validates all treatment plan creation inputs
   */
  async validateTreatmentPlanInputs(
    formData: Omit<
      TreatmentPlan,
      | "id"
      | "created_at"
      | "updated_at"
      | "end_date"
      | "weight_band"
      | "tablet_count"
      | "is_adult_dosing"
    > & { start_date: Timestamp; current_weight: number }
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    let patientData: any = null;
    let regimenData: Regimen | null = null;

    try {
      // Validate start date
      if (!formData.start_date || !(formData.start_date instanceof Timestamp)) {
        errors.push("Invalid start_date: Must be a valid Firestore Timestamp");
      } else {
        const startDate = formData.start_date.toDate();
        if (!isValidDate(startDate)) {
          errors.push(
            "Invalid start_date: Cannot be converted to a valid JavaScript Date"
          );
        }
      }

      // Validate weight
      if (!formData.current_weight || formData.current_weight <= 0) {
        errors.push("Current weight must be a positive number");
      }

      // Validate patient
      try {
        const patientDoc = await getDoc(formData.patient_ref);
        if (!patientDoc.exists()) {
          errors.push("Patient not found");
        } else {
          patientData = patientDoc.data();
          if (patientData?.status === "Deceased") {
            errors.push("Cannot create treatment plan for deceased patient");
          }
        }
      } catch (error) {
        errors.push("Error validating patient: " + error.message);
      }

      // Validate regimen
      try {
        const regimenDoc = await getDoc(formData.regimen_ref);
        if (!regimenDoc.exists()) {
          errors.push("Regimen not found");
        } else {
          regimenData = regimenDoc.data() as Regimen;
          if (!regimenData?.recommended_duration_days) {
            errors.push("Invalid regimen: Missing recommended duration");
          } else if (regimenData.recommended_duration_days <= 0) {
            errors.push("Invalid regimen: Duration must be positive");
          }
        }
      } catch (error) {
        errors.push("Error validating regimen: " + error.message);
      }

      // Validate healthcare worker (optional but if provided should exist)
      if (formData.healthcare_worker_ref) {
        try {
          const hwDoc = await getDoc(formData.healthcare_worker_ref);
          if (!hwDoc.exists()) {
            errors.push("Healthcare worker not found");
          }
        } catch (error) {
          errors.push("Error validating healthcare worker: " + error.message);
        }
      }

      return {
        isValid: errors.length === 0,
        patientData,
        regimenData,
        errors,
      };
    } catch (error) {
      errors.push("Validation error: " + error.message);
      return {
        isValid: false,
        errors,
      };
    }
  },

  /**
   * Validates specific fields for treatment plan updates
   */
  validateUpdateFields(
    data: Partial<Omit<TreatmentPlan, "id" | "created_at">>
  ): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (data.start_date && !isValidDate(data.start_date)) {
      errors.push("Invalid start_date provided");
    }

    if (data.end_date && !isValidDate(data.end_date)) {
      errors.push("Invalid end_date provided");
    }

    if (data.current_weight && data.current_weight <= 0) {
      errors.push("Weight must be positive");
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  },
};
