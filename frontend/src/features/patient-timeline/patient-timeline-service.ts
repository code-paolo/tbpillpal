import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";

export interface PatientTimelineEntryData {
  patient_ref: DocumentReference;
  tb_code: string;
  info: string;
  event_type?: string;
  event_data?: Record<string, any>;
}

export const patientTimelineService = {
  /**
   * Adds a new entry to the patient's timeline.
   * @param data - The timeline entry data.
   * @returns Promise with the created document ID.
   */
  async addTimelineEntry(data: PatientTimelineEntryData): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, "patient_timeline"), {
        ...data,
        created_at: serverTimestamp(),
      });
      console.log("Patient timeline entry added:", docRef.id, data.info);
      return docRef.id;
    } catch (error) {
      console.error("Error adding to patient timeline:", error, data);
      // Depending on the importance of the audit trail,
      // you might want to re-throw the error or handle it more explicitly.
      // For now, re-throwing to make issues visible.
      throw error;
    }
  },
};
