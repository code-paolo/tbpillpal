import { useState, useEffect } from "react";
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AutomationLogEntry {
  id: string;
  checkup_id: string;
  patient_ref: any;
  tb_code: string;
  automation_type: string;
  status: "success" | "failure";
  details: string;
  created_at: Timestamp;
}

interface NotificationEntry {
  id: string;
  triggered_by: string;
  notification_type: string;
  message: string;
  created_at: Timestamp;
  status: string;
}

/**
 * Component for debugging TB treatment automations
 * Only visible to admins and developers
 */
export function AutomationDebugView() {
  const [recentAutomations, setRecentAutomations] = useState<
    AutomationLogEntry[]
  >([]);
  const [recentNotifications, setRecentNotifications] = useState<
    NotificationEntry[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchDebugData = async () => {
    setIsLoading(true);
    try {
      // Check recently processed monthly checkups
      const checkupsQuery = query(
        collection(db, "monthly_checkup"),
        orderBy("created_at", "desc"),
        limit(10)
      );

      const checkupsSnapshot = await getDocs(checkupsQuery);
      const checkupsWithAutomation = checkupsSnapshot.docs
        .filter((doc) => doc.data().automation_processed)
        .map((doc) => ({
          id: doc.id,
          checkup_id: doc.id,
          patient_ref: doc.data().patient_ref,
          tb_code: doc.data().tb_code,
          automation_type: "monthly_checkup",
          status: doc.data().automation_processed
            ? ("success" as const)
            : ("failure" as const),
          details: `Weight: ${doc.data().weight}kg, Side Effects: ${
            doc.data().side_effects || "None"
          }`,
          created_at: doc.data().created_at,
        }));

      setRecentAutomations(checkupsWithAutomation);

      // Check for system notifications
      const notificationsQuery = query(
        collection(db, "notifications"),
        orderBy("created_at", "desc"),
        limit(20)
      );

      const notificationsSnapshot = await getDocs(notificationsQuery);
      const systemNotifications = notificationsSnapshot.docs
        .filter((doc) => doc.data().triggered_by === "system")
        .map((doc) => ({
          id: doc.id,
          triggered_by: doc.data().triggered_by,
          notification_type: doc.data().notification_type,
          message: doc.data().message,
          created_at: doc.data().created_at,
          status: doc.data().status,
        }));

      setRecentNotifications(systemNotifications);
    } catch (error) {
      console.error("Error fetching automation debug data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDebugData();
  }, []);

  const formatDate = (timestamp: Timestamp) => {
    if (!timestamp) return "N/A";

    try {
      const date = timestamp.toDate();
      return new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(date);
    } catch (e) {
      return "Invalid date";
    }
  };

  return (
    <div className="container mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">TB Treatment Automation Debug</h1>
        <Button onClick={fetchDebugData} disabled={isLoading}>
          {isLoading ? "Refreshing..." : "Refresh Data"}
        </Button>
      </div>

      <Tabs defaultValue="checkups">
        <TabsList className="mb-4">
          <TabsTrigger value="checkups">Processed Checkups</TabsTrigger>
          <TabsTrigger value="notifications">System Notifications</TabsTrigger>
        </TabsList>

        <TabsContent value="checkups">
          <div className="grid gap-4">
            {recentAutomations.length > 0 ? (
              recentAutomations.map((automation) => (
                <Card key={automation.id}>
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">
                          {automation.tb_code}
                        </CardTitle>
                        <CardDescription>
                          Checkup ID: {automation.checkup_id}
                        </CardDescription>
                      </div>
                      <Badge
                        className={
                          automation.status === "success"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }
                      >
                        {automation.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm text-muted-foreground">
                      <p>{automation.details}</p>
                      <p className="mt-2">
                        Processed at: {formatDate(automation.created_at)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-muted-foreground">
                    No processed automations found.
                  </p>
                  <p className="text-sm mt-2">
                    Submit a monthly checkup to trigger automations.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="notifications">
          <div className="grid gap-4">
            {recentNotifications.length > 0 ? (
              recentNotifications.map((notification) => (
                <Card key={notification.id}>
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-lg">
                          {notification.notification_type}
                        </CardTitle>
                        <CardDescription>
                          Notification ID: {notification.id}
                        </CardDescription>
                      </div>
                      <Badge
                        className={
                          notification.status === "Unread"
                            ? "bg-blue-100 text-blue-800"
                            : notification.status === "Read"
                            ? "bg-gray-100 text-gray-800"
                            : "bg-green-100 text-green-800"
                        }
                      >
                        {notification.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="text-sm">
                      <p>{notification.message}</p>
                      <p className="mt-2 text-muted-foreground">
                        Created at: {formatDate(notification.created_at)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-muted-foreground">
                    No system notifications found.
                  </p>
                  <p className="text-sm mt-2">
                    System notifications are created by automated processes.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
