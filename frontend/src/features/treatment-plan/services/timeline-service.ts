/**
 * Treatment Plan Timeline Service
 * Handles timeline entries for treatment plan events
 */

import { DocumentReference, Timestamp } from "firebase/firestore";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { tbCaseHistoryService } from "../../tb-case-history/tb-case-history-service";
import { formatISO } from "date-fns";

export interface TimelineEntryData {
  patientRef: DocumentReference;
  tbCode: string;
  treatmentPlanRef: DocumentReference;
  regimenName: string;
  startDate: Date;
  isRelapse?: boolean;
}

export interface CaseHistoryData {
  patientRef: DocumentReference;
  tbCode: string;
  treatmentPlanRef: DocumentReference;
  startDate: Date;
  isRelapse?: boolean;
}

export const treatmentPlanTimelineService = {
  /**
   * Creates timeline entry for treatment plan creation
   */
  async createTreatmentPlanTimelineEntry(
    data: TimelineEntryData
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const formattedStartDate = formatISO(data.startDate, {
        representation: "date",
      });

      let timelineInfo = `New Treatment Plan initiated (Intensive Phase). Regimen: ${data.regimenName}. Start Date: ${formattedStartDate}. TB Code: ${data.tbCode}.`;

      if (data.isRelapse) {
        timelineInfo = `Relapse Treatment Plan initiated (Intensive Phase). Regimen: ${data.regimenName}. Start Date: ${formattedStartDate}. TB Code: ${data.tbCode}.`;
      }

      await patientTimelineService.addTimelineEntry({
        patient_ref: data.patientRef,
        tb_code: data.tbCode,
        info: timelineInfo,
      });

      console.log("Timeline entry created successfully");
      return { success: true };
    } catch (error) {
      console.error("Failed to create timeline entry:", error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Creates TB case history entry
   */
  async createTbCaseHistoryEntry(
    data: CaseHistoryData
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const classification = data.isRelapse ? "relapse" : "new";

      await tbCaseHistoryService.createCaseHistoryEntry({
        patient_ref: data.patientRef,
        tb_code: data.tbCode,
        classification: classification,
        diagnosis_date: Timestamp.fromDate(data.startDate),
        treatment_plan_ref: data.treatmentPlanRef,
        notes:
          classification === "relapse"
            ? "Relapse treatment initiated."
            : "New TB treatment initiated.",
      });

      console.log("Case history entry created successfully");
      return { success: true };
    } catch (error) {
      console.error("Failed to create case history entry:", error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Creates continuation phase timeline entry
   */
  async createContinuationPhaseTimelineEntry(
    patientRef: DocumentReference,
    tbCode: string,
    continuationEndDate: Date
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Continuation phase started after negative Month 2 sputum. Phase ends: ${continuationEndDate.toISOString()}`,
      });

      console.log("Continuation phase timeline entry created successfully");
      return { success: true };
    } catch (error) {
      console.error(
        "Failed to create continuation phase timeline entry:",
        error
      );
      return { success: false, error: error.message };
    }
  },

  /**
   * Creates intensive phase extension timeline entry
   */
  async createExtensionTimelineEntry(
    patientRef: DocumentReference,
    tbCode: string,
    extensionDate: Date,
    newEndDate: Date,
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Intensive phase extended until ${newEndDate.toISOString()}. Reason: ${reason}. Extension started: ${extensionDate.toISOString()}`,
      });

      console.log("Extension timeline entry created successfully");
      return { success: true };
    } catch (error) {
      console.error("Failed to create extension timeline entry:", error);
      return { success: false, error: error.message };
    }
  },
};
