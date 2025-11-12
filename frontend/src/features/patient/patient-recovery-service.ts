import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  limit,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// Recovery journey entry interface
export interface RecoveryJourneyEntry {
  id?: string;
  patient_ref: DocumentReference;
  tb_code: string;
  recovery_score: number;
  recovery_subject: string;
  recovery_description: string;
  created_at: Date | Timestamp;
}

// Collection reference
const RECOVERY_JOURNEY_COLLECTION = "patient_recovery_journey";

/**
 * Service for managing patient recovery journey
 */
export const patientRecoveryService = {
  /**
   * Add a new recovery journey entry
   */
  async addRecoveryEntry(
    entry: Omit<RecoveryJourneyEntry, "id" | "created_at">
  ): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, RECOVERY_JOURNEY_COLLECTION), {
        ...entry,
        created_at: serverTimestamp(),
      });

      return docRef.id;
    } catch (error) {
      console.error("Error adding recovery entry:", error);
      throw new Error("Failed to add recovery journey entry");
    }
  },

  /**
   * Get all recovery journey entries for a patient
   */
  async getPatientRecoveryJourney(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<RecoveryJourneyEntry[]> {
    try {
      const q = query(
        collection(db, RECOVERY_JOURNEY_COLLECTION),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as RecoveryJourneyEntry[];
    } catch (error) {
      console.error("Error getting recovery journey:", error);
      throw new Error("Failed to retrieve recovery journey");
    }
  },

  /**
   * Get the latest recovery entry for a patient
   */
  async getLatestRecoveryEntry(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<RecoveryJourneyEntry | null> {
    try {
      const q = query(
        collection(db, RECOVERY_JOURNEY_COLLECTION),
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limit(1)
      );

      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return null;
      }

      const doc = querySnapshot.docs[0];

      return {
        id: doc.id,
        ...doc.data(),
      } as RecoveryJourneyEntry;
    } catch (error) {
      console.error("Error getting latest recovery entry:", error);
      throw new Error("Failed to retrieve latest recovery entry");
    }
  },

  /**
   * Create a recovery milestone entry
   */
  async createMilestone(
    patientRef: DocumentReference,
    tbCode: string,
    milestone: string,
    description: string,
    score: number
  ): Promise<string> {
    try {
      return await this.addRecoveryEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        recovery_score: score,
        recovery_subject: milestone,
        recovery_description: description,
      });
    } catch (error) {
      console.error("Error creating milestone:", error);
      throw new Error("Failed to create recovery milestone");
    }
  },

  /**
   * Get the average recovery score for a patient
   */
  async getAverageRecoveryScore(
    patientRef: DocumentReference,
    tbCode: string
  ): Promise<number> {
    try {
      const entries = await this.getPatientRecoveryJourney(patientRef, tbCode);

      if (entries.length === 0) {
        return 0;
      }

      const totalScore = entries.reduce(
        (sum, entry) => sum + entry.recovery_score,
        0
      );
      return totalScore / entries.length;
    } catch (error) {
      console.error("Error calculating average recovery score:", error);
      throw new Error("Failed to calculate average recovery score");
    }
  },

  /**
   * Get predefined recovery milestone subjects
   */
  getRecoveryMilestoneSubjects(): string[] {
    return [
      "Initial Treatment Response",
      "Symptom Improvement",
      "Weight Gain",
      "Medication Adherence",
      "Lab Result Improvement",
      "Mental Health",
      "Physical Activity",
      "Social Support",
      "Treatment Phase Completion",
      "Overall Well-being",
    ];
  },
};

/**
 * Predefined recovery journey milestones
 */
export const RECOVERY_MILESTONES = {
  TREATMENT_START: {
    subject: "Initial Treatment Response",
    description:
      "Patient has started treatment and is responding well to initial medication.",
    defaultScore: 3,
  },
  SYMPTOMS_IMPROVING: {
    subject: "Symptom Improvement",
    description:
      "Patient reports improvement in symptoms (cough, fever, fatigue).",
    defaultScore: 4,
  },
  WEIGHT_GAIN: {
    subject: "Weight Gain",
    description: "Patient has achieved significant weight gain.",
    defaultScore: 4,
  },
  PERFECT_ADHERENCE: {
    subject: "Medication Adherence",
    description:
      "Patient has maintained perfect medication adherence for 30 days.",
    defaultScore: 5,
  },
  LAB_IMPROVEMENT: {
    subject: "Lab Result Improvement",
    description: "Patient's laboratory tests show significant improvement.",
    defaultScore: 4,
  },
  INTENSIVE_PHASE_COMPLETE: {
    subject: "Treatment Phase Completion",
    description:
      "Patient has successfully completed the intensive phase of treatment.",
    defaultScore: 5,
  },
  TREATMENT_COMPLETE: {
    subject: "Treatment Phase Completion",
    description:
      "Patient has successfully completed the full course of treatment.",
    defaultScore: 5,
  },
};
