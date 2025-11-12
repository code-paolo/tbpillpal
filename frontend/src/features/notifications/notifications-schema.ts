import { z } from "zod";
import {
  NOTIFICATION_TYPES,
  NOTIFICATION_STATUS,
  NotificationType,
  NotificationStatus,
} from "./notification-constants";

// Schema for notifications
export const notificationSchema = z.object({
  id: z.string(),
  patient_ref: z.any(), // DocumentReference
  tb_code: z.string(),
  triggered_by: z.enum(["system", "healthcare_worker", "admin", "patient"]),
  notification_type: z.enum([
    NOTIFICATION_TYPES.MISSED_DOSE,
    NOTIFICATION_TYPES.CRITICAL_ALERT,
    NOTIFICATION_TYPES.ADVERSE_REACTION,
    NOTIFICATION_TYPES.CHECKUP_REMINDER,
    NOTIFICATION_TYPES.CHECKUP_COMPLETE,
    NOTIFICATION_TYPES.TREATMENT_PHASE_COMPLETE,
    NOTIFICATION_TYPES.SYSTEM_MESSAGE,
  ]),
  related_intake_ref: z.any().optional(), // DocumentReference
  notified_user_ref: z.any().optional(), // DocumentReference
  message: z.string(),
  status: z.enum([
    NOTIFICATION_STATUS.UNREAD,
    NOTIFICATION_STATUS.READ,
    NOTIFICATION_STATUS.RESOLVED,
  ]),
  created_at: z.date().optional(),
  read_at: z.date().optional(),
  resolved_at: z.date().optional(),
});

// Type for a notification
export type Notification = z.infer<typeof notificationSchema>;

// Schema for notification update
export const notificationUpdateSchema = z.object({
  id: z.string(),
  status: z.enum([NOTIFICATION_STATUS.READ, NOTIFICATION_STATUS.RESOLVED]),
});

// Type for notification update
export type NotificationUpdate = z.infer<typeof notificationUpdateSchema>;
