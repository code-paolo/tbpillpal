import { useState, useEffect, useCallback } from "react";
import {
  notificationService,
  Notification,
} from "@/services/notification-service";
import { useAuth } from "./use-auth";
import { useToast } from "@/components/ui/use-toast";

export function useNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();

  // Fetch all notifications for the current user
  const fetchNotifications = useCallback(async () => {
    if (!user?.uid) {
      setNotifications([]);
      setUnreadCount(0);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const fetchedNotifications =
        await notificationService.getNotificationsForUser(user.uid);
      setNotifications(fetchedNotifications);
      setUnreadCount(
        fetchedNotifications.filter((n) => n.status === "Unread").length
      );
    } catch (error) {
      console.error("Error fetching notifications:", error);
      toast({
        variant: "destructive",
        title: "Failed to load notifications",
        description: "Please try again later",
      });
    } finally {
      setIsLoading(false);
    }
  }, [user?.uid, toast]);

  // Mark a notification as read
  const markAsRead = useCallback(
    async (id: string) => {
      try {
        await notificationService.markAsRead(id);

        // Update local state
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, status: "Read" } : n))
        );
        setUnreadCount((prev) => prev - 1);

        return true;
      } catch (error) {
        console.error("Error marking notification as read:", error);
        toast({
          variant: "destructive",
          title: "Failed to update notification",
          description: "Please try again",
        });
        return false;
      }
    },
    [toast]
  );

  // Mark a notification as resolved
  const markAsResolved = useCallback(
    async (id: string) => {
      try {
        await notificationService.markAsResolved(id);

        // Update local state
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, status: "Resolved" } : n))
        );

        return true;
      } catch (error) {
        console.error("Error marking notification as resolved:", error);
        toast({
          variant: "destructive",
          title: "Failed to resolve notification",
          description: "Please try again",
        });
        return false;
      }
    },
    [toast]
  );

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    if (!notifications.length) return;

    const unreadNotifications = notifications.filter(
      (n) => n.status === "Unread"
    );
    if (!unreadNotifications.length) return;

    try {
      await Promise.all(
        unreadNotifications.map((n) => notificationService.markAsRead(n.id))
      );

      // Update local state
      setNotifications((prev) =>
        prev.map((n) => (n.status === "Unread" ? { ...n, status: "Read" } : n))
      );
      setUnreadCount(0);

      toast({
        title: "All notifications marked as read",
      });

      return true;
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      toast({
        variant: "destructive",
        title: "Failed to update notifications",
        description: "Please try again",
      });
      return false;
    }
  }, [notifications, toast]);

  // Set up realtime subscription when the user changes
  useEffect(() => {
    if (!user?.uid) return;

    const unsubscribe = notificationService.subscribeToNotifications(
      user.uid,
      (newNotifications) => {
        setNotifications(newNotifications);
        setUnreadCount(
          newNotifications.filter((n) => n.status === "Unread").length
        );
        setIsLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user?.uid]);

  return {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAsResolved,
    markAllAsRead,
  };
}
