import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";
import { notificationService } from "../notifications/notification-service";

export const drTbWorkflowService = {
  /**
   * Processes a rifampicin-resistant GeneXpert result
   * - Updates patient ds_tb_status to dr_tb_detected
   * - Sets referral_status to referred_to_dr_tb_center
   * - Creates a critical notification for healthcare workers
   * - Adds timeline entry about DR-TB detection
   *
   * @param patientRef Reference to patient document
   * @param tbCode Patient's TB code
   * @param resultId Lab result ID that detected rifampicin resistance
   */
  async processRifampicinResistance(
    patientRef: DocumentReference,
    tbCode: string,
    resultId: string
  ) {
    try {
      // 1. Get patient document to check current status
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }

      const patientData = patientDoc.data();

      // 2. Update patient DS-TB status and referral status
      await updateDoc(patientRef, {
        ds_tb_status: "dr_tb_detected",
        referral_status: "referred_to_dr_tb_center",
        updated_at: serverTimestamp(),
      });

      // 3. Add to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: "⚠️ Rifampicin resistance detected. Patient referred to DR-TB center for specialized care.",
        created_at: serverTimestamp(),
      });

      // 4. Create high-priority notifications for healthcare workers
      await notificationService.createNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "CriticalAlert",
        message:
          "CRITICAL: Rifampicin resistance detected for patient. DR-TB workflow initiated.",
        status: "Unread",
      });

      // 5. If patient is on treatment, mark current plan as paused
      if (
        patientData.treatment_phase_status !== "not_started" &&
        patientData.treatment_phase_status !== "completed"
      ) {
        // Get active treatment plan
        const treatmentPlansQuery = await getDocs(
          query(
            collection(db, "treatment_plan"),
            where("patient_ref", "==", patientRef),
            where("status", "==", "Ongoing")
          )
        );

        if (!treatmentPlansQuery.empty) {
          const planDoc = treatmentPlansQuery.docs[0];
          await updateDoc(doc(db, "treatment_plan", planDoc.id), {
            status: "Failed",
            notes: patientData.notes
              ? `${patientData.notes}\nTreatment stopped due to rifampicin resistance detection.`
              : "Treatment stopped due to rifampicin resistance detection.",
            updated_at: serverTimestamp(),
          });
        }
      }

      return {
        success: true,
        message: "DR-TB workflow initiated successfully",
      };
    } catch (error) {
      console.error("Error processing rifampicin resistance:", error);
      throw error;
    }
  },
};
