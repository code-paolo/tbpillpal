import React, {
  createContext,
  useContext,
  ReactNode,
  useState,
  useEffect,
  useMemo,
} from "react";
import { workflowOrchestrator } from "./workflow-orchestrator";
import { db } from "@/lib/firebase"; // Assuming your Firebase setup is here
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  DocumentReference,
  runTransaction,
  writeBatch,
  serverTimestamp,
  limit,
  orderBy,
  setDoc,
} from "firebase/firestore";
import { TreatmentPlan } from "@/features/treatment-plan/treatment-plan-service";
import { toast } from "@/components/ui/use-toast";

export type WorkflowEvent =
  | "PATIENT_REGISTERED"
  | "SCREENING_COMPLETED"
  | "GENEXPERT_RESULT_ADDED"
  | "TREATMENT_PLAN_SUBMITTED"
  | "DRTB_REFERRAL_INITIATED"
  | "PATIENT_DECEASED_STATUS_UPDATED";

export interface WorkflowEventData {
  patientId: string;
  [key: string]: any;
}

// Define PrerequisitesResult inline if not defined elsewhere
interface PrerequisitesResult {
  hasScreening: boolean;
  hasValidGeneXpert: boolean;
  isRifampicinResistant: boolean;
}

// Define LabResult inline if not defined elsewhere or import if available
interface LabResult {
  result?: string;
  is_rifampicin_resistant?: boolean;
  // Add other relevant fields from your LabResult documents
  test_date?: Timestamp; // Assuming test_date is a Firestore Timestamp
}

// Define the orchestrator interface
export interface WorkflowOrchestrator {
  verifyTreatmentPlanPrerequisites: (
    patientId: string
  ) => Promise<PrerequisitesResult>;
  handleDrtbReferral: (patientId: string, referralData: any) => Promise<void>;
  updateCollectionsOnPatientDeceased: (
    patientId: string,
    deceasedDate: Timestamp
  ) => Promise<void>;
  triggerEvent: (
    event: WorkflowEvent,
    data: WorkflowEventData
  ) => Promise<void>;
  // Add other orchestration methods as needed
}

const WorkflowContext = createContext<WorkflowOrchestrator | undefined>(
  undefined
);

interface WorkflowProviderProps {
  children: ReactNode;
}

