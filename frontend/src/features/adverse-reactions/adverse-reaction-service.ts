import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  doc,
  updateDoc,
  deleteDoc,
  Timestamp,
  limit,
} from "firebase/firestore";
import { notificationService } from "../notifications/notification-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";

// Define severity types
export type ReactionSeverity = "Mild" | "Moderate" | "Severe";

// Define the AdverseReaction interface
export interface AdverseReaction {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  medication_name: string;
  reaction_description: string;
  severity: ReactionSeverity;
  reported_by: DocumentReference;
  reported_at: Date | Timestamp;
  created_at?: Date | Timestamp;
  updated_at?: Date | Timestamp;
  resolved?: boolean;
  resolution_notes?: string;
  resolution_date?: Date | Timestamp | null;
}

const adverseReactionCollection = collection(db, "adverse_reaction");

export const adverseReactionService = {
  /**
   * Create a new adverse reaction record
   * @param data - The adverse reaction data
   * @returns Promise with the created document ID
   */
  async createAdverseReaction(
    data: Omit<AdverseReaction, "id" | "created_at" | "updated_at">
  ): Promise<string> {
    try {
      const docRef = await addDoc(adverseReactionCollection, {
        ...data,
        resolved: false,
        resolution_notes: null,
        resolution_date: null,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      // Log all adverse reactions to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: data.patient_ref,
          tb_code: data.tb_code,
          info: `Adverse Reaction Reported: ${data.medication_name} - ${data.reaction_description}. Severity: ${data.severity}.`,
        });
      } catch (timelineError) {
        console.error(
          "Error logging adverse reaction to timeline:",
          timelineError
        );
        // Decide if this error should halt execution or just be logged
      }

      // If the reaction is severe, create a critical alert
      if (data.severity === "Severe") {
        try {
          // Create a reference to the adverse reaction
          const reactionRef = doc(db, "adverse_reaction", docRef.id);

          // Notify healthcare workers
          const healthcareWorkersQuery = collection(db, "healthcare_workers");
          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          for (const hwDoc of healthcareWorkersSnapshot.docs) {
            const hwData = hwDoc.data();
            if (hwData.user_ref) {
              const message = `Severe adverse reaction to ${data.medication_name} for patient with TB Code ${data.tb_code}: ${data.reaction_description}`;
              await notificationService.createCriticalAlert(
                data.patient_ref,
                data.tb_code,
                hwData.user_ref,
                "adverse_reaction",
                message,
                reactionRef
              );
            }
          }

          // Notify admins
          const adminsQuery = collection(db, "admin");
          const adminsSnapshot = await getDocs(adminsQuery);

          for (const adminDoc of adminsSnapshot.docs) {
            const adminData = adminDoc.data();
            if (adminData.user_ref) {
              const message = `Severe adverse reaction to ${data.medication_name} for patient with TB Code ${data.tb_code}: ${data.reaction_description}`;
              await notificationService.createCriticalAlert(
                data.patient_ref,
                data.tb_code,
                adminData.user_ref,
                "adverse_reaction",
                message,
                reactionRef
              );
            }
          }

          // The specific "Severe adverse reaction logged" is now handled by the general log above
          // We can remove the old direct addDoc here if the general one is sufficient.
          // For now, let's keep it to ensure no information is lost during refactoring,
          // but ideally, it should be consolidated.
          // Original severe-specific log:
          // await addDoc(collection(db, "patient_timeline"), {
          //   patient_ref: data.patient_ref,
          //   tb_code: data.tb_code,
          //   info: `Severe adverse reaction logged: ${data.medication_name} - ${data.reaction_description}`,
          //   created_at: serverTimestamp(),
          // });
        } catch (notifyError) {
          console.error(
            "Error sending adverse reaction notifications:",
            notifyError
          );
          // Continue execution - don't fail the adverse reaction creation if notifications fail
        }
      }

      return docRef.id;
    } catch (error) {
      console.error("Error creating adverse reaction:", error);
      throw error;
    }
  },

  /**
   * Get an adverse reaction by ID
   * @param id - The document ID
   * @returns Promise with the adverse reaction data
   */
  async getAdverseReactionById(id: string): Promise<AdverseReaction | null> {
    try {
      const docRef = doc(db, "adverse_reaction", id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
        } as AdverseReaction;
      }

      return null;
    } catch (error) {
      console.error("Error getting adverse reaction:", error);
      throw error;
    }
  },

  /**
   * Get adverse reactions by patient reference
   * @param patientRef - The patient document reference
   * @returns Promise with array of adverse reactions
   */
  async getAdverseReactionsByPatient(
    patientRef: DocumentReference
  ): Promise<AdverseReaction[]> {
    try {
      const q = query(
        adverseReactionCollection,
        where("patient_ref", "==", patientRef),
        orderBy("reported_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AdverseReaction[];
    } catch (error) {
      console.error("Error getting adverse reactions by patient:", error);
      throw error;
    }
  },

  /**
   * Get adverse reactions by TB code
   * @param tbCode - The patient's TB code
   * @returns Promise with array of adverse reactions
   */
  async getAdverseReactionsByTbCode(
    tbCode: string
  ): Promise<AdverseReaction[]> {
    try {
      const q = query(
        adverseReactionCollection,
        where("tb_code", "==", tbCode),
        orderBy("reported_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AdverseReaction[];
    } catch (error) {
      console.error("Error getting adverse reactions by TB code:", error);
      throw error;
    }
  },

  /**
   * Update an adverse reaction
   * @param id - The document ID
   * @param data - The data to update
   * @returns Promise void
   */
  async updateAdverseReaction(
    id: string,
    data: Partial<AdverseReaction>
  ): Promise<void> {
    try {
      const docRef = doc(db, "adverse_reaction", id);

      // Get the original record to check if severity is being escalated
      const originalDoc = await getDoc(docRef);
      const wasNotSevere =
        originalDoc.exists() && originalDoc.data().severity !== "Severe";

      // Check if we're updating to severe from a less severe state
      const isNowSevere = data.severity === "Severe" && wasNotSevere;

      await updateDoc(docRef, {
        ...data,
        updated_at: serverTimestamp(),
      });

      // If severity was escalated to "Severe", send critical alerts and log to timeline
      if (isNowSevere) {
        try {
          const updatedDoc = await getDoc(docRef);
          const updatedData = updatedDoc.data() as AdverseReaction;

          // Create critical alerts for the severity escalation
          const healthcareWorkersQuery = collection(db, "healthcare_workers");
          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          for (const hwDoc of healthcareWorkersSnapshot.docs) {
            const hwData = hwDoc.data();
            if (hwData.user_ref) {
              const message = `Adverse reaction severity escalated to SEVERE for ${updatedData.medication_name} - Patient TB Code: ${updatedData.tb_code}`;
              await notificationService.createCriticalAlert(
                updatedData.patient_ref,
                updatedData.tb_code,
                hwData.user_ref,
                "adverse_reaction_escalation",
                message,
                docRef
              );
            }
          }

          // Log the escalation in patient timeline using the service
          await patientTimelineService.addTimelineEntry({
            patient_ref: updatedData.patient_ref,
            tb_code: updatedData.tb_code,
            info: `Adverse reaction severity escalated to SEVERE: ${updatedData.medication_name}. Reaction: ${updatedData.reaction_description}.`,
          });
        } catch (notifyError) {
          console.error(
            "Error sending severity escalation notifications:",
            notifyError
          );
        }
      }
    } catch (error) {
      console.error("Error updating adverse reaction:", error);
      throw error;
    }
  },

  /**
   * Mark an adverse reaction as resolved
   * @param id - The document ID
   * @param resolutionNotes - Notes about the resolution
   * @returns Promise void
   */
  async resolveAdverseReaction(
    id: string,
    resolutionNotes: string
  ): Promise<void> {
    try {
      const docRef = doc(db, "adverse_reaction", id);
      await updateDoc(docRef, {
        resolved: true,
        resolution_notes: resolutionNotes,
        resolution_date: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      // Get the updated document to log the resolution
      const updatedDoc = await getDoc(docRef);
      const updatedData = updatedDoc.data() as AdverseReaction;

      // Log the resolution in patient timeline using the service
      await patientTimelineService.addTimelineEntry({
        patient_ref: updatedData.patient_ref,
        tb_code: updatedData.tb_code,
        info: `Adverse Reaction Resolved: ${updatedData.medication_name} - ${updatedData.reaction_description}. Notes: ${resolutionNotes}.`,
      });
    } catch (error) {
      console.error("Error resolving adverse reaction:", error);
      throw error;
    }
  },

  /**
   * Delete an adverse reaction
   * @param id - The document ID
   * @returns Promise void
   */
  async deleteAdverseReaction(id: string): Promise<void> {
    try {
      const docRef = doc(db, "adverse_reaction", id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting adverse reaction:", error);
      throw error;
    }
  },

  /**
   * Get unresolved adverse reactions for a patient
   * @param patientRef - The patient document reference
   * @returns Promise with array of unresolved adverse reactions
   */
  async getUnresolvedReactionsByPatient(
    patientRef: DocumentReference
  ): Promise<AdverseReaction[]> {
    try {
      const q = query(
        adverseReactionCollection,
        where("patient_ref", "==", patientRef),
        where("resolved", "==", false),
        orderBy("reported_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AdverseReaction[];
    } catch (error) {
      console.error("Error getting unresolved adverse reactions:", error);
      throw error;
    }
  },

  /**
   * Check if a patient has any severe unresolved adverse reactions
   * @param patientRef - The patient document reference
   * @returns Promise with boolean indicating if severe reactions exist
   */
  async hasSevereUnresolvedReactions(
    patientRef: DocumentReference
  ): Promise<boolean> {
    try {
      const q = query(
        adverseReactionCollection,
        where("patient_ref", "==", patientRef),
        where("severity", "==", "Severe"),
        where("resolved", "==", false),
        limit(1)
      );

      const querySnapshot = await getDocs(q);
      return !querySnapshot.empty;
    } catch (error) {
      console.error("Error checking for severe unresolved reactions:", error);
      throw error;
    }
  },
};
