import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  FilePlus,
  ClipboardList,
  ClipboardCheck,
  UserSquare,
  Calendar,
  Users,
  AlertTriangle,
  Activity,
  TrendingUp,
  CheckCircle,
  XCircle,
  Loader,
} from "lucide-react";
import { Link } from "react-router-dom";
import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  limit,
  getDocs,
} from "firebase/firestore";

import { PatientRankDisplay } from "../../rank/components/patient-rank-display";
import { presumptiveTbMasterlistService } from "../../presumptive-tb-masterlist/services/presumptive-tb-masterlist-service";
import { tbNotificationService } from "../../notification-form/services/tb-notification-service";
import { tbRegisterService } from "../../drug-susceptible-tb-register/services/tb-register-service";

export function TbProgramDashboard() {
  // Workflow statistics
  const [presumptiveStats, setPresumptiveStats] = useState<{
    [key: string]: number;
  }>({});
  const [notificationStats, setNotificationStats] = useState<{
    [key: string]: number;
  }>({});
  const [treatmentStats, setTreatmentStats] = useState<{
    active: number;
    completed: number;
    cured: number;
    failed: number;
    died: number;
    lost: number;
  }>({
    active: 0,
    completed: 0,
    cured: 0,
    failed: 0,
    died: 0,
    lost: 0,
  });

  // Recent notifications that require action
  const [notifications, setNotifications] = useState<any[]>([]);

  // Top ranked patients
  const [topPatients, setTopPatients] = useState<string[]>([]);

  // Loading states
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [loadingRanks, setLoadingRanks] = useState(true);

  // Demo patient ID
  const demoPatientId = "demo-patient-id"; // Replace with real ID in production

  // Fetch all statistics
  useEffect(() => {
    const fetchStatistics = async () => {
      try {
        // Fetch presumptive TB masterlist statistics
        const presumptiveData =
          await presumptiveTbMasterlistService.getWorkflowSummary();
        setPresumptiveStats(presumptiveData);

        // Fetch TB notification form statistics
        const notificationData =
          await tbNotificationService.getWorkflowSummary();
        setNotificationStats(notificationData);

        // Fetch TB treatment register statistics
        const treatmentData = await tbRegisterService.getTreatmentStatistics();
        setTreatmentStats(treatmentData);

        setLoadingStats(false);
      } catch (error) {
        console.error("Error fetching dashboard statistics:", error);
        setLoadingStats(false);
      }
    };

    fetchStatistics();
  }, []);

  // Fetch top ranked patients
  useEffect(() => {
    const fetchTopRankedPatients = async () => {
      try {
        setLoadingRanks(true);

        // Query patients collection, ordered by experience points (descending)
        const patientsQuery = query(
          collection(db, "patients"),
          orderBy("experience", "desc"),
          limit(3)
        );

        const snapshot = await getDocs(patientsQuery);
        const patientIds = snapshot.docs.map((doc) => doc.id);

        setTopPatients(patientIds);
        setLoadingRanks(false);
      } catch (error) {
        console.error("Error fetching top ranked patients:", error);
        setLoadingRanks(false);
      }
    };

    fetchTopRankedPatients();
  }, []);

  // Listen for notifications
  useEffect(() => {
    setLoadingNotifications(true);

    // Create query for recent unread notifications
    const notificationsQuery = query(
      collection(db, "notifications"),
      where("status", "==", "Unread"),
      orderBy("created_at", "desc"),
      limit(10)
    );

    // Set up real-time listener
    const unsubscribe = onSnapshot(notificationsQuery, (snapshot) => {
      const notificationData: any[] = [];

      snapshot.forEach((doc) => {
        notificationData.push({
          id: doc.id,
          ...doc.data(),
          created_at: doc.data().created_at?.toDate() || new Date(),
        });
      });

      setNotifications(notificationData);
      setLoadingNotifications(false);
    });

    // Clean up listener
    return () => unsubscribe();
  }, []);

  // Get badge color based on notification type
  const getNotificationBadgeColor = (type: string) => {
    switch (type) {
      case "TB_DIAGNOSED":
        return "bg-orange-100 text-orange-800";
      case "NOTIFICATION_SUBMITTED":
        return "bg-blue-100 text-blue-800";
      case "CASE_REGISTERED":
        return "bg-green-100 text-green-800";
      case "TREATMENT_OUTCOME":
        return "bg-purple-100 text-purple-800";
      case "MissedDose":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">
            TB Program Dashboard
          </h2>
          <p className="text-muted-foreground">
            Monitor TB case detection, notification, and treatment outcomes
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm">
            <Link to="/dashboard/masterlist/new">
              <FilePlus className="h-4 w-4 mr-2" />
              New Screening
            </Link>
          </Button>
        </div>
      </div>

      {/* Quick statistics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Presumptive TB Cases
            </CardTitle>
            <UserSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loadingStats ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                (presumptiveStats.new || 0) +
                (presumptiveStats.pending_diagnosis || 0)
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Patients needing diagnostic workup
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              TB Cases Notified
            </CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loadingStats ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                (notificationStats.submitted || 0) +
                (notificationStats.acknowledged || 0) +
                (notificationStats.registered || 0)
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Total TB cases notified to NTP
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Cases on Treatment
            </CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loadingStats ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                treatmentStats.active
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Patients currently on TB treatment
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Treatment Success
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loadingStats ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                `${Math.round(
                  ((treatmentStats.cured + treatmentStats.completed) /
                    (treatmentStats.cured +
                      treatmentStats.completed +
                      treatmentStats.failed +
                      treatmentStats.died +
                      treatmentStats.lost) || 0) * 100
                )}%`
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Treatment success rate
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Workflow stages */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Presumptive TB Case Workflow</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingStats ? (
              <div className="flex justify-center py-4">
                <Loader className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-sm">New cases</span>
                  <Badge variant="outline">{presumptiveStats.new || 0}</Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Pending diagnosis</span>
                  <Badge variant="outline">
                    {presumptiveStats.pending_diagnosis || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Diagnosed with TB</span>
                  <Badge className="bg-amber-100 text-amber-800">
                    {presumptiveStats.diagnosed || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">TB cases notified</span>
                  <Badge className="bg-green-100 text-green-800">
                    {presumptiveStats.notified || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">TB ruled out</span>
                  <Badge className="bg-gray-100 text-gray-800">
                    {presumptiveStats.ruled_out || 0}
                  </Badge>
                </div>
              </>
            )}

            <div className="flex justify-end mt-4">
              <Button asChild size="sm" variant="ghost">
                <Link to="/dashboard/masterlist">View all cases</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>TB Notification Workflow</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingStats ? (
              <div className="flex justify-center py-4">
                <Loader className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Submitted to NTP</span>
                  <Badge variant="outline">
                    {notificationStats.submitted || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Acknowledged by NTP</span>
                  <Badge className="bg-blue-100 text-blue-800">
                    {notificationStats.acknowledged || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Registered in NTP database</span>
                  <Badge className="bg-green-100 text-green-800">
                    {notificationStats.registered || 0}
                  </Badge>
                </div>
              </>
            )}

            <div className="flex justify-end mt-4">
              <Button asChild size="sm" variant="ghost">
                <Link to="/dashboard/notifications-form">
                  View all notifications
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>TB Treatment Outcomes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingStats ? (
              <div className="flex justify-center py-4">
                <Loader className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Cured</span>
                  <Badge className="bg-green-100 text-green-800">
                    {treatmentStats.cured || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Treatment completed</span>
                  <Badge className="bg-blue-100 text-blue-800">
                    {treatmentStats.completed || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Treatment failed</span>
                  <Badge className="bg-red-100 text-red-800">
                    {treatmentStats.failed || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Lost to follow-up</span>
                  <Badge className="bg-orange-100 text-orange-800">
                    {treatmentStats.lost || 0}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm">Died</span>
                  <Badge className="bg-gray-100 text-gray-800">
                    {treatmentStats.died || 0}
                  </Badge>
                </div>
              </>
            )}

            <div className="flex justify-end mt-4">
              <Button asChild size="sm" variant="ghost">
                <Link to="/dashboard/tb-register">View treatment register</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Notifications row */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>System Notifications</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingNotifications ? (
                <div className="flex justify-center py-4">
                  <Loader className="h-5 w-5 animate-spin" />
                </div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle className="h-10 w-10 text-green-500 mb-2" />
                  <p className="text-muted-foreground">
                    No pending notifications
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className="flex items-start gap-3 border-b pb-3"
                    >
                      <AlertTriangle className="h-5 w-5 text-orange-500 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex justify-between">
                          <p className="text-sm font-medium">
                            {notification.message}
                          </p>
                          <Badge
                            className={getNotificationBadgeColor(
                              notification.notification_type
                            )}
                          >
                            {notification.notification_type}
                          </Badge>
                        </div>
                        <div className="flex justify-between mt-1">
                          <p className="text-xs text-muted-foreground">
                            TB Code: {notification.tb_code || "N/A"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(notification.created_at)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end mt-4">
                <Button asChild size="sm" variant="ghost">
                  <Link to="/dashboard/notifications">
                    View all notifications
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Patient rank sample */}
        <div>
          {/* Display top 3 patients by rank */}
          <div className="space-y-2">
            {loadingRanks ? (
              <div className="flex justify-center py-4">
                <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : topPatients.length > 0 ? (
              topPatients.map((patientId) => (
                <PatientRankDisplay key={patientId} patientId={patientId} />
              ))
            ) : (
              <div className="text-center py-2 text-sm text-muted-foreground">
                No ranked patients found
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Advanced analytics and insights */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Cards for important analytics */}
        <Card className="md:col-span-2 lg:col-span-2">
          <CardHeader>
            <CardTitle>Workflow Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {/* Workflow visualization cards */}
              <Card className="border-2 border-dashed">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Presumptive TB</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-3 gap-1 text-xs">
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {presumptiveStats.new || 0}
                      </span>
                      <span className="text-muted-foreground">New</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {presumptiveStats.pending_diagnosis || 0}
                      </span>
                      <span className="text-muted-foreground">Pending</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {presumptiveStats.diagnosed || 0}
                      </span>
                      <span className="text-muted-foreground">Diagnosed</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-2 border-dashed">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">
                    TB Notification Form
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-3 gap-1 text-xs">
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {notificationStats.submitted || 0}
                      </span>
                      <span className="text-muted-foreground">Submitted</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {notificationStats.acknowledged || 0}
                      </span>
                      <span className="text-muted-foreground">Ack</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {notificationStats.registered || 0}
                      </span>
                      <span className="text-muted-foreground">Reg</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-2 border-dashed">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">
                    DS-TB Treatment Register
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="grid grid-cols-3 gap-1 text-xs">
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {treatmentStats.active || 0}
                      </span>
                      <span className="text-muted-foreground">Active</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {treatmentStats.completed || 0}
                      </span>
                      <span className="text-muted-foreground">Completed</span>
                    </div>
                    <div className="flex flex-col items-center p-1 rounded bg-muted">
                      <span className="font-medium">
                        {treatmentStats.cured || 0}
                      </span>
                      <span className="text-muted-foreground">Cured</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>

        {/* Gamification Progress Card */}
        <Card>
          <CardHeader>
            <CardTitle>Gamification</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-medium">Rank Progress</h3>
                  <p className="text-xs text-muted-foreground">
                    Top performing patients in the TB program
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/dashboard/leaderboard">
                    <TrendingUp className="h-4 w-4 mr-1" />
                    Leaderboard
                  </Link>
                </Button>
              </div>

              {/* This is a placeholder - in a real app you would map through top patients */}
              <div className="space-y-2">
                {demoPatientId && (
                  <PatientRankDisplay patientId={demoPatientId} />
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
