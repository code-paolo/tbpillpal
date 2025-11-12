import { DocumentReference, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { processMonthlyCheckupAutomation } from "../workflow/tb-treatment-automation";

interface MonthlyCheckupData {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  weight: number;
  side_effects: string;
  symptom_review: string;
  lab_results_summary: string;
  adherence_check: string;
  // Add other fields as needed
}

/**
 * Service to handle automation triggers after monthly checkup submissions
 */
export class MonthlyCheckupAutomationService {
  /**
   * Process automation tasks after a monthly checkup is completed
   *
   * @param checkupData The monthly checkup data to process
   * @returns Promise that resolves with automation results including phase transition info
   */
  async processCheckupAutomation(checkupData: MonthlyCheckupData): Promise<{
    success: boolean;
    phaseTransition?: {
      transitioned: boolean;
      fromPhase?: string;
      toPhase?: string;
      reason?: string;
    };
    error?: string;
  }> {
    try {
      console.log(
        `Starting automation processing for checkup: ${checkupData.id}`
      );

      // Trigger the automation processing
      const result = await processMonthlyCheckupAutomation(
        checkupData.id,
        checkupData.patient_ref,
        checkupData.tb_code,
        {
          weight: checkupData.weight,
          side_effects: checkupData.side_effects || "",
          lab_results_summary: checkupData.lab_results_summary || "",
          symptom_review: checkupData.symptom_review,
          adherence_check: checkupData.adherence_check,
        }
      );

      console.log(
        `Successfully processed automation for checkup: ${checkupData.id}`
      );
      return result;
    } catch (error) {
      console.error("Error in monthly checkup automation service:", error);
      throw error;
    }
  }
}

// Create a singleton instance for use throughout the application
export const monthlyCheckupAutomationService =
  new MonthlyCheckupAutomationService();
