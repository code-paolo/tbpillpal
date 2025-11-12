import { useCallback } from "react";
import { useAuth } from "./use-auth";
import { notificationService } from "@/services/notification-service";
import {
  NOTIFICATION_TYPES,
  NOTIFICATION_SOURCES,
  NOTIFICATION_STATUS,
} from "@/constants/notification-constants";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface ReminderNotificationOptions {
  message: string;
  patientId?: string;
  tbCode?: string;
  reminderId?: string;
  notifyUserId?: string; // For sending to a specific user (e.g., healthcare worker)
}

export function useReminderNotifications() {
  const { user } = useAuth();

  const notifyMissedDose = useCallback(
    async (options: ReminderNotificationOptions) => {
      if (!user?.uid) return false;

      try {
        const { message, patientId, tbCode, reminderId, notifyUserId } =
          options;

        // Create notification
        await notificationService.createNotification({
          triggered_by: NOTIFICATION_SOURCES.SYSTEM,
          notification_type: NOTIFICATION_TYPES.MISSED_DOSE,
          message,
          status: NOTIFICATION_STATUS.UNREAD,
          ...(patientId && { patient_ref: doc(db, "patients", patientId) }),
          ...(tbCode && { tb_code: tbCode }),
          ...(reminderId && { related_reminder_id: reminderId }),
          ...(notifyUserId
            ? { notified_user_ref: doc(db, "users", notifyUserId) }
            : { notified_user_ref: doc(db, "users", user.uid) }),
        });

        return true;
      } catch (error) {
        console.error("Error creating missed dose notification:", error);
        return false;
      }
    },
    [user?.uid]
  );

  const notifyUpcomingCheckup = useCallback(
    async (options: ReminderNotificationOptions) => {
      if (!user?.uid) return false;

      try {
        const { message, patientId, tbCode, reminderId, notifyUserId } =
          options;

        // Create notification
        await notificationService.createNotification({
          triggered_by: NOTIFICATION_SOURCES.SYSTEM,
          notification_type: NOTIFICATION_TYPES.MONTHLY_CHECKUP_DUE,
          message,
          status: NOTIFICATION_STATUS.UNREAD,
          ...(patientId && { patient_ref: doc(db, "patients", patientId) }),
          ...(tbCode && { tb_code: tbCode }),
          ...(reminderId && { related_reminder_id: reminderId }),
          ...(notifyUserId
            ? { notified_user_ref: doc(db, "users", notifyUserId) }
            : { notified_user_ref: doc(db, "users", user.uid) }),
        });

        return true;
      } catch (error) {
        console.error("Error creating upcoming checkup notification:", error);
        return false;
      }
    },
    [user?.uid]
  );

  const notifyMissedCheckup = useCallback(
    async (options: ReminderNotificationOptions) => {
      if (!user?.uid) return false;

      try {
        const { message, patientId, tbCode, reminderId, notifyUserId } =
          options;

        // Create notification
        await notificationService.createNotification({
          triggered_by: NOTIFICATION_SOURCES.SYSTEM,
          notification_type: NOTIFICATION_TYPES.MONTHLY_CHECKUP_MISSED,
          message,
          status: NOTIFICATION_STATUS.UNREAD,
          ...(patientId && { patient_ref: doc(db, "patients", patientId) }),
          ...(tbCode && { tb_code: tbCode }),
          ...(reminderId && { related_reminder_id: reminderId }),
          ...(notifyUserId
            ? { notified_user_ref: doc(db, "users", notifyUserId) }
            : { notified_user_ref: doc(db, "users", user.uid) }),
        });

        return true;
      } catch (error) {
        console.error("Error creating missed checkup notification:", error);
        return false;
      }
    },
    [user?.uid]
  );

  const notifyReminderStatusChange = useCallback(
    async (
      options: ReminderNotificationOptions & {
        oldStatus: string;
        newStatus: string;
        reminderType: string;
      }
    ) => {
      if (!user?.uid) return false;

      try {
        const {
          message,
          patientId,
          tbCode,
          reminderId,
          notifyUserId,
          oldStatus,
          newStatus,
          reminderType,
        } = options;

        // Create notification
        await notificationService.createNotification({
          triggered_by: NOTIFICATION_SOURCES.HEALTHCARE_WORKER,
          notification_type: NOTIFICATION_TYPES.SYSTEM_ANNOUNCEMENT,
          message:
            message ||
            `${reminderType} reminder status changed from ${oldStatus} to ${newStatus}`,
          status: NOTIFICATION_STATUS.UNREAD,
          ...(patientId && { patient_ref: doc(db, "patients", patientId) }),
          ...(tbCode && { tb_code: tbCode }),
          ...(reminderId && { related_reminder_id: reminderId }),
          ...(notifyUserId
            ? { notified_user_ref: doc(db, "users", notifyUserId) }
            : { notified_user_ref: doc(db, "users", user.uid) }),
        });

        return true;
      } catch (error) {
        console.error(
          "Error creating reminder status change notification:",
          error
        );
        return false;
      }
    },
    [user?.uid]
  );

  return {
    notifyMissedDose,
    notifyUpcomingCheckup,
    notifyMissedCheckup,
    notifyReminderStatusChange,
  };
}