export const WorkflowProvider: React.FC<WorkflowProviderProps> = ({
  children,
}) => {
  const orchestrator = useMemo((): WorkflowOrchestrator => {
    return {
      verifyTreatmentPlanPrerequisites: async (patientId: string) => {
        console.log(
          "[Workflow] Verifying prerequisites for patientId:",
          patientId,
          "(type:",
          typeof patientId + ")"
        );

        if (typeof patientId !== "string" || patientId.trim() === "") {
          console.error(
            "[Workflow] Invalid patientId received for prerequisite check:",
            patientId
          );
          toast({
            title: "Internal Error",
            description:
              "Patient identifier is missing or invalid for prerequisite check.",
            variant: "destructive",
          });
          return {
            hasScreening: false,
            hasValidGeneXpert: false,
            isRifampicinResistant: false,
          };
        }

        const patientRef = doc(db, "patients", patientId);
        console.log(
          "[Workflow] Created patientRef with path:",
          patientRef ? patientRef.path : "patientRef is null/undefined"
        );

        if (!patientRef || !patientRef.path) {
          // Check if patientRef is valid
          console.error(
            "[Workflow] Failed to create a valid DocumentReference for patientId:",
            patientId,
            "Created patientRef:",
            patientRef
          );
          toast({
            title: "Internal Error",
            description:
              "Failed to create patient reference for prerequisite check.",
            variant: "destructive",
          });
          return {
            hasScreening: false,
            hasValidGeneXpert: false,
            isRifampicinResistant: false,
          };
        }

        let hasScreening = false;
        let hasValidGeneXpert = false;
        let isRifampicinResistant = false;
        try {
          console.log(
            "[Workflow] Querying screening for patientRef path:",
            patientRef.path
          );
          const screeningQuery = query(
            collection(db, "screening"),
            where("patient_ref", "==", patientRef),
            limit(1)
          );
          const screeningSnapshot = await getDocs(screeningQuery);
          hasScreening = !screeningSnapshot.empty;
          console.log(
            "[Workflow] Screening check result - hasScreening:",
            hasScreening
          );

          console.log(
            "[Workflow] Querying lab_results (GeneXpert) for patientRef path:",
            patientRef.path
          );
          const labResultQuery = query(
            collection(db, "lab_results"),
            where("patient_ref", "==", patientRef),
            where("test_type", "==", "GeneXpert"), // Corrected typo: '==" to "=="
            orderBy("test_date", "desc"),
            limit(1)
          );
          const labResultSnapshot = await getDocs(labResultQuery);
          console.log(
            "[Workflow] GeneXpert query executed. Empty:",
            labResultSnapshot.empty
          );
          if (!labResultSnapshot.empty) {
            const geneXpertResult =
              labResultSnapshot.docs[0].data() as LabResult;
            if (
              geneXpertResult.result?.toLowerCase().includes("mtb detected")
            ) {
              hasValidGeneXpert = true;
              if (
                geneXpertResult.is_rifampicin_resistant === true ||
                geneXpertResult.result
                  ?.toLowerCase()
                  .includes("rifampicin resistant")
              ) {
                isRifampicinResistant = true;
                hasValidGeneXpert = false;
              }
            } else {
              hasValidGeneXpert = false;
            }
          }
        } catch (error) {
          console.error("Error verifying prerequisites:", error);
          toast({
            title: "Error",
            description: "Could not verify patient prerequisites.",
            variant: "destructive",
          });
          return {
            hasScreening: false,
            hasValidGeneXpert: false,
            isRifampicinResistant: false,
          };
        }
        return { hasScreening, hasValidGeneXpert, isRifampicinResistant };
      },

      handleDrtbReferral: async (patientId, referralData) => {
        console.log(
          "Handling DR-TB Referral for patient:",
          patientId,
          "with data:",
          referralData
        );
        const patientRef = doc(db, "patients", patientId);
        try {
          await runTransaction(db, async (transaction) => {
            const referralRef = doc(collection(db, "drtb_referrals"));
            transaction.set(referralRef, {
              patient_ref: patientRef,
              tb_code: referralData.tb_code,
              referral_date: serverTimestamp(),
              referred_by: doc(db, `users/${referralData.referred_by_id}`),
              referral_reason: referralData.reason,
              facility_name: referralData.facility_name,
              status: "PendingConfirmation",
            });
          });
          toast({
            title: "Success",
            description: "Patient referred to DR-TB center successfully.",
          });
        } catch (error) {
          console.error("Error in DR-TB referral transaction:", error);
          toast({
            title: "Referral Error",
            description: "Failed to complete DR-TB referral process.",
            variant: "destructive",
          });
          throw error;
        }
      },

      updateCollectionsOnPatientDeceased: async (patientId, deceasedDate) => {
        console.log(
          `Starting cascade update for deceased patient: ${patientId}`
        );
        const batch = writeBatch(db);
        const patientRef = doc(db, "patients", patientId);
        try {
          batch.update(patientRef, {
            status: "Deceased",
            deceased_date: deceasedDate,
          });
          const plansQuery = query(
            collection(db, "treatment_plans"),
            where("patient_ref", "==", patientRef),
            where("status", "==", "Ongoing")
          );
          const plansSnapshot = await getDocs(plansQuery);
          plansSnapshot.forEach((planDoc) => {
            batch.update(planDoc.ref, {
              status: "CancelledDueToDeath",
              end_date: deceasedDate,
            });
          });
          const remindersQuery = query(
            collection(db, "reminders"),
            where("patient_ref", "==", patientRef),
            where("status", "in", ["Pending", "Sent"])
          );
          const remindersSnapshot = await getDocs(remindersQuery);
          remindersSnapshot.forEach((reminderDoc) => {
            batch.update(reminderDoc.ref, { status: "CancelledDueToDeath" });
          });
          const medicationIntakeQuery = query(
            collection(db, "medication_intake"),
            where("patient_ref", "==", patientRef),
            where("adherence_status", "==", "Pending")
          );
          const intakeSnapshot = await getDocs(medicationIntakeQuery);
          intakeSnapshot.forEach((intakeDoc) => {
            batch.update(intakeDoc.ref, {
              adherence_status: "CancelledDueToDeath",
            });
          });
          const timelineEntryRef = doc(collection(db, "patient_timeline"));
          batch.set(timelineEntryRef, {
            patient_ref: patientRef,
            tb_code: (await getDoc(patientRef)).data()?.tb_code || "N/A",
            info: `Patient status updated to Deceased on ${deceasedDate
              .toDate()
              .toLocaleDateString()}. Associated records updated.`,
            created_at: serverTimestamp(),
            event_type: "PATIENT_STATUS_UPDATE",
          });
          await batch.commit();
          toast({
            title: "Success",
            description:
              "Patient status updated to Deceased and related records handled.",
          });
          console.log(
            `Cascade update for deceased patient ${patientId} completed.`
          );
        } catch (error) {
          console.error(
            "Error updating collections on patient deceased:",
            error
          );
          toast({
            title: "Update Error",
            description: "Failed to update all records for deceased patient.",
            variant: "destructive",
          });
          throw error;
        }
      },
      // Implementation for triggerEvent
      triggerEvent: async (event: WorkflowEvent, data: WorkflowEventData) => {
        console.log(`Workflow Event Triggered: ${event}`, data);
        // Example: Basic logging or a simple Firestore write
        try {
          const eventLogRef = doc(collection(db, "workflow_events_log"));
          await setDoc(eventLogRef, {
            event_type: event,
            event_data: data,
            triggered_at: serverTimestamp(),
          });
          console.log(`Event ${event} logged for patient ${data.patientId}`);

          // Add specific logic for events if needed here, e.g., creating notifications
          if (event === "TREATMENT_PLAN_SUBMITTED") {
            // Placeholder: notify someone
            // await addDoc(collection(db, "notifications"), { ... });
          }
        } catch (error) {
          console.error(`Error handling workflow event ${event}:`, error);
          toast({
            title: "Workflow Error",
            description: `Failed to process event ${event}.`,
            variant: "destructive",
          });
        }
      },
    };
  }, []);

  return (
    <WorkflowContext.Provider value={orchestrator}>
      {children}
    </WorkflowContext.Provider>
  );
};

// Custom hook to use the workflow orchestrator
export const useWorkflow = (): WorkflowOrchestrator => {
  const context = useContext(WorkflowContext);
  if (context === undefined) {
    throw new Error("useWorkflow must be used within a WorkflowProvider");
  }
  return context;
};
