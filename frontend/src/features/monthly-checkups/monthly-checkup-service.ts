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
  doc,
  getDoc,
  updateDoc,
  writeBatch,
  WriteBatch,
  DocumentData,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";
import { MonthlyCheckup } from "../common/types/models";
import { monthlyCheckupAutomationService } from "./monthly-checkup-automation";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import { formatISO, addMonths, format } from "date-fns";
import {
  adjustToBusinessDay,
  isHolidayOrWeekend,
} from "@/utils/philippine-holidays";
import {
  createMonthlyCheckupProgressEntry,
  MonthlyCheckupAssessmentData,
} from "../patient-progress/services/patient-progress-service";
// Import the patient weights service for consistent weight handling
import { recordPatientWeight } from "../patient/patient-weights-service";

const monthlyCheckupsCollection = collection(db, COLLECTIONS.MONTHLY_CHECKUP);

// Define interfaces for clearer typing
interface WeightRecord {
  id: string;
  weight: number;
  patient_ref: DocumentReference;
  tb_code: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

// Export service with methods
export const monthlyCheckupService = {
  /**
   * Get all monthly checkups for a specific TB code
   * @param tbCode The TB code to filter by
   * @returns Array of monthly checkups
   */
  async getMonthlyCheckupsByTbCode(tbCode: string) {
    try {
      const q = query(
        monthlyCheckupsCollection,
        where("tb_code", "==", tbCode),
        orderBy("checkup_date", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as MonthlyCheckup[];
    } catch (error) {
      console.error("Error fetching monthly checkups by TB code:", error);
      throw error;
    }
  },

  /**
   * Get a monthly checkup by its ID
   * @param checkupId The ID of the monthly checkup
   * @returns The monthly checkup data or null if not found
   */
  async getMonthlyCheckupById(checkupId: string) {
    try {
      const docRef = doc(db, COLLECTIONS.MONTHLY_CHECKUP, checkupId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
        } as MonthlyCheckup;
      }

      return null;
    } catch (error) {
      console.error("Error fetching monthly checkup by ID:", error);
      throw error;
    }
  },

  /**
   * Create monthly checkups for the entire treatment duration
   * @param patientRef Reference to the patient document
   * @param tbCode The TB code
   * @param healthcareWorkerRef Reference to the healthcare worker document (can be null)
   * @param startDate Treatment start date
   * @param endDate Treatment end date
   * @param treatmentPlanRef Reference to the treatment plan document
   * @param batch Optional WriteBatch for batch operations
   * @returns Array of created monthly checkup IDs
   */
  async createCheckupsForTreatmentPlan(
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef: DocumentReference | null,
    startDate: Date,
    endDate: Date,
    treatmentPlanRef: DocumentReference,
    batch?: WriteBatch
  ): Promise<string[]> {
    try {
      const checkupIds: string[] = [];

      // Calculate how many months the treatment spans (usually 6)
      const startMonth = startDate.getMonth();
      const startYear = startDate.getFullYear();
      const endMonth = endDate.getMonth();
      const endYear = endDate.getFullYear();

      let totalMonths = (endYear - startYear) * 12 + (endMonth - startMonth);
      if (totalMonths < 1) totalMonths = 6; // Fallback to standard 6 months

      // Get the regimen information
      let regimenInfo = {
        name: "Fixed-dose combination (RHZE)",
        description:
          "4-drug combination: Rifampicin, Isoniazid, Pyrazinamide, Ethambutol",
      };

      try {
        if (treatmentPlanRef) {
          const treatmentPlan = await getDoc(treatmentPlanRef);
          if (treatmentPlan.exists() && treatmentPlan.data().regimen_ref) {
            const regimenRef = treatmentPlan.data().regimen_ref;
            const regimenDoc = await getDoc(regimenRef);
            if (regimenDoc.exists()) {
              const regimenData = regimenDoc.data() as DocumentData;
              regimenInfo = {
                name: regimenData.name || regimenInfo.name,
                description: regimenData.description || regimenInfo.description,
              };
            }
          }
        }
      } catch (error) {
        console.error("Error fetching regimen info:", error);
        // Continue with default regimen info
      }

      // Create a checkup for each month (starting from month 1, not month 0)
      for (let i = 1; i <= totalMonths; i++) {
        // Use addMonths from date-fns for consistent date calculation (same as treatment plan service)
        // Also adjust the date to ensure it's not a holiday or weekend
        const initialDate = addMonths(startDate, i);
        const checkupDate = adjustToBusinessDay(initialDate);

        // Log if the date was adjusted due to a holiday or weekend
        if (initialDate.getTime() !== checkupDate.getTime()) {
          console.log(
            `Monthly checkup date adjusted from ${initialDate.toDateString()} to ${checkupDate.toDateString()} to avoid weekend or holiday`
          );
        }

        // Determine phase based on month index (first 2 months are intensive phase)
        const isIntensivePhase = i <= 2;
        const phase = isIntensivePhase ? "Intensive" : "Continuation";
        const medicationName = isIntensivePhase
          ? "Fixed-dose combination (RHZE)"
          : "Fixed-dose combination (RH)";

        // Determine if sputum test is required for this checkup
        const monthNumber = i;
        const isFinalMonth = i === totalMonths;
        let sputumTestRequired = false;
        let sputumTestReason = "";
        let requiredLabTests: string[] = [];
        let isCriticalCheckpoint = false;
        let isTransitionPoint = false;
        let requiredForPhase = "";
        let transitionType = "";

        // Month 2: End of intensive phase evaluation
        if (monthNumber === 2) {
          sputumTestRequired = true;
          sputumTestReason =
            "Month 2 follow-up - end of intensive phase evaluation";
          requiredLabTests = ["Sputum"];
          isCriticalCheckpoint = true;
          isTransitionPoint = true;
          requiredForPhase = "intensive";
          transitionType = "phase_evaluation";
        }
        // ONLY Final month: Treatment completion evaluation (removed month 5 requirement)
        else if (isFinalMonth && totalMonths >= 4) {
          sputumTestRequired = true;
          sputumTestReason =
            "Final evaluation for treatment completion and cure determination";
          requiredLabTests = ["Sputum"];
          isCriticalCheckpoint = true;
          isTransitionPoint = true;
          requiredForPhase = "continuation";
          transitionType = "treatment_completion";
        }

        const checkupData = {
          patient_ref: patientRef,
          tb_code: tbCode,
          healthcare_worker_ref: healthcareWorkerRef,
          treatment_plan_ref: treatmentPlanRef,
          checkup_date: Timestamp.fromDate(checkupDate),
          status: "Pending", // All checkups start as Pending
          weight: null, // To be filled during the checkup
          symptom_review: "",
          physical_exam_notes: "",
          adherence_check: "",
          side_effects: "",
          labs_requested: sputumTestRequired ? "Sputum" : "",
          lab_results_summary: "",
          nutrition_status: "",
          mental_health_notes: "",
          counseling_notes: "",
          followup_plan: "",
          notes: `Month ${monthNumber} checkup (${phase} phase)${
            sputumTestRequired ? " - Sputum test required" : ""
          }`,
          medication_name: medicationName,
          dosage: "Based on weight band as per national TB guidelines",
          current_phase: phase,
          // New fields for required lab tests
          required_lab_tests: requiredLabTests,
          sputum_test_required: sputumTestRequired,
          sputum_test_reason: sputumTestReason,
          // Phase transition metadata
          is_critical_checkpoint: isCriticalCheckpoint,
          transition_point: isTransitionPoint,
          required_for_phase: requiredForPhase || null,
          transition_type: transitionType || null,
          checkup_month: monthNumber,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        };

        let checkupId: string;
        if (batch) {
          // Use batch if provided
          const docRef = doc(monthlyCheckupsCollection);
          batch.set(docRef, checkupData);
          checkupId = docRef.id;
        } else {
          // Otherwise use addDoc
          const docRef = await addDoc(monthlyCheckupsCollection, checkupData);
          checkupId = docRef.id;
        }

        checkupIds.push(checkupId);
      }

      console.log(
        `Created ${totalMonths} monthly checkups for patient ${tbCode}`
      );
      return checkupIds;
    } catch (error) {
      console.error("Error creating monthly checkups:", error);
      throw error;
    }
  },

  /**
   * Create a single monthly checkup from a reminder submission
   * @param data The form data from the monthly checkup form
   * @param patientRef Reference to the patient document
   * @param tbCode The TB code
   * @param healthcareWorkerRef Reference to the healthcare worker (optional)
   * @param linkedReminderId ID of the linked reminder (optional)
   * @returns The ID of the created monthly checkup
   */
  async createCheckupFromReminder(
    data: {
      weight: number | null;
      symptom_review: string;
      physical_exam_notes: string;
      adherence_check: string;
      side_effects: string;
      labs_requested: string;
      lab_results_summary: string;
      nutrition_status: string;
      mental_health_notes: string;
      counseling_notes: string;
      followup_plan: string;
      next_checkup_date: Date | null;
      notes: string;
      conducted_by?: string;
      checkup_documentation_files?: string[];
      lab_result_ref?: DocumentReference;
      // Enhanced sputum test fields
      sputum_test_date?: string;
      sputum_facility_name?: string;
      sputum_interpreting_physician?: string;
      sputum_medical_technologist_name?: string;
      sputum_medical_technologist_license?: string;
      sputum_file_upload?: string;
      // Additional lab results array
      additional_lab_results?: Array<{
        test_type: string;
        result: string;
        test_date: string;
        facility_name: string;
        interpreting_physician: string;
        file_upload?: string;
        medical_technologist_name: string;
        medical_technologist_license: string;
      }>;
    },
    patientRef: DocumentReference,
    tbCode: string,
    healthcareWorkerRef?: DocumentReference | null,
    linkedReminderId?: string
  ): Promise<string> {
    try {
      console.log(`Creating monthly checkup for patient ${tbCode}`, data);

      // Fetch patient name for logging
      let patientNameForLog = "Patient";
      try {
        const patientDoc = await getDoc(patientRef);
        if (patientDoc.exists()) {
          const pData = patientDoc.data();
          patientNameForLog =
            `${pData?.first_name || ""} ${pData?.last_name || ""}`.trim() ||
            "Patient";
        }
      } catch (e) {
        console.error("Error fetching patient name for checkup log:", e);
      }

      // Find active treatment plan for the patient (if available)
      let treatmentPlanRef: DocumentReference | null = null;
      try {
        const treatmentPlansQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("patient_ref", "==", patientRef),
          where("status", "==", "Ongoing")
        );
        const treatmentSnapshot = await getDocs(treatmentPlansQuery);
        if (!treatmentSnapshot.empty) {
          treatmentPlanRef = doc(
            db,
            COLLECTIONS.TREATMENT_PLAN,
            treatmentSnapshot.docs[0].id
          );
        }
      } catch (err) {
        console.error("Error finding treatment plan:", err);
      }

      // Create a new checkup document
      const checkupData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        healthcare_worker_ref: healthcareWorkerRef || null,
        treatment_plan_ref: treatmentPlanRef || null,
        checkup_date: Timestamp.fromDate(new Date()),
        status: "Completed",
        weight: data.weight,
        symptom_review: data.symptom_review,
        physical_exam_notes: data.physical_exam_notes,
        adherence_check: data.adherence_check,
        side_effects: data.side_effects,
        labs_requested: data.labs_requested,
        lab_results_summary: data.lab_results_summary,
        nutrition_status: data.nutrition_status,
        mental_health_notes: data.mental_health_notes,
        counseling_notes: data.counseling_notes,
        followup_plan: data.followup_plan,
        next_checkup_date: data.next_checkup_date
          ? Timestamp.fromDate(data.next_checkup_date)
          : null,
        notes: data.notes,
        conducted_by: data.conducted_by || "",
        checkup_documentation_files: data.checkup_documentation_files || [],
        lab_result_ref: data.lab_result_ref || null,
        // Enhanced sputum test fields
        sputum_test_date: data.sputum_test_date || "",
        sputum_facility_name: data.sputum_facility_name || "",
        sputum_interpreting_physician: data.sputum_interpreting_physician || "",
        sputum_medical_technologist_name:
          data.sputum_medical_technologist_name || "",
        sputum_medical_technologist_license:
          data.sputum_medical_technologist_license || "",
        sputum_file_upload: data.sputum_file_upload || "",
        // Additional lab results only if the array is not empty
        ...(data.additional_lab_results &&
          data.additional_lab_results.length > 0 && {
            additional_lab_results: data.additional_lab_results,
          }),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      const docRef = await addDoc(monthlyCheckupsCollection, checkupData);
      console.log("Monthly checkup created successfully:", docRef.id);

      // Add to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRef,
          tb_code: tbCode,
          info: `Monthly checkup completed for ${patientNameForLog}. Weight: ${
            data.weight ? `${data.weight}kg` : "not recorded"
          }. Symptoms reviewed: ${data.symptom_review || "none noted"}.`,
        });
      } catch (timelineError) {
        console.error("Error adding checkup to timeline:", timelineError);
      }

