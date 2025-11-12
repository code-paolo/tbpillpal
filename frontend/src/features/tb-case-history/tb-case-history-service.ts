import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  updateDoc,
  doc,
  limit,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service"; // Assuming path is correct relative to this new file
import { formatISO } from "date-fns";

export interface TbCaseHistory {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  episode_number: number;
  classification:
    | "new"
    | "relapse"
    | "treatment_after_failure"
    | "treatment_after_lost_to_follow_up"
    | "other";
  diagnosis_date: Timestamp; // Should be Timestamp for Firestore
  treatment_plan_ref: DocumentReference;
  outcome?: string; // e.g., "Cured", "Completed", "Failed", "Lost to follow-up", "Not Evaluated"
  notes?: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

const tbCaseHistoryCollection = collection(db, COLLECTIONS.TB_CASE_HISTORY);

export const tbCaseHistoryService = {
  /**
   * Creates a new entry in the TB case history.
   * Manages episode_number automatically.
   */
  async createCaseHistoryEntry(
    data: Omit<
      TbCaseHistory,
      "id" | "created_at" | "updated_at" | "episode_number"
    >
  ): Promise<string> {
    try {
      // Determine episode_number by counting existing entries for the patient
      const q = query(
        tbCaseHistoryCollection,
        where("patient_ref", "==", data.patient_ref),
        orderBy("episode_number", "desc"),
        limit(1)
      );
      const snapshot = await getDocs(q);
      let newEpisodeNumber = 1;
      if (!snapshot.empty) {
        const lastEpisode = snapshot.docs[0].data() as TbCaseHistory;
        newEpisodeNumber = (lastEpisode.episode_number || 0) + 1;
      }

      const historyData: Omit<TbCaseHistory, "id"> = {
        ...data,
        episode_number: newEpisodeNumber,
        created_at: serverTimestamp() as Timestamp,
        updated_at: serverTimestamp() as Timestamp,
      };

      const docRef = await addDoc(tbCaseHistoryCollection, historyData);

      // Log to patient timeline
      try {
        const diagnosisDateForLog = data.diagnosis_date.toDate();
        const formattedDiagnosisDate = formatISO(diagnosisDateForLog, {
          representation: "date",
        });
        await patientTimelineService.addTimelineEntry({
          patient_ref: data.patient_ref,
          tb_code: data.tb_code,
          info: `New TB Case History (Episode ${newEpisodeNumber}) created. Classification: ${data.classification}. Diagnosis Date: ${formattedDiagnosisDate}. Linked to Plan ID: ${data.treatment_plan_ref.id}. History ID: ${docRef.id}.`,
        });
      } catch (timelineError) {
        console.error(
          "Error logging TB case history creation to timeline:",
          timelineError
        );
      }

      return docRef.id;
    } catch (error) {
      console.error("Error creating TB case history entry:", error);
      throw error;
    }
  },

  /**
   * Updates the outcome of a TB case history entry, typically when a treatment plan concludes.
   * Finds the case history entry linked to the given treatment_plan_ref.
   */
  async updateCaseHistoryOutcome(
    treatment_plan_ref: DocumentReference,
    outcome: string,
    notes?: string
  ): Promise<void> {
    try {
      const q = query(
        tbCaseHistoryCollection,
        where("treatment_plan_ref", "==", treatment_plan_ref),
        limit(1)
      );
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        console.warn(
          `No TB case history found for treatment plan ID: ${treatment_plan_ref.id}. Cannot update outcome.`
        );
        return;
      }

      const caseHistoryDoc = snapshot.docs[0];
      const caseHistoryData = caseHistoryDoc.data() as TbCaseHistory;

      const updateData: Partial<TbCaseHistory> = {
        outcome: outcome,
        updated_at: serverTimestamp() as Timestamp,
      };
      if (notes) {
        updateData.notes = `${
          caseHistoryData.notes ? caseHistoryData.notes + "; " : ""
        }Outcome: ${notes}`;
      }

      await updateDoc(
        doc(tbCaseHistoryCollection, caseHistoryDoc.id),
        updateData
      );

      // Log to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: caseHistoryData.patient_ref,
          tb_code: caseHistoryData.tb_code,
          info: `TB Case History (Episode ${
            caseHistoryData.episode_number
          }) outcome updated to: ${outcome}. Notes: ${
            notes || "N/A"
          }. History ID: ${caseHistoryDoc.id}.`,
        });
      } catch (timelineError) {
        console.error(
          "Error logging TB case history outcome update to timeline:",
          timelineError
        );
      }
    } catch (error) {
      console.error("Error updating TB case history outcome:", error);
      throw error;
    }
  },

  /**
   * Retrieves all TB case history entries for a specific patient.
   */
  async getCaseHistoryForPatient(
    patient_ref: DocumentReference
  ): Promise<TbCaseHistory[]> {
    try {
      const q = query(
        tbCaseHistoryCollection,
        where("patient_ref", "==", patient_ref),
        orderBy("episode_number", "asc") // Show oldest episode first
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as TbCaseHistory),
      }));
    } catch (error) {
      console.error("Error fetching TB case history for patient:", error);
      throw error;
    }
  },

  /**
   * Retrieves a specific TB case history entry by its ID.
   */
  async getCaseHistoryById(id: string): Promise<TbCaseHistory | null> {
    try {
      const docRef = doc(tbCaseHistoryCollection, id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...(docSnap.data() as TbCaseHistory) };
      }
      return null;
    } catch (error) {
      console.error("Error fetching TB case history by ID:", error);
      throw error;
    }
  },

  /**
   * Updates the notes of a previously successful (Cured/Treatment Completed) case history
   * entry when a subsequent relapse is confirmed.
   */
  async updatePreviousCaseOutcomeOnRelapse(
    patient_ref: DocumentReference,
    tb_code: string, // Added tb_code for consistent timeline logging
    newRelapseType: "DR-TB Relapse" | "DS-TB Retreatment" // More specific types
  ): Promise<void> {
    try {
      const q = query(
        tbCaseHistoryCollection,
        where("patient_ref", "==", patient_ref),
        orderBy("episode_number", "desc") // Get the latest episodes first
      );
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        console.warn(
          `No TB case history found for patient: ${patient_ref.id}. Cannot update previous outcome.`
        );
        return;
      }

      let previousSuccessfulCaseUpdated = false;
      for (const caseDoc of snapshot.docs) {
        const caseData = caseDoc.data() as TbCaseHistory;
        // Check if this episode was successfully completed
        if (
          caseData.outcome === "Cured" ||
          caseData.outcome === "Treatment Completed"
        ) {
          const updatedNotes = `${
            caseData.notes ? caseData.notes + "\n" : ""
          }Subsequent Event: Patient confirmed with ${newRelapseType} on ${formatISO(
            new Date(),
            { representation: "date" }
          )}.`;

          await updateDoc(doc(tbCaseHistoryCollection, caseDoc.id), {
            notes: updatedNotes,
            // Consider a more structured field like 'subsequent_events' array if needed
            // subsequent_event_type: newRelapseType,
            // subsequent_event_date: serverTimestamp(),
            updated_at: serverTimestamp() as Timestamp,
          });

          // Log to patient timeline
          try {
            await patientTimelineService.addTimelineEntry({
              patient_ref: patient_ref,
              tb_code: tb_code, // Use the passed tb_code for the current context
              info: `Previous TB Case History (Episode ${caseData.episode_number}, Outcome: ${caseData.outcome}) noted with subsequent ${newRelapseType}. History ID: ${caseDoc.id}.`,
            });
          } catch (timelineError) {
            console.error(
              "Error logging update of previous case outcome to timeline:",
              timelineError
            );
          }
          previousSuccessfulCaseUpdated = true;
          break; // Found and updated the most recent successful case
        }
      }

      if (!previousSuccessfulCaseUpdated) {
        console.warn(
          `No previously 'Cured' or 'Treatment Completed' case history found for patient: ${patient_ref.id} to mark with relapse.`
        );
      }
    } catch (error) {
      console.error(
        "Error updating previous TB case history outcome on relapse:",
        error
      );
      throw error;
    }
  },
};
