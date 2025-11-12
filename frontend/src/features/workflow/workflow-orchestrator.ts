import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  orderBy,
  limit,
  Timestamp,
  DocumentReference,
  addDoc,
  serverTimestamp,
  DocumentData,
  FieldValue,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { notificationService } from "../notifications/notification-service";
import { reminderGenerator } from "../reminders/reminder-generator";
import { COLLECTIONS } from "@/lib/constants/collections";
import { treatmentPlanService } from "../treatment-plan/treatment-plan-service";
import { TreatmentPlan as ActualTreatmentPlanType } from "../treatment-plan/types";

import { medicationNotificationHandler } from "../notifications/medication-notification-handler";
import {
  NOTIFICATION_PRIORITY,
  NOTIFICATION_STATUS,
  NOTIFICATION_TYPES,
  NotificationStatus,
} from "../notifications/notification-constants";

import { automatedMonitoringService } from "../patient-monitoring/services/automated-monitoring-service";
import {
  toFirestoreTimestamp,
  validateDateForFirestore,
} from "../treatment-plan/utils/date-utils";

// --- NEW CONSTANTS ---
const USER_ROLES = {
  HEALTHCARE_WORKER: "healthcare_worker",
  ADMIN: "admin",
  // PATIENT: "patient", // Add if needed
};

const GENEXPERT_RESULT_KEYWORDS = {
  MTB_DETECTED: "mtb detected",
  RIF_RESISTANCE_DETECTED: "rifampicin resistance detected",
  RIF_RESISTANCE_NOT_DETECTED: "rifampicin resistance not detected",
  RIF_RESISTANCE_INDETERMINATE: "rifampicin resistance indeterminate",
  MTB_NOT_DETECTED: "mtb not detected",
};

const NOTIFICATION_SUB_TYPES = {
  NEW_TREATMENT_PLAN: "NEW_TREATMENT_PLAN",
  CRITICAL_ALERT_DR_TB: "CRITICAL_ALERT_DR_TB",
  WORKFLOW_ACTION_REQUIRED: "WORKFLOW_ACTION_REQUIRED", // Kept from original
  REMINDER_SCHEDULED: "REMINDER_SCHEDULED", // Kept from original
};
// --- END NEW CONSTANTS ---

// Define interface types that are missing
interface PatientData {
  id: string; // Firebase UID
  user_ref?: DocumentReference; // Reference to users collection document
  first_name: string;
  middle_name?: string;
  last_name: string;
  suffix?: string;
  sex?: string; // Consider an enum: 'male', 'female', 'other'
  birth_date: Timestamp; // Or Date, ensure consistency
  email_address?: string;
  contact_number: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  user_type?: string; // From users table: 'admin', 'healthcare_worker', 'patient'

  patient_type?: string; // 'new', 'returning', 'referred'
  tb_code?: string; // Unique code for tracking TB patient flow
  rank_ref?: DocumentReference;
  experience?: number;
  created_at?: Timestamp | FieldValue; // Allow FieldValue for writes
  updated_at?: Timestamp | FieldValue; // Allow FieldValue for writes

  // Fields potentially updated by workflow
  status?: string; // e.g., 'Active', 'Referred', 'Completed'
  referral_reason?: string;
  referral_date?: Timestamp;
  ds_tb_status?: string; // e.g., 'presumptive', 'confirmed', 'dr_tb_detected', 'ruled_out'
  treatment_phase_status?: string; // e.g., '2HRZE', '4R', 'Completed'
}

interface ScreeningData {
  id?: string;
  patient_ref: DocumentReference; // Changed from patient_id: string
  tb_code: string;
  healthcare_worker_ref?: DocumentReference;
  has_cough?: boolean;
  has_unexplained_fever?: boolean;
  has_unexplained_weightloss?: boolean;
  has_nightsweats?: boolean;
  additional_info?: string;
  created_at?: Timestamp;
  // [key: string]: any; // Avoid if possible
}

interface TreatmentPlanData {
  id?: string;
  patient_ref: DocumentReference; // Changed from patient_id
  tb_code: string;
  regimen_ref?: DocumentReference;
  start_date: Timestamp | Date | string; // For flexibility, will be converted to Date
  end_date?: Timestamp | Date | string;
  status?: string; // 'Ongoing', 'Completed', 'Abandoned', 'Failed'
  prescribed_by?: DocumentReference; // Healthcare worker
  notes?: string;
  relapse_reference_ref?: DocumentReference;
  created_at?: Timestamp;
  updated_at?: Timestamp;

  // Fields used by scheduleAllReminders and other logic
  intensive_phase_end_date: Timestamp | Date | string;
  continuation_phase_end_date: Timestamp | Date | string; // This is the overall end_date
  initial_weight?: number;
  is_adult?: boolean; // Default to true if not specified

  // Fields that were present in the old definition
  current_phase?: TreatmentPhase; // "intensive" | "continuation"
  intensive_phase_completed?: boolean;
  continuation_phase_completed?: boolean;
  intensive_phase_completion_date?: string; // Consider Timestamp
  continuation_phase_completion_date?: string; // Consider Timestamp
  intensive_phase_start_date?: string; // Consider Timestamp
  continuation_phase_start_date?: string; // Consider Timestamp
  completion_date?: string; // Consider Timestamp, seems redundant with end_date
  dosage_frequency?: string;
  // [key: string]: any; // Avoid if possible
}

/**
 * Interface for patient checklist result
 */
export interface PatientChecklistResult {
  isRegistered: boolean;
  hasScreening: boolean;
  hasNotificationForm: boolean;
  hasWeightRecord: boolean;
  hasValidGeneXpert?: boolean;
  isRifampicinResistant?: boolean;
  canCreateTreatmentPlan: boolean;
  patientData: PatientData | null;
  latestWeight: number | null;
  message: string;
  isDeceased?: boolean;
}

type TreatmentPhase = "intensive" | "continuation";

// GeneXpert result validation
export interface GeneXpertValidationResult {
  isValid: boolean;
  isRifampicinResistant: boolean;
  message: string;
  resultId?: string;
  resultDate?: Date;
}

