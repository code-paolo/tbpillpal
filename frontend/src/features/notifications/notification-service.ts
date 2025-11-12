import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  limit,
  onSnapshot,
  updateDoc,
  Timestamp,
  Unsubscribe,
  startAfter,
  DocumentData,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Notification } from "./notifications-schema";

// Constants
const NOTIFICATIONS_COLLECTION = "notifications";
const USERS_COLLECTION = "users";

// Types of users that can trigger notifications
export type TriggeredBy = "system" | "healthcare_worker" | "admin";

// Notification type
export type NotificationType =
  | "MissedDose"
  | "UpcomingAppointment"
  | "TreatmentPhaseChange"
  | "LabResultAvailable"
  | "CriticalAlert"
  | "AdherenceIssue"
  | "SystemUpdate"
  | "WeightBandChange"
  | "PhaseCompleted"
  | "TreatmentCompleted"
  | "WeightChange"
  | "CheckupReminder"
  | "MedicationReminder"
  | "RefillReminder"
  | "SputumReEvaluation"
  | "TreatmentPlanCreated"
  | "TreatmentPlanUpdated";

// Notification status
export type NotificationStatus = "Unread" | "Read" | "Resolved";

// Notification interface
export interface AppNotification {
  id?: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  triggered_by: TriggeredBy;
  notification_type: NotificationType;
  related_intake_ref?: DocumentReference;
  notified_user_ref?: DocumentReference;
  message: string;
  status: NotificationStatus;
  created_at: Date | Timestamp;
  read_at?: Date | Timestamp | null;
  resolved_at?: Date | Timestamp | null;
}

/**
 * Generate a random string ID to use as a document ID
 */
function generateId(length = 20) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Service for managing notifications
 */
