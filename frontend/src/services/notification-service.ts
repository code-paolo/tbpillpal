import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  getDoc,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  limit,
  Timestamp,
  DocumentReference,
  onSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface Notification {
  id: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  triggered_by: string; // enum: system, healthcare_worker, admin
  notification_type: string; // enum: MissedDose, CriticalAlert, etc.
  related_intake_ref?: DocumentReference;
  related_reminder_id?: string;
  notified_user_ref?: DocumentReference;
  message: string;
  status: string; // enum: Unread, Read, Resolved
  created_at: Timestamp;
  read_at?: Timestamp;
  resolved_at?: Timestamp;
}

class NotificationService {
  private collection = collection(db, "notifications");

  // Fetch notifications for a user
  async getNotificationsForUser(userId: string) {
    try {
      const userRef = doc(db, "users", userId);
      const q = query(
        this.collection,
        where("notified_user_ref", "==", userRef),
        orderBy("created_at", "desc"),
        limit(50)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Notification[];
    } catch (error) {
      console.error("Error getting notifications:", error);
      throw error;
    }
  }

  // Get unread notifications count
  async getUnreadCount(userId: string) {
    try {
      const userRef = doc(db, "users", userId);
      const q = query(
        this.collection,
        where("notified_user_ref", "==", userRef),
        where("status", "==", "Unread")
      );
      const snapshot = await getDocs(q);
      return snapshot.size;
    } catch (error) {
      console.error("Error getting unread count:", error);
      throw error;
    }
  }

  // Subscribe to notifications (real-time)
  subscribeToNotifications(
    userId: string,
    callback: (notifications: Notification[]) => void
  ) {
    const userRef = doc(db, "users", userId);
    const q = query(
      this.collection,
      where("notified_user_ref", "==", userRef),
      orderBy("created_at", "desc"),
      limit(20)
    );

    return onSnapshot(q, (snapshot) => {
      const notifications = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Notification[];
      callback(notifications);
    });
  }

  // Get notification by ID
  async getNotificationById(id: string) {
    try {
      const docRef = doc(this.collection, id);
      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) {
        return null;
      }
      return {
        id: snapshot.id,
        ...snapshot.data(),
      } as Notification;
    } catch (error) {
      console.error("Error getting notification:", error);
      throw error;
    }
  }

  // Create notification
  async createNotification(data: Omit<Notification, "id" | "created_at">) {
    try {
      const newNotification = {
        ...data,
        created_at: Timestamp.now(),
        status: data.status || "Unread",
      };
      const docRef = await addDoc(this.collection, newNotification);
      return docRef.id;
    } catch (error) {
      console.error("Error creating notification:", error);
      throw error;
    }
  }

  // Mark notification as read
  async markAsRead(id: string) {
    try {
      const docRef = doc(this.collection, id);
      await updateDoc(docRef, {
        status: "Read",
        read_at: Timestamp.now(),
      });
    } catch (error) {
      console.error("Error marking notification as read:", error);
      throw error;
    }
  }

  // Mark notification as resolved
  async markAsResolved(id: string) {
    try {
      const docRef = doc(this.collection, id);
      await updateDoc(docRef, {
        status: "Resolved",
        resolved_at: Timestamp.now(),
      });
    } catch (error) {
      console.error("Error marking notification as resolved:", error);
      throw error;
    }
  }

  // Delete notification
  async deleteNotification(id: string) {
    try {
      await deleteDoc(doc(this.collection, id));
    } catch (error) {
      console.error("Error deleting notification:", error);
      throw error;
    }
  }
}

export const notificationService = new NotificationService();
