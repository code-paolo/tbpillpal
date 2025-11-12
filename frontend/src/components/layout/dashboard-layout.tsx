import { useState, useEffect } from "react";
import { useNavigate, Outlet } from "react-router-dom";
import { Bell, Loader2, ExternalLink, AlertCircle, Search } from "lucide-react";
import { useAuth } from "../../hooks/use-auth";
import {
  useUnreadNotificationCount,
  useNotifications,
} from "../../features/notifications/notification-service";
import { formatDistanceToNow } from "date-fns";
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import { cn } from "../../lib/utils";

import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "../ui/sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";

// Import the new app sidebar
import { AppSidebar } from "../app-sidebar";
import { SearchDialog } from "./search-dialog";

export function DashboardLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { unreadCount } = useUnreadNotificationCount();
  const { markAsRead } = useNotifications();
  const [isNotificationDialogOpen, setIsNotificationDialogOpen] =
    useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [isSearchDialogOpen, setIsSearchDialogOpen] = useState(false);

  // Load recent notifications
  const loadRecentNotifications = async () => {
    if (!user) return;

    setIsLoadingNotifications(true);
    try {
      // Reference to current user document
      const userDocRef = doc(db, "users", user.uid);

      // Get recent notifications (last 5)
      const q = query(
        collection(db, "notifications"),
        where("notified_user_ref", "==", userDocRef),
        orderBy("created_at", "desc"),
        limit(5)
      );

      const querySnapshot = await getDocs(q);
      const notificationData: any[] = [];

      querySnapshot.forEach((doc) => {
        notificationData.push({
          id: doc.id,
          ...doc.data(),
          created_at: doc.data().created_at?.toDate() || new Date(),
        });
      });

      setNotifications(notificationData);
    } catch (error) {
      console.error("Error loading notifications:", error);
    } finally {
      setIsLoadingNotifications(false);
    }
  };

  // Load notifications when dialog opens
  useEffect(() => {
    if (isNotificationDialogOpen) {
      loadRecentNotifications();
    }
  }, [isNotificationDialogOpen, user]);

  // Mark notification as read
  const handleMarkAsRead = async (id: string) => {
    try {
      await markAsRead(id);
      // Update local state to show notification as read
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, status: "Read" } : n))
      );
      return true;
    } catch (error) {
      console.error("Error marking notification as read:", error);
      return false;
    }
  };

  // Handle notification click
  const handleNotificationClick = async (notification: any) => {
    // Mark as read if unread
    if (notification.status === "Unread") {
      await handleMarkAsRead(notification.id);
    }

    // Close the dialog
    setIsNotificationDialogOpen(false);

    // Navigate based on notification type if needed
    // Example: navigate to patient details, medication intake, etc.
  };

  // View all notifications
  const viewAllNotifications = () => {
    setIsNotificationDialogOpen(false);
    navigate("/dashboard/notifications");
  };

  // Add keyboard shortcut for search dialog
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Cmd+K or Ctrl+K
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchDialogOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        {/* Header */}
        <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-[[data-collapsible=icon]]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className="text-muted-foreground">TB</span>
              <span>&nbsp;PillPal</span>
            </div>
          </div>

          {/* Header actions */}
          <div className="ml-auto flex items-center gap-2 px-4">
            {/* Search button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsSearchDialogOpen(true)}
            >
              <Search className="h-4 w-4" />
            </Button>

            {/* Notifications */}
            <Dialog
              open={isNotificationDialogOpen}
              onOpenChange={setIsNotificationDialogOpen}
            >
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <Badge
                      variant="destructive"
                      className="absolute -top-1 -right-1 h-5 w-5 p-0 text-xs"
                    >
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </Badge>
                  )}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Notifications</DialogTitle>
                  <DialogDescription>Recent alerts</DialogDescription>
                </DialogHeader>

                <ScrollArea className="h-[300px]">
                  {isLoadingNotifications ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin" />
                      <p className="text-sm text-muted-foreground">
                        Loading...
                      </p>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <Bell className="h-8 w-8 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">No alerts</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {notifications.map((notification) => (
                        <div
                          key={notification.id}
                          className={cn(
                            "flex gap-3 p-3 cursor-pointer hover:bg-muted/50",
                            notification.status === "Unread" && "bg-muted/20"
                          )}
                          onClick={() => handleNotificationClick(notification)}
                        >
                          <AlertCircle className="h-5 w-5 text-primary" />
                          <div className="flex-1 space-y-1">
                            <p className="text-sm">{notification.message}</p>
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

                <DialogFooter>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={viewAllNotifications}
                  >
                    View all
                    <ExternalLink className="h-4 w-4 ml-2" />
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        {/* Main content */}
        <div className="flex flex-1 flex-col gap-4 p-2 pt-0">
          <Outlet />
        </div>
      </SidebarInset>

      {/* Search Dialog */}
      <SearchDialog
        isOpen={isSearchDialogOpen}
        onOpenChange={setIsSearchDialogOpen}
        handleNavigation={() => setIsSearchDialogOpen(false)}
      />
    </SidebarProvider>
  );
}