      // ✨ CREATE PATIENT PROGRESS ENTRY ✨
      try {
        console.log("📊 Creating patient progress entry for monthly checkup");

        const checkupAssessmentData: MonthlyCheckupAssessmentData = {
          weight: data.weight,
          symptom_review: data.symptom_review,
          side_effects: data.side_effects,
          lab_results_summary: data.lab_results_summary,
          checkup_completed: true, // Checkup was completed
        };

        // Extract patient ID from patient reference
        const patientId = patientRef.id;

        await createMonthlyCheckupProgressEntry(
          patientId,
          patientRef,
          tbCode,
          checkupAssessmentData,
          new Date()
        );

        console.log(
          "✅ Patient progress entry created successfully for monthly checkup"
        );
      } catch (progressError) {
        console.error(
          "❌ Error creating patient progress entry for monthly checkup:",
          progressError
        );
        // Don't throw - we don't want to fail the checkup creation
      }

      // ✨ RECORD PATIENT WEIGHT ✨
      if (data.weight !== null && data.weight > 0) {
        try {
          console.log(
            "📏 Recording patient weight using patient-weights-service"
          );
          await recordPatientWeight(
            patientRef.id,
            tbCode,
            data.weight,
            `Weight recorded during monthly checkup completion. Checkup ID: ${docRef.id}`
          );
          console.log("✅ Patient weight recorded successfully");
        } catch (weightError) {
          console.error("❌ Error recording patient weight:", weightError);
          // Don't throw - we don't want to fail the checkup creation
        }
      }

