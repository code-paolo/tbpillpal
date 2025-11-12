import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { NotificationBell } from "./notification-bell";
import {
  Notification,
  notificationService,
} from "@/services/notification-service";
import { useAuth } from "@/hooks/use-auth";

export function NotificationNavbar() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user?.uid) return;

    // Set up real-time notifications subscription
    const unsubscribe = notificationService.subscribeToNotifications(
      user.uid,
      (notifs) => {
        setNotifications(notifs);
        setUnreadCount(notifs.filter((n) => n.status === "Unread").length);
      }
    );

    // Cleanup subscription on component unmount
    return () => {
      unsubscribe();
    };
  }, [user?.uid]);

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(id);

    // Update local state instead of waiting for the subscription to update
    setNotifications(
      notifications.map((n) => (n.id === id ? { ...n, status: "Read" } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const handleViewAll = () => {
    navigate("/dashboard/notifications");
  };

  return (
    <div>
      <NotificationBell
        notifications={notifications.slice(0, 5)} // Show only the 5 most recent
        unreadCount={unreadCount}
        onMarkRead={handleMarkRead}
        onViewAll={handleViewAll}
      />
    </div>
  );
}
