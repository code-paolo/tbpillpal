import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  orderBy,
  limit,
  doc,
  updateDoc,
  getDoc,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { notificationService } from "./notification-service";
import {
  NOTIFICATION_SOURCES,
  NOTIFICATION_TYPES,
  NOTIFICATION_STATUS,
} from "@/constants/notification-constants";
import { format } from "date-fns";

// Helper to convert Firestore Timestamp to Date
const toDate = (timestamp: Timestamp): Date => {
  return timestamp.toDate();
};

// Define interfaces for clarity
interface PatientData {
  user_ref?: any;
  // Add other expected properties
}

interface UserData {
  first_name?: string;
  last_name?: string;
  // Add other expected properties
}

interface HealthcareWorkerData {
  user_ref?: any;
  // Add other expected properties
}

/**
 * Service for checking missed reminders and sending notifications
 */
class NotificationCheckService {
  /**
   * Check for reminders that have passed their due date but are still in Pending status
   */
  async checkForMissedReminders() {
    try {
      // Get current time
      const now = Timestamp.now();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayTimestamp = Timestamp.fromDate(yesterday);

      // Query for reminders that:
      // 1. Are due before now
      // 2. Are still in Pending status
      // 3. Haven't been checked in the last 24 hours
      const reminderQuery = query(
        collection(db, "reminders"),
        where("status", "==", "Pending"),
        where("due_date", "<", now),
        orderBy("due_date", "desc"),
        limit(100) // Limit for performance
      );

      const reminderSnapshot = await getDocs(reminderQuery);
      const missedReminders = reminderSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      console.log(
        `Found ${missedReminders.length} potentially missed reminders`
      );

      // Process each missed reminder
      for (const reminder of missedReminders) {
        await this.processMissedReminder(reminder);
      }

      return missedReminders.length;
    } catch (error) {
      console.error("Error checking for missed reminders:", error);
      return 0;
    }
  }

  /**
   * Process a single missed reminder
   */
  private async processMissedReminder(reminder: any) {
    try {
      // Get patient and healthcare worker information
      const patientRef = reminder.patient_ref;
      const tbCode = reminder.tb_code;
      const reminderType = reminder.reminder_type;
      const dueDate = toDate(reminder.due_date);

      // Format due date for display
      const formattedDueDate = format(dueDate, "PPP p");

      // Update reminder status to Missed
      await updateDoc(doc(db, "reminders", reminder.id), {
        status: "Missed",
        updated_at: Timestamp.now(),
      });

      // Get healthcare workers assigned to this patient
      const healthcareWorkerQuery = query(
        collection(db, "healthcare_worker"),
        where("facility_ref", "==", reminder.facility_ref)
      );

      const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);

      // Get patient details
      let patientName = tbCode;
      if (patientRef) {
        try {
          const patientDoc = await getDoc(patientRef);
          if (patientDoc.exists()) {
            const patientData = patientDoc.data() as PatientData;

            // Get user details if available
            if (patientData.user_ref) {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                const userData = userDoc.data() as UserData;
                patientName =
                  `${userData.first_name || ""} ${
                    userData.last_name || ""
                  }`.trim() || tbCode;
              }
            }
          }
        } catch (error) {
          console.error("Error getting patient details:", error);
        }
      }

      // Create notification message
      const message = `Missed ${reminderType}: ${patientName} (${tbCode}) - Due: ${formattedDueDate}`;

      // Create notification for each healthcare worker
      for (const hwDoc of healthcareWorkerSnapshot.docs) {
        const hw = hwDoc.data() as HealthcareWorkerData;
        if (hw.user_ref) {
          await notificationService.createNotification({
            triggered_by: NOTIFICATION_SOURCES.SYSTEM,
            notification_type: NOTIFICATION_TYPES.MISSED_DOSE,
            message,
            status: NOTIFICATION_STATUS.UNREAD,
            patient_ref: patientRef,
            tb_code: tbCode,
            related_reminder_id: reminder.id,
            notified_user_ref: hw.user_ref,
          });
        }
      }

