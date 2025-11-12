import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  doc,
  Timestamp,
  DocumentReference,
  serverTimestamp,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { TBCaseHistory } from "@/features/common/types/models";

const TB_CASE_HISTORY_COLLECTION = "tb_case_history";
const TREATMENT_PLANS_COLLECTION = "treatment_plans";

interface TBCaseHistoryData extends TBCaseHistory {
  id: string;
  treatment_plan_details?: {
    start_date: Timestamp;
    end_date: Timestamp;
    status: string;
    regimen_name: string;
  };
}

interface TreatmentPlanData {
  start_date: Timestamp;
  end_date: Timestamp;
  status: string;
  regimen_ref?: DocumentReference;
}

interface RegimenData {
  name: string;
}

export const tbCaseHistoryService = {
  /**
   * Get TB case history for a patient
   */
  async getPatientTBCaseHistory(
    patientId: string
  ): Promise<TBCaseHistoryData[]> {
    try {
      const patientRef = doc(db, "patients", patientId);
      const q = query(
        collection(db, TB_CASE_HISTORY_COLLECTION),
        where("patient_ref", "==", patientRef),
        orderBy("episode_number", "desc")
      );

      const snapshot = await getDocs(q);
      const histories: TBCaseHistoryData[] = [];

      // Process each history record
      for (const historyDoc of snapshot.docs) {
        const historyData = historyDoc.data() as TBCaseHistory;

        // Fetch treatment plan details
        let treatmentPlanDetails = undefined;

        if (historyData.treatment_plan_ref) {
          try {
            const planDoc = await getDoc(historyData.treatment_plan_ref);
            if (planDoc.exists()) {
              const planData = planDoc.data() as TreatmentPlanData;

              // Fetch regimen details if available
              let regimenName = "Standard TB Regimen";
              if (planData.regimen_ref) {
                const regimenDoc = await getDoc(planData.regimen_ref);
                if (regimenDoc.exists()) {
                  regimenName = (regimenDoc.data() as RegimenData).name;
                }
              }

              treatmentPlanDetails = {
                start_date: planData.start_date,
                end_date: planData.end_date,
                status: planData.status,
                regimen_name: regimenName,
              };
            }
          } catch (err) {
            console.error("Error fetching treatment plan details:", err);
          }
        }

        histories.push({
          ...historyData,
          id: historyDoc.id,
          treatment_plan_details: treatmentPlanDetails,
        });
      }

      return histories;
    } catch (err) {
      console.error("Error fetching TB case history:", err);
      throw new Error("Failed to get TB case history");
    }
  },

  /**
   * Get TB case history by TB code
   */
  async getTBCaseHistoryByTBCode(tbCode: string): Promise<TBCaseHistoryData[]> {
    try {
      const q = query(
        collection(db, TB_CASE_HISTORY_COLLECTION),
        where("tb_code", "==", tbCode),
        orderBy("episode_number", "desc")
      );

      const snapshot = await getDocs(q);
      const histories: TBCaseHistoryData[] = [];

      // Process each history record
      for (const historyDoc of snapshot.docs) {
        const historyData = historyDoc.data() as TBCaseHistory;

        // Fetch treatment plan details
        let treatmentPlanDetails = undefined;

        if (historyData.treatment_plan_ref) {
          try {
            const planDoc = await getDoc(historyData.treatment_plan_ref);
            if (planDoc.exists()) {
              const planData = planDoc.data() as TreatmentPlanData;

              // Fetch regimen details if available
              let regimenName = "Standard TB Regimen";
              if (planData.regimen_ref) {
                const regimenDoc = await getDoc(planData.regimen_ref);
                if (regimenDoc.exists()) {
                  regimenName = (regimenDoc.data() as RegimenData).name;
                }
              }

              treatmentPlanDetails = {
                start_date: planData.start_date,
                end_date: planData.end_date,
                status: planData.status,
                regimen_name: regimenName,
              };
            }
          } catch (err) {
            console.error("Error fetching treatment plan details:", err);
          }
        }

        histories.push({
          ...historyData,
          id: historyDoc.id,
          treatment_plan_details: treatmentPlanDetails,
        });
      }

      return histories;
    } catch (err) {
      console.error("Error fetching TB case history by TB code:", err);
      throw new Error("Failed to get TB case history");
    }
  },

  /**
   * Create a new TB case history entry
   */
  async createTBCaseHistory(
    data: Omit<TBCaseHistory, "created_at">
  ): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, TB_CASE_HISTORY_COLLECTION), {
        ...data,
        created_at: serverTimestamp(),
      });

      return docRef.id;
    } catch (err) {
      console.error("Error creating TB case history:", err);
      throw new Error("Failed to create TB case history");
    }
  },

  /**
   * Update a TB case history entry
   */
  async updateTBCaseHistory(
    id: string,
    data: Partial<Omit<TBCaseHistory, "created_at">>
  ): Promise<void> {
    try {
      const docRef = doc(db, TB_CASE_HISTORY_COLLECTION, id);
      await updateDoc(docRef, data);
    } catch (err) {
      console.error("Error updating TB case history:", err);
      throw new Error("Failed to update TB case history");
    }
  },

  /**
   * Get the latest TB case history for a patient
   */
  async getLatestTBCaseHistory(
    patientId: string
  ): Promise<TBCaseHistoryData | null> {
    try {
      const histories = await this.getPatientTBCaseHistory(patientId);
      return histories.length > 0 ? histories[0] : null;
    } catch (err) {
      console.error("Error fetching latest TB case history:", err);
      throw new Error("Failed to get latest TB case history");
    }
  },
};