export const notificationService = {
  /**
   * Create a new notification
   */
  async createNotification(
    notification: Omit<AppNotification, "id" | "created_at">
  ): Promise<string> {
    try {
      // Check for duplicate notifications (same type, patient, user) in the last hour
      if (
        notification.patient_ref &&
        notification.notified_user_ref &&
        notification.notification_type
      ) {
        const oneHourAgo = new Date();
        oneHourAgo.setHours(oneHourAgo.getHours() - 1);

        // Query for similar notifications
        const q = query(
          collection(db, NOTIFICATIONS_COLLECTION),
          where("patient_ref", "==", notification.patient_ref),
          where("notified_user_ref", "==", notification.notified_user_ref),
          where("notification_type", "==", notification.notification_type),
          limit(5)
        );

        const existingNotifications = await getDocs(q);
        if (!existingNotifications.empty) {
          // Return the ID of the most recent similar notification
          const existingId = existingNotifications.docs[0].id;
          console.log(
            "Similar notification exists, skipping creation:",
            existingId
          );
          return existingId;
        }
      }

      try {
        // Try adding the document with auto-generated ID first
        const docRef = await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
          ...notification,
          created_at: serverTimestamp(),
          read_at: null,
          resolved_at: null,
        });
        return docRef.id;
      } catch (addError) {
        console.warn(
          "Error with addDoc, falling back to setDoc with generated ID:",
          addError
        );

        // If addDoc fails, use setDoc with a custom ID as fallback
        const notificationId = generateId();
        const notificationRef = doc(
          db,
          NOTIFICATIONS_COLLECTION,
          notificationId
        );

        await setDoc(notificationRef, {
          ...notification,
          created_at: serverTimestamp(),
          read_at: null,
          resolved_at: null,
        });

        return notificationId;
      }
    } catch (error) {
      console.error("Error creating notification:", error);
      throw new Error("Failed to create notification");
    }
  },

  /**
   * Create a missed dose notification
   */
  async createMissedDoseNotification(
    patientRef: DocumentReference,
    tbCode: string,
    medicationIntakeRef: DocumentReference,
    notifiedUserRef: DocumentReference,
    medicationName: string
  ): Promise<string> {
    try {
      return await this.createNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "MissedDose",
        related_intake_ref: medicationIntakeRef,
        notified_user_ref: notifiedUserRef,
        message: `Patient missed a dose of ${medicationName}. Please follow up.`,
        status: "Unread",
      });
    } catch (error) {
      console.error("Error creating missed dose notification:", error);
      throw error;
    }
  },

  /**
   * Create a critical alert notification
   * @param patientRef - Reference to the patient document
   * @param tbCode - Patient's TB code
   * @param notifiedUserRef - Reference to the user to notify
   * @param alertType - Type of critical alert (e.g., "lab_result", "adverse_reaction", "adherence")
   * @param message - Detailed message about the critical situation
   * @param relatedDocRef - Optional reference to a related document (lab result, medication intake, etc.)
   * @returns Promise with the notification ID
   */
  async createCriticalAlert(
    patientRef: DocumentReference,
    tbCode: string,
    notifiedUserRef: DocumentReference,
    alertType: string,
    message: string,
    relatedDocRef?: DocumentReference
  ): Promise<string> {
    try {
      return await this.createNotification({
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "CriticalAlert",
        related_intake_ref: relatedDocRef,
        notified_user_ref: notifiedUserRef,
        message: `[${alertType.toUpperCase()}] ${message}`,
        status: "Unread",
      });
    } catch (error) {
      console.error("Error creating critical alert notification:", error);
      throw error;
    }
  },

  /**
   * Get all notifications for a user
   */
  async getUserNotifications(
    userRef: DocumentReference
  ): Promise<AppNotification[]> {
    try {
      const q = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("notified_user_ref", "==", userRef),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AppNotification[];
    } catch (error) {
      console.error("Error getting user notifications:", error);
      throw new Error("Failed to get user notifications");
    }
  },

  /**
   * Get unread notifications count for a user
   */
  async getUnreadNotificationsCount(
    userRef: DocumentReference
  ): Promise<number> {
    try {
      const q = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("notified_user_ref", "==", userRef),
        where("status", "==", "Unread")
      );

      const querySnapshot = await getDocs(q);

      return querySnapshot.size;
    } catch (error) {
      console.error("Error getting unread notifications count:", error);
      throw new Error("Failed to get unread notifications count");
    }
  },

  /**
   * Mark notification as read
   */
  async markNotificationAsRead(notificationId: string): Promise<void> {
    try {
      const notificationRef = doc(db, NOTIFICATIONS_COLLECTION, notificationId);

      await updateDoc(notificationRef, {
        status: "Read",
        read_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error marking notification as read:", error);
      throw new Error("Failed to mark notification as read");
    }
  },

  /**
   * Mark notification as resolved
   */
  async markNotificationAsResolved(notificationId: string): Promise<void> {
    try {
      const notificationRef = doc(db, NOTIFICATIONS_COLLECTION, notificationId);

      await updateDoc(notificationRef, {
        status: "Resolved",
        resolved_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error marking notification as resolved:", error);
      throw new Error("Failed to mark notification as resolved");
    }
  },

  /**
   * Listen for Firestore notifications for a user
   */
  listenForFirestoreNotifications(
    userRef: DocumentReference,
    callback: (notifications: AppNotification[]) => void
  ): () => void {
    try {
      const q = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("notified_user_ref", "==", userRef),
        orderBy("created_at", "desc"),
        limit(50)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const notifications = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as AppNotification[];

        callback(notifications);
      });

      return unsubscribe;
    } catch (error) {
      console.error("Error listening for Firestore notifications:", error);
      throw new Error("Failed to listen for Firestore notifications");
    }
  },

  /**
   * Listen for unread notifications count
   */
  listenForUnreadNotificationsCount(
    userRef: DocumentReference,
    callback: (count: number) => void
  ): () => void {
    try {
      const q = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("notified_user_ref", "==", userRef),
        where("status", "==", "Unread")
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        callback(snapshot.size);
      });

      return unsubscribe;
    } catch (error) {
      console.error("Error listening for unread notifications count:", error);
      throw new Error("Failed to listen for unread notifications count");
    }
  },

  /**
   * Get paginated notifications with filters
   */
  async getPaginatedNotifications(
    userRef?: DocumentReference | null,
    patientRef?: DocumentReference | null,
    filters?: {
      status?: string;
      type?: string;
      startDate?: Date;
      endDate?: Date;
    },
    lastDoc?: DocumentData | null,
    pageSize: number = 10
  ): Promise<{
    notifications: Notification[];
    lastDoc: DocumentData | null;
    hasMore: boolean;
  }> {
    try {
      // Start building the query
      let q = query(collection(db, NOTIFICATIONS_COLLECTION));

      // Apply user filter
      if (userRef) {
        q = query(q, where("notified_user_ref", "==", userRef));
      }

      // Apply patient filter
      if (patientRef) {
        q = query(q, where("patient_ref", "==", patientRef));
      }

      // Apply status filter
      if (filters?.status && filters.status !== "all") {
        q = query(q, where("status", "==", filters.status));
      }

      // Apply type filter
      if (filters?.type && filters.type !== "all") {
        q = query(q, where("notification_type", "==", filters.type));
      }

      // Apply date filters
      let dateFiltersQuery = q;
      if (filters?.startDate && filters?.endDate) {
        // Convert to Firestore Timestamp
        const startTimestamp = Timestamp.fromDate(filters.startDate);
        const endTimestamp = Timestamp.fromDate(filters.endDate);

        dateFiltersQuery = query(
          q,
          where("created_at", ">=", startTimestamp),
          where("created_at", "<=", endTimestamp)
        );
      } else if (filters?.startDate) {
        const startTimestamp = Timestamp.fromDate(filters.startDate);
        dateFiltersQuery = query(q, where("created_at", ">=", startTimestamp));
      } else if (filters?.endDate) {
        const endTimestamp = Timestamp.fromDate(filters.endDate);
        dateFiltersQuery = query(q, where("created_at", "<=", endTimestamp));
      }

      // Order by created_at in descending order
      let orderedQuery = query(dateFiltersQuery, orderBy("created_at", "desc"));

      // Apply pagination
      if (lastDoc) {
        orderedQuery = query(orderedQuery, startAfter(lastDoc));
      }

      // Apply page size limit
      const finalQuery = query(orderedQuery, limit(pageSize + 1)); // +1 to check if there are more

      // Execute the query
      const snapshot = await getDocs(finalQuery);

      // Check if there are more results
      const hasMore = snapshot.docs.length > pageSize;
      const resultDocs = hasMore
        ? snapshot.docs.slice(0, pageSize)
        : snapshot.docs;

      // Get the last document for pagination
      const newLastDoc =
        resultDocs.length > 0 ? resultDocs[resultDocs.length - 1] : null;

      // Format the results
      const notifications = resultDocs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          created_at: data.created_at,
          read_at: data.read_at,
          resolved_at: data.resolved_at,
        } as unknown as Notification;
      });

      return {
        notifications,
        lastDoc: newLastDoc,
        hasMore,
      };
    } catch (error) {
      console.error("Error getting paginated notifications:", error);
      throw new Error("Failed to get paginated notifications");
    }
  },
};