      console.log(`Processed missed reminder for ${patientName} (${tbCode})`);
      return true;
    } catch (error) {
      console.error("Error processing missed reminder:", error);
      return false;
    }
  }

  /**
   * Check for upcoming reminders and send notifications
   */
  async checkForUpcomingReminders() {
    try {
      // Get current time
      const now = Timestamp.now();

      // Calculate time 24 hours from now
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowTimestamp = Timestamp.fromDate(tomorrow);

      // Query for reminders that:
      // 1. Are due in the next 24 hours
      // 2. Are in Pending status
      const reminderQuery = query(
        collection(db, "reminders"),
        where("status", "==", "Pending"),
        where("due_date", ">", now),
        where("due_date", "<", tomorrowTimestamp),
        orderBy("due_date", "asc"),
        limit(100) // Limit for performance
      );

      const reminderSnapshot = await getDocs(reminderQuery);
      const upcomingReminders = reminderSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      console.log(`Found ${upcomingReminders.length} upcoming reminders`);

      // Process each upcoming reminder
      for (const reminder of upcomingReminders) {
        await this.processUpcomingReminder(reminder);
      }

      return upcomingReminders.length;
    } catch (error) {
      console.error("Error checking for upcoming reminders:", error);
      return 0;
    }
  }

  /**
   * Process a single upcoming reminder
   */
  private async processUpcomingReminder(reminder: any) {
    try {
      // Similar to processMissedReminder but for upcoming reminders
      const patientRef = reminder.patient_ref;
      const tbCode = reminder.tb_code;
      const reminderType = reminder.reminder_type;
      const dueDate = toDate(reminder.due_date);

      // Format due date for display
      const formattedDueDate = format(dueDate, "PPP p");

      // Get healthcare workers assigned to this patient
      const healthcareWorkerQuery = query(
        collection(db, "healthcare_worker"),
        where("facility_ref", "==", reminder.facility_ref)
      );

      const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);

      // Get patient details
      let patientName = tbCode;
      if (patientRef) {
        try {
          const patientDoc = await getDoc(patientRef);
          if (patientDoc.exists()) {
            const patientData = patientDoc.data() as PatientData;

            // Get user details if available
            if (patientData.user_ref) {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                const userData = userDoc.data() as UserData;
                patientName =
                  `${userData.first_name || ""} ${
                    userData.last_name || ""
                  }`.trim() || tbCode;
              }
            }
          }
        } catch (error) {
          console.error("Error getting patient details:", error);
        }
      }

      // Create notification message based on reminder type
      // Use the string directly instead of the enum to avoid type errors
      let notificationType: string = NOTIFICATION_TYPES.MEDICATION_DUE_SOON;
      let message = `Upcoming ${reminderType}: ${patientName} (${tbCode}) - Due: ${formattedDueDate}`;

      if (
        reminderType === "MonthlyCheckup" ||
        reminderType === "monthly_checkup"
      ) {
        notificationType = NOTIFICATION_TYPES.MONTHLY_CHECKUP_DUE;
        message = `Upcoming Monthly Checkup: ${patientName} (${tbCode}) - Due: ${formattedDueDate}`;
      }

      // Create notification for each healthcare worker
      for (const hwDoc of healthcareWorkerSnapshot.docs) {
        const hw = hwDoc.data() as HealthcareWorkerData;
        if (hw.user_ref) {
          await notificationService.createNotification({
            triggered_by: NOTIFICATION_SOURCES.SYSTEM,
            notification_type: notificationType,
            message,
            status: NOTIFICATION_STATUS.UNREAD,
            patient_ref: patientRef,
            tb_code: tbCode,
            related_reminder_id: reminder.id,
            notified_user_ref: hw.user_ref,
          });
        }
      }

      console.log(`Processed upcoming reminder for ${patientName} (${tbCode})`);
      return true;
    } catch (error) {
      console.error("Error processing upcoming reminder:", error);
      return false;
    }
  }
}

export const notificationCheckService = new NotificationCheckService();