      // Schedule the next monthly checkup (30 days from today, or use provided date)
      // REMOVED: Don't automatically schedule next checkups as this creates duplicates
      // The intensive phase service already creates the proper monthly checkup schedule
      /*
      if (data.next_checkup_date) {
        try {
          await monthlyCheckupAutomationService.scheduleNextCheckup(
            patientRef,
            tbCode,
            {
              next_checkup_date: data.next_checkup_date,
            }
          );
        } catch (error) {
          console.error("Error scheduling next checkup:", error);
        }
      }
      */
      console.log(
        "⚠️ Skipped automatic next checkup scheduling to prevent duplicates. Monthly checkup schedule is managed by the intensive phase service."
      );

      return docRef.id;
    } catch (error) {
      console.error("Error creating monthly checkup:", error);
      throw error;
    }
  },

  /**
   * Update an existing monthly checkup
   * @param checkupId The ID of the checkup to update
   * @param data The updated checkup data
   * @param patientRef Reference to the patient document
   * @param tbCode The TB code
   * @returns The ID of the updated checkup
   */
  async updateExistingCheckup(
    checkupId: string,
    data: {
      weight: number | null;
      symptom_review: string;
      physical_exam_notes: string;
      adherence_check: string;
      side_effects: string;
      labs_requested: string;
      lab_results_summary: string;
      nutrition_status: string;
      mental_health_notes: string;
      counseling_notes: string;
      followup_plan: string;
      next_checkup_date: Date | null;
      notes: string;
      conducted_by?: string;
      checkup_documentation_files?: string[];
      lab_result_ref?: DocumentReference;
    },
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<string> {
    try {
      console.log(`Updating monthly checkup ${checkupId} for ${tbCode}`, data);

      // Fetch patient name for logging
      let patientNameForLog = "Patient";
      try {
        const patientDoc = await getDoc(patientRef);
        if (patientDoc.exists()) {
          const pData = patientDoc.data();
          patientNameForLog =
            `${pData?.first_name || ""} ${pData?.last_name || ""}`.trim() ||
            "Patient";
        }
      } catch (e) {
        console.error("Error fetching patient name for checkup update log:", e);
      }

      const checkupRef = doc(monthlyCheckupsCollection, checkupId);

      // Update the checkup document
      await updateDoc(checkupRef, {
        weight: data.weight,
        symptom_review: data.symptom_review,
        physical_exam_notes: data.physical_exam_notes,
        adherence_check: data.adherence_check,
        side_effects: data.side_effects,
        labs_requested: data.labs_requested,
        lab_results_summary: data.lab_results_summary,
        nutrition_status: data.nutrition_status,
        mental_health_notes: data.mental_health_notes,
        counseling_notes: data.counseling_notes,
        followup_plan: data.followup_plan,
        next_checkup_date: data.next_checkup_date
          ? Timestamp.fromDate(data.next_checkup_date)
          : null,
        notes: data.notes,
        conducted_by: data.conducted_by || "",
        checkup_documentation_files: data.checkup_documentation_files || [],
        lab_result_ref: data.lab_result_ref || null,
        status: "Completed",
        updated_at: serverTimestamp(),
      });

      console.log("Monthly checkup updated successfully:", checkupId);

      // Add to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRef,
          tb_code: tbCode,
          info: `Monthly checkup updated for ${patientNameForLog}. Weight: ${
            data.weight ? `${data.weight}kg` : "not recorded"
          }. Symptoms reviewed: ${data.symptom_review || "none noted"}.`,
        });
      } catch (timelineError) {
        console.error(
          "Error adding checkup update to timeline:",
          timelineError
        );
      }

      // ✨ CREATE PATIENT PROGRESS ENTRY ✨
      try {
        console.log(
          "📊 Creating patient progress entry for updated monthly checkup"
        );

        const checkupAssessmentData: MonthlyCheckupAssessmentData = {
          weight: data.weight,
          symptom_review: data.symptom_review,
          side_effects: data.side_effects,
          lab_results_summary: data.lab_results_summary,
          checkup_completed: true, // Checkup was completed/updated
        };

        // Extract patient ID from patient reference
        const patientId = patientRef.id;

        await createMonthlyCheckupProgressEntry(
          patientId,
          patientRef,
          tbCode,
          checkupAssessmentData,
          new Date()
        );

        console.log(
          "✅ Patient progress entry created successfully for updated monthly checkup"
        );
      } catch (progressError) {
        console.error(
          "❌ Error creating patient progress entry for updated monthly checkup:",
          progressError
        );
        // Don't throw - we don't want to fail the checkup update
      }

      // If weight is provided, record it in patient_weights collection
      if (data.weight !== null && data.weight > 0) {
        try {
          console.log(
            "📏 Recording patient weight using patient-weights-service"
          );
          await recordPatientWeight(
            patientRef.id,
            tbCode,
            data.weight,
            `Weight updated during monthly checkup. Checkup ID: ${checkupId}`
          );
          console.log("✅ Patient weight recorded successfully");
        } catch (weightError) {
          console.error("❌ Error recording patient weight:", weightError);
          // Don't throw - we don't want to fail the checkup update
        }
      }

      // Schedule the next monthly checkup (30 days from today, or use provided date)
      // REMOVED: Don't automatically schedule next checkups as this creates duplicates
      // The intensive phase service already creates the proper monthly checkup schedule
      /*
      if (data.next_checkup_date) {
        try {
          await monthlyCheckupAutomationService.scheduleNextCheckup(
            patientRef,
            tbCode,
            data.next_checkup_date
          );
        } catch (error) {
          console.error("Error scheduling next checkup:", error);
        }
      }
      */
      console.log(
        "⚠️ Skipped automatic next checkup scheduling to prevent duplicates. Monthly checkup schedule is managed by the intensive phase service."
      );

      // Update treatment progress with new weight and lab info
      await this.updateTreatmentProgress(patientRef, tbCode, data);

      return checkupId;
    } catch (error) {
      console.error("Error updating monthly checkup:", error);
      throw error;
    }
  },

  /**
   * Schedules the next monthly checkup reminder
   * @param patientRef Reference to the patient document
   * @param tbCode The TB code
   * @param nextCheckupDate The date for the next checkup
   * @param healthcareWorkerRef Optional reference to the healthcare worker
   * @returns The ID of the created reminder
   */
  async scheduleNextCheckup(
    patientRef: DocumentReference,
    tbCode: string,
    nextCheckupDate: Date,
    healthcareWorkerRef?: DocumentReference | null
  ): Promise<string> {
    try {
      // Adjust date to ensure it's not a holiday or weekend
      const adjustedDate = adjustToBusinessDay(nextCheckupDate);

      // Log if the date was adjusted
      if (adjustedDate.getTime() !== nextCheckupDate.getTime()) {
        console.log(
          `Next checkup date adjusted from ${nextCheckupDate.toDateString()} to ${adjustedDate.toDateString()} to avoid weekend or holiday`
        );
        nextCheckupDate = adjustedDate;
      }

      console.log(
        `Scheduling next checkup on ${nextCheckupDate.toDateString()} for patient ${tbCode}`
      );

      // Calculate the end date (day after checkup)
      const endDate = new Date(nextCheckupDate);
      endDate.setDate(endDate.getDate() + 1);

      // Calculate reminder due date (1 day before checkup) and ensure it's a business day
      let reminderDueDate = new Date(nextCheckupDate);
      reminderDueDate.setDate(reminderDueDate.getDate() - 1);

      // If the reminder would fall on a weekend or holiday, adjust it to the previous business day
      if (isHolidayOrWeekend(reminderDueDate)) {
        // Go back to find the previous business day
        while (isHolidayOrWeekend(reminderDueDate)) {
          reminderDueDate.setDate(reminderDueDate.getDate() - 1);
        }
        console.log(
          `Adjusted reminder due date to previous business day: ${format(
            reminderDueDate,
            "yyyy-MM-dd"
          )}`
        );
      }

      // Create reminder data
      const reminderData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "MonthlyCheckup",
        linked_table: "monthly_checkup",
        linked_id: null, // Will be linked when the checkup is created
        due_date: Timestamp.fromDate(reminderDueDate),
        end_date: Timestamp.fromDate(endDate),
        status: "Pending",
        notes: `Monthly checkup scheduled for ${nextCheckupDate.toLocaleDateString()}`,
        created_at: serverTimestamp(),
      };

      // Create the reminder
      const docRef = await addDoc(collection(db, "reminders"), reminderData);

      // Add to patient timeline
      try {
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: patientRef,
          tb_code: tbCode,
          info: `Next monthly checkup scheduled for ${nextCheckupDate.toLocaleDateString()}`,
          created_at: serverTimestamp(),
        });
      } catch (error) {
        console.warn("Could not add timeline entry, continuing anyway:", error);
      }

      return docRef.id;
    } catch (error) {
      console.error("Error scheduling next checkup:", error);
      throw error;
    }
  },

  /**
   * Updates the treatment progress based on monthly checkup data
   * @param patientRef Reference to the patient document
   * @param tbCode The TB code
   * @param data The monthly checkup data
   */
  async updateTreatmentProgress(
    patientRef: DocumentReference,
    tbCode: string,
    data: {
      weight?: number | null;
      lab_results_summary?: string;
      [key: string]: any;
    }
  ) {
    try {
      // Import the treatment progress service dynamically to avoid circular dependencies
      const { treatmentProgressService } = await import(
        "../treatment-plan/treatment-progress-service"
      );

      console.log("Updating treatment progress after monthly checkup");

      // 1. Check if the lab results indicate TB conversion
      let labConverted = false;
      if (data.lab_results_summary) {
        // Look for keywords in the lab results summary that might indicate conversion
        const labSummary = data.lab_results_summary.toLowerCase();
        if (
          labSummary.includes("negative") ||
          labSummary.includes("conversion") ||
          labSummary.includes("converted")
        ) {
          labConverted = true;
          console.log("Lab results indicate TB conversion");

          // Update the lab conversion status
          await treatmentProgressService.updateLabConversion(
            patientRef,
            tbCode,
            true
          );
        }
      }

      // 2. Update the weight gain if a new weight is provided
      if (data.weight && data.weight > 0) {
        await treatmentProgressService.updateWeightGain(patientRef, tbCode);
      }

      // 3. Calculate adherence rate from medication reminders
      await treatmentProgressService.calculateAdherenceRateFromReminders(
        patientRef,
        tbCode
      );

      // 4. Update the overall recovery percentage
      return await treatmentProgressService.updateOverallRecoveryPercentage(
        patientRef,
        tbCode
      );
    } catch (error) {
      console.error("Error updating treatment progress from checkup:", error);
      // Don't throw the error to prevent stopping the main flow
      return {
        success: false,
        message: "Failed to update treatment progress",
      };
    }
  },

  /**
   * Creates a single monthly checkup with sputum_required field
   * @param checkupData Data for the monthly checkup
   * @returns Promise with the created checkup ID
   */
  async createSingleCheckup(checkupData: {
    patient_ref: DocumentReference;
    tb_code: string;
    healthcare_worker_ref: DocumentReference;
    checkup_date: Timestamp;
    treatment_plan_ref: DocumentReference;
    checkup_month: number; // Overall treatment month
    sputum_required: boolean;
    status: string;
    notes?: string;
    is_critical_checkpoint?: boolean;
    transition_point?: boolean;
    required_for_phase?: string;
    transition_type?: string;
    phase?: string; // Added to store the phase name (e.g., "continuation")
    phase_relative_month?: number; // Added to store the month relative to the current phase
    metadata?: Record<string, any>; // Added for flexible metadata storage
  }): Promise<string> {
    try {
      console.log(
        `Creating single monthly checkup for month ${checkupData.checkup_month}`
      );

      // Construct the full checkup document data, including new optional fields
      const fullCheckupData: any = {
        ...checkupData, // Spread existing data first
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      // Conditionally add optional fields if they are provided in checkupData
      if (checkupData.phase) {
        fullCheckupData.phase = checkupData.phase;
      }
      if (checkupData.phase_relative_month !== undefined) {
        fullCheckupData.phase_relative_month = checkupData.phase_relative_month;
      }
      if (checkupData.metadata) {
        fullCheckupData.metadata = checkupData.metadata;
      }

      // Determine if this is a critical checkpoint based on our configuration
      // if not explicitly provided in checkupData.is_critical_checkpoint
      if (fullCheckupData.is_critical_checkpoint === undefined) {
        // Import dynamically to avoid circular dependencies
        const { TREATMENT_PHASE_CONFIG } = await import(
          "../treatment-plan/config/phase-transition-config"
        );

        // Get the treatment plan to determine current phase
        const treatmentPlanDoc = await getDoc(checkupData.treatment_plan_ref);
        if (treatmentPlanDoc.exists()) {
          const currentPhase =
            treatmentPlanDoc.data().current_phase || "intensive";

          // Check if this month is a critical checkpoint for the current phase
          const phaseConfig = TREATMENT_PHASE_CONFIG[currentPhase];
          if (phaseConfig) {
            const isCritical = phaseConfig.requiredCheckups.some(
              (c) =>
                c.month === checkupData.checkup_month && c.transitionCriteria
            );

            if (isCritical) {
              fullCheckupData.is_critical_checkpoint = true;
              fullCheckupData.transition_point = true;
              fullCheckupData.required_for_phase = currentPhase;
              fullCheckupData.transition_type = "phase_evaluation";
            }
          }
        }
      }

      const checkupDoc = await addDoc(monthlyCheckupsCollection, {
        ...fullCheckupData, // Use the constructed fullCheckupData
      });

      console.log(`Monthly checkup created with ID: ${checkupDoc.id}`);
      return checkupDoc.id;
    } catch (error) {
      console.error("Error creating single monthly checkup:", error);
      throw error;
    }
  },
};