/**
 * Hook to use notifications
 */
export function useNotifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [hasNewNotifications, setHasNewNotifications] = useState(false);
  const previousUnreadCountRef = useRef(0);
  const userIdRef = useRef<string | null>(null);
  // Store whether the listener is set up
  const listenerSetRef = useRef(false);

  useEffect(() => {
    // Only set up the listener once
    if (listenerSetRef.current) return;

    if (!user?.uid) {
      setNotifications([]);
      setUnreadCount(0);
      setIsLoading(false);
      return;
    }

    userIdRef.current = user.uid;
    setIsLoading(true);
    listenerSetRef.current = true;

    // Get user document reference
    const userRef = doc(db, USERS_COLLECTION, userIdRef.current);

    // Listen for Firestore notifications
    const unsubscribeFirestore =
      notificationService.listenForFirestoreNotifications(
        userRef,
        (newNotifications) => {
          setNotifications(newNotifications as unknown as Notification[]);
          setIsLoading(false);

          // Count unread notifications
          const unreadCount = newNotifications.filter(
            (notification) => notification.status === "Unread"
          ).length;

          // If there are more unread notifications than before, set flag
          if (unreadCount > previousUnreadCountRef.current) {
            setHasNewNotifications(true);

            // Reset the new notifications flag after a delay
            setTimeout(() => setHasNewNotifications(false), 5000);
          }

          setUnreadCount(unreadCount);
          previousUnreadCountRef.current = unreadCount;
        }
      );

    return () => {
      unsubscribeFirestore();
      listenerSetRef.current = false;
    };
  }, []); // Empty dependency array - set up once

  const markAsRead = async (notificationId: string): Promise<boolean> => {
    try {
      await notificationService.markNotificationAsRead(notificationId);
      return true;
    } catch (error) {
      console.error("Error marking notification as read:", error);
      return false;
    }
  };

  const markAsResolved = async (notificationId: string): Promise<boolean> => {
    try {
      await notificationService.markNotificationAsResolved(notificationId);
      return true;
    } catch (error) {
      console.error("Error marking notification as resolved:", error);
      return false;
    }
  };

  return {
    notifications,
    unreadCount,
    isLoading,
    hasNewNotifications,
    markAsRead,
    markAsResolved,
  };
}

/**
 * Hook to use unread notification count
 */
export function useUnreadNotificationCount() {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasNewNotifications, setHasNewNotifications] = useState(false);
  const previousUnreadCountRef = useRef(0);
  const userIdRef = useRef<string | null>(null);
  // Store whether the listener is set up
  const listenerSetRef = useRef(false);

  const handleNewNotifications = (count: number) => {
    if (count > previousUnreadCountRef.current) {
      setHasNewNotifications(true);

      // Reset the new notifications flag after a delay
      setTimeout(() => setHasNewNotifications(false), 5000);
    }

    setUnreadCount(count);
    previousUnreadCountRef.current = count;
  };

  useEffect(() => {
    // Only set up the listener once
    if (listenerSetRef.current) return;

    if (!user?.uid) {
      setUnreadCount(0);
      return;
    }

    userIdRef.current = user.uid;
    listenerSetRef.current = true;

    // Get user document reference
    const userRef = doc(db, USERS_COLLECTION, userIdRef.current);

    // Listen for unread notifications count
    const unsubscribe = notificationService.listenForUnreadNotificationsCount(
      userRef,
      handleNewNotifications
    );

    return () => {
      unsubscribe();
      listenerSetRef.current = false;
    };
  }, []); // Empty dependency array - set up once

  return {
    unreadCount,
    hasNewNotifications,
  };
}
