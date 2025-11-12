import {
  collection,
  addDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

export interface PatientNotificationData {
  patient_ref: DocumentReference;
  tb_code: string;
  notification_type: string;
  notification_msg: string;
  trigger_source: string; // e.g., 'patient-form', 'screening-form'
  notification_isRead: boolean;
  // created_at and updated_at will be handled by serverTimestamp
}

export interface PatientNotification extends PatientNotificationData {
  id: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

// Interface for monthly checkup rescheduling notification parameters
export interface MonthlyCheckupReschedulingNotificationParams {
  patient_ref: DocumentReference;
  tb_code: string;
  checkupMonth: number | string;
  originalDate: Date;
  newDate: Date;
  reason: string;
}

class PatientNotificationService {
  private patientNotificationsCollection = collection(
    db,
    COLLECTIONS.PATIENT_NOTIFICATIONS
  );

  async createPatientNotification(
    data: PatientNotificationData
  ): Promise<string> {
    try {
      const docRef = await addDoc(this.patientNotificationsCollection, {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      console.log("Patient notification created successfully:", docRef.id);
      return docRef.id;
    } catch (error) {
      console.error("Error creating patient notification:", error);
      throw new Error("Failed to create patient notification.");
    }
  }

  /**
   * Creates a patient notification for monthly checkup rescheduling.
   *
   * @param params The rescheduling notification parameters
   * @returns A promise that resolves with the notification document ID
   * @throws Will throw an error if notification creation fails
   */
  async createMonthlyCheckupReschedulingNotification({
    patient_ref,
    tb_code,
    checkupMonth,
    originalDate,
    newDate,
    reason,
  }: MonthlyCheckupReschedulingNotificationParams): Promise<string> {
    try {
      // Format the dates for the notification message
      const formattedOriginalDate = originalDate.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      const formattedNewDate = newDate.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });

      // Create the notification message
      const notificationMsg = `Your Month ${checkupMonth} checkup has been rescheduled due to ${reason}. Original date: ${formattedOriginalDate}, New date: ${formattedNewDate}. Please mark your calendar with the new appointment date.`;

      const notificationData: PatientNotificationData = {
        patient_ref,
        tb_code,
        notification_type: "CHECKUP_RESCHEDULED",
        notification_msg: notificationMsg,
        trigger_source: "holiday-management",
        notification_isRead: false,
      };

      const notificationId = await this.createPatientNotification(
        notificationData
      );

      console.log(
        `Monthly checkup rescheduling notification created successfully for patient ${tb_code}: ${notificationId}`
      );
      return notificationId;
    } catch (error) {
      console.error(
        `Failed to create monthly checkup rescheduling notification for patient ${tb_code}:`,
        error
      );
      throw error;
    }
  }

  // Future methods for fetching/updating notifications can be added here
}

export const patientNotificationService = new PatientNotificationService();
