import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Bell, AlertCircle, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

interface NotificationDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  notifications: any[];
  unreadCount: number;
  isLoading: boolean;
  handleNotificationClick: (notification: any) => void;
}

export function NotificationDialog({
  isOpen,
  onOpenChange,
  notifications,
  unreadCount,
  isLoading,
  handleNotificationClick,
}: NotificationDialogProps) {
  const navigate = useNavigate();

  // View all notifications
  const viewAllNotifications = () => {
    onOpenChange(false);
    navigate("/dashboard/notifications");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 gap-0">
        <DialogHeader className="p-4 pb-2">
          <DialogTitle>Notifications</DialogTitle>
          <DialogDescription>Recent activity and alerts</DialogDescription>
        </DialogHeader>

        {unreadCount > 0 && (
          <div className="px-4 pb-2 pt-0 flex justify-between items-center">
            <div className="text-sm text-muted-foreground">
              {unreadCount} unread{" "}
              {unreadCount === 1 ? "notification" : "notifications"}
            </div>
          </div>
        )}

        <Separator />

        <ScrollArea className="h-[300px]">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
              <p className="text-sm text-muted-foreground">
                Loading notifications...
              </p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Bell className="h-8 w-8 text-muted-foreground mb-2 opacity-20" />
              <p className="text-sm text-muted-foreground">
                No notifications yet
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={cn(
                    "flex gap-3 p-4 cursor-pointer hover:bg-muted/30",
                    notification.status === "Unread" && "bg-primary/5"
                  )}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="shrink-0 mt-0.5">
                    <AlertCircle className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <p
                      className={cn(
                        "text-sm",
                        notification.status === "Unread"
                          ? "font-medium"
                          : "text-muted-foreground"
                      )}
                    >
                      {notification.message}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(notification.created_at, {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        <Separator />

        <DialogFooter className="p-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={viewAllNotifications}
          >
            View all notifications
            <ExternalLink className="h-4 w-4 ml-2" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
