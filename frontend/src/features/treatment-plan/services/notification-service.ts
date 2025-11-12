/**
 * Treatment Plan Notification Service
 * Handles SMS and in-app notifications for treatment plans
 */

import { getDoc, doc, DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { patientNotificationService } from "@/services/patient-notification-service";
import { sendSms } from "@/services/sms-service";
import { treatmentPlanStartMessage } from "@/services/sms-fixed-messages/messages";

export interface NotificationData {
  patientRef: DocumentReference;
  tbCode: string;
  regimenName: string;
  startDate: Date;
  endDate: Date;
}

export const treatmentPlanNotificationService = {
  /**
   * Sends treatment plan start notifications (SMS + In-App)
   */
  async sendTreatmentPlanStartNotification(
    notificationData: NotificationData
  ): Promise<{
    smsStatus: "sent" | "failed" | "skipped";
    notificationStatus: "sent" | "failed" | "skipped";
    errors: string[];
  }> {
    const errors: string[] = [];
    let smsStatus: "sent" | "failed" | "skipped" = "skipped";
    let notificationStatus: "sent" | "failed" | "skipped" = "skipped";

    try {
      // Get patient data
      const patientDoc = await getDoc(notificationData.patientRef);
      if (!patientDoc.exists()) {
        errors.push("Patient not found for notifications");
        return { smsStatus, notificationStatus, errors };
      }

      const patientData = patientDoc.data();
      let patientName = patientData?.first_name;
      let contactNumber = patientData?.contact_number;

      // Get additional data from user document if needed
      if ((!patientName || !contactNumber) && patientData?.user_ref) {
        try {
          const userDocRef = doc(
            db,
            COLLECTIONS.USERS,
            patientData.user_ref.id
          );
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            patientName = patientName || userData.first_name;
            contactNumber = contactNumber || userData.contact_number;
          }
        } catch (userError) {
          errors.push("Failed to get user data: " + userError.message);
        }
      }

      if (patientName && contactNumber) {
        // Format phone number
        let formattedNumber = contactNumber;
        if (contactNumber.startsWith("09")) {
          formattedNumber = "+63" + contactNumber.substring(1);
        }

        const message = treatmentPlanStartMessage(
          patientName,
          notificationData.regimenName,
          notificationData.startDate,
          notificationData.endDate
        );

        // Send SMS
        try {
          await sendSms({
            recipients: [formattedNumber],
            message: message,
          });
          smsStatus = "sent";
          console.log("Treatment plan start SMS sent successfully");
        } catch (smsError) {
          smsStatus = "failed";
          errors.push("SMS sending failed: " + smsError.message);
        }

        // Create In-App Notification
        try {
          await patientNotificationService.createPatientNotification({
            patient_ref: notificationData.patientRef,
            tb_code: notificationData.tbCode,
            notification_type: "treatment_plan_start",
            notification_msg: message,
            trigger_source: "treatment-plan-service",
            notification_isRead: false,
          });
          notificationStatus = "sent";
          console.log("Treatment plan start notification created successfully");
        } catch (notificationError) {
          notificationStatus = "failed";
          errors.push(
            "In-app notification failed: " + notificationError.message
          );
        }
      } else {
        errors.push(
          "Patient name or contact number not available for notifications"
        );
      }
    } catch (error) {
      errors.push("Notification service error: " + error.message);
    }

    return { smsStatus, notificationStatus, errors };
  },

  /**
   * Sends continuation phase notification
   */
  async sendContinuationPhaseNotification(
    notificationData: NotificationData
  ): Promise<{
    smsStatus: "sent" | "failed" | "skipped";
    notificationStatus: "sent" | "failed" | "skipped";
    errors: string[];
  }> {
    // Similar implementation for continuation phase notifications
    // This can be implemented based on specific requirements
    return {
      smsStatus: "skipped",
      notificationStatus: "skipped",
      errors: ["Continuation phase notifications not yet implemented"],
    };
  },

  /**
   * Sends intensive phase extension notification
   */
  async sendIntensiveExtensionNotification(
    notificationData: NotificationData & { reason: string }
  ): Promise<{
    smsStatus: "sent" | "failed" | "skipped";
    notificationStatus: "sent" | "failed" | "skipped";
    errors: string[];
  }> {
    // Similar implementation for extension notifications
    // This can be implemented based on specific requirements
    return {
      smsStatus: "skipped",
      notificationStatus: "skipped",
      errors: ["Extension notifications not yet implemented"],
    };
  },
};
