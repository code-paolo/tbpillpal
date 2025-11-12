import { useState, useEffect, useRef } from "react";
import { format, subDays } from "date-fns";
import { useNotifications } from "./notification-service";
import {
  Bell,
  CheckCircle,
  AlertCircle,
  Clock,
  ExternalLink,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { getNotificationTypeLabel } from "./notification-constants";
import { Timestamp, DocumentData, doc } from "firebase/firestore";
import { Notification } from "./notifications-schema";
import { notificationService } from "./notification-service";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

// Date filtering options
const DATE_FILTERS = {
  ALL: "all",
  TODAY: "today",
  YESTERDAY: "yesterday",
  LAST_7_DAYS: "last_7_days",
  LAST_30_DAYS: "last_30_days",
  CUSTOM: "custom",
};

// Number of notifications to load initially
const INITIAL_NOTIFICATION_COUNT = 5;

/**
 * Component to display real-time notifications in a dropdown
 */
export function RealtimeNotificationIndicator({
  className,
}: {
  className?: string;
}) {
  const { user } = useAuth();
  const { unreadCount, markAsRead } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [lastDoc, setLastDoc] = useState<DocumentData | null>(null);
  const [loading, setLoading] = useState(false);

  // Filter states
  const [filteredNotifications, setFilteredNotifications] = useState<
    Notification[]
  >([]);
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [dateFilter, setDateFilter] = useState(DATE_FILTERS.ALL);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Load initial notifications when the dialog opens
  const loadInitialNotifications = async () => {
    if (!user) return;

    setLoading(true);
    try {
      let userDocRef = null;
      let patientRef = null;

      // Create document reference for the current user
      if (user.uid) {
        userDocRef = doc(db, "users", user.uid);
      }

      // Prepare filters
      const filters = {
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      };

      console.log("Loading initial notifications for dropdown");

      // Get the first page of notifications
      const result = await notificationService.getPaginatedNotifications(
        userDocRef,
        patientRef,
        filters,
        null,
        INITIAL_NOTIFICATION_COUNT
      );

      setNotifications(result.notifications);
      setFilteredNotifications(result.notifications);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error loading notifications:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load notifications",
      });
    } finally {
      setLoading(false);
    }
  };

  // Load more notifications when scrolling
  const loadMoreNotifications = async () => {
    if (!user || !hasMore || !lastDoc || loadingMore) return;

    setLoadingMore(true);
    try {
      let userDocRef = null;
      let patientRef = null;

      // Create document reference for the current user
      if (user.uid) {
        userDocRef = doc(db, "users", user.uid);
      }

      // Prepare filters
      const filters = {
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      };

      // Get the next page of notifications
      const result = await notificationService.getPaginatedNotifications(
        userDocRef,
        patientRef,
        filters,
        lastDoc,
        INITIAL_NOTIFICATION_COUNT
      );

      setNotifications((prev) => [...prev, ...result.notifications]);
      setFilteredNotifications((prev) => [...prev, ...result.notifications]);
      setLastDoc(result.lastDoc);
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Error loading more notifications:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load more notifications",
      });
    } finally {
      setLoadingMore(false);
    }
  };

  // Load notifications when dialog opens
  useEffect(() => {
    if (isOpen) {
      loadInitialNotifications();
    }
  }, [isOpen, user]);

  // Setup scroll handler for infinite scrolling
  useEffect(() => {
    const scrollElement = scrollRef.current;

    const handleScroll = () => {
      if (!scrollElement) return;

      // Check if we've scrolled near the bottom
      const { scrollTop, scrollHeight, clientHeight } = scrollElement;

      // If scrolled to within 100px of the bottom and not currently loading more
      if (
        scrollHeight - scrollTop - clientHeight < 100 &&
        !loadingMore &&
        hasMore
      ) {
        loadMoreNotifications();
      }
    };

    if (scrollElement) {
      scrollElement.addEventListener("scroll", handleScroll);
    }

    return () => {
      if (scrollElement) {
        scrollElement.removeEventListener("scroll", handleScroll);
      }
    };
  }, [hasMore, loadingMore, scrollRef.current]);

  // Apply filters when they change
  useEffect(() => {
    if (patientFilter.trim()) {
      // Client-side filtering for the patient/TB code search
      const filtered = notifications.filter((notification) => {
        const searchTerm = patientFilter.toLowerCase().trim();
        return (
          notification.tb_code?.toLowerCase().includes(searchTerm) ||
          notification.message.toLowerCase().includes(searchTerm)
        );
      });
      setFilteredNotifications(filtered);
    } else {
      // If no patient filter, use all loaded notifications
      setFilteredNotifications(notifications);
    }
  }, [notifications, patientFilter]);

  // Reload notifications when filters change (except patient filter which is client-side)
  useEffect(() => {
    if (isOpen) {
      // Only reload from server if the dialog is open
      loadInitialNotifications();
    }
  }, [isOpen, typeFilter, statusFilter, dateFilter, startDate, endDate]);

  // Effect to blink the notification icon when there are unread notifications
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    const bellIcon = document.getElementById("notification-bell-icon");

    if (unreadCount > 0 && bellIcon) {
      interval = setInterval(() => {
        bellIcon.classList.toggle("text-primary");
        bellIcon.classList.toggle("text-destructive");
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
      if (bellIcon) {
        bellIcon.classList.remove("text-destructive");
        bellIcon.classList.add("text-primary");
      }
    };
  }, [unreadCount]);

  // Mark all notifications as read
  const handleMarkAllAsRead = async () => {
    try {
      let success = true;
      for (const notification of notifications) {
        if (notification.status === "Unread" && notification.id) {
          const result = await markAsRead(notification.id);
          if (!result) success = false;
        }
      }

      if (success) {
        toast({
          title: "Success",
          description: "All notifications marked as read.",
        });
        // Reload notifications after marking all as read
        loadInitialNotifications();
      } else {
        toast({
          title: "Warning",
          description: "Some notifications could not be marked as read.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error marking all notifications as read:", error);
      toast({
        title: "Error",
        description: "Failed to mark notifications as read.",
        variant: "destructive",
      });
    }
  };

  // Reset all filters
  const resetFilters = () => {
    setTypeFilter("");
    setStatusFilter("");
    setDateFilter(DATE_FILTERS.ALL);
    setStartDate("");
    setEndDate("");
    setPatientFilter("");
  };

  const activeFilterCount =
    (typeFilter && typeFilter !== "all" ? 1 : 0) +
    (statusFilter && statusFilter !== "all" ? 1 : 0) +
    (dateFilter !== DATE_FILTERS.ALL ? 1 : 0) +
    (patientFilter ? 1 : 0);

  // View all notifications
  const handleViewAll = () => {
    setIsOpen(false);
    navigate("/dashboard/notifications");
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className={cn("relative p-2 h-9 w-9", className)}
          aria-label="Notifications"
        >
          <Bell id="notification-bell-icon" className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs font-bold animate-in fade-in-50 ring-1 ring-background"
              aria-label={`${unreadCount} unread notifications`}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md p-0 gap-0">
        <DialogHeader className="p-4 pb-2">
          <DialogTitle>Notifications</DialogTitle>
          <DialogDescription>Recent notifications and alerts</DialogDescription>
        </DialogHeader>

        {unreadCount > 0 && (
          <div className="px-4 pb-2 pt-0 flex justify-between items-center">
            <div className="text-sm text-muted-foreground">
              {unreadCount} unread{" "}
              {unreadCount === 1 ? "notification" : "notifications"}
            </div>
            <Button variant="ghost" size="sm" onClick={handleMarkAllAsRead}>
              Mark all as read
            </Button>
          </div>
        )}

        <Separator />

        <ScrollArea ref={scrollRef} className="h-[min(calc(80vh-8rem),400px)]">
          {loading && notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground">Loading notifications...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
              <Bell className="h-10 w-10 text-muted-foreground mb-4 opacity-20" />
              <p className="text-muted-foreground">
                {patientFilter.trim()
                  ? "No matching notifications found"
                  : "No notifications to display"}
              </p>
              {patientFilter.trim() && (
                <Button
                  variant="link"
                  size="sm"
                  className="mt-2"
                  onClick={() => setPatientFilter("")}
                >
                  Clear search
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y">
              {filteredNotifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={async (id) => {
                    const result = await markAsRead(id);
                    if (result) {
                      // Update notification in the list
                      setNotifications((prev) =>
                        prev.map((n) =>
                          n.id === id ? { ...n, status: "Read" } : n
                        )
                      );
                    }
                    return result;
                  }}
                  onClose={() => setIsOpen(false)}
                />
              ))}

              {/* Loading more indicator */}
              {loadingMore && (
                <div className="flex justify-center items-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span className="ml-2 text-sm text-muted-foreground">
                    Loading more...
                  </span>
                </div>
              )}

              {/* No more notifications indicator */}
              {!hasMore && notifications.length > 0 && (
                <div className="py-3 text-center text-sm text-muted-foreground">
                  No more notifications
                </div>
              )}
            </div>
          )}
        </ScrollArea>

        <Separator />

        <DialogFooter className="px-4 py-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleViewAll}
          >
            View all notifications
            <ExternalLink className="h-4 w-4 ml-2" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Individual notification item
 */
function NotificationItem({
  notification,
  onMarkAsRead,
  onClose,
}: {
  notification: Notification;
  onMarkAsRead: (id: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const navigate = useNavigate();

  // Format timestamp to readable date
  const formatTime = (timestamp: any) => {
    if (!timestamp) return "Unknown date";

    let date: Date;
    if (timestamp instanceof Timestamp) {
      date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else if (timestamp.seconds) {
      // Firestore Timestamp-like object
      date = new Date(timestamp.seconds * 1000);
    } else {
      // Fall back to current date
      date = new Date();
    }

    return format(date, "MMM d, yyyy 'at' h:mm a");
  };

  // Get appropriate icon for notification type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "MISSED_DOSE":
        return <AlertTriangle className="h-5 w-5 text-destructive" />;
      case "CRITICAL_ALERT":
        return <AlertCircle className="h-5 w-5 text-destructive" />;
      case "CHECKUP_REMINDER":
        return <Clock className="h-5 w-5 text-blue-500" />;
      case "CHECKUP_COMPLETE":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "TREATMENT_PHASE_COMPLETE":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "WeightBandChange":
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      default:
        return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  // Mark notification as read
  const handleMarkAsRead = async () => {
    if (notification.id && notification.status === "Unread") {
      await onMarkAsRead(notification.id);
    }
  };

  // Handle clicking on a notification
  const handleClick = async () => {
    await handleMarkAsRead();
    onClose();

    // Navigate to related page
    if (
      notification.notification_type === "MISSED_DOSE" &&
      notification.tb_code
    ) {
      navigate(`/dashboard/medication-intake`);
    } else if (
      notification.notification_type === "CHECKUP_REMINDER" ||
      notification.notification_type === "CHECKUP_COMPLETE"
    ) {
      navigate(`/dashboard/monthly-checkups`);
    } else if (
      notification.notification_type === "TREATMENT_PHASE_COMPLETE" &&
      notification.tb_code
    ) {
      navigate(`/dashboard/treatment-phases`);
    } else {
      navigate(`/dashboard/notifications`);
    }
  };

  return (
    <div
      className={`py-3 px-4 cursor-pointer hover:bg-muted ${
        notification.status === "Unread" ? "bg-primary/5" : ""
      }`}
      onClick={handleClick}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          {getNotificationIcon(notification.notification_type)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="text-sm font-medium">
                {getNotificationTypeLabel(notification.notification_type)}
              </div>
              <div className="text-xs text-muted-foreground mb-1">
                {formatTime(notification.created_at)}
              </div>
            </div>
            {notification.status === "Unread" && (
              <Badge variant="default" className="text-[0.625rem] px-1.5 h-5">
                New
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground line-clamp-2">
            {notification.message}
          </p>
        </div>
      </div>
    </div>
  );
}
