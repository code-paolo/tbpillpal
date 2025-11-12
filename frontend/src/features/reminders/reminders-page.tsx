import { useState, useEffect, useCallback } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  Calendar,
  User,
  Hash,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

// Import reminder types, services, and components
import { ExtendedReminder } from "./types/reminder-types";
import { ReminderStatus } from "../common/types/models";
import { ReminderService } from "./services/reminder-service";
import { ReminderScheduler } from "./components/reminder-scheduler";
import { ReminderStatistics } from "./components/reminder-statistics";

// Define Patient type
interface Patient {
  id?: string;
  tb_code?: string;
  user_ref?: any;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  suffix?: string;
  status?: string;
}

export default function RemindersPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [reminders, setReminders] = useState<ExtendedReminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Get patientId from URL params or query params
  const searchParams = new URLSearchParams(location.search);
  const queryPatientId = searchParams.get("patientId");
  const effectivePatientId = patientId || queryPatientId;

  // Helper function to format patient name
  const formatPatientName = (patientData: any, userData?: any) => {
    if (userData) {
      if (userData.first_name && userData.last_name) {
        return `${userData.first_name || ""} ${userData.middle_name || ""} ${
          userData.last_name || ""
        }${userData.suffix ? ` ${userData.suffix}` : ""}`.trim();
      }
    }

    if (patientData) {
      if (patientData.first_name && patientData.last_name) {
        return `${patientData.first_name || ""} ${
          patientData.middle_name || ""
        } ${patientData.last_name || ""}${
          patientData.suffix ? ` ${patientData.suffix}` : ""
        }`.trim();
      }
    }

    return patientData?.tb_code
      ? `Patient (${patientData.tb_code})`
      : "Unknown Patient";
  };

  // Effect to fetch patient details and then all reminders when effectivePatientId changes
  useEffect(() => {
    const fetchDetailsAndAllReminders = async () => {
      if (!effectivePatientId) {
        setLoading(false);
        setPatient(null);
        setUserData(null);
        setReminders([]);
        return;
      }

      setLoading(true);

      try {
        // 1. Fetch Patient Details
        const db = getFirestore();
        const patientDoc = await getDoc(
          doc(db, "patients", effectivePatientId)
        );

        if (patientDoc.exists()) {
          const patientData = {
            id: patientDoc.id,
            ...patientDoc.data(),
          } as Patient;
          setPatient(patientData);

          // Fetch linked user data if available
          if (patientData.user_ref) {
            try {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                setUserData({ id: userDoc.id, ...(userDoc.data() as any) });
              }
            } catch (error) {
              console.error("Error fetching user data:", error);
            }
          }
        } else {
          toast({
            title: "Patient not found",
            description: "The requested patient could not be found.",
            variant: "destructive",
          });
        }

        // 2. Fetch All Reminders
        const reminderService = new ReminderService();
        const allRemindersArray = await reminderService.getRemindersByPatientId(
          effectivePatientId
        );

        // Format reminders with patient name
        const patientName = formatPatientName(patient, userData);
        const enhancedReminders = allRemindersArray.map((reminder) => ({
          ...reminder,
          patientName: patientName,
        })) as ExtendedReminder[];

        setReminders(enhancedReminders);
      } catch (error) {
        console.error("[RemindersPage] Error:", error);
        toast({
          title: "Error",
          description: "Failed to load patient data and reminders.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchDetailsAndAllReminders();
  }, [effectivePatientId, toast]);

  // Function to handle reminder refresh
  const handleRefreshReminders = useCallback(async () => {
    if (!effectivePatientId) return;

    setLoading(true);

    try {
      const reminderService = new ReminderService();
      const allRemindersArray = await reminderService.getRemindersByPatientId(
        effectivePatientId
      );

      const patientName = formatPatientName(patient, userData);
      const enhancedReminders = allRemindersArray.map((reminder) => ({
        ...reminder,
        patientName: patientName,
      })) as ExtendedReminder[];

      setReminders(enhancedReminders);

      toast({
        title: "Reminders refreshed",
        description: "All reminders have been updated.",
      });
    } catch (error) {
      console.error("Error refreshing reminders:", error);
      toast({
        title: "Refresh failed",
        description: "Could not refresh reminders.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [effectivePatientId, patient, userData, toast]);

  // Handle status updates
  const handleStatusUpdate = async (reminderId: string, status: string) => {
    try {
      const reminderService = new ReminderService();
      await reminderService.updateReminderStatus(
        reminderId,
        status as ReminderStatus
      );

      // Refresh reminders after status update
      await handleRefreshReminders();

      return true;
    } catch (error) {
      console.error("Error updating reminder status:", error);
      toast({
        title: "Status update failed",
        description: "Could not update reminder status.",
        variant: "destructive",
      });
      return false;
    }
  };

  // Handle reminder updates
  const handleReminderUpdate = async (reminderId: string, data: any) => {
    try {
      const reminderService = new ReminderService();
      await reminderService.updateReminder(reminderId, data);

      // Refresh reminders after update
      await handleRefreshReminders();

      return true;
    } catch (error) {
      console.error("Error updating reminder:", error);
      toast({
        title: "Update failed",
        description: "Could not update reminder.",
        variant: "destructive",
      });
      return false;
    }
  };

  // Get patient name for display
  const displayName = formatPatientName(patient, userData);

  // Handle back navigation
  const handleBackToPatientSelection = () => {
    navigate("/dashboard/reminders");
  };

  // Get patient status badge variant
  const getStatusVariant = (status?: string) => {
    if (!status) return "secondary";
    const normalizedStatus = status.toLowerCase();

    if (normalizedStatus === "active") return "default";
    if (normalizedStatus === "completed" || normalizedStatus === "cured")
      return "success";
    if (normalizedStatus === "deceased") return "destructive";
    if (normalizedStatus === "lost to follow-up") return "warning";
    return "secondary";
  };

  // Loading skeleton for patient header
  const PatientHeaderSkeleton = () => (
    <div className="mb-8">
      <div className="flex items-center gap-4 mb-6">
        <Skeleton className="h-9 w-48" />
      </div>
      <div className="bg-white rounded-lg border shadow-sm">
        <div className="p-6">
          <Skeleton className="h-8 w-96 mb-3" />
          <div className="flex items-center gap-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-6 w-20" />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {loading ? (
          <PatientHeaderSkeleton />
        ) : (
          <>
            {/* Navigation Bar */}
            <div className="mb-6">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBackToPatientSelection}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Patient Selection
              </Button>
            </div>

            {/* Patient Information Card */}
            <Card className="mb-8 shadow-sm border-0 bg-white">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <User className="h-5 w-5 text-blue-600" />
                      <h1 className="text-2xl font-bold text-gray-900">
                        {displayName}
                      </h1>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                      {patient?.tb_code && (
                        <div className="flex items-center gap-1">
                          <Hash className="h-4 w-4" />
                          <span className="font-medium">TB Code:</span>
                          <span className="font-mono bg-gray-100 px-2 py-1 rounded text-xs">
                            {patient.tb_code}
                          </span>
                        </div>
                      )}

                      {patient?.status && (
                        <div className="flex items-center gap-2">
                          <span className="font-medium">Status:</span>
                          <Badge
                            variant={getStatusVariant(patient.status)}
                            className="text-xs"
                          >
                            {patient.status
                              .split(" ")
                              .map(
                                (word) =>
                                  word.charAt(0).toUpperCase() +
                                  word.slice(1).toLowerCase()
                              )
                              .join(" ")}
                          </Badge>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-2 text-sm text-gray-500">
                      <Calendar className="h-4 w-4" />
                      <span>
                        Viewing scheduled reminders and medication timeline
                      </span>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRefreshReminders}
                      disabled={loading}
                      className="flex items-center gap-2"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </Button>
                  </div>
                </div>

                {/* Patient not found state */}
                {!patient && !loading && (
                  <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg mt-4">
                    <AlertCircle className="h-5 w-5 text-amber-600" />
                    <div>
                      <p className="text-sm font-medium text-amber-800">
                        Patient Information Unavailable
                      </p>
                      <p className="text-xs text-amber-600">
                        Patient details could not be loaded, but you can still
                        view available reminders.
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {/* Reminder Statistics Component */}
        <div className="mb-6">
          <ReminderStatistics
            reminders={reminders}
            isLoading={loading}
            patientName={displayName}
          />
        </div>

        {/* Reminder Scheduler Component */}
        <div className="bg-white rounded-lg shadow-sm border-0">
          <ReminderScheduler
            reminders={reminders}
            isLoading={loading}
            onRefresh={handleRefreshReminders}
            patientName={displayName}
            selectedDate={selectedDate}
            onDateChange={setSelectedDate}
            onUpdateStatus={handleStatusUpdate}
            onUpdateReminder={handleReminderUpdate}
          />
        </div>
      </div>
    </div>
  );
}