// Helper function to create a treatment plan
async function createTreatmentPlan(
  treatmentPlanData: Omit<
    TreatmentPlanData,
    "id" | "created_at" | "updated_at"
  > & {
    patient_ref: DocumentReference;
    healthcare_worker_ref: DocumentReference;
    regimen_ref: DocumentReference;
  } // Ensure required refs are included in type
): Promise<string> {
  try {
    console.log(
      "🔄 [Helper] createTreatmentPlan called with data:",
      JSON.stringify(
        treatmentPlanData,
        (key, value) => {
          if (value && typeof value === "object" && value.path) {
            return {
              path: value.path,
              type: "DocumentReference",
              id: value.id,
            };
          }
          return value;
        },
        2
      )
    );

    // Validate mandatory fields
    console.log("🔍 [Helper] Validating mandatory fields");
    if (!treatmentPlanData.patient_ref) {
      console.error("❌ [Helper] Missing patient_ref");
      throw new Error(
        "Patient reference is required to create a treatment plan."
      );
    }
    if (!treatmentPlanData.tb_code) {
      console.error("❌ [Helper] Missing tb_code");
      throw new Error("TB Code is required to create a treatment plan.");
    }
    if (!treatmentPlanData.regimen_ref) {
      console.error("❌ [Helper] Missing regimen_ref");
      throw new Error(
        "Regimen reference is required to create a treatment plan."
      );
    }
    if (!treatmentPlanData.healthcare_worker_ref) {
      console.error("❌ [Helper] Missing healthcare_worker_ref");
      throw new Error(
        "Healthcare worker reference is required to create a treatment plan."
      );
    }

    // Create the treatment plan document in Firestore
    console.log("📝 [Helper] Creating treatment plan document in Firestore");
    const treatmentPlansCollection = collection(db, COLLECTIONS.TREATMENT_PLAN);
    const treatmentPlanDocRef = await addDoc(treatmentPlansCollection, {
      ...treatmentPlanData,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    console.log(
      `✅ [Helper] Treatment plan document created with ID: ${treatmentPlanDocRef.id}`
    );

    return treatmentPlanDocRef.id;
  } catch (error) {
    console.error("❌ [Helper] Error creating treatment plan:", error);
    console.error("Error message:", error.message);
    console.error("Error stack:", error.stack);
    throw error; // Re-throw so caller can handle
  }
}

/**
 * Verifies if all prerequisites for creating a screening are met
 * @param patientId ID of the patient to screen
 * @returns Promise<boolean> indicating if prerequisites are met
 */
export async function verifyScreeningPrerequisites(
  patientId: string
): Promise<boolean> {
  try {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const patientSnap = await getDoc(patientRef);

    if (!patientSnap.exists()) {
      console.error("Patient does not exist");
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error verifying screening prerequisites:", error);
    return false;
  }
}

/**
 * Interface for prerequisites verification result
 */
export interface PrerequisiteVerificationResult {
  isValid: boolean;
  patientData: PatientData | null;
  hasScreening: boolean;
  hasNotificationForm: boolean;
  latestWeight: number | null;
  hasWeightRecord: boolean;
  hasValidGeneXpert?: boolean;
  isRifampicinResistant?: boolean;
  message: string;
}

// Add missing constants
const USERS_COLLECTION = "users";

/**
 * WorkflowOrchestrator is responsible for automating the workflow of the TB treatment management
 * by ensuring all prerequisites are met before allowing progression to the next step.
 */
class WorkflowOrchestrator {
  /**
   * Private helper to check core prerequisites common to multiple methods.
   */
  private async _checkCorePrerequisites(
    patientId: string
  ): Promise<
    Omit<
      PrerequisiteVerificationResult,
      "isValid" | "message" | "canCreateTreatmentPlan"
    >
  > {
    const coreResult = {
      patientData: null as PatientData | null,
      hasScreening: false,
      hasNotificationForm: false,
      latestWeight: null as number | null,
      hasWeightRecord: false, // Added for clarity in PatientChecklistResult
      hasValidGeneXpert: false,
      isRifampicinResistant: false,
    };

    // 1. Check patient registration
    coreResult.patientData = await this.getPatientData(patientId);
    if (!coreResult.patientData) {
      return coreResult; // Early exit if patient not found
    }

    // 2. Check for TB screening
    coreResult.hasScreening = await this.hasCompletedScreening(patientId);

    // 3. Check for TB notification form (NO LONGER TEMPORARY)
    coreResult.hasNotificationForm = await this.hasCompletedNotificationForm(
      patientId
    );

    // 4. Check for a recent weight record (NO LONGER TEMPORARY FALLBACK)
    coreResult.latestWeight = await this.getLatestWeight(patientId);
    coreResult.hasWeightRecord = coreResult.latestWeight !== null;

    // 5. Check for valid GeneXpert result (if patient exists)
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const geneXpertResult = await this.validateGeneXpertResult(patientRef);
    coreResult.hasValidGeneXpert = geneXpertResult.isValid;
    coreResult.isRifampicinResistant = geneXpertResult.isRifampicinResistant;

    return coreResult;
  }

  /**
   * Verifies that all prerequisites for creating a treatment plan are met.
   *
   * @param patientId The ID of the patient to verify prerequisites for
   * @returns A verification result containing the status of each prerequisite
   */
  async verifyTreatmentPlanPrerequisites(
    patientId: string
  ): Promise<PrerequisiteVerificationResult> {
    const corePrerequisites = await this._checkCorePrerequisites(patientId);

    // Correctly create a DocumentReference to the patient in the PATIENTS collection
    const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const geneXpertResult = await this.validateGeneXpertResult(patientDocRef);

    corePrerequisites.hasValidGeneXpert = geneXpertResult.isValid;
    corePrerequisites.isRifampicinResistant =
      geneXpertResult.isRifampicinResistant;

    let message = "Proceed with treatment plan creation."; // Default optimistic message
    let isValid = true; // This flag indicates if non-DRTB, non-notification prerequisites are met

    if (!corePrerequisites.patientData) {
      message = "Patient record not found. Cannot create treatment plan.";
      isValid = false;
    } else if (corePrerequisites.patientData.status === "Deceased") {
      message = "Patient is marked as deceased. Cannot create treatment plan.";
      isValid = false;
    } else if (!corePrerequisites.hasScreening) {
      // Ensure this check is intended. If screening is also created with plan, adjust.
      message =
        "Patient has not undergone screening. Cannot create treatment plan.";
      isValid = false;
    } else if (!corePrerequisites.hasValidGeneXpert) {
      message =
        geneXpertResult.message ||
        "Valid GeneXpert result is required. Cannot create treatment plan.";
      isValid = false;
    }
    // REMOVED: Weight record check is no longer a blocker
    // Weight will be provided in the form and saved with the treatment plan

    // Removed: Direct blocking based on !corePrerequisites.hasNotificationForm
    // The hasNotificationForm flag is still useful to know, but doesn't block plan creation itself here.
    // The treatmentPlanService will now create it.

    // Rifampicin resistance IS a blocker for *standard* plan creation if this flow is for standard plans.
    // The UI (treatment-plan-page) will use the isRifampicinResistant flag from getPatientChecklist
    // to make the final call on allowing form submission for a *standard* plan.
    // If isValid is already false due to other reasons, this message might be overridden or appended.
    if (isValid && corePrerequisites.isRifampicinResistant) {
      message =
        "Patient has Rifampicin resistance. Standard treatment plan should not be created via this flow. Refer to DR-TB center.";
      // Depending on policy, you might set isValid = false here to prevent any plan creation through this standard path.
      // For now, isValid remains true if other checks passed, relying on UI to gate standard plan submission.
    }

    return {
      ...corePrerequisites,
      isValid,
      message,
    };
  }

  /**
   * Validates that a patient has a valid GeneXpert result for treatment plan creation
   *
   * @param patientRef Reference to the patient document
   * @returns Result of GeneXpert validation
   */
  async validateGeneXpertResult(
    patientRef: DocumentReference
  ): Promise<GeneXpertValidationResult> {
    try {
      console.log(`Validating GeneXpert results for patient: ${patientRef.id}`);

      const result: GeneXpertValidationResult = {
        isValid: false,
        isRifampicinResistant: false,
        message: "",
      };

      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "==", "GeneXpert"), // Assuming "GeneXpert" is the exact type stored
        orderBy("test_date", "desc"),
        limit(1)
      );

      const querySnapshot = await getDocs(labResultsQuery);

      if (querySnapshot.empty) {
        console.log("No GeneXpert results found for patient");
        result.message =
          "No GeneXpert test results found. A GeneXpert test indicating 'MTB Detected, Rifampicin Resistance Not Detected' is required.";
        return result;
      }

      const labResultDoc = querySnapshot.docs[0];
      const labResultData = labResultDoc.data();
      const rawResultStr = ((labResultData.result as string) || "")
        .toLowerCase()
        .trim();

      console.log(
        `Found GeneXpert result: "${rawResultStr}" (Doc ID: ${labResultDoc.id})`
      );
      console.log(
        `GeneXpert test date: ${
          labResultData.test_date
            ? (labResultData.test_date as Timestamp).toDate?.()
            : "unknown"
        }`
      );

      result.resultId = labResultDoc.id;
      if (labResultData.test_date) {
        const testDate = labResultData.test_date as Timestamp;
        result.resultDate = testDate.toDate
          ? testDate.toDate()
          : new Date(testDate as any); // Handle if it's already a Date
      }

      // Check for Rifampicin Resistance Detected
      if (
        rawResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        rawResultStr.includes(GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_DETECTED)
      ) {
        console.log("⚠️ ALERT: GeneXpert shows Rifampicin resistance");
        result.isRifampicinResistant = true;
        result.message =
          "GeneXpert result: MTB Detected, Rifampicin Resistance Detected. Patient should be referred to a DR-TB center.";
        return result;
      }

      // Check for Indeterminate Rifampicin Resistance
      if (
        rawResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        rawResultStr.includes(
          GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_INDETERMINATE
        )
      ) {
        console.log(
          "⚠️ ALERT: GeneXpert shows Indeterminate Rifampicin resistance"
        );
        result.isRifampicinResistant = false; // Not definitively resistant but still an issue for standard plan
        result.message =
          "GeneXpert result: MTB Detected, Rifampicin Resistance Indeterminate. Further testing or specialist review is required before creating a standard treatment plan.";
        // isValid remains false
        return result;
      }

      // Check for Valid Result: MTB Detected, Rifampicin Resistance Not Detected
      if (
        rawResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        rawResultStr.includes(
          GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_NOT_DETECTED
        )
      ) {
        result.isValid = true;
        result.message =
          "Valid GeneXpert result: MTB Detected, Rifampicin Resistance Not Detected.";
        console.log(
          "✅ GeneXpert validation successful - MTB detected without rifampicin resistance"
        );
        return result;
      }

      // Check for MTB Not Detected
      if (rawResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_NOT_DETECTED)) {
        console.log("❌ GeneXpert result: MTB Not Detected");
        result.message =
          "GeneXpert result: MTB Not Detected. This result does not confirm active TB for initiating treatment via this workflow.";
        // isValid remains false
        return result;
      }

      // Other cases - not valid for treatment plan
      console.log(
        "❌ GeneXpert result is not valid for treatment plan creation: ",
        rawResultStr
      );
      result.message = `The most recent GeneXpert result ("${labResultData.result}") is not valid for treatment plan creation. A result indicating 'MTB Detected, Rifampicin Resistance Not Detected' is required.`;
      return result;
    } catch (error) {
      console.error("Error validating GeneXpert result:", error);
      return {
        isValid: false,
        isRifampicinResistant: false,
        message:
          "Error validating GeneXpert result. Please try again or contact support.",
      };
    }
  }

  /**
   * Fetches patient data from Firestore.
   *
   * @param patientId The ID of the patient to fetch
   * @returns The patient data or null if not found
   */
  async getPatientData(patientId: string): Promise<PatientData | null> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientSnap = await getDoc(patientRef);

      if (!patientSnap.exists()) {
        console.warn(`Patient data not found for ID: ${patientId}`);
        return null;
      }

      // Cast to PatientData, assuming Firestore data matches the structure.
      // Explicitly list fields for safety if not using Omit utility type elsewhere.
      const patientData = patientSnap.data() as PatientData;
      return {
        id: patientId, // or patientSnap.id
        ...patientData,
      };
    } catch (error) {
      console.error("Error getting patient data:", error);
      return null;
    }
  }

  /**
   * Checks if a patient has completed TB screening.
   *
   * @param patientId The ID of the patient to check
   * @returns True if screening has been completed, false otherwise
   */
  async hasCompletedScreening(patientId: string): Promise<boolean> {
    try {
      console.log(`Checking screening completion for patient ID: ${patientId}`);
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      const screeningQuery = query(
        collection(db, COLLECTIONS.SCREENING),
        where("patient_ref", "==", patientRef),
        limit(1)
      );

      const screeningSnap = await getDocs(screeningQuery);
      const hasScreening = !screeningSnap.empty;

      if (hasScreening) {
        console.log(
          `Screening exists for patient ${patientId}: Document ID ${screeningSnap.docs[0].id}`
        );
      } else {
        console.log(`No screening found for patient ${patientId}.`);
      }

      return hasScreening;
    } catch (error) {
      console.error("Error checking screening completion:", error);
      return false;
    }
  }

  /**
   * Checks if a patient has a completed TB notification form.
   *
   * @param patientId The ID of the patient to check
   * @returns True if the notification form has been completed, false otherwise
   */
  async hasCompletedNotificationForm(patientId: string): Promise<boolean> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId); // Create ref for querying
      const notificationQuery = query(
        collection(db, COLLECTIONS.TB_NOTIFICATION_FORM),
        where("patient_ref", "==", patientRef), // Corrected to patient_ref
        limit(1)
      );
      const notificationSnap = await getDocs(notificationQuery);
      const hasForm = !notificationSnap.empty;
      console.log(
        `TB Notification Form exists for patient ${patientId}: ${hasForm}`
      );
      return hasForm;
    } catch (error) {
      console.error("Error checking notification form completion:", error);
      return false;
    }
  }

  /**
   * Gets the latest weight record for a patient.
   *
   * @param patientId The ID of the patient to check
   * @returns The latest weight value or null if not found
   */
  async getLatestWeight(patientId: string): Promise<number | null> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId); // Create patient document reference
      const weightQuery = query(
        collection(db, COLLECTIONS.PATIENT_WEIGHTS),
        where("patient_ref", "==", patientRef), // Corrected to use patient_ref
        orderBy("created_at", "desc"),
        limit(1)
      );
      const weightSnap = await getDocs(weightQuery);

      if (weightSnap.empty) {
        console.log(`No weight records found for patient ${patientId}.`);
        return null;
      }

      const weightData = weightSnap.docs[0].data();
      const latestWeight = weightData.weight || null;
      console.log(`Latest weight for patient ${patientId}: ${latestWeight} kg`);
      return latestWeight;
    } catch (error) {
      console.error("Error getting latest weight:", error);
      return null;
    }
  }

  /**
   * Creates a treatment plan and sets up all necessary reminders and notifications.
   *
   * @param patientId The ID of the patient to create a treatment plan for
   * @param treatmentPlanData The treatment plan data
   * @returns The ID of the created treatment plan
   */
  async createTreatmentPlanWithAutomation(
    patientId: string,
    pageProvidedData: {
      regimen_ref?: DocumentReference; // Should be mandatory if creating
      healthcare_worker_ref?: DocumentReference; // Should be mandatory
      status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
      notes?: string;
      relapse_reference_ref?: DocumentReference | null;
      start_date: Date; // Ensure this is a Date object from the page
      // intensive_phase_end_date and continuation_phase_end_date are calculated by treatmentPlanService
      initial_weight: number; // This is current_weight from form
    }
  ): Promise<string | null> {
    try {
      const patientData = await this.getPatientData(patientId);
      if (!patientData || !patientData.tb_code) {
        // This check should ideally be covered by getPatientChecklist before even calling this.
        console.error(
          "Orchestrator: Patient data or TB code not found for patientId:",
          patientId
        );
        throw new Error("Patient data or TB code not found.");
      }
      if (!pageProvidedData.regimen_ref) {
        console.error(
          "Orchestrator: Regimen reference is mandatory for creating a treatment plan."
        );
        throw new Error("Regimen reference is mandatory.");
      }
      if (!pageProvidedData.healthcare_worker_ref) {
        console.error(
          "Orchestrator: Healthcare worker reference is mandatory for creating a treatment plan."
        );
        throw new Error("Healthcare worker reference is mandatory.");
      }
      if (pageProvidedData.initial_weight <= 0) {
        console.error("Orchestrator: Initial weight must be positive.");
        throw new Error("Initial weight must be a positive number.");
      }

      // Validate the start date is valid
      const startDateValidation = validateDateForFirestore(
        pageProvidedData.start_date
      );
      if (!startDateValidation.isValid) {
        console.error(
          "Orchestrator: Invalid start date:",
          startDateValidation.errorMessage
        );
        throw new Error(
          `Invalid start date: ${startDateValidation.errorMessage}`
        );
      }

      // Data to be passed to the treatmentPlanService.createTreatmentPlan
      // This service will handle batch creation of plan, phases, notification, reminders, etc.
      const servicePlanData = {
        patient_ref: doc(db, COLLECTIONS.PATIENTS, patientId),
        tb_code: patientData.tb_code,
        regimen_ref: pageProvidedData.regimen_ref,
        healthcare_worker_ref: pageProvidedData.healthcare_worker_ref,
        start_date: startDateValidation.timestamp!, // Use validated timestamp
        // end_date is calculated by the service
        status: pageProvidedData.status,
        notes: pageProvidedData.notes,
        relapse_reference_ref: pageProvidedData.relapse_reference_ref || null,
        current_weight: pageProvidedData.initial_weight, // Pass current_weight from form
      };

      console.log(
        "Orchestrator: Calling treatmentPlanService.createTreatmentPlan with:",
        servicePlanData
      );

      // The treatmentPlanService.createTreatmentPlan is expected to be refactored for full batching.
      // It should accept this data structure.
      const newPlanId = await treatmentPlanService.createTreatmentPlan(
        servicePlanData as any // Using 'any' to bypass type checking while refactoring
      );

      if (!newPlanId) {
        // This case should ideally be an error thrown from the service if creation failed.
        console.error(
          "Orchestrator: treatmentPlanService.createTreatmentPlan returned no ID but didn't throw error."
        );
        throw new Error(
          "Treatment plan service failed to return a new plan ID."
        );
      }

      console.log(
        "Orchestrator: Treatment plan created successfully by service. New plan ID:",
        newPlanId
      );

      // Post-creation notifications or logs that are *not* part of the atomic batch
      // can be done here. For example, notifying a general system log.
      // However, patient-specific notifications (like to the patient themselves or HCW about the plan)
      // should ideally be part of the batched transaction if critical.
      // Our refactor of treatmentPlanService aims to include these.

      return newPlanId;
    } catch (error: any) {
      console.error(
        "Orchestrator Error in createTreatmentPlanWithAutomation:",
        error.message,
        error.stack
      );
      // Potentially create a high-level system notification about the failure if it's not already handled.
      // For example:
      // await notificationService.createSystemNotification({
      //   title: "Treatment Plan Creation Failed",
      //   message: `Failed to create treatment plan for patient ${patientId} (TB Code: ${pageProvidedData.tb_code || 'N/A'}). Error: ${error.message}`,
      //   priority: "high",
      //   targetUserType: USER_ROLES.ADMIN
      // });
      throw error; // Re-throw for the calling page (treatment-plan-page.tsx) to catch and display
    }
  }

  /**
   * Refers a patient with Rifampicin-resistant TB to a DR-TB center
   *
   * @param patientId The ID of the patient to refer
   * @param tbCode The TB code of the patient
   * @returns Object indicating success and a message
   */
  async referToDrTbCenter(
    patientId: string,
    tbCode: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      console.log(
        `Referring patient ${patientId} (TB Code: ${tbCode}) to DR-TB center`
      );
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      await updateDoc(patientRef, {
        status: "Referred DR-TB", // More specific status
        referral_reason: "Rifampicin-resistant TB detected (GeneXpert)",
        referral_date: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: "Patient referred to DR-TB center due to Rifampicin-resistant TB (GeneXpert).",
        created_at: serverTimestamp(),
      });

      // Notify Admins
      const adminQuery = query(
        collection(db, USERS_COLLECTION),
        where("user_type", "==", USER_ROLES.ADMIN)
      );
      const adminSnapshot = await getDocs(adminQuery);
      if (!adminSnapshot.empty) {
        adminSnapshot.forEach(async (adminDoc) => {
          const adminUserRef = doc(db, USERS_COLLECTION, adminDoc.id);
          try {
            await notificationService.createNotification({
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type:
                NOTIFICATION_SUB_TYPES.CRITICAL_ALERT_DR_TB as any, // Cast to any to bypass specific enum check for now
              notified_user_ref: adminUserRef,
              message: `URGENT ACTION: Patient ${tbCode} has Rifampicin-resistant TB and requires DR-TB center referral confirmation.`,
              status: "Unread", // Assuming notificationService handles default status
            });
          } catch (notificationError) {
            console.error(
              `Failed to create DR-TB referral notification for admin ${adminDoc.id}:`,
              notificationError
            );
          }
        });
      } else {
        console.warn("No admin users found to notify for DR-TB referral.");
      }

      console.log(
        `Patient ${patientId} successfully marked for referral to DR-TB center.`
      );
      return {
        success: true,
        message:
          "Patient successfully marked for referral to DR-TB center. Admins notified.",
      };
    } catch (error) {
      console.error("Error referring patient to DR-TB center:", error);
      return {
        success: false,
        message: "Failed to process DR-TB center referral",
      };
    }
  }

  /**
   * Schedules all reminders for a treatment plan.
   *
   * @param patientId The ID of the patient
   * @param planId The ID of the treatment plan
   * @param treatmentPlanData The treatment plan data
   */
  private async scheduleAllReminders(
    patientId: string,
    planId: string, // planId is already a string
    treatmentPlanData: Pick<
      TreatmentPlanData,
      | "start_date"
      | "intensive_phase_end_date"
      | "continuation_phase_end_date"
      | "initial_weight"
      | "is_adult"
    >
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      // const planRef = doc(db, COLLECTIONS.TREATMENT_PLAN, planId); // planRef not directly used by reminderGenerator here

      const patientDoc = await getDoc(patientRef);
      const tbCode = patientDoc.exists()
        ? (patientDoc.data() as PatientData).tb_code || ""
        : "";
      if (!tbCode) {
        console.warn(
          `TB Code not found for patient ${patientId} when scheduling reminders. Reminders may not be fully effective.`
        );
      }

      // Ensure dates are Date objects
      const startDate = new Date(treatmentPlanData.start_date as any);
      const intensivePhaseEndDate = new Date(
        treatmentPlanData.intensive_phase_end_date as any
      );
      // continuation_phase_end_date is the overall treatment end date
      const overallTreatmentEndDate = new Date(
        treatmentPlanData.continuation_phase_end_date as any
      );

      const weight = treatmentPlanData.initial_weight || 60; // Default to 60kg if not specified in plan data
      const isAdult =
        typeof treatmentPlanData.is_adult === "boolean"
          ? treatmentPlanData.is_adult
          : true;

      console.log(
        `Scheduling reminders for patient ${patientId}, plan ${planId}, TB Code: ${tbCode}`
      );
      console.log(
        `Dates - Start: ${startDate}, Intensive End: ${intensivePhaseEndDate}, Overall End: ${overallTreatmentEndDate}`
      );
      console.log(`Params - Weight: ${weight}, Is Adult: ${isAdult}`);

      await reminderGenerator.generateRemindersForTreatmentPlan(
        patientRef,
        tbCode,
        startDate,
        overallTreatmentEndDate, // This is the end date of the full treatment
        intensivePhaseEndDate,
        weight,
        isAdult
      );

      console.log("Successfully scheduled all reminders for treatment plan");
    } catch (error) {
      console.error("Error scheduling reminders:", error);
      throw error;
    }
  }

  /**
   * Initializes notification monitoring for the patient.
   */
  private initializeNotificationMonitoring(): void {
    try {
      // Initialize medication notifications
      medicationNotificationHandler.initialize();

      // Initialize automated patient monitoring system (for risk assessments and alerts)
      if (process.env.NODE_ENV === "production") {
        console.log("Initializing automated patient monitoring system...");
        automatedMonitoringService.initialize();
      }
    } catch (error) {
      console.error("Error initializing notification monitoring:", error);
    }
  }

  /**
   * Creates a notification for healthcare workers that a new treatment plan was created.
   *
   * @param patientId The ID of the patient
   * @param planId The ID of the treatment plan
   */
  private async notifyTreatmentPlanCreated(
    patientId: string,
    planId: string,
    tbCode: string // Pass tbCode directly
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      // const planRef = doc(db, COLLECTIONS.TREATMENT_PLAN, planId); // planRef not strictly needed for notification content here

      // Get all healthcare workers to notify them
      const healthcareWorkersQuery = query(
        collection(db, USERS_COLLECTION),
        where("user_type", "==", USER_ROLES.HEALTHCARE_WORKER) // Corrected field and used constant
      );

      const healthcareWorkersSnap = await getDocs(healthcareWorkersQuery);

      if (healthcareWorkersSnap.empty) {
        console.log(
          "No healthcare workers found to notify for new treatment plan."
        );
        return;
      }

      const notificationPromises = healthcareWorkersSnap.docs.map(
        async (workerDoc) => {
          const workerRef = doc(db, USERS_COLLECTION, workerDoc.id);
          try {
            await notificationService.createNotification({
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type:
                NOTIFICATION_SUB_TYPES.NEW_TREATMENT_PLAN as any, // Cast to any to bypass specific enum check for now
              notified_user_ref: workerRef,
              message: `A new treatment plan (ID: ${planId}) has been created for patient with TB code: ${tbCode}.`,
              status: "Unread", // Assuming notificationService handles default status
              // related_item_ref: planRef, // Optionally link to the plan document
            });
          } catch (notificationError) {
            console.error(
              `Failed to create new treatment plan notification for worker ${workerDoc.id}:`,
              notificationError
            );
          }
        }
      );

      await Promise.all(notificationPromises);
      console.log(
        `Notified ${notificationPromises.length} healthcare worker(s) about new treatment plan ${planId}.`
      );
    } catch (error) {
      console.error("Error creating treatment plan notification:", error);
    }
  }

  /**
   * Returns the checklist status for a patient, used by the PatientChecklistComponent
   * @param patientId The ID of the patient to check
   * @returns Checklist status with prerequisites
   */
  async getPatientChecklist(
    patientId: string
  ): Promise<PatientChecklistResult> {
    const patientDoc = await this.getPatientData(patientId);

    // Use _checkCorePrerequisites to get a bundle of statuses
    const coreChecks = await this._checkCorePrerequisites(patientId);

    // Then, verify against specific logic for treatment plan creation
    const prerequisitesOutcome = await this.verifyTreatmentPlanPrerequisites(
      patientId
    );

    // canCreateTreatmentPlan is true if prerequisitesOutcome.isValid is true
    // AND patient is not Rifampicin resistant (for the standard plan creation flow).
    const canCreateStandardPlan =
      prerequisitesOutcome.isValid &&
      !prerequisitesOutcome.isRifampicinResistant;

    return {
      isRegistered: !!patientDoc,
      patientData: patientDoc, // patientDoc from getPatientData for general info
      hasScreening: coreChecks.hasScreening,
      latestWeight: coreChecks.latestWeight,
      hasWeightRecord: coreChecks.hasWeightRecord,
      hasNotificationForm: coreChecks.hasNotificationForm, // Reflects actual current state
      hasValidGeneXpert: prerequisitesOutcome.hasValidGeneXpert, // From verify...
      isRifampicinResistant: prerequisitesOutcome.isRifampicinResistant, // From verify...
      canCreateTreatmentPlan: canCreateStandardPlan, // This is the critical flag for the UI
      message: prerequisitesOutcome.message, // Message from verification
      isDeceased: patientDoc?.status === "Deceased", // Direct check on patientDoc
    };
  }

  /**
   * Transition a patient from the intensive phase (2HRZE) to continuation phase (4R)
   * This transition happens after completing the intensive phase
   *
   * @param patientRef Reference to patient document
   * @param tbCode Patient TB code
   * @param treatmentPhaseRef Reference to completed intensive phase
   */
  async transitionToPhase4R(
    patientRef: DocumentReference,
    tbCode: string,
    treatmentPhaseRef: DocumentReference
  ) {
    try {
      // 1. Update patient treatment phase status
      await updateDoc(patientRef, {
        treatment_phase_status: "4R",
        updated_at: serverTimestamp(),
      });

      // 2. Get treatment phase details
      const phaseDoc = await getDoc(treatmentPhaseRef);
      if (!phaseDoc.exists()) {
        throw new Error("Treatment phase not found");
      }

      // 3. Add to patient timeline
      await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: "Patient completed intensive phase (2HRZE) and transitioned to continuation phase (4R).",
        created_at: serverTimestamp(),
      });

      return {
        success: true,
        message: "Successfully transitioned to continuation phase",
      };
    } catch (error) {
      console.error("Error transitioning to continuation phase:", error);
      throw error;
    }
  }

  /**
   * Process GeneXpert lab result and update patient status if needed
   *
   * @param patientRef Reference to patient document
   * @param tbCode Patient TB code
   * @param result GeneXpert result string
   */
  async processGeneXpertResult(
    patientRef: DocumentReference,
    tbCode: string,
    result: string
  ) {
    try {
      const cleanResultStr = (result || "").toLowerCase().trim();
      let patientStatusUpdate: Partial<PatientData> = {
        updated_at: serverTimestamp(),
      };
      let timelineInfo: string | null = null;

      // Check for Rifampicin Resistance Detected
      if (
        cleanResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        cleanResultStr.includes(
          GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_DETECTED
        )
      ) {
        patientStatusUpdate.ds_tb_status = "dr_tb_detected"; // Example status
        // referral_status might be handled by referToDrTbCenter or another dedicated function
        // patientStatusUpdate.referral_status = "pending_dr_tb_referral";
        timelineInfo = `GeneXpert: ${result}. Rifampicin resistance detected. Patient requires DR-TB management.`;
        console.log(
          `Patient ${patientRef.id} (${tbCode}): GeneXpert shows Rifampicin Resistance.`
        );
        // Potentially trigger referToDrTbCenter or a similar workflow here if not already handled
        // await this.referToDrTbCenter(patientRef.id, tbCode);

        // Check for MTB Detected, Rifampicin Resistance Not Detected (Confirms TB, DS-TB)
      } else if (
        cleanResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        cleanResultStr.includes(
          GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_NOT_DETECTED
        )
      ) {
        const patientDoc = await getDoc(patientRef);
        if (
          patientDoc.exists() &&
          (patientDoc.data() as PatientData).ds_tb_status === "presumptive"
        ) {
          patientStatusUpdate.ds_tb_status = "confirmed_ds_tb"; // Example status
          timelineInfo = `GeneXpert: ${result}. MTB detected, Rifampicin resistance not detected. DS-TB confirmed.`;
        } else {
          timelineInfo = `GeneXpert: ${result}. MTB detected, Rifampicin resistance not detected.`;
        }
        console.log(
          `Patient ${patientRef.id} (${tbCode}): GeneXpert confirms DS-TB.`
        );

        // Check for MTB Detected, Rifampicin Resistance Indeterminate
      } else if (
        cleanResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_DETECTED) &&
        cleanResultStr.includes(
          GENEXPERT_RESULT_KEYWORDS.RIF_RESISTANCE_INDETERMINATE
        )
      ) {
        // patientStatusUpdate.ds_tb_status = "indeterminate_resistance"; // Example status
        timelineInfo = `GeneXpert: ${result}. MTB detected, Rifampicin resistance indeterminate. Further investigation needed.`;
        console.log(
          `Patient ${patientRef.id} (${tbCode}): GeneXpert shows Indeterminate Rifampicin Resistance.`
        );

        // Check for MTB Not Detected
      } else if (
        cleanResultStr.includes(GENEXPERT_RESULT_KEYWORDS.MTB_NOT_DETECTED)
      ) {
        const patientDoc = await getDoc(patientRef);
        if (
          patientDoc.exists() &&
          (patientDoc.data() as PatientData).ds_tb_status === "presumptive"
        ) {
          patientStatusUpdate.ds_tb_status = "ruled_out_tb"; // Example status
          timelineInfo = `GeneXpert: ${result}. MTB not detected. TB ruled out based on this test.`;
        } else {
          timelineInfo = `GeneXpert: ${result}. MTB not detected.`;
        }
        console.log(
          `Patient ${patientRef.id} (${tbCode}): GeneXpert MTB Not Detected.`
        );
      } else {
        // Unknown or other result
        timelineInfo = `GeneXpert result received: "${result}". Manual review may be needed.`;
        console.log(
          `Patient ${patientRef.id} (${tbCode}): GeneXpert result ("${result}") requires review.`
        );
      }

      // Update patient document if there are changes
      if (Object.keys(patientStatusUpdate).length > 1) {
        // updated_at is always there
        await updateDoc(patientRef, patientStatusUpdate);
      }

      // Add to patient timeline if info is generated
      if (timelineInfo) {
        await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
          patient_ref: patientRef,
          tb_code: tbCode,
          info: timelineInfo,
          created_at: serverTimestamp(),
        });
      }

      return {
        success: true,
      };
    } catch (error) {
      console.error("Error processing GeneXpert result:", error);
      throw error;
    }
  }

  // ===== CURE DETERMINATION METHODS =====

  /**
   * Interface for cure evaluation result
   */
  async evaluatePatientForCure(patientId: string): Promise<{
    canBeDeclaredCured: boolean;
    outcome: "cured" | "treatment_completed";
    evidence: {
      hasInitialConfirmation: boolean;
      isPulmonaryTB: boolean;
      hasNegativeInLastMonth: boolean;
      hasPreviousNegative: boolean;
      lastMonthResults: any[];
      previousNegativeResults: any[];
      evaluationMethod: string;
    };
    requiredActions: string[];
    message: string;
  }> {
    try {
      console.log(`🔍 Starting cure evaluation for patient ${patientId}`);
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // 1. Get initial bacteriological confirmation
      const initialConfirmation =
        await this.getInitialBacteriologicalConfirmation(patientRef);

      // 2. Get active treatment plan
      const activeTreatmentPlan = await this.getActiveTreatmentPlan(patientRef);
      if (!activeTreatmentPlan) {
        throw new Error("No active treatment plan found for cure evaluation");
      }

      const treatmentStartDate = activeTreatmentPlan.start_date.toDate();
      const treatmentEndDate = activeTreatmentPlan.end_date.toDate();

      // 3. Get follow-up lab results with treatment context
      const followUpResults = await this.getFollowUpLabResultsWithEnhancement(
        patientRef,
        treatmentStartDate,
        treatmentEndDate
      );

      // 4. Apply WHO cure criteria
      const evidence = {
        hasInitialConfirmation: initialConfirmation.hasConfirmation,
        isPulmonaryTB: initialConfirmation.tbType === "pulmonary",
        hasNegativeInLastMonth: false,
        hasPreviousNegative: false,
        lastMonthResults: [] as any[],
        previousNegativeResults: [] as any[],
        evaluationMethod: "standard",
      };

      // Analyze follow-up results
      const lastMonthResults = followUpResults.filter(
        (result) =>
          result.month_of_treatment >= 6 || // Month 6+ for standard treatment
          this.isInLastMonthOfTreatment(
            result.test_date.toDate(),
            treatmentEndDate
          )
      );

      const previousNegativeResults = followUpResults.filter(
        (result) =>
          result.month_of_treatment < 6 && this.isNegativeResult(result.result)
      );

      evidence.hasNegativeInLastMonth = lastMonthResults.some((result) =>
        this.isNegativeResult(result.result)
      );
      evidence.hasPreviousNegative = previousNegativeResults.length > 0;
      evidence.lastMonthResults = lastMonthResults;
      evidence.previousNegativeResults = previousNegativeResults;

      // 5. Determine final outcome
      const canBeDeclaredCured =
        evidence.hasInitialConfirmation &&
        evidence.isPulmonaryTB &&
        evidence.hasNegativeInLastMonth &&
        evidence.hasPreviousNegative;

      const outcome = canBeDeclaredCured ? "cured" : "treatment_completed";

      // 6. Generate message and required actions
      let requiredActions: string[] = [];
      let message: string;

      if (canBeDeclaredCured) {
        message =
          "✅ Patient meets WHO criteria for 'CURED' outcome: bacteriologically confirmed pulmonary TB with negative results in last month and at least one previous negative result.";
      } else {
        if (!evidence.hasInitialConfirmation) {
          requiredActions.push("Initial bacteriological confirmation missing");
        }
        if (!evidence.isPulmonaryTB) {
          requiredActions.push("Not confirmed as pulmonary TB");
        }
        if (!evidence.hasNegativeInLastMonth) {
          requiredActions.push("No negative sputum/culture in last month");
        }
        if (!evidence.hasPreviousNegative) {
          requiredActions.push("No previous negative results during treatment");
        }

        message = `⚠️ Patient completed treatment but does not meet 'Cured' criteria. Missing: ${requiredActions.join(
          ", "
        )}`;
      }

      console.log(
        `✅ Cure evaluation completed for patient ${patientId}: ${outcome}`
      );

      return {
        canBeDeclaredCured,
        outcome,
        evidence,
        requiredActions,
        message,
      };
    } catch (error) {
      console.error(`❌ Error evaluating patient for cure:`, error);

      // Fallback evaluation for existing records
      console.log(`🔄 Attempting fallback evaluation for patient ${patientId}`);
      return await this.evaluatePatientForCureWithFallbacks(patientId);
    }
  }

  /**
   * Get initial bacteriological confirmation with backward compatibility
   */
  async getInitialBacteriologicalConfirmation(
    patientRef: DocumentReference
  ): Promise<{
    hasConfirmation: boolean;
    confirmationType: "GeneXpert" | "Sputum" | "Smear" | null;
    confirmationDate: Date | null;
    tbType: "pulmonary" | "extrapulmonary" | null;
    source: "stored_field" | "reconstructed" | "not_found";
  }> {
    try {
      const patientDoc = await getDoc(patientRef);
      const patientData = patientDoc.data();

      // 1. Check if NEW field exists (for new patients)
      if (patientData?.initial_bacteriological_confirmation) {
        return {
          hasConfirmation: true,
          confirmationType:
            patientData.initial_bacteriological_confirmation.test_type,
          confirmationDate:
            patientData.initial_bacteriological_confirmation.confirmation_date.toDate(),
          tbType: patientData.initial_bacteriological_confirmation.is_pulmonary
            ? "pulmonary"
            : "extrapulmonary",
          source: "stored_field",
        };
      }

      // 2. FALLBACK: Reconstruct from existing lab results (for existing patients)
      console.log(
        `📋 Reconstructing initial confirmation for patient ${patientRef.id}`
      );
      return await this.reconstructInitialConfirmationFromLabResults(
        patientRef
      );
    } catch (error) {
      console.error(
        "Error getting initial bacteriological confirmation:",
        error
      );
      return {
        hasConfirmation: false,
        confirmationType: null,
        confirmationDate: null,
        tbType: null,
        source: "not_found",
      };
    }
  }

  /**
   * Reconstruct initial confirmation from existing lab results (backward compatibility)
   */
  private async reconstructInitialConfirmationFromLabResults(
    patientRef: DocumentReference
  ): Promise<any> {
    try {
      // Get earliest positive lab result
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "in", ["GeneXpert", "Sputum", "Smear"]),
        orderBy("test_date", "asc")
      );

      const labResults = await getDocs(labResultsQuery);

      for (const resultDoc of labResults.docs) {
        const resultData = resultDoc.data();

        if (this.isPositiveResult(resultData.result)) {
          // Found first positive result - this is likely the initial confirmation
          const tbType = await this.inferTBTypeFromExistingData(patientRef);

          // Store this reconstruction for future use
          await this.storeReconstructedConfirmation(patientRef, {
            test_type: resultData.test_type,
            result: resultData.result,
            confirmation_date: resultData.test_date,
            is_pulmonary: tbType === "pulmonary",
            source: "reconstructed",
          });

          return {
            hasConfirmation: true,
            confirmationType: resultData.test_type,
            confirmationDate: resultData.test_date.toDate(),
            tbType: tbType,
            source: "reconstructed",
          };
        }
      }

      return {
        hasConfirmation: false,
        confirmationType: null,
        confirmationDate: null,
        tbType: null,
        source: "not_found",
      };
    } catch (error) {
      console.error("Error reconstructing initial confirmation:", error);
      return {
        hasConfirmation: false,
        confirmationType: null,
        confirmationDate: null,
        tbType: null,
        source: "not_found",
      };
    }
  }

  /**
   * Store reconstructed confirmation for future use
   */
  private async storeReconstructedConfirmation(
    patientRef: DocumentReference,
    confirmationData: any
  ): Promise<void> {
    try {
      await updateDoc(patientRef, {
        initial_bacteriological_confirmation: {
          ...confirmationData,
          reconstructed_at: serverTimestamp(),
        },
        updated_at: serverTimestamp(),
      });
      console.log(
        `📝 Stored reconstructed confirmation for patient ${patientRef.id}`
      );
    } catch (error) {
      console.error("Error storing reconstructed confirmation:", error);
      // Non-critical error, continue without storing
    }
  }

  /**
   * Infer TB type from existing data sources
   */
  private async inferTBTypeFromExistingData(
    patientRef: DocumentReference
  ): Promise<"pulmonary" | "extrapulmonary"> {
    try {
      // 1. Check TB notification form
      const notificationQuery = query(
        collection(db, COLLECTIONS.TB_NOTIFICATION_FORM),
        where("patient_ref", "==", patientRef),
        limit(1)
      );
      const notificationSnap = await getDocs(notificationQuery);

      if (!notificationSnap.empty) {
        const notificationData = notificationSnap.docs[0].data();
        if (notificationData.type_of_tb) {
          return notificationData.type_of_tb;
        }
      }

      // 2. Check screening data for pulmonary symptoms
      const screeningQuery = query(
        collection(db, COLLECTIONS.SCREENING),
        where("patient_ref", "==", patientRef),
        limit(1)
      );
      const screeningSnap = await getDocs(screeningQuery);

      if (!screeningSnap.empty) {
        const screeningData = screeningSnap.docs[0].data();
        // If has cough or respiratory symptoms, likely pulmonary
        if (screeningData.has_cough || screeningData.has_unexplained_fever) {
          return "pulmonary";
        }
      }

      // 3. Default assumption for TB is pulmonary (80-85% of cases)
      return "pulmonary";
    } catch (error) {
      console.error("Error inferring TB type:", error);
      return "pulmonary"; // Safe default
    }
  }

  /**
   * Get follow-up lab results (read-only, no enhancement to avoid legacy structure creation)
   */
  async getFollowUpLabResultsWithEnhancement(
    patientRef: DocumentReference,
    treatmentStartDate: Date,
    treatmentEndDate: Date
  ): Promise<any[]> {
    try {
      // Get all lab results in treatment period
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "in", ["Sputum", "Smear"]),
        where("test_date", ">=", Timestamp.fromDate(treatmentStartDate)),
        where("test_date", "<=", Timestamp.fromDate(treatmentEndDate)),
        orderBy("test_date", "asc")
      );

      const results = await getDocs(labResultsQuery);
      const enhancedResults = [];

      for (const resultDoc of results.docs) {
        const resultData = resultDoc.data();

        // Simply return existing data without modifying documents
        // This prevents creation of legacy basic lab result structures
        enhancedResults.push({
          id: resultDoc.id,
          ...resultData,
          // Calculate month_of_treatment for display only (don't save to DB)
          month_of_treatment:
            resultData.month_of_treatment ||
            this.calculateTreatmentMonth(
              treatmentStartDate,
              resultData.test_date.toDate()
            ),
          is_follow_up: resultData.is_follow_up ?? true,
        });
      }

      console.log(
        `📋 Retrieved ${enhancedResults.length} lab results (read-only, no legacy enhancement)`
      );
      return enhancedResults;
    } catch (error) {
      console.error("Error getting follow-up lab results:", error);
      return [];
    }
  }

  /**
   * Get active treatment plan for a patient
   */
  async getActiveTreatmentPlan(
    patientRef: DocumentReference
  ): Promise<any | null> {
    try {
      const activePlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing"),
        limit(1)
      );

      const plansSnapshot = await getDocs(activePlansQuery);

      if (!plansSnapshot.empty) {
        const planDoc = plansSnapshot.docs[0];
        return { id: planDoc.id, ...planDoc.data() };
      }

      return null;
    } catch (error) {
      console.error("Error getting active treatment plan:", error);
      return null;
    }
  }

  /**
   * Calculate which month of treatment a test was done
   */
  private calculateTreatmentMonth(
    treatmentStartDate: Date,
    testDate: Date
  ): number {
    const diffTime = testDate.getTime() - treatmentStartDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.ceil(diffDays / 30); // Approximate month
  }

  /**
   * Check if lab result indicates positive TB
   */
  private isPositiveResult(result: string): boolean {
    const resultLower = result.toLowerCase();
    return (
      resultLower.includes("mtb detected") ||
      resultLower.includes("positive") ||
      resultLower.includes("acid fast bacilli seen") ||
      resultLower.includes("afb seen")
    );
  }

  /**
   * Check if result is negative
   */
  private isNegativeResult(result: string): boolean {
    const resultLower = result.toLowerCase();
    return (
      resultLower.includes("mtb not detected") ||
      resultLower.includes("negative") ||
      resultLower.includes("no acid fast bacilli seen") ||
      resultLower.includes("no afb seen")
    );
  }

  /**
   * Check if test date is in last month of treatment
   */
  private isInLastMonthOfTreatment(
    testDate: Date,
    treatmentEndDate: Date
  ): boolean {
    const diffTime = treatmentEndDate.getTime() - testDate.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 30; // Within last 30 days
  }

  /**
   * Fallback evaluation method for existing records with limited data
   */
  async evaluatePatientForCureWithFallbacks(patientId: string): Promise<any> {
    try {
      console.log(`🔄 Using fallback cure evaluation for patient ${patientId}`);
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Use more flexible criteria for existing records
      const hasAnyPositiveInitialResult = await this.hasAnyPositiveLabResult(
        patientRef,
        "before_treatment"
      );
      const hasNegativeResults = await this.hasAnyNegativeLabResult(
        patientRef,
        "during_treatment"
      );
      const treatmentDuration = await this.getCompletedTreatmentDuration(
        patientRef
      );

      // More lenient criteria for existing data
      const canBeDeclaredCured =
        hasAnyPositiveInitialResult &&
        hasNegativeResults &&
        treatmentDuration >= 150; // At least 5 months

      return {
        canBeDeclaredCured,
        outcome: canBeDeclaredCured ? "cured" : "treatment_completed",
        evidence: {
          hasInitialConfirmation: hasAnyPositiveInitialResult,
          isPulmonaryTB: true, // Assume pulmonary for existing records
          hasNegativeInLastMonth: hasNegativeResults,
          hasPreviousNegative: hasNegativeResults,
          lastMonthResults: [],
          previousNegativeResults: [],
          evaluationMethod: "legacy_fallback",
        },
        requiredActions: [],
        message: canBeDeclaredCured
          ? "✅ Patient evaluated as cured using legacy criteria (limited data available)"
          : "⚠️ Patient completed treatment (legacy evaluation - limited data available)",
      };
    } catch (error) {
      console.error("Error in legacy evaluation:", error);
      // Ultra-safe fallback
      return {
        canBeDeclaredCured: false,
        outcome: "treatment_completed",
        evidence: { evaluationMethod: "safe_fallback" },
        requiredActions: [],
        message:
          "⚠️ Treatment completed - insufficient data for cure determination",
      };
    }
  }

  /**
   * Check if patient has any positive lab result
   */
  private async hasAnyPositiveLabResult(
    patientRef: DocumentReference,
    timeframe: string
  ): Promise<boolean> {
    try {
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "in", ["GeneXpert", "Sputum", "Smear"])
      );

      const results = await getDocs(labResultsQuery);

      for (const resultDoc of results.docs) {
        const resultData = resultDoc.data();
        if (this.isPositiveResult(resultData.result)) {
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error("Error checking for positive lab results:", error);
      return false;
    }
  }

  /**
   * Check if patient has any negative lab result during treatment
   */
  private async hasAnyNegativeLabResult(
    patientRef: DocumentReference,
    timeframe: string
  ): Promise<boolean> {
    try {
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "in", ["Sputum", "Smear"])
      );

      const results = await getDocs(labResultsQuery);

      for (const resultDoc of results.docs) {
        const resultData = resultDoc.data();
        if (this.isNegativeResult(resultData.result)) {
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error("Error checking for negative lab results:", error);
      return false;
    }
  }

  /**
   * Get completed treatment duration in days
   */
  private async getCompletedTreatmentDuration(
    patientRef: DocumentReference
  ): Promise<number> {
    try {
      const treatmentPlan = await this.getActiveTreatmentPlan(patientRef);
      if (!treatmentPlan) return 0;

      const startDate = treatmentPlan.start_date.toDate();
      const endDate = treatmentPlan.end_date?.toDate() || new Date();

      const diffTime = endDate.getTime() - startDate.getTime();
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    } catch (error) {
      console.error("Error getting treatment duration:", error);
      return 0;
    }
  }

  /**
   * Complete treatment with automatic cure evaluation
   */
  async completeTreatmentWithAutomaticCureEvaluation(
    patientId: string,
    completionData: {
      completionDate: Date;
      healthcareWorkerId: string;
      notes?: string;
      finalLabResults?: {
        sputumResult?: "positive" | "negative";
        cultureResult?: "positive" | "negative";
        testDate: Date;
      };
    }
  ): Promise<{
    success: boolean;
    finalOutcome: "cured" | "treatment_completed";
    evidence: any;
    message: string;
  }> {
    try {
      console.log(
        `🎯 Starting treatment completion with cure evaluation for patient ${patientId}`
      );

      // 1. Record final lab results if provided
      if (completionData.finalLabResults) {
        await this.recordFinalLabResults(
          patientId,
          completionData.finalLabResults
        );
      }

      // 2. Evaluate patient for cure
      const cureEvaluation = await this.evaluatePatientForCure(patientId);

      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientDoc = await getDoc(patientRef);
      const tbCode = patientDoc.data()?.tb_code;

      // 3. Update treatment plan status
      const activeTreatmentPlan = await this.getActiveTreatmentPlan(patientRef);
      if (activeTreatmentPlan) {
        await updateDoc(
          doc(db, COLLECTIONS.TREATMENT_PLAN, activeTreatmentPlan.id),
          {
            status: "Completed",
            end_date: Timestamp.fromDate(completionData.completionDate),
            outcome: cureEvaluation.outcome,
            cure_evidence: cureEvaluation.evidence,
            notes: completionData.notes,
            updated_at: serverTimestamp(),
          }
        );
      }

      // 4. Update patient status
      await updateDoc(patientRef, {
        status:
          cureEvaluation.outcome === "cured" ? "Cured" : "Treatment Completed",
        treatment_phase_status: "completed",
        treatment_outcome: cureEvaluation.outcome,
        treatment_completion_date: Timestamp.fromDate(
          completionData.completionDate
        ),
        updated_at: serverTimestamp(),
      });

      // 5. Add to timeline
      await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info:
          cureEvaluation.outcome === "cured"
            ? "🎉 Patient declared CURED - meets WHO criteria with bacteriological evidence"
            : "✅ Patient completed treatment - does not meet cure criteria",
        created_at: serverTimestamp(),
      });

      // 6. Handle rewards and notifications
      await this.handleTreatmentCompletionRewards(
        patientRef,
        tbCode,
        cureEvaluation.outcome
      );

      // 7. Cancel future reminders
      await this.cancelFutureReminders(patientRef, tbCode);

      console.log(
        `✅ Treatment completion successful for patient ${patientId}: ${cureEvaluation.outcome}`
      );

      return {
        success: true,
        finalOutcome: cureEvaluation.outcome,
        evidence: cureEvaluation.evidence,
        message: cureEvaluation.message,
      };
    } catch (error) {
      console.error(
        "❌ Error completing treatment with cure evaluation:",
        error
      );
      throw error;
    }
  }

  /**
   * Record final lab results
   */
  private async recordFinalLabResults(
    patientId: string,
    finalLabResults: {
      sputumResult?: "positive" | "negative";
      cultureResult?: "positive" | "negative";
      testDate: Date;
    }
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientDoc = await getDoc(patientRef);
      const tbCode = patientDoc.data()?.tb_code;

      // Record sputum result if provided
      if (finalLabResults.sputumResult) {
        await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
          patient_ref: patientRef,
          tb_code: tbCode,
          test_type: "Sputum",
          result: finalLabResults.sputumResult,
          test_date: Timestamp.fromDate(finalLabResults.testDate),
          is_follow_up: true,
          is_final_evaluation: true,
          created_at: serverTimestamp(),
        });
      }

      // Record culture result if provided
      if (finalLabResults.cultureResult) {
        await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
          patient_ref: patientRef,
          tb_code: tbCode,
          test_type: "Culture",
          result: finalLabResults.cultureResult,
          test_date: Timestamp.fromDate(finalLabResults.testDate),
          is_follow_up: true,
          is_final_evaluation: true,
          created_at: serverTimestamp(),
        });
      }

      console.log(`📝 Final lab results recorded for patient ${patientId}`);
    } catch (error) {
      console.error("Error recording final lab results:", error);
    }
  }

  /**
   * Handle treatment completion rewards
   */
  private async handleTreatmentCompletionRewards(
    patientRef: DocumentReference,
    tbCode: string,
    outcome: "cured" | "treatment_completed"
  ): Promise<void> {
    try {
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) return;

      const patientData = patientDoc.data();

      // Add experience points (cured gets more points)
      const experienceToAdd = outcome === "cured" ? 500 : 400;

      await updateDoc(patientRef, {
        experience: (patientData.experience || 0) + experienceToAdd,
        updated_at: serverTimestamp(),
      });

      // Create reward voucher
      await addDoc(collection(db, "vouchers"), {
        code: `TB-${outcome.toUpperCase()}-${new Date().getTime()}`,
        description: `Reward for ${
          outcome === "cured" ? "being cured of" : "completing"
        } TB treatment`,
        patient_ref: patientRef,
        reward_type: "health_checkup",
        rank_ref: patientData.rank_ref,
        is_redeemed: false,
        issued_at: serverTimestamp(),
        remarks: `🎉 Congratulations on ${
          outcome === "cured" ? "being cured!" : "completing your treatment!"
        }`,
      });

      console.log(
        `🎁 Rewards processed for patient ${patientRef.id}: ${experienceToAdd} exp points`
      );
    } catch (error) {
      console.error("Error handling treatment completion rewards:", error);
    }
  }

  /**
   * Cancel all future reminders for completed treatment
   */
  private async cancelFutureReminders(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<void> {
    try {
      const today = new Date();
      const remindersQuery = query(
        collection(db, COLLECTIONS.REMINDERS),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("due_date", ">=", Timestamp.fromDate(today)),
        where("status", "in", ["Pending", "Sent"])
      );

      const remindersSnapshot = await getDocs(remindersQuery);
      const cancelPromises = remindersSnapshot.docs.map((reminderDoc) =>
        updateDoc(reminderDoc.ref, {
          status: "Cancelled",
          notes: "Treatment completed - reminders no longer needed",
          updated_at: serverTimestamp(),
        })
      );

      await Promise.all(cancelPromises);
      console.log(
        `🔕 Cancelled ${cancelPromises.length} future reminders for completed treatment`
      );
    } catch (error) {
      console.error("Error cancelling future reminders:", error);
    }
  }

  /**
   * Track initial bacteriological confirmation for new lab results
   */
  async trackInitialBacteriologicalConfirmation(
    patientId: string,
    labResultData: {
      testType: "GeneXpert" | "Sputum" | "Smear";
      result: string;
      testDate: Date;
    }
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Check if this is the first positive result for this patient
      const existingResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("patient_ref", "==", patientRef),
        where("test_type", "in", ["GeneXpert", "Sputum", "Smear"]),
        orderBy("test_date", "asc")
      );

      const existingResults = await getDocs(existingResultsQuery);

      // If this is the first positive result, mark as initial confirmation
      if (
        this.isPositiveResult(labResultData.result) &&
        existingResults.empty
      ) {
        const isPulmonaryTB = await this.inferTBTypeFromExistingData(
          patientRef
        );

        await updateDoc(patientRef, {
          initial_bacteriological_confirmation: {
            test_type: labResultData.testType,
            result: labResultData.result,
            confirmation_date: Timestamp.fromDate(labResultData.testDate),
            is_pulmonary: isPulmonaryTB === "pulmonary",
            source: "new_tracking",
          },
          ds_tb_status: "confirmed", // Update status
          updated_at: serverTimestamp(),
        });

        console.log(
          `📝 Initial bacteriological confirmation recorded for patient ${patientId}`
        );
      }
    } catch (error) {
      console.error(
        "Error tracking initial bacteriological confirmation:",
        error
      );
    }
  }

  /**
   * Process follow-up lab results during treatment (DEPRECATED - use enhanced monthly checkup flow)
   *
   * This method is deprecated to prevent creation of basic lab result structures.
   * Lab results should now be created through the enhanced monthly checkup form
   * which includes complete metadata (facility, physician, technologist, etc.)
   */
  async processFollowUpLabResult(
    patientId: string,
    labResultData: {
      testType: "Sputum" | "Smear";
      result: string;
      testDate: Date;
    }
  ): Promise<void> {
    console.warn(
      `⚠️ processFollowUpLabResult is deprecated for patient ${patientId}. ` +
        `Use enhanced monthly checkup form instead to create lab results with complete metadata.`
    );

    // Only perform cure eligibility evaluation if needed
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const activeTreatmentPlan = await this.getActiveTreatmentPlan(patientRef);

      if (activeTreatmentPlan) {
        const treatmentEndDate = activeTreatmentPlan.end_date.toDate();
        const isInLastMonth = this.isInLastMonthOfTreatment(
          labResultData.testDate,
          treatmentEndDate
        );

        if (isInLastMonth) {
          await this.evaluateForCureEligibility(patientId, labResultData);
        }
      }
    } catch (error) {
      console.error("Error in deprecated processFollowUpLabResult:", error);
    }
  }

  /**
   * Evaluate patient for cure eligibility when in last month
   */
  private async evaluateForCureEligibility(
    patientId: string,
    labResultData: any
  ): Promise<void> {
    try {
      const cureEvaluation = await this.evaluatePatientForCure(patientId);

      // Create notification for healthcare workers if cure criteria are met
      if (cureEvaluation.canBeDeclaredCured) {
        await this.notifyHealthcareWorkersForPotentialCure(
          patientId,
          cureEvaluation
        );
      }
    } catch (error) {
      console.error("Error evaluating cure eligibility:", error);
    }
  }

  /**
   * Notify healthcare workers about potential cure
   */
  private async notifyHealthcareWorkersForPotentialCure(
    patientId: string,
    cureEvaluation: any
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientDoc = await getDoc(patientRef);
      const tbCode = patientDoc.data()?.tb_code;

      // Get all healthcare workers
      const healthcareWorkersQuery = query(
        collection(db, USERS_COLLECTION),
        where("user_type", "==", USER_ROLES.HEALTHCARE_WORKER)
      );

      const healthcareWorkersSnap = await getDocs(healthcareWorkersQuery);

      const notificationPromises = healthcareWorkersSnap.docs.map(
        async (workerDoc) => {
          const workerRef = doc(db, USERS_COLLECTION, workerDoc.id);
          try {
            await notificationService.createNotification({
              patient_ref: patientRef,
              tb_code: tbCode,
              triggered_by: "system",
              notification_type: "CURE_EVALUATION" as any,
              notified_user_ref: workerRef,
              message: `🎉 Patient ${tbCode} meets WHO criteria for CURE! Ready for final treatment completion.`,
              status: "Unread",
            });
          } catch (notificationError) {
            console.error(
              `Failed to create cure notification for worker ${workerDoc.id}:`,
              notificationError
            );
          }
        }
      );

      await Promise.all(notificationPromises);
      console.log(
        `🔔 Notified ${notificationPromises.length} healthcare workers about potential cure`
      );
    } catch (error) {
      console.error(
        "Error notifying healthcare workers for potential cure:",
        error
      );
    }
  }
}

export const workflowOrchestrator = new WorkflowOrchestrator();
