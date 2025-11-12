import {
  collection,
  getDoc,
  getDocs,
  doc,
  query,
  where,
  Timestamp,
  type DocumentReference,
  orderBy,
  limit,
  setDoc,
  addDoc,
  documentId,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import type { DosingInfo } from "./utils/treatment-phase-utils";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

import { differenceInDays, addDays, addMonths, isWeekend } from "date-fns";
import { adjustToBusinessDay } from "@/utils/philippine-holidays";
import { weightManagementService } from "./services/weight-management-service";
import { ReminderService } from "../reminders/services/reminder-service";
import {
  ReminderType,
  ReminderStatus,
  ReminderPriority,
  Reminder,
  BaseEntity,
} from "@/features/common/types/models";
import { getWeightBandForWeight } from "./utils/dosing-calculations";

import { intensivePhaseService } from "./services/intensive-phase-service";

// Standard dosing tables
const ADULT_DOSING_TABLE = {
  "25-37": { intensive: 2, continuation: 2 },
  "38-54": { intensive: 3, continuation: 3 },
  "55-70": { intensive: 4, continuation: 4 },
  "70+": { intensive: 5, continuation: 5 },
};

const PEDIATRIC_DOSING_TABLE = {
  "4-7": {
    intensive_rhz: 1,
    intensive_etham: 1,
    continuation_rh: 1,
  },
  "8-11": {
    intensive_rhz: 2,
    intensive_etham: 2,
    continuation_rh: 2,
  },
  "12-15": {
    intensive_rhz: 3,
    intensive_etham: 3,
    continuation_rh: 3,
  },
  "16-24": {
    intensive_rhz: 4,
    intensive_etham: 4,
    continuation_rh: 4,
  },
};

// Standard medication formulations
const MEDICATION_FORMULATIONS = {
  adult: {
    intensive: "RHZE (150/75/400/275 mg)",
    continuation: "RH (150/75 mg)",
  },
  pediatric: {
    intensive_rhz: "RHZ (75/50/150 mg)",
    intensive_etham: "Ethambutol (100 mg/tab)",
    continuation: "RH (75/50 mg)",
  },
};

// Initialize reminder service
const reminderService = new ReminderService();

// Helper function to create a reminder with proper typing
async function createMedicationReminder(
  patientRef: DocumentReference,
  tbCode: string,
  reminderType: ReminderType,
  treatmentPlanRef: DocumentReference,
  treatmentPhaseRef: DocumentReference,
  dueDate: Date,
  priority: ReminderPriority,
  status: ReminderStatus,
  message: string,
  notes: string,
  metadata: Record<string, any>,
  medicationIntakeRef?: DocumentReference,
  monthlyCheckupRef?: DocumentReference
) {
  // Format metadata as a string and include it in the notes
  const formattedNotes = `${notes}\n\nMetadata: ${JSON.stringify(
    metadata,
    null,
    2
  )}`;

  const reminderData: Omit<Reminder, keyof BaseEntity | "id"> = {
    patient_ref: patientRef,
    tb_code: tbCode,
    reminder_type: reminderType,
    treatment_plan_ref: treatmentPlanRef,
    treatment_phase_ref: treatmentPhaseRef,
    due_date: Timestamp.fromDate(dueDate),
    priority: priority,
    status: status,
    message: message,
    notes: formattedNotes,
    ...(medicationIntakeRef && { medication_intake_ref: medicationIntakeRef }),
    ...(monthlyCheckupRef && { monthly_checkup_ref: monthlyCheckupRef }),
    linked_table: medicationIntakeRef
      ? COLLECTIONS.MEDICATION_INTAKES
      : monthlyCheckupRef
      ? COLLECTIONS.MONTHLY_CHECKUP
      : undefined,
    linked_id: medicationIntakeRef?.id || monthlyCheckupRef?.id || undefined,
  };

  return reminderService.createReminder(reminderData);
}

export interface Regimen {
  id: string;
  name: string;
  description: string;
  documentRef: DocumentReference;
  recommended_duration_days?: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface TreatmentPlan {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  start_date: Timestamp;
  end_date: Timestamp;
  status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
  notes?: string;
  current_weight?: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  weight_band?: string;
  tablet_count?: number;
  relapse_reference_ref?: DocumentReference | null;
  is_adult_dosing?: boolean;
  outcome?: string;
  outcome_details?: Record<string, any>;
  // New prescription fields
  prescribed_by_name?: string;
  prescription_proof_url?: string;
}

const treatmentPlansCollection = collection(db, COLLECTIONS.TREATMENT_PLAN);
const regimensCollection = collection(db, COLLECTIONS.REGIMENS);

export const treatmentPlanService = {
  /**
   * Gets a treatment plan by its ID
   * @param treatmentPlanId ID of the treatment plan to retrieve
   * @returns The treatment plan or null if not found
   */
  async getTreatmentPlanById(
    treatmentPlanId: string
  ): Promise<TreatmentPlan | null> {
    try {
      const planRef = doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId);
      const planDoc = await getDoc(planRef);

      if (!planDoc.exists()) {
        return null;
      }

      return { id: planDoc.id, ...planDoc.data() } as TreatmentPlan;
    } catch (error) {
      console.error("Error getting treatment plan:", error);
      return null;
    }
  },

  /**
   * Gets the active treatment plan for a patient
   * @param patientId ID of the patient
   * @returns The active treatment plan or null if not found
   */
  async getActiveTreatmentPlan(
    patientId: string
  ): Promise<TreatmentPlan | null> {
    try {
      const patientRef = doc(db, "patients", patientId);
      const plansQuery = query(
        treatmentPlansCollection,
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing")
      );

      const plansSnapshot = await getDocs(plansQuery);

      if (plansSnapshot.empty) {
        return null;
      }

      const planDoc = plansSnapshot.docs[0];
      return { id: planDoc.id, ...planDoc.data() } as TreatmentPlan;
    } catch (error) {
      console.error("Error getting active treatment plan:", error);
      return null;
    }
  },

  /**
   * Gets a list of available regimens for TB treatment
   * @returns Array of available regimens
   */
  async getAvailableRegimens(): Promise<Regimen[]> {
    try {
      const regimensQuery = query(regimensCollection, orderBy("name", "asc"));

      const regimensSnapshot = await getDocs(regimensQuery);

      if (regimensSnapshot.empty) {
        return [];
      }

      return regimensSnapshot.docs.map((doc) => ({
        id: doc.id,
        documentRef: doc.ref,
        ...doc.data(),
      })) as Regimen[];
    } catch (error) {
      console.error("Error getting available regimens:", error);
      return [];
    }
  },

  /**
   * Gets a list of healthcare workers
   * @returns Array of healthcare worker data
   */
  async getHealthcareWorkers(): Promise<any[]> {
    try {
      const workersQuery = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        orderBy("created_at", "desc")
      );

      const workersSnapshot = await getDocs(workersQuery);

      if (workersSnapshot.empty) {
        return [];
      }

      return await Promise.all(
        workersSnapshot.docs.map(async (doc) => {
          const data = doc.data();
          let userData = { first_name: "", last_name: "" };

          if (data.user_ref) {
            const userDoc = await getDoc(data.user_ref);
            if (userDoc.exists()) {
              userData = userDoc.data() as {
                first_name: string;
                last_name: string;
              };
            }
          }

          return {
            id: doc.id,
            name: `${userData.first_name} ${userData.last_name}`,
            facility: data.facility || "Unknown",
            ...data,
          };
        })
      );
    } catch (error) {
      console.error("Error getting healthcare workers:", error);
      return [];
    }
  },

  /**
   * Gets all treatment plans in the system
   * @returns Array of all treatment plans
   */
  async getAllTreatmentPlans(): Promise<TreatmentPlan[]> {
    try {
      console.log("Fetching all treatment plans...");
      const plansQuery = query(
        treatmentPlansCollection,
        orderBy("created_at", "desc")
      );

      const plansSnapshot = await getDocs(plansQuery);

      if (plansSnapshot.empty) {
        console.log("No treatment plans found");
        return [];
      }

      const plans = plansSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as TreatmentPlan[];

      console.log(`Found ${plans.length} treatment plans`);
      return plans;
    } catch (error) {
      console.error("Error getting all treatment plans:", error);
      return [];
    }
  },

  /**
   * Updates an existing treatment plan
   * @param treatmentPlanId ID of the treatment plan to update
   * @param updateData Partial treatment plan data to update
   */
  async updateTreatmentPlan(
    treatmentPlanId: string,
    updateData: Partial<Omit<TreatmentPlan, "id" | "created_at">>
  ): Promise<void> {
    try {
      console.log("Updating treatment plan:", treatmentPlanId, updateData);

      // If weight is being updated, create a weight record
      if (updateData.current_weight) {
        try {
          // Get the current treatment plan to get patient_ref and tb_code
          const currentPlan = await this.getTreatmentPlanById(treatmentPlanId);
          if (currentPlan && currentPlan.patient_ref && currentPlan.tb_code) {
            console.log("Creating weight record for updated treatment plan...");
            const weightRecordId =
              await weightManagementService.createWeightRecord(
                currentPlan.patient_ref,
                currentPlan.tb_code,
                updateData.current_weight
              );
            console.log(`Weight record created with ID: ${weightRecordId}`);

            // Also update weight band and dosing info
            const weightBand = weightManagementService.getWeightBandDisplay(
              updateData.current_weight
            );
            const isAdultDosing = updateData.current_weight >= 25;
            updateData.weight_band = weightBand;
            updateData.is_adult_dosing = isAdultDosing;

            console.log(
              `Updated weight band: ${weightBand}, adult dosing: ${isAdultDosing}`
            );
          }
        } catch (weightError) {
          console.error(
            "Error creating weight record during update:",
            weightError
          );
          // Don't throw error - weight record creation is supplementary
          console.warn(
            "Continuing with treatment plan update despite weight record error"
          );
        }
      }

      // Update the treatment plan document directly
      const treatmentPlanRef = doc(
        db,
        COLLECTIONS.TREATMENT_PLAN,
        treatmentPlanId
      );
      const updateDataWithTimestamp = {
        ...updateData,
        updated_at: Timestamp.fromDate(new Date()),
      };
      await updateDoc(treatmentPlanRef, updateDataWithTimestamp);
      console.log(`Treatment plan ${treatmentPlanId} updated successfully`);
    } catch (error) {
      console.error("Error updating treatment plan:", error);
      throw error;
    }
  },

  /**
   * Creates a new treatment plan
   * @param treatmentPlanData The treatment plan data
   * @returns The ID of the newly created treatment plan
   */
  async createTreatmentPlan(
    treatmentPlanData: Omit<TreatmentPlan, "id">
  ): Promise<string> {
    try {
      console.log("Creating treatment plan with data:", treatmentPlanData);

      // Get weight band and determine if using adult dosing
      const weightBand = weightManagementService.getWeightBandDisplay(
        treatmentPlanData.current_weight
      );
      const isAdultDosing = treatmentPlanData.current_weight >= 25; // 25kg+ is considered adult dosing

      // Add timestamps, weight band, and dosing info
      const now = new Date();
      const treatmentPlanWithTimestamps = {
        ...treatmentPlanData,
        weight_band: weightBand,
        is_adult_dosing: isAdultDosing,
        created_at: Timestamp.fromDate(now),
        updated_at: Timestamp.fromDate(now),
      };

      console.log(
        `Using ${
          isAdultDosing ? "adult" : "pediatric"
        } dosing (weight band: ${weightBand}) for weight: ${
          treatmentPlanData.current_weight
        }kg`
      );

      // Use addDoc to automatically generate an ID and add the document
      const treatmentPlanRef = await addDoc(
        treatmentPlansCollection,
        treatmentPlanWithTimestamps
      );

      console.log(`Treatment plan created with ID: ${treatmentPlanRef.id}`);

      // Create weight record using weight management service
      try {
        console.log("Creating weight record for treatment plan...");
        const weightRecordId = await weightManagementService.createWeightRecord(
          treatmentPlanData.patient_ref,
          treatmentPlanData.tb_code,
          treatmentPlanData.current_weight!
        );
        console.log(`Weight record created with ID: ${weightRecordId}`);
      } catch (weightError) {
        console.error("Error creating weight record:", weightError);
        // Don't throw error - weight record creation is supplementary
        console.warn(
          "Continuing with treatment plan creation despite weight record error"
        );
      }

      // Create initial intensive phase using intensive-phase-service
      try {
        const startDate = treatmentPlanData.start_date.toDate();

        // Get regimen details
        let regimenName = "HRZE (2HRZE/4HR)";
        let regimenDoc;

        if (treatmentPlanData.regimen_ref) {
          regimenDoc = await getDoc(treatmentPlanData.regimen_ref);
          if (regimenDoc.exists()) {
            regimenName = regimenDoc.data().name || regimenName;
          }
        }

        console.log(
          "Creating complete intensive phase using optimized intensive-phase-service..."
        );

        // Use the optimized createCompleteIntensivePhase method instead of individual calls
        // This ensures proper coordination and eliminates gaps between medication and checkups
        const {
          intensivePhaseDocRef,
          intensivePhaseEndDate,
          medicationIntakes,
          checkupIds,
        } = await intensivePhaseService.createCompleteIntensivePhase(
          treatmentPlanRef,
          treatmentPlanData.patient_ref,
          treatmentPlanData.tb_code,
          treatmentPlanData.healthcare_worker_ref,
          startDate,
          treatmentPlanData.current_weight,
          regimenName
        );

        console.log(`✅ Complete intensive phase created successfully:`, {
          intensivePhaseId: intensivePhaseDocRef.id,
          medicationIntakesCount: medicationIntakes.length,
          checkupIdsCount: checkupIds.length,
          intensivePhaseEndDate: intensivePhaseEndDate
            .toISOString()
            .split("T")[0],
        });
      } catch (phaseError) {
        console.error("Error creating complete intensive phase:", phaseError);
        throw phaseError;
      }

      return treatmentPlanRef.id;
    } catch (error) {
      console.error("Error creating treatment plan:", error);
      throw error;
    }
  },
};
