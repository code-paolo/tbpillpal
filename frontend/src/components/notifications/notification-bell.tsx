import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Notification } from "@/services/notification-service";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { useNavigate } from "react-router-dom";

interface NotificationBellProps {
  notifications: Notification[];
  unreadCount: number;
  onMarkRead: (id: string) => Promise<void>;
  onViewAll: () => void;
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkRead,
  onViewAll,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  // For new notifications animation
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    if (unreadCount > 0) {
      setIsNew(true);
      const timer = setTimeout(() => setIsNew(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [unreadCount]);

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "MissedDose":
        return (
          <div className="h-2 w-2 rounded-full bg-red-500 mr-2 animate-pulse" />
        );
      case "CriticalAlert":
        return (
          <div className="h-2 w-2 rounded-full bg-red-500 mr-2 animate-pulse" />
        );
      default:
        return <div className="h-2 w-2 rounded-full bg-blue-500 mr-2" />;
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    await onMarkRead(notification.id);

    // Navigate based on notification type - adapt this logic to your needs
    if (notification.related_reminder_id) {
      navigate(`/dashboard/reminders/${notification.related_reminder_id}`);
    } else if (notification.patient_ref?.id) {
      navigate(`/dashboard/patients/${notification.patient_ref.id}`);
    }

    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label="Notifications"
        >
          <Bell className={cn("h-5 w-5", isNew && "animate-wiggle")} />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 flex items-center justify-center h-5 min-w-[20px] text-xs"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-3 font-medium border-b flex justify-between items-center">
          <span>Notifications</span>
          {unreadCount > 0 && (
            <Badge variant="secondary">{unreadCount} new</Badge>
          )}
        </div>
        {notifications.length === 0 ? (
          <div className="p-4 text-center text-muted-foreground">
            No notifications
          </div>
        ) : (
          <>
            <ScrollArea className="h-[300px]">
              <div className="divide-y">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={cn(
                      "p-3 hover:bg-accent cursor-pointer transition-colors",
                      notification.status === "Unread" && "bg-accent/40"
                    )}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div className="flex items-start gap-2">
                      <div className="mt-1">
                        {getNotificationIcon(notification.notification_type)}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium line-clamp-1">
                          {notification.notification_type}
                        </p>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {notification.created_at?.toDate
                            ? formatDistanceToNow(
                                notification.created_at.toDate(),
                                { addSuffix: true }
                              )
                            : "Recently"}
                        </p>
                      </div>
                      {notification.status === "Unread" && (
                        <div className="h-2 w-2 rounded-full bg-primary mt-1" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
            <div className="p-2 border-t">
              <Button
                variant="ghost"
                className="w-full text-sm"
                onClick={onViewAll}
              >
                View all notifications
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
