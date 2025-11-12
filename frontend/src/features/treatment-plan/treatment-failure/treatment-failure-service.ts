/**
 * Treatment Failure Service
 *
 * Handles the logic for managing TB treatment failures and the associated
 * referral workflows for patients requiring specialized care.
 */
import { DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  doc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  addDoc,
  collection,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";
import { createMonthlyCheckupProgressEntry } from "../../patient-progress/services/patient-progress-service";
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import { treatmentFailureMessage } from "@/services/sms-fixed-messages/messages";

interface ReferralData {
  patient_ref: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  treatment_plan_ref: DocumentReference;
  tb_code: string;
  referral_date: Date;
  referral_reason: string;
  referral_type:
    | "drug_resistance"
    | "treatment_failure"
    | "adverse_reaction"
    | "specialized_care";
  receiving_facility: string;
  priority: "High" | "Medium" | "Low";
  status: "Pending" | "Approved" | "Denied" | "Completed";
  recommended_actions?: string[];
  additional_notes?: string;
}

interface DrugResistanceTestingInfo {
  test_requested: boolean;
  test_type: string;
  request_date: Date;
  priority: string;
  reason: string;
  previous_treatment_history?: string;
  current_medications?: string[];
}

export const treatmentFailureService = {
  /**
   * Marks a treatment plan as failed due to persistent positive sputum results
   * or other clinical indicators
   *
   * @param treatmentPlanId ID of the treatment plan to mark as failed
   * @param patientRef Reference to the patient document
   * @param tbCode Patient's TB code
   * @param failureDate Date when treatment failure was determined
   * @param reason Reason for treatment failure
   * @returns Result of the operation
   */
  async markTreatmentFailure(
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    failureDate: Date,
    reason: string
  ): Promise<{ success: boolean; message: string; referralId?: string }> {
    try {
      console.log(
        `Marking treatment plan ${treatmentPlanId} as failed: ${reason}`
      );

      // Get treatment plan details
      const treatmentPlanRef = doc(
        db,
        COLLECTIONS.TREATMENT_PLAN,
        treatmentPlanId
      );
      const treatmentPlanDoc = await getDoc(treatmentPlanRef);
      if (!treatmentPlanDoc.exists()) {
        throw new Error("Treatment plan not found");
      }
      const treatmentPlan = treatmentPlanDoc.data();

      // Update the treatment plan status with detailed failure information
      const failureDetails = {
        reason,
        failure_date: Timestamp.fromDate(failureDate),
        requires_drug_resistance_testing: true,
        requires_specialized_care: true,
      };

      await updateDoc(treatmentPlanRef, {
        status: "Failed",
        outcome: "Treatment Failure",
        failure_details: failureDetails,
        end_date: Timestamp.fromDate(failureDate),
        notes: `Treatment failed: ${reason}`,
        updated_at: serverTimestamp(),
      });

      // Log to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Treatment failure detected on ${failureDate.toDateString()}: ${reason}`,
        event_type: "treatment_failure",
        event_data: {
          failure_reason: reason,
          failure_date: failureDate,
          treatment_plan_id: treatmentPlanId,
        },
      });

      // Create patient progress entry for treatment failure
      try {
        console.log("📊 Creating patient progress entry for treatment failure");

        const checkupAssessmentData = {
          symptom_review: `Treatment failure: ${reason}`,
          side_effects: "",
          lab_results_summary:
            "Treatment failure detected - requires specialized care",
          checkup_completed: true,
        };

        // Get patient ID from reference
        const patientId = patientRef.id;

        await createMonthlyCheckupProgressEntry(
          patientId,
          patientRef,
          tbCode,
          checkupAssessmentData,
          failureDate
        );
        console.log("✅ Treatment failure progress entry created successfully");
      } catch (progressError) {
        console.error(
          "❌ Error creating treatment failure progress entry:",
          progressError
        );
        // Don't throw - we don't want to fail the treatment failure process
      }

      // Update patient record
      await updateDoc(patientRef, {
        treatment_status: "Failed",
        risk_category: "High",
        requires_specialized_care: true,
        updated_at: serverTimestamp(),
      });

      // Mark all treatment phases as Completed
      const phasesQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PHASES),
        where("patient_ref", "==", patientRef),
        where("treatment_plan_ref", "==", treatmentPlanRef)
      );

      // Get all phases for this patient's treatment plan
      const phasesSnapshot = await getDocs(phasesQuery);

      // Update each phase to Completed status
      if (!phasesSnapshot.empty) {
        const updatePromises = phasesSnapshot.docs.map((phaseDoc) =>
          updateDoc(phaseDoc.ref, {
            status: "Completed",
            treatment_status: "Completed",
            completed_at: serverTimestamp(),
            completion_reason: "treatment_failure",
          })
        );

        await Promise.all(updatePromises);
        console.log(
          `Marked ${phasesSnapshot.size} treatment phases as Completed due to treatment failure`
        );
      }

      // Create drug resistance testing request
      await this.createDrugResistanceTestingRequest(
        patientRef,
        treatmentPlanRef,
        tbCode,
        failureDate,
        reason,
        treatmentPlan.healthcare_worker_ref
      );

      // Create referral to specialized DR-TB center
      const referralId = await this.createDrTbReferral(
        patientRef,
        treatmentPlanRef,
        tbCode,
        failureDate,
        reason,
        treatmentPlan.healthcare_worker_ref
      );

      // Send SMS notification about treatment failure
      try {
        // Get patient data
        const patientDoc = await getDoc(patientRef);
        if (patientDoc.exists()) {
          const patientData = patientDoc.data();
          if (patientData.user_ref && patientData.contact_number) {
            const userDoc = await getDoc(patientData.user_ref);
            if (userDoc.exists()) {
              const userData = userDoc.data();
              const patientName = `${(userData as any).first_name || ""} ${
                (userData as any).last_name || ""
              }`.trim();

              // Send SMS
              await sendSms({
                recipients: [patientData.contact_number],
                message: treatmentFailureMessage(
                  patientName,
                  reason,
                  "Regional DR-TB Referral Center"
                ),
              });

              console.log("✅ Treatment failure SMS notification sent");

              // Create in-app notification
              await patientNotificationService.createPatientNotification({
                patient_ref: patientRef,
                tb_code: tbCode,
                notification_type: "treatment_failure",
                notification_msg: `Important: Your TB treatment requires adjustment. A referral has been created to specialized care. Your healthcare worker will contact you soon.`,
                trigger_source: "treatment_failure_service",
                notification_isRead: false,
              });

              console.log("✅ Treatment failure in-app notification created");
            }
          }
        }
      } catch (notificationError) {
        console.error(
          "❌ Error sending treatment failure notifications:",
          notificationError
        );
        // Don't throw - we don't want to fail the treatment failure process
      }

      return {
        success: true,
        message:
          "Treatment marked as failed. Referral to DR-TB center created and drug resistance testing scheduled.",
        referralId,
      };
    } catch (error) {
      console.error("Error marking treatment failure:", error);
      return {
        success: false,
        message: `Failed to mark treatment failure: ${error.message}`,
      };
    }
  },

  /**
   * Creates a request for drug resistance testing
   *
   * @param patientRef Reference to the patient document
   * @param treatmentPlanRef Reference to the treatment plan document
   * @param tbCode Patient's TB code
   * @param requestDate Date of the request
   * @param reason Reason for the request
   * @param healthcareWorkerRef Reference to the healthcare worker
   * @returns ID of the created request
   */
  async createDrugResistanceTestingRequest(
    patientRef: DocumentReference,
    treatmentPlanRef: DocumentReference,
    tbCode: string,
    requestDate: Date,
    reason: string,
    healthcareWorkerRef: DocumentReference
  ): Promise<string> {
    try {
      // Prepare the testing request
      const testingInfo: DrugResistanceTestingInfo = {
        test_requested: true,
        test_type: "GeneXpert MTB/RIF",
        request_date: requestDate,
        priority: "High",
        reason: `Treatment failure: ${reason}`,
      };

      // Create lab request document
      const labRequestRef = await addDoc(
        collection(db, COLLECTIONS.LAB_RESULTS),
        {
          patient_ref: patientRef,
          tb_code: tbCode,
          treatment_plan_ref: treatmentPlanRef,
          test_type: "GeneXpert MTB/RIF",
          test_name: "Drug Resistance Testing",
          request_date: Timestamp.fromDate(requestDate),
          priority: "High",
          status: "Requested",
          reason: `Treatment failure: ${reason}`,
          healthcare_worker_ref: healthcareWorkerRef,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          is_drug_resistance_test: true,
        }
      );

      // Add to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Drug resistance testing requested due to treatment failure`,
        event_type: "lab_test_requested",
        event_data: {
          test_type: "Drug Resistance Testing",
          reason: reason,
          lab_request_id: labRequestRef.id,
        },
      });

      // Create a reminder for the lab test
      const reminderDate = new Date(requestDate);
      reminderDate.setDate(reminderDate.getDate() + 1); // Next day reminder

      await addDoc(collection(db, COLLECTIONS.REMINDERS), {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "LabTest",
        due_date: Timestamp.fromDate(reminderDate),
        title: "Urgent: Drug Resistance Test Required",
        notes: `Patient with treatment failure requires drug resistance testing. High priority.`,
        status: "Pending",
        priority: "High",
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        healthcare_worker_ref: healthcareWorkerRef,
        related_lab_request: labRequestRef.id,
      });

      return labRequestRef.id;
    } catch (error) {
      console.error("Error creating drug resistance testing request:", error);
      throw new Error(
        `Failed to create drug resistance testing request: ${error.message}`
      );
    }
  },

  /**
   * Creates a referral to a DR-TB specialized care center
   *
   * @param patientRef Reference to the patient document
   * @param treatmentPlanRef Reference to the treatment plan document
   * @param tbCode Patient's TB code
   * @param referralDate Date of the referral
   * @param reason Reason for the referral
   * @param healthcareWorkerRef Reference to the healthcare worker
   * @returns ID of the created referral
   */
  async createDrTbReferral(
    patientRef: DocumentReference,
    treatmentPlanRef: DocumentReference,
    tbCode: string,
    referralDate: Date,
    reason: string,
    healthcareWorkerRef: DocumentReference
  ): Promise<string> {
    try {
      // Get patient details
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }
      const patientData = patientDoc.data();

      // Get healthcare worker details for facility information
      const hwDoc = await getDoc(healthcareWorkerRef);
      const hwData = hwDoc.exists() ? hwDoc.data() : {};

      // Prepare the referral data
      const referralData: ReferralData = {
        patient_ref: patientRef,
        healthcare_worker_ref: healthcareWorkerRef,
        treatment_plan_ref: treatmentPlanRef,
        tb_code: tbCode,
        referral_date: referralDate,
        referral_reason: `Treatment failure: ${reason}`,
        referral_type: "drug_resistance",
        receiving_facility: "Regional DR-TB Referral Center",
        priority: "High",
        status: "Pending",
        recommended_actions: [
          "Comprehensive drug resistance profile",
          "Evaluation for MDR-TB treatment regimen",
          "Clinical assessment by DR-TB specialist",
        ],
        additional_notes: `Patient experienced treatment failure after following standard regimen. Suspected drug-resistant TB. Reason: ${reason}`,
      };

      // Create the referral document
      const referralRef = await addDoc(
        collection(db, COLLECTIONS.DR_TB_REFERRALS),
        {
          ...referralData,
          referral_date: Timestamp.fromDate(referralDate),
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          referring_facility: hwData.facility || "TB DOTS Clinic",
          patient_name: patientData.user_ref
            ? await this.getPatientName(patientData.user_ref)
            : "Unknown",
          patient_contact: patientData.contact_number || "Not available",
          referral_status_history: [
            {
              status: "Pending",
              date: Timestamp.fromDate(referralDate),
              updated_by: healthcareWorkerRef,
              notes: "Initial referral created",
            },
          ],
        }
      );

      // Add to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Referred to DR-TB center due to treatment failure`,
        event_type: "referral_created",
        event_data: {
          referral_id: referralRef.id,
          referral_type: "drug_resistance",
          reason: reason,
          receiving_facility: referralData.receiving_facility,
        },
      });

      // Create a reminder for following up on the referral
      const followupDate = new Date(referralDate);
      followupDate.setDate(followupDate.getDate() + 3); // 3-day follow-up

      await addDoc(collection(db, COLLECTIONS.REMINDERS), {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "ReferralFollowUp",
        due_date: Timestamp.fromDate(followupDate),
        title: "Follow up on DR-TB Center Referral",
        notes: `Follow up on referral for treatment failure patient. Confirm appointment was scheduled with DR-TB center.`,
        status: "Pending",
        priority: "High",
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        healthcare_worker_ref: healthcareWorkerRef,
        related_referral: referralRef.id,
      });

      return referralRef.id;
    } catch (error) {
      console.error("Error creating DR-TB referral:", error);
      throw new Error(`Failed to create DR-TB referral: ${error.message}`);
    }
  },

  /**
   * Gets a patient's full name from their user reference
   *
   * @param userRef Reference to the user document
   * @returns Full name of the patient
   */
  async getPatientName(userRef: DocumentReference): Promise<string> {
    try {
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const userData = userDoc.data();
        return `${userData.first_name || ""} ${userData.last_name || ""}`;
      }
      return "Unknown Patient";
    } catch (error) {
      console.error("Error fetching patient name:", error);
      return "Unknown Patient";
    }
  },

  /**
   * Updates the status of a DR-TB referral
   *
   * @param referralId ID of the referral to update
   * @param newStatus New status for the referral
   * @param updatedByRef Reference to the user who updated the status
   * @param notes Additional notes about the status update
   * @returns Result of the operation
   */
  async updateReferralStatus(
    referralId: string,
    newStatus: "Pending" | "Approved" | "Denied" | "Completed",
    updatedByRef: DocumentReference,
    notes?: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const referralRef = doc(db, COLLECTIONS.DR_TB_REFERRALS, referralId);
      const referralDoc = await getDoc(referralRef);

      if (!referralDoc.exists()) {
        return { success: false, message: "Referral not found" };
      }

      const referralData = referralDoc.data();
      const statusHistory = referralData.referral_status_history || [];

      // Add new status to history
      statusHistory.push({
        status: newStatus,
        date: serverTimestamp(),
        updated_by: updatedByRef,
        notes: notes || `Status updated to ${newStatus}`,
      });

      // Update the referral document
      await updateDoc(referralRef, {
        status: newStatus,
        referral_status_history: statusHistory,
        updated_at: serverTimestamp(),
      });

      // Add to patient timeline
      await patientTimelineService.addTimelineEntry({
        patient_ref: referralData.patient_ref,
        tb_code: referralData.tb_code,
        info: `DR-TB referral status updated to ${newStatus}`,
        event_type: "referral_status_updated",
        event_data: {
          referral_id: referralId,
          new_status: newStatus,
          notes: notes,
        },
      });

      // For approved referrals, create additional reminders for patient follow-up
      if (newStatus === "Approved") {
        const appointmentDate = new Date();
        appointmentDate.setDate(appointmentDate.getDate() + 7); // Assume appointment in 1 week

        await addDoc(collection(db, COLLECTIONS.REMINDERS), {
          patient_ref: referralData.patient_ref,
          tb_code: referralData.tb_code,
          reminder_type: "SpecialistAppointment",
          due_date: Timestamp.fromDate(appointmentDate),
          title: "DR-TB Specialist Appointment",
          notes: `Appointment at ${referralData.receiving_facility} for specialized DR-TB evaluation`,
          status: "Pending",
          priority: "High",
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
          healthcare_worker_ref: referralData.healthcare_worker_ref,
          related_referral: referralId,
        });
      }

      return {
        success: true,
        message: `Referral status successfully updated to ${newStatus}`,
      };
    } catch (error) {
      console.error("Error updating referral status:", error);
      return {
        success: false,
        message: `Failed to update referral status: ${error.message}`,
      };
    }
  },
};
