import { DocumentReference, Timestamp } from "firebase/firestore";

/**
 * Notification Types and Interfaces
 * This file contains types for the notification system
 */

// Re-export constants and functions
export {
  NOTIFICATION_TYPES,
  NOTIFICATION_PRIORITY,
  NOTIFICATION_STATUS,
  getNotificationTypeLabel,
  getNotificationTypeDescription,
} from "./notification-constants";

// Re-export types with explicit 'export type' syntax
export type {
  NotificationType,
  NotificationPriority,
  NotificationStatus,
} from "./notification-constants";

// Triggered by
export type TriggeredBy = "system" | "healthcare_worker" | "admin";

// Notification interface
export interface AppNotification {
  id?: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  triggered_by: TriggeredBy;
  notification_type: string;
  related_intake_ref?: DocumentReference;
  notified_user_ref?: DocumentReference;
  message: string;
  status: string;
  created_at: Date | Timestamp;
  read_at?: Date | Timestamp | null;
  resolved_at?: Date | Timestamp | null;
}
