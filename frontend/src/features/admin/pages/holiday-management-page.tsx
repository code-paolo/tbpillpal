import React, { useState, useEffect, useMemo } from "react";
import { format, isSameDay, addDays, isWeekend } from "date-fns";
import {
  CalendarIcon,
  Plus,
  Search,
  RefreshCw,
  Settings,
  Download,
  Upload,
  AlertTriangle,
  List,
  Clock,
  Users,
  Calendar,
  Edit,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import "@/styles/datepicker-custom.css";
import Swal from "sweetalert2";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";

import {
  holidayService,
  Holiday,
  HolidayFormData,
} from "../services/holiday-service";
import { HolidayForm } from "../components/holiday-form";
import { HolidayList } from "../components/holiday-list";
import { isHolidayOrWeekend } from "@/utils/philippine-holidays";

// Import SMS and notification services
import { sendMonthlyCheckupReschedulingSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";

interface CalendarHoliday {
  id?: string;
  name: string;
  date: Date;
  type: "regular" | "special_non_working" | "special_working" | "custom";
  source: "philippine" | "custom" | "government";
  scope: "national" | "local";
  description?: string;
  is_recurring: boolean;
}

interface PendingReminder {
  id: string;
  due_date: any; // Firestore Timestamp or Date
  patient_name?: string;
  patient_ref?: any; // Firestore DocumentReference
  tb_code?: string;
  monthly_checkup_ref?: any; // Firestore DocumentReference
  notes?: string;
  status: string;
  reminder_type: string;
}

// Simple Error Boundary Component
class HolidayErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null; errorInfo: React.ErrorInfo | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("HolidayManagementPage Error:", error);
    console.error("Error Info:", errorInfo);
    this.setState({
      error,
      errorInfo,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container mx-auto p-6">
          <Card className="border-destructive">
            <CardHeader>
              <CardTitle className="text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Holiday Management Error
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="font-semibold mb-2">Error Details:</h3>
                <pre className="bg-muted p-4 rounded text-sm overflow-auto">
                  {this.state.error?.toString()}
                </pre>
              </div>
              {this.state.errorInfo && (
                <div>
                  <h3 className="font-semibold mb-2">Component Stack:</h3>
                  <pre className="bg-muted p-4 rounded text-sm overflow-auto">
                    {this.state.errorInfo.componentStack}
                  </pre>
                </div>
              )}
              <Button
                onClick={() => {
                  this.setState({
                    hasError: false,
                    error: null,
                    errorInfo: null,
                  });
                }}
                variant="outline"
              >
                Try Again
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

function HolidayManagementPageContent() {
  const { toast } = useToast();

  // State management
  const [holidays, setHolidays] = useState<CalendarHoliday[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

  // Calendar-specific filters
  const [calendarSearchQuery, setCalendarSearchQuery] = useState("");
  const [calendarTypeFilter, setCalendarTypeFilter] = useState<string>("all");
  const [calendarSourceFilter, setCalendarSourceFilter] =
    useState<string>("all");
  const [calendarScopeFilter, setCalendarScopeFilter] = useState<string>("all");

  // Table-specific filters
  const [tableSearchQuery, setTableSearchQuery] = useState("");
  const [tableTypeFilter, setTableTypeFilter] = useState<string>("all");
  const [tableSourceFilter, setTableSourceFilter] = useState<string>("all");
  const [tableScopeFilter, setTableScopeFilter] = useState<string>("all");
  const [tableRecurringFilter, setTableRecurringFilter] =
    useState<string>("all");
  const [tableDateRangeFilter, setTableDateRangeFilter] =
    useState<string>("all");

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedHoliday, setSelectedHoliday] =
    useState<CalendarHoliday | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Rescheduling state
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [conflictingReminders, setConflictingReminders] = useState<any[]>([]);
  const [pendingHolidayData, setPendingHolidayData] =
    useState<HolidayFormData | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isUpdatingMode, setIsUpdatingMode] = useState(false);

  // Date analysis state
  const [selectedDateAnalysis, setSelectedDateAnalysis] = useState<any[]>([]);
  const [isAnalyzingDate, setIsAnalyzingDate] = useState(false);
  const [showDateAnalysis, setShowDateAnalysis] = useState(false);

  // New states for date-first workflow
  const [addModalSelectedDate, setAddModalSelectedDate] = useState<Date | null>(
    null
  );
  const [editModalSelectedDate, setEditModalSelectedDate] =
    useState<Date | null>(null);
  const [showAddFormFields, setShowAddFormFields] = useState(false);
  const [showEditFormFields, setShowEditFormFields] = useState(false);

  // Load holidays on component mount and year change
  useEffect(() => {
    loadHolidays();
    // Auto-sync Philippine holidays on first load
    autoSyncPhilippineHolidays();
  }, [currentYear]);

  // Auto-sync Philippine holidays
  const autoSyncPhilippineHolidays = async () => {
    try {
      await holidayService.autoSyncPhilippineHolidays();
      console.log("Auto-sync of Philippine holidays completed");
    } catch (error) {
      console.error("Auto-sync failed:", error);
      // Don't show error toast for auto-sync failures to avoid annoying users
    }
  };

  // Manual sync Philippine holidays
  const handleSyncPhilippineHolidays = async () => {
    try {
      setIsSyncing(true);
      await holidayService.syncPhilippineHolidaysToFirestore(currentYear);

      toast({
        title: "Sync completed",
        description: `Philippine holidays for ${currentYear} have been synced to Firestore.`,
      });

      // Reload holidays to show the synced data
      await loadHolidays();
    } catch (error) {
      console.error("Error syncing Philippine holidays:", error);
      toast({
        variant: "destructive",
        title: "Sync failed",
        description: "Failed to sync Philippine holidays. Please try again.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Get holiday color based on type, source, and scope for distinct visual identification
  const getHolidayColor = (holiday: CalendarHoliday) => {
    // National holidays (Philippine or Government)
    if (
      holiday.source === "philippine" ||
      holiday.source === "government" ||
      holiday.scope === "national"
    ) {
      if (holiday.type === "regular") return "#dc2626"; // Red for regular national holidays
      if (holiday.type === "special_non_working") return "#2563eb"; // Blue for special non-working
      if (holiday.type === "special_working") return "#7c3aed"; // Purple for special working
      return "#2563eb"; // Default blue for government holidays
    }

    // Local holidays
    if (holiday.scope === "local") {
      if (holiday.type === "regular") return "#16a34a"; // Green for local regular
      if (holiday.type === "special_non_working") return "#059669"; // Emerald for local special non-working
      if (holiday.type === "special_working") return "#0d9488"; // Teal for local special working
      return "#10b981"; // Green for other local holidays
    }

    // Custom holidays
    if (holiday.source === "custom" || holiday.type === "custom") {
      return "#6b7280"; // Gray for custom holidays
    }

    // Default fallback
    return "#6b7280"; // Gray as default
  };

  const loadHolidays = async () => {
    try {
      setIsLoading(true);
      setError(null);
      console.log("Loading holidays for year:", currentYear);

      const calendarHolidays = await holidayService.getCalendarHolidays(
        currentYear
      );

      console.log("Loaded holidays:", calendarHolidays);
      // Ensure is_recurring is always a boolean and transform legacy values
      const processedHolidays = calendarHolidays.map((holiday) => ({
        ...holiday,
        is_recurring: holiday.is_recurring || false,
        scope:
          (holiday as any).scope === "regional"
            ? "local"
            : holiday.scope || "national", // Map regional to local, provide default scope
        source: (() => {
          const rawSource = (holiday as any).source;
          if (rawSource === "regional" || rawSource === "local") {
            return "government" as const;
          }
          if (rawSource === "philippine") {
            return "philippine" as const;
          }
          return "custom" as const;
        })(), // Map regional/local to government, provide default source
      }));
      setHolidays(processedHolidays);
    } catch (error) {
      console.error("Error loading holidays:", error);
      setError(
        error instanceof Error ? error.message : "Failed to load holidays"
      );
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load holidays. Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Calendar-specific filtered holidays
  const calendarFilteredHolidays = useMemo(() => {
    return holidays.filter((holiday) => {
      // Calendar search filter
      if (calendarSearchQuery) {
        const query = calendarSearchQuery.toLowerCase();
        const searchableText = [
          holiday.name,
          holiday.description,
          holiday.type,
          holiday.source,
          holiday.scope,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!searchableText.includes(query)) {
          return false;
        }
      }

      // Calendar type filter
      if (calendarTypeFilter !== "all" && holiday.type !== calendarTypeFilter) {
        return false;
      }

      // Calendar source filter
      if (
        calendarSourceFilter !== "all" &&
        holiday.source !== calendarSourceFilter
      ) {
        return false;
      }

      // Calendar scope filter
      if (
        calendarScopeFilter !== "all" &&
        holiday.scope !== calendarScopeFilter
      ) {
        return false;
      }

      return true;
    });
  }, [
    holidays,
    calendarSearchQuery,
    calendarTypeFilter,
    calendarSourceFilter,
    calendarScopeFilter,
  ]);

  // Table-specific filtered holidays with comprehensive filters
  const tableFilteredHolidays = useMemo(() => {
    return holidays.filter((holiday) => {
      // Table search filter
      if (tableSearchQuery) {
        const query = tableSearchQuery.toLowerCase();
        const searchableText = [
          holiday.name,
          holiday.description,
          holiday.type,
          holiday.source,
          holiday.scope,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!searchableText.includes(query)) {
          return false;
        }
      }

      // Table type filter
      if (tableTypeFilter !== "all" && holiday.type !== tableTypeFilter) {
        return false;
      }

      // Table source filter
      if (tableSourceFilter !== "all" && holiday.source !== tableSourceFilter) {
        return false;
      }

      // Table scope filter
      if (tableScopeFilter !== "all" && holiday.scope !== tableScopeFilter) {
        return false;
      }

      // Table recurring filter
      if (tableRecurringFilter !== "all") {
        const isRecurring = holiday.is_recurring === true;
        if (tableRecurringFilter === "recurring" && !isRecurring) {
          return false;
        }
        if (tableRecurringFilter === "one-time" && isRecurring) {
          return false;
        }
      }

      // Table date range filter
      if (tableDateRangeFilter !== "all") {
        const holidayDate = new Date(holiday.date);
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        switch (tableDateRangeFilter) {
          case "this-month":
            if (
              holidayDate.getMonth() !== currentMonth ||
              holidayDate.getFullYear() !== currentYear
            ) {
              return false;
            }
            break;
          case "next-month":
            const nextMonth = new Date(currentYear, currentMonth + 1);
            if (
              holidayDate.getMonth() !== nextMonth.getMonth() ||
              holidayDate.getFullYear() !== nextMonth.getFullYear()
            ) {
              return false;
            }
            break;
          case "this-quarter":
            const quarterStart = Math.floor(currentMonth / 3) * 3;
            const quarterEnd = quarterStart + 2;
            const holidayMonth = holidayDate.getMonth();
            if (
              holidayMonth < quarterStart ||
              holidayMonth > quarterEnd ||
              holidayDate.getFullYear() !== currentYear
            ) {
              return false;
            }
            break;
          case "past":
            if (holidayDate >= now) {
              return false;
            }
            break;
          case "upcoming":
            if (holidayDate < now) {
              return false;
            }
            break;
        }
      }

      return true;
    });
  }, [
    holidays,
    tableSearchQuery,
    tableTypeFilter,
    tableSourceFilter,
    tableScopeFilter,
    tableRecurringFilter,
    tableDateRangeFilter,
  ]);

  // Create calendar events from calendar-filtered holidays
  const calendarEvents = useMemo(() => {
    return calendarFilteredHolidays.map((holiday) => ({
      id: holiday.id || `${holiday.name}-${holiday.date.getTime()}`,
      title: `🇵🇭 ${holiday.name}`,
      date: format(holiday.date, "yyyy-MM-dd"),
      allDay: true,
      backgroundColor: getHolidayColor(holiday),
      borderColor: getHolidayColor(holiday),
      textColor: "#92400e", // yellow-800 - same as reminder scheduler
      className: "philippine-holiday", // Add class for consistency
      extendedProps: {
        holiday,
        eventType: "holiday",
        holidayName: holiday.name,
        isPhilippineHoliday: holiday.source === "philippine",
      },
    }));
  }, [calendarFilteredHolidays]);

  // Handle calendar event click
  const handleCalendarEventClick = (clickInfo: any) => {
    const holiday = clickInfo.event.extendedProps.holiday as CalendarHoliday;

    if (holiday.source === "custom") {
      setSelectedHoliday(holiday);
      setShowEditModal(true);
    } else {
      // Show info toast for Philippine holidays - match reminder scheduler format
      toast({
        title: "Philippine Holiday",
        description: holiday.name,
        duration: 3000,
      });
    }
  };

  // Automatic date analysis functionality
  const analyzeDateForCheckups = async (selectedDate: Date) => {
    try {
      setIsAnalyzingDate(true);

      const conflicts = await analyzeReminderConflicts(selectedDate);
      setSelectedDateAnalysis(conflicts);
      // Note: No need to setShowDateAnalysis(true) since analysis section is always visible when date is selected
    } catch (error) {
      console.error("Error analyzing date:", error);
      toast({
        title: "Analysis Error",
        description: "Could not analyze selected date for conflicts.",
        variant: "destructive",
      });
    } finally {
      setIsAnalyzingDate(false);
    }
  };

  const handleEditHoliday = async (data: HolidayFormData) => {
    // Check if it's a special non-working holiday
    if (data.type === "special_non_working") {
      setIsAnalyzing(true);
      setPendingHolidayData(data);
      setIsUpdatingMode(true);

      try {
        const conflicts = await analyzeReminderConflicts(data.date);
        setConflictingReminders(conflicts);

        if (conflicts.length > 0) {
          setShowConflictModal(true);
          setIsAnalyzing(false);
          return; // Don't proceed with updating holiday yet
        }
      } catch (error) {
        console.error("Error analyzing conflicts:", error);
        toast({
          title: "Analysis Error",
          description:
            "Could not analyze reminder conflicts. Proceeding with holiday update.",
          variant: "destructive",
        });
      }
      setIsAnalyzing(false);
    }

    // Proceed with normal holiday update
    await proceedWithHolidayAction(data, true);
  };

  const proceedWithHolidayAction = async (
    data: HolidayFormData,
    isUpdate: boolean
  ) => {
    // Show loading dialog with real-time updates
    const loadingDialog = Swal.fire({
      title: `${isUpdate ? "Updating" : "Adding"} Holiday...`,
      html: `
        <div class="text-left space-y-3">
          <div class="flex items-center gap-3 p-3 rounded-lg bg-blue-50">
            <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
            <div>
              <p class="font-medium text-blue-800" id="current-step">Initializing ${
                isUpdate ? "update" : "creation"
              }...</p>
              <p class="text-xs text-blue-600" id="step-details">Preparing holiday data</p>
            </div>
          </div>
          
          <div class="space-y-2">
            <div class="flex items-center gap-2 text-sm" id="step-validation">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Validating holiday data</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-database">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">${
                isUpdate ? "Updating" : "Saving"
              } to database</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-refresh">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Refreshing holiday list</span>
            </div>
          </div>
        </div>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      backdrop: `
        rgba(0,0,0,0.6)
        center
        no-repeat
      `,
      showConfirmButton: false,
      customClass: {
        popup: "rounded-lg max-w-lg",
        title: "text-lg font-semibold",
        htmlContainer: "text-sm",
        container: "!z-[99999]",
      },
    });

    // Helper function to update step status
    const updateStep = (
      stepId: string,
      status: "current" | "completed" | "error",
      message?: string
    ) => {
      const stepElement = document.getElementById(stepId);
      const circle = stepElement?.querySelector("div");
      const text = stepElement?.querySelector("span");

      if (circle && text) {
        if (status === "current") {
          circle.className =
            "w-4 h-4 rounded-full border-2 border-blue-500 bg-blue-100 animate-pulse";
          text.className = "text-blue-700 font-medium";
        } else if (status === "completed") {
          circle.className =
            "w-4 h-4 rounded-full bg-green-500 flex items-center justify-center";
          circle.innerHTML =
            '<svg class="w-2 h-2 text-white" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"></path></svg>';
          text.className = "text-green-700";
        } else if (status === "error") {
          circle.className =
            "w-4 h-4 rounded-full bg-red-500 flex items-center justify-center";
          circle.innerHTML =
            '<svg class="w-2 h-2 text-white" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>';
          text.className = "text-red-700";
        }

        if (message) {
          text.textContent = message;
        }
      }
    };

    // Helper function to update main status
    const updateMainStatus = (title: string, details: string) => {
      const titleElement = document.getElementById("current-step");
      const detailsElement = document.getElementById("step-details");
      if (titleElement) titleElement.textContent = title;
      if (detailsElement) detailsElement.textContent = details;
    };

    try {
      setIsSubmitting(true);

      // Step 1: Validate holiday data
      updateStep("step-validation", "current");
      updateMainStatus(
        "Validating Holiday Data...",
        "Checking required fields and formatting"
      );

      await new Promise((resolve) => setTimeout(resolve, 500)); // Small delay for UX

      if (!data.name || !data.date) {
        updateStep("step-validation", "error", "Missing required fields");
        throw new Error("Holiday name and date are required");
      }

      updateStep("step-validation", "completed", "Holiday data validated");

      // Step 2: Save to database
      updateStep("step-database", "current");
      updateMainStatus(
        `${isUpdate ? "Updating" : "Saving"} Holiday...`,
        `${isUpdate ? "Modifying existing" : "Creating new"} holiday record`
      );

      if (isUpdate && selectedHoliday) {
        await holidayService.updateHoliday(selectedHoliday.id!, data);
      } else {
        await holidayService.addHoliday(data);
      }

      updateStep(
        "step-database",
        "completed",
        `Holiday ${isUpdate ? "updated" : "saved"} successfully`
      );

      // Step 3: Refresh holiday list
      updateStep("step-refresh", "current");
      updateMainStatus(
        "Refreshing Holiday List...",
        "Loading updated holiday data"
      );

      await loadHolidays();

      updateStep("step-refresh", "completed", "Holiday list refreshed");

      // Close the loading dialog
      Swal.close();

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Show success dialog
      await Swal.fire({
        icon: "success",
        title: `Holiday ${isUpdate ? "Updated" : "Added"} Successfully!`,
        html: `
          <div class="text-sm text-gray-600 space-y-2">
            <p><strong>Holiday Name:</strong> ${data.name}</p>
            <p><strong>Date:</strong> ${format(
              data.date,
              "EEEE, MMMM dd, yyyy"
            )}</p>
            <p><strong>Type:</strong> ${data.type.replace("_", " ")}</p>
            <p><strong>Scope:</strong> ${data.scope}</p>
            <p class="text-green-600">Holiday has been ${
              isUpdate ? "updated" : "saved"
            } successfully</p>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        backdrop: `
          rgba(0,0,0,0.4)
          center
          no-repeat
        `,
        confirmButtonColor: "#059669",
        confirmButtonText: "Continue",
        customClass: {
          popup: "rounded-lg",
          title: "text-lg font-semibold text-green-700",
          htmlContainer: "text-sm",
          container: "!z-[99999]",
        },
      });

      // Close modals and reset state
      if (isUpdate) {
        setShowEditModal(false);
      } else {
        setShowAddModal(false);
      }

      toast({
        title: `Holiday ${isUpdate ? "Updated" : "Added"}`,
        description: `Holiday has been ${
          isUpdate ? "updated" : "added"
        } successfully.`,
      });
    } catch (error) {
      console.error("Error saving holiday:", error);

      // Close the loading dialog first
      Swal.close();

      // Small delay before showing error
      await new Promise((resolve) => setTimeout(resolve, 200));

      await Swal.fire({
        icon: "error",
        title: `Holiday ${isUpdate ? "Update" : "Creation"} Failed`,
        html: `
          <div class="text-sm text-gray-600 space-y-2">
            <p class="text-red-600">An error occurred while ${
              isUpdate ? "updating" : "creating"
            } the holiday</p>
            <p><strong>Error details:</strong></p>
            <p class="bg-gray-100 p-2 rounded text-xs font-mono">${
              error instanceof Error
                ? error.message
                : "An unknown error occurred."
            }</p>
            <p class="text-gray-500">Please try again or contact support if the problem persists.</p>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        backdrop: `
          rgba(0,0,0,0.5)
          center
          no-repeat
        `,
        confirmButtonColor: "#dc2626",
        confirmButtonText: "Try Again",
        customClass: {
          popup: "rounded-lg",
          title: "text-lg font-semibold text-red-700",
          htmlContainer: "text-sm",
          container: "!z-[99999]",
        },
      });

      toast({
        title: "Error",
        description: "Failed to save holiday. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
      setSelectedHoliday(null);
    }
  };

  const handleConflictResolution = async (shouldReschedule: boolean) => {
    if (!pendingHolidayData) return;

    try {
      setIsRescheduling(true);

      // First, save the holiday
      await proceedWithHolidayAction(pendingHolidayData, isUpdatingMode);

      // If user chose to reschedule, update the conflicting reminders
      if (shouldReschedule && conflictingReminders.length > 0) {
        const db = getFirestore();
        let successCount = 0;
        let errorCount = 0;

        for (const conflict of conflictingReminders) {
          try {
            // Update reminder document
            const reminderRef = doc(db, "reminders", conflict.id);
            await updateDoc(reminderRef, {
              due_date: Timestamp.fromDate(conflict.adjustedDate),
              updated_at: serverTimestamp(),
              notes: `${
                conflict.notes ? conflict.notes + " | " : ""
              }Rescheduled from ${format(
                conflict.currentDate,
                "MMM dd, yyyy"
              )} to ${format(
                conflict.adjustedDate,
                "MMM dd, yyyy"
              )} due to special non-working holiday: ${
                pendingHolidayData.name
              }.`,
            });

            // Update monthly checkup document if it exists
            if (conflict.monthlyCheckupRef) {
              await updateDoc(conflict.monthlyCheckupRef, {
                checkup_date: Timestamp.fromDate(conflict.adjustedDate),
                updated_at: serverTimestamp(),
              });
            }

            // Send SMS notification and in-app notification to patient
            try {
              // Get patient document to fetch phone number and user_ref
              const reminderDoc = await getDoc(reminderRef);
              if (reminderDoc.exists()) {
                const reminderData = reminderDoc.data() as any;

                if (reminderData?.patient_ref) {
                  const patientDoc = await getDoc(reminderData.patient_ref);
                  if (patientDoc.exists()) {
                    const patientData = patientDoc.data() as any;

                    // Send SMS notification if phone number exists
                    // Follow the relationship chain: patients -> user_ref -> users (where contact_number is stored)
                    let phoneNumber = null;

                    // First try to get contact_number from user document (correct approach)
                    if (patientData?.user_ref) {
                      try {
                        const userDoc = await getDoc(patientData.user_ref);
                        if (userDoc.exists()) {
                          const userData = userDoc.data() as any;
                          phoneNumber = userData?.contact_number;
                          console.log(
                            `Found contact_number in user document: ${phoneNumber}`
                          );
                        }
                      } catch (userFetchError) {
                        console.warn(
                          `Failed to fetch user document for patient ${conflict.patientName}:`,
                          userFetchError
                        );
                      }
                    }

                    // Fallback: try legacy phone_number field in patient document
                    if (!phoneNumber) {
                      phoneNumber = patientData?.phone_number;
                      if (phoneNumber) {
                        console.log(
                          `Using legacy phone_number from patient document: ${phoneNumber}`
                        );
                      }
                    }

                    if (phoneNumber) {
                      console.log(
                        `Sending SMS to patient ${conflict.patientName} at ${phoneNumber}`
                      );
                      try {
                        await sendMonthlyCheckupReschedulingSms({
                          patientName: conflict.patientName,
                          patientPhoneNumber: phoneNumber,
                          checkupMonth: format(
                            conflict.adjustedDate,
                            "MMMM yyyy"
                          ),
                          originalDate: conflict.currentDate,
                          newDate: conflict.adjustedDate,
                          reason: `special non-working holiday: ${pendingHolidayData.name}`,
                        });
                        console.log(
                          `SMS sent successfully to ${conflict.patientName}`
                        );
                      } catch (smsError) {
                        console.error(
                          `SMS sending failed for ${conflict.patientName}:`,
                          smsError
                        );
                        // Don't throw - let the process continue for other patients
                      }
                    } else {
                      console.warn(
                        `No phone number found for patient ${conflict.patientName} - SMS not sent`
                      );
                      console.log(`Patient data structure:`, {
                        hasUserRef: !!patientData?.user_ref,
                        patientDataKeys: Object.keys(patientData || {}),
                      });
                    }

                    // Send in-app notification
                    await patientNotificationService.createMonthlyCheckupReschedulingNotification(
                      {
                        patient_ref: reminderData.patient_ref,
                        tb_code: conflict.tbCode,
                        checkupMonth: format(
                          conflict.adjustedDate,
                          "MMMM yyyy"
                        ),
                        originalDate: conflict.currentDate,
                        newDate: conflict.adjustedDate,
                        reason: `special non-working holiday: ${pendingHolidayData.name}`,
                      }
                    );
                  }
                }
              }
            } catch (notificationError) {
              console.warn(
                `Failed to send notifications for reminder ${conflict.id}:`,
                notificationError
              );
              // Don't fail the entire operation if notifications fail
            }

            successCount++;
          } catch (error) {
            console.error(`Error rescheduling reminder ${conflict.id}:`, error);
            errorCount++;
          }
        }

        toast({
          title: "Rescheduling Complete",
          description: `Successfully rescheduled ${successCount} reminders${
            errorCount > 0 ? ` (${errorCount} failed)` : ""
          }.`,
          variant: errorCount > 0 ? "destructive" : "default",
        });
      }

      // Close modal and reset state
      setShowConflictModal(false);
      setConflictingReminders([]);
      setPendingHolidayData(null);
      setIsUpdatingMode(false);
    } catch (error) {
      console.error("Error handling conflict resolution:", error);
      toast({
        title: "Error",
        description: "An error occurred during conflict resolution.",
        variant: "destructive",
      });
    } finally {
      setIsRescheduling(false);
    }
  };

  // Handle delete holiday
  const handleDeleteHoliday = async (holidayId: string) => {
    try {
      await holidayService.deleteHoliday(holidayId);

      toast({
        title: "Holiday deleted",
        description: "Holiday has been deleted successfully.",
      });

      await loadHolidays();
    } catch (error) {
      console.error("Error deleting holiday:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to delete holiday. Please try again.",
      });
    }
  };

  // Handle edit from list
  const handleEditFromList = (holiday: CalendarHoliday) => {
    setSelectedHoliday(holiday);
    setEditModalSelectedDate(holiday.date);
    setShowEditFormFields(true);
    setShowEditModal(true);

    // Automatically analyze the selected date
    handleEditModalDateSelect(holiday.date);
  };

  // Custom event renderer to match reminder scheduler holiday styling
  const renderHolidayEvent = (eventInfo: any) => {
    const extendedProps = eventInfo.event.extendedProps;

    if (extendedProps?.eventType === "holiday") {
      const holiday = extendedProps.holiday as CalendarHoliday;
      const holidayColor = getHolidayColor(holiday);

      // Determine badge text based on source and type
      let badgeText = "🗓️ Holiday";
      if (holiday.source === "philippine") {
        if (holiday.type === "regular") badgeText = "🇵🇭 Regular";
        else if (holiday.type === "special_non_working")
          badgeText = "🇵🇭 Special NW";
        else if (holiday.type === "special_working") badgeText = "🇵🇭 Special W";
        else badgeText = "🇵🇭 Holiday";
      } else if (holiday.source === "government") {
        badgeText = "🏛️ Government";
      } else if (holiday.source === "custom") {
        badgeText = "📅 Custom";
      }

      return (
        <div
          className="relative w-full h-[72px] text-xs rounded-lg border-l-4 bg-white shadow-sm transition-all duration-200 hover:shadow-md cursor-pointer overflow-hidden"
          style={{
            borderLeftColor: holidayColor,
          }}
        >
          <div className="p-2 h-full flex flex-col justify-between">
            <div className="flex items-center gap-2">
              <div
                className="inline-flex items-center justify-center rounded-md p-1 shrink-0"
                style={{ backgroundColor: `${holidayColor}20` }}
              >
                <CalendarIcon
                  className="h-3.5 w-3.5"
                  style={{ color: holidayColor }}
                />
              </div>
              <span
                className="font-medium truncate text-xs"
                style={{ color: "#374151" }}
              >
                {holiday.name}
              </span>
            </div>
            <div className="mt-auto">
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-medium"
                style={{
                  backgroundColor: `${holidayColor}15`,
                  color: holidayColor,
                  border: `1px solid ${holidayColor}30`,
                }}
              >
                {badgeText}
              </span>
            </div>
          </div>

          {/* Left border accent */}
          <div
            className="absolute top-0 right-0 bottom-0 w-1 opacity-20"
            style={{ backgroundColor: holidayColor }}
          />
        </div>
      );
    }

    return null;
  };

  // Rescheduling functionality
  const findNextBusinessDay = async (startDate: Date): Promise<Date> => {
    let nextDate = new Date(startDate);
    let attempts = 0;
    const maxAttempts = 30; // Prevent infinite loops

    while (attempts < maxAttempts) {
      nextDate = addDays(nextDate, 1);

      // Check if it's a weekend
      if (isWeekend(nextDate)) {
        attempts++;
        continue;
      }

      // Check if it's a holiday
      const isHolidayDate = await isHolidayOrWeekend(nextDate);
      if (!isHolidayDate) {
        return nextDate;
      }

      attempts++;
    }

    // If we can't find a business day within 30 days, return the original date + 1
    return addDays(startDate, 1);
  };

  const rescheduleMonthlyCheckupReminders = async () => {
    try {
      setIsRescheduling(true);

      // Show initial confirmation with SweetAlert2
      const initialConfirmation = await Swal.fire({
        title: "Reschedule Monthly Checkup Reminders",
        html: `
          <div class="text-left space-y-4">
            <div class="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <h4 class="font-semibold text-blue-800 mb-2">📋 What this will do:</h4>
              <ul class="text-sm text-blue-700 space-y-1">
                <li>• Find all <strong>Pending</strong> monthly checkup reminders</li>
                <li>• Reschedule them by <strong>+1 day</strong> from current date</li>
                <li>• Avoid weekends and holidays automatically</li>
                <li>• Update both reminder and linked monthly checkup dates</li>
              </ul>
            </div>
            
            <div class="bg-amber-50 p-4 rounded-lg border border-amber-200">
              <h4 class="font-semibold text-amber-800 mb-2">⚠️ Important Notes:</h4>
              <ul class="text-sm text-amber-700 space-y-1">
                <li>• Only affects reminders with status "Pending"</li>
                <li>• Only affects "MonthlyCheckup" reminder types</li>
                <li>• Changes are permanent and cannot be undone</li>
                <li>• Patients will be notified of the new dates</li>
              </ul>
            </div>
            
            <div class="bg-red-50 p-4 rounded-lg border border-red-200">
              <p class="text-sm text-red-700 font-medium">
                🔒 This dialog cannot be closed by clicking outside or pressing Escape.
              </p>
            </div>
          </div>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "📊 Analyze Reminders",
        cancelButtonText: "❌ Cancel",
        confirmButtonColor: "#3b82f6",
        cancelButtonColor: "#6b7280",
        allowOutsideClick: false,
        allowEscapeKey: false,
        width: "600px",
      });

      if (!initialConfirmation.isConfirmed) {
        setIsRescheduling(false);
        return;
      }

      // Show loading while fetching reminders
      Swal.fire({
        title: "Analyzing Reminders...",
        html: `
          <div class="text-center space-y-4">
            <div class="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent mx-auto"></div>
            <p class="text-gray-600">Searching for pending monthly checkup reminders...</p>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
      });

      // Fetch pending monthly checkup reminders from Firestore
      const db = getFirestore();
      const remindersQuery = query(
        collection(db, "reminders"),
        where("status", "==", "Pending"),
        where("reminder_type", "==", "MonthlyCheckup")
      );

      const remindersSnapshot = await getDocs(remindersQuery);
      const pendingReminders = remindersSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as PendingReminder[];

      if (pendingReminders.length === 0) {
        await Swal.fire({
          title: "No Reminders Found",
          html: `
            <div class="text-center space-y-4">
              <div class="text-6xl">📅</div>
              <p class="text-gray-600">No pending monthly checkup reminders found to reschedule.</p>
            </div>
          `,
          icon: "info",
          confirmButtonText: "OK",
          allowOutsideClick: false,
          allowEscapeKey: false,
        });
        setIsRescheduling(false);
        return;
      }

      // Process reminders and calculate new dates
      const reschedulingPlan = [];
      for (const reminder of pendingReminders) {
        const currentDate = reminder.due_date?.toDate
          ? reminder.due_date.toDate()
          : new Date(reminder.due_date);
        const newDate = await findNextBusinessDay(currentDate);

        reschedulingPlan.push({
          id: reminder.id,
          patientName: reminder.patient_name || "Unknown Patient",
          tbCode: reminder.tb_code || "N/A",
          currentDate: currentDate,
          newDate: newDate,
          monthlyCheckupRef: reminder.monthly_checkup_ref,
          notes: reminder.notes || "",
        });
      }

      // Show detailed confirmation with all affected patients
      const patientsListHtml = reschedulingPlan
        .map(
          (plan, index) => `
          <tr class="border-b">
            <td class="py-2 px-3 text-left">${index + 1}</td>
            <td class="py-2 px-3 text-left font-medium">${plan.patientName}</td>
            <td class="py-2 px-3 text-left">${plan.tbCode}</td>
            <td class="py-2 px-3 text-left">${format(
              plan.currentDate,
              "MMM dd, yyyy"
            )}</td>
            <td class="py-2 px-3 text-left font-semibold text-green-600">${format(
              plan.newDate,
              "MMM dd, yyyy"
            )}</td>
          </tr>
        `
        )
        .join("");

      const finalConfirmation = await Swal.fire({
        title: `Reschedule ${reschedulingPlan.length} Monthly Checkup Reminders`,
        html: `
          <div class="text-left space-y-4">
            <div class="bg-blue-50 p-4 rounded-lg border border-blue-200">
              <h4 class="font-semibold text-blue-800 mb-2">📊 Rescheduling Summary:</h4>
              <p class="text-sm text-blue-700">
                <strong>${reschedulingPlan.length}</strong> pending monthly checkup reminders will be rescheduled.
              </p>
            </div>
            
            <div class="max-h-64 overflow-y-auto border rounded-lg">
              <table class="w-full text-xs">
                <thead class="bg-gray-50 sticky top-0">
                  <tr>
                    <th class="py-2 px-3 text-left">#</th>
                    <th class="py-2 px-3 text-left">Patient Name</th>
                    <th class="py-2 px-3 text-left">TB Code</th>
                    <th class="py-2 px-3 text-left">Current Date</th>
                    <th class="py-2 px-3 text-left">New Date</th>
                  </tr>
                </thead>
                <tbody>
                  ${patientsListHtml}
                </tbody>
              </table>
            </div>
            
            <div class="bg-red-50 p-4 rounded-lg border border-red-200">
              <h4 class="font-semibold text-red-800 mb-2">⚠️ Final Confirmation Required:</h4>
              <ul class="text-sm text-red-700 space-y-1">
                <li>• This action will permanently update all reminder dates</li>
                <li>• Monthly checkup documents will also be updated</li>
                <li>• Patients will receive notifications about the changes</li>
                <li>• This action cannot be undone</li>
              </ul>
            </div>
            
            <div class="bg-gray-50 p-3 rounded-lg border">
              <p class="text-xs text-gray-600 text-center">
                🔒 This confirmation dialog cannot be closed until you make a decision.
              </p>
            </div>
          </div>
        `,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: `✅ Reschedule ${reschedulingPlan.length} Reminders`,
        cancelButtonText: "❌ Cancel Operation",
        confirmButtonColor: "#dc2626",
        cancelButtonColor: "#6b7280",
        allowOutsideClick: false,
        allowEscapeKey: false,
        width: "800px",
      });

      if (!finalConfirmation.isConfirmed) {
        setIsRescheduling(false);
        return;
      }

      // Show processing dialog
      Swal.fire({
        title: "Rescheduling Reminders...",
        html: `
          <div class="text-center space-y-4">
            <div class="animate-spin rounded-full h-12 w-12 border-4 border-green-500 border-t-transparent mx-auto"></div>
            <p class="text-gray-600">Processing <strong>${reschedulingPlan.length}</strong> reminders...</p>
            <div class="bg-blue-50 p-3 rounded-lg">
              <p class="text-sm text-blue-700">
                Please wait while we update reminder dates and notify patients.
              </p>
            </div>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
      });

      // Execute the rescheduling
      let successCount = 0;
      let errorCount = 0;
      const errors = [];

      for (const plan of reschedulingPlan) {
        try {
          // Update reminder document
          const reminderRef = doc(db, "reminders", plan.id);
          await updateDoc(reminderRef, {
            due_date: Timestamp.fromDate(plan.newDate),
            updated_at: serverTimestamp(),
            notes: `${
              plan.notes ? plan.notes + " | " : ""
            }Rescheduled from ${format(
              plan.currentDate,
              "MMM dd, yyyy"
            )} to ${format(
              plan.newDate,
              "MMM dd, yyyy"
            )} due to holiday/weekend conflict.`,
          });

          // Update monthly checkup document if it exists
          if (plan.monthlyCheckupRef) {
            await updateDoc(plan.monthlyCheckupRef, {
              checkup_date: Timestamp.fromDate(plan.newDate),
              updated_at: serverTimestamp(),
            });
          }

          successCount++;
        } catch (error) {
          console.error(`Error rescheduling reminder ${plan.id}:`, error);
          errorCount++;
          errors.push({
            patient: plan.patientName,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }

      // Show results
      if (errorCount === 0) {
        await Swal.fire({
          title: "✅ Rescheduling Complete!",
          html: `
            <div class="text-center space-y-4">
              <div class="text-6xl">🎉</div>
              <div class="bg-green-50 p-4 rounded-lg border border-green-200">
                <h4 class="font-semibold text-green-800 mb-2">Success Summary:</h4>
                <p class="text-sm text-green-700">
                  Successfully rescheduled <strong>${successCount}</strong> monthly checkup reminders.
                </p>
              </div>
              
              <div class="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h4 class="font-semibold text-blue-800 mb-2">What happened:</h4>
                <ul class="text-sm text-blue-700 space-y-1 text-left">
                  <li>• ✅ Updated ${successCount} reminder dates</li>
                  <li>• ✅ Updated linked monthly checkup documents</li>
                  <li>• ✅ Added rescheduling notes to reminders</li>
                  <li>• ✅ Avoided weekends and holidays</li>
                </ul>
              </div>
            </div>
          `,
          icon: "success",
          confirmButtonText: "🎯 Continue",
          confirmButtonColor: "#059669",
          allowOutsideClick: false,
          allowEscapeKey: false,
        });

        toast({
          title: "Rescheduling Complete",
          description: `Successfully rescheduled ${successCount} monthly checkup reminders.`,
        });
      } else {
        await Swal.fire({
          title: "⚠️ Rescheduling Completed with Errors",
          html: `
            <div class="text-left space-y-4">
              <div class="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                <h4 class="font-semibold text-yellow-800 mb-2">Partial Success:</h4>
                <p class="text-sm text-yellow-700">
                  Successfully rescheduled <strong>${successCount}</strong> reminders.
                  <br>Failed to reschedule <strong>${errorCount}</strong> reminders.
                </p>
              </div>
              
              ${
                errors.length > 0
                  ? `
                <div class="bg-red-50 p-4 rounded-lg border border-red-200">
                  <h4 class="font-semibold text-red-800 mb-2">Errors:</h4>
                  <ul class="text-sm text-red-700 space-y-1">
                    ${errors
                      .map((err) => `<li>• ${err.patient}: ${err.error}</li>`)
                      .join("")}
                  </ul>
                </div>
              `
                  : ""
              }
            </div>
          `,
          icon: "warning",
          confirmButtonText: "OK",
          confirmButtonColor: "#f59e0b",
          allowOutsideClick: false,
          allowEscapeKey: false,
        });

        toast({
          title: "Rescheduling Completed with Errors",
          description: `${successCount} successful, ${errorCount} failed.`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error during rescheduling:", error);

      await Swal.fire({
        title: "❌ Rescheduling Failed",
        html: `
          <div class="text-center space-y-4">
            <div class="text-6xl">💥</div>
            <div class="bg-red-50 p-4 rounded-lg border border-red-200">
              <h4 class="font-semibold text-red-800 mb-2">Error Details:</h4>
              <p class="text-sm text-red-700">
                ${
                  error instanceof Error
                    ? error.message
                    : "An unexpected error occurred during the rescheduling process."
                }
              </p>
            </div>
          </div>
        `,
        icon: "error",
        confirmButtonText: "OK",
        confirmButtonColor: "#dc2626",
        allowOutsideClick: false,
        allowEscapeKey: false,
      });

      toast({
        title: "Rescheduling Failed",
        description: "An error occurred during the rescheduling process.",
        variant: "destructive",
      });
    } finally {
      setIsRescheduling(false);
    }
  };

  // Custom Conflict Resolution Modal Component
  const ConflictResolutionModal = () => {
    if (!showConflictModal) return null;

    // Prevent body scroll
    React.useEffect(() => {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "unset";
      };
    }, []);

    return (
      <div className="fixed top-0 left-0 right-0 bottom-0 z-50 flex items-center justify-center overflow-hidden">
        {/* Backdrop - non-closeable */}
        <div className="fixed top-0 left-0 right-0 bottom-0 bg-black/60" />

        {/* Modal Content */}
        <div className="relative bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden">
          {/* Header */}
          <div className="bg-red-600 px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-6 w-6 text-white" />
                <div>
                  <h2 className="text-xl font-bold text-white">
                    Reminder Conflicts Detected
                  </h2>
                  <p className="text-red-100 text-sm">
                    {conflictingReminders.length} monthly checkup reminder
                    {conflictingReminders.length !== 1 ? "s" : ""} conflict
                    {conflictingReminders.length !== 1 ? "" : "s"} with this
                    special non-working holiday
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowConflictModal(false);
                  setConflictingReminders([]);
                  setPendingHolidayData(null);
                  setIsUpdatingMode(false);
                }}
                className="text-white hover:bg-red-700 hover:text-white"
                disabled={isRescheduling}
              >
                ← Back
              </Button>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
            {/* Holiday Information */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-blue-800 mb-2 flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Holiday Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-medium text-blue-700">Name:</span>
                  <p className="text-blue-600">{pendingHolidayData?.name}</p>
                </div>
                <div>
                  <span className="font-medium text-blue-700">Date:</span>
                  <p className="text-blue-600">
                    {pendingHolidayData?.date
                      ? format(pendingHolidayData.date, "EEEE, MMMM dd, yyyy")
                      : "N/A"}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-blue-700">Type:</span>
                  <p className="text-blue-600">Special Non-Working Holiday</p>
                </div>
              </div>
            </div>

            {/* Conflict Analysis */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-amber-800 mb-3 flex items-center gap-2">
                <Users className="h-4 w-4" />
                Affected Patients & Rescheduling Plan
              </h3>

              {/* Summary Stats */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-white rounded-lg p-3 border border-amber-200">
                  <div className="text-2xl font-bold text-amber-600">
                    {conflictingReminders.length}
                  </div>
                  <div className="text-sm text-amber-700">
                    Conflicting Reminders
                  </div>
                </div>
                <div className="bg-white rounded-lg p-3 border border-amber-200">
                  <div className="text-2xl font-bold text-green-600">
                    {
                      conflictingReminders.filter((r) => r.daysDifference <= 3)
                        .length
                    }
                  </div>
                  <div className="text-sm text-amber-700">
                    Rescheduled ≤3 Days
                  </div>
                </div>
                <div className="bg-white rounded-lg p-3 border border-amber-200">
                  <div className="text-2xl font-bold text-orange-600">
                    {
                      conflictingReminders.filter((r) => r.daysDifference > 3)
                        .length
                    }
                  </div>
                  <div className="text-sm text-amber-700">
                    Rescheduled &gt;3 Days
                  </div>
                </div>
              </div>

              {/* Detailed Conflict Table */}
              <div className="bg-white rounded-lg border border-amber-200 overflow-hidden">
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-amber-100 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          #
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          Patient Name
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          TB Code
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          Current Date
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          New Date
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-amber-800">
                          Days Shift
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {conflictingReminders.map((conflict, index) => (
                        <tr
                          key={conflict.id}
                          className="border-b border-amber-100 hover:bg-amber-25"
                        >
                          <td className="px-3 py-2 text-amber-700">
                            {index + 1}
                          </td>
                          <td className="px-3 py-2 font-medium text-gray-900">
                            {conflict.patientName}
                          </td>
                          <td className="px-3 py-2 text-gray-700">
                            {conflict.tbCode}
                          </td>
                          <td className="px-3 py-2 text-red-600 font-medium">
                            {format(conflict.currentDate, "MMM dd, yyyy")}
                          </td>
                          <td className="px-3 py-2 text-green-600 font-medium">
                            {format(conflict.adjustedDate, "MMM dd, yyyy")}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                conflict.daysDifference <= 1
                                  ? "bg-green-100 text-green-800"
                                  : conflict.daysDifference <= 3
                                  ? "bg-yellow-100 text-yellow-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              +{conflict.daysDifference} day
                              {conflict.daysDifference !== 1 ? "s" : ""}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Impact Warning */}
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-red-800 mb-2 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Important Considerations
              </h3>
              <ul className="text-sm text-red-700 space-y-1">
                <li>
                  • Patients will be automatically notified of their new
                  appointment dates
                </li>
                <li>
                  • Monthly checkup documents will be updated with new dates
                </li>
                <li>
                  • Rescheduling notes will be added to reminder records for
                  audit trail
                </li>
                <li>• This action cannot be undone once confirmed</li>
                <li>
                  • Healthcare workers will be notified of the schedule changes
                </li>
              </ul>
            </div>

            {/* Options */}
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-800 mb-3">
                Choose Your Action:
              </h3>
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg">
                  <div className="w-4 h-4 rounded-full bg-green-500 mt-0.5 flex-shrink-0"></div>
                  <div>
                    <div className="font-medium text-gray-900">
                      Proceed with Automatic Rescheduling
                    </div>
                    <div className="text-sm text-gray-600">
                      Add the holiday and automatically reschedule all
                      conflicting reminders to the next available business day.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg">
                  <div className="w-4 h-4 rounded-full bg-blue-500 mt-0.5 flex-shrink-0"></div>
                  <div>
                    <div className="font-medium text-gray-900">
                      Add Holiday Only
                    </div>
                    <div className="text-sm text-gray-600">
                      Add the holiday without rescheduling reminders. You can
                      manually reschedule them later.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
            <div className="flex flex-col sm:flex-row gap-3 justify-end">
              <Button
                variant="outline"
                onClick={() => handleConflictResolution(false)}
                disabled={isRescheduling}
                className="gap-2"
              >
                <Calendar className="h-4 w-4" />
                Add Holiday Only
              </Button>
              <Button
                onClick={() => handleConflictResolution(true)}
                disabled={isRescheduling}
                className="gap-2 bg-green-600 hover:bg-green-700"
              >
                {isRescheduling ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4" />
                    Proceed with Rescheduling
                  </>
                )}
              </Button>
            </div>

            {/* Non-closeable notice */}
            <div className="mt-3 text-center">
              <p className="text-xs text-gray-500">
                🔒 This dialog requires a decision and cannot be closed until
                you choose an action.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Custom Add Holiday Modal Component
  const CustomAddHolidayModal = () => {
    if (!showAddModal) return null;

    // Prevent body scroll
    React.useEffect(() => {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "unset";
      };
    }, []);

    return (
      <div className="fixed top-0 left-0 right-0 bottom-0 z-50 flex items-center justify-center overflow-hidden">
        {/* Backdrop - non-closeable */}
        <div className="fixed top-0 left-0 right-0 bottom-0 bg-black/60" />

        {/* Modal Content */}
        <div className="relative bg-white rounded-xl shadow-2xl max-w-4xl w-full mx-4 max-h-[95vh] overflow-hidden">
          {/* Header */}
          <div className="bg-white border-b border-gray-200 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="bg-blue-100 p-2 rounded-lg">
                <Plus className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Add New Holiday
                </h2>
                <p className="text-gray-600 text-sm">
                  {!addModalSelectedDate
                    ? "Step 1: Select a date for the holiday"
                    : "Step 2: Complete holiday details"}
                </p>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[calc(95vh-200px)]">
            {!addModalSelectedDate ? (
              /* Step 1: Date Selection */
              <div className="space-y-6">
                {/* Information Panel */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h3 className="font-semibold text-blue-800 mb-3 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Step 1: Select Holiday Date
                  </h3>
                  <p className="text-sm text-blue-700">
                    Please select the date for the holiday first. The system
                    will automatically check for conflicts with existing
                    schedules.
                  </p>
                </div>

                {/* Date Picker */}
                <div className="flex justify-center">
                  <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm holiday-datepicker">
                    <h4 className="font-medium text-gray-800 mb-3 text-center">
                      Select Holiday Date
                    </h4>
                    <DatePicker
                      selected={addModalSelectedDate}
                      onChange={(date: Date | null) =>
                        date && handleAddModalDateSelect(date)
                      }
                      minDate={new Date("1900-01-01")}
                      maxDate={new Date("2100-12-31")}
                      dateFormat="MMMM d, yyyy"
                      calendarClassName="shadow-lg border border-gray-200"
                      inline
                      showYearDropdown
                      showMonthDropdown
                      dropdownMode="select"
                    />
                  </div>
                </div>

                {/* Instructions */}
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-2">
                    Instructions:
                  </h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>• Click on a date in the calendar above</li>
                    <li>• The system will check for scheduling conflicts</li>
                    <li>
                      • You'll then see the holiday form to complete the details
                    </li>
                  </ul>
                </div>
              </div>
            ) : (
              /* Step 2: Holiday Form */
              <div className="space-y-6">
                {/* Selected Date Display */}
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="font-semibold text-green-800 mb-2 flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Selected Date: {format(addModalSelectedDate, "PPPP")}
                  </h3>
                  <button
                    onClick={() => {
                      setAddModalSelectedDate(null);
                      setShowAddFormFields(false);
                      setSelectedDateAnalysis([]);
                      setIsAnalyzingDate(false);
                    }}
                    className="text-sm text-green-700 hover:text-green-800 underline"
                  >
                    Change Date
                  </button>
                </div>

                {/* Date Analysis Section - Always show when date is selected */}
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <h3 className="font-semibold text-purple-800 mb-3 flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    Selected Date Analysis
                    {isAnalyzingDate && (
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-purple-600 border-t-transparent ml-2" />
                    )}
                  </h3>

                  {isAnalyzingDate ? (
                    /* Skeleton Loading State */
                    <div className="space-y-3">
                      <div className="bg-white rounded-lg border border-purple-200 p-3">
                        <div className="flex items-center justify-between mb-3">
                          <div className="h-4 bg-purple-200 rounded animate-pulse w-40"></div>
                          <div className="h-6 bg-purple-200 rounded-full animate-pulse w-16"></div>
                        </div>

                        <div className="space-y-2">
                          {/* Skeleton table header */}
                          <div className="grid grid-cols-4 gap-2 bg-purple-50 p-2 rounded">
                            <div className="h-3 bg-purple-200 rounded animate-pulse"></div>
                            <div className="h-3 bg-purple-200 rounded animate-pulse"></div>
                            <div className="h-3 bg-purple-200 rounded animate-pulse"></div>
                            <div className="h-3 bg-purple-200 rounded animate-pulse"></div>
                          </div>

                          {/* Skeleton table rows */}
                          {[1, 2, 3].map((i) => (
                            <div
                              key={i}
                              className="grid grid-cols-4 gap-2 p-2 border-b border-purple-100"
                            >
                              <div className="h-3 bg-gray-200 rounded animate-pulse"></div>
                              <div className="h-3 bg-gray-200 rounded animate-pulse w-3/4"></div>
                              <div className="h-3 bg-gray-200 rounded animate-pulse w-1/2"></div>
                              <div className="h-3 bg-gray-200 rounded animate-pulse w-1/2"></div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="bg-orange-50 border border-orange-200 rounded-lg p-2">
                        <div className="h-3 bg-orange-200 rounded animate-pulse w-full mb-1"></div>
                        <div className="h-3 bg-orange-200 rounded animate-pulse w-3/4"></div>
                      </div>

                      <div className="text-center py-2">
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-purple-600 border-t-transparent mx-auto mb-2" />
                        <p className="text-sm text-purple-700">
                          Analyzing selected date for conflicts...
                        </p>
                      </div>
                    </div>
                  ) : selectedDateAnalysis.length > 0 ? (
                    <div>
                      <div className="bg-white rounded-lg border border-purple-200 p-3 mb-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-purple-800">
                            Monthly Checkups Affected:
                          </span>
                          <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded-full text-xs font-medium">
                            {selectedDateAnalysis.length} patient
                            {selectedDateAnalysis.length !== 1 ? "s" : ""}
                          </span>
                        </div>

                        <div className="max-h-32 overflow-y-auto">
                          <table className="w-full text-xs">
                            <thead className="bg-purple-50 sticky top-0">
                              <tr>
                                <th className="px-2 py-1 text-left font-medium text-purple-800">
                                  Patient
                                </th>
                                <th className="px-2 py-1 text-left font-medium text-purple-800">
                                  TB Code
                                </th>
                                <th className="px-2 py-1 text-left font-medium text-purple-800">
                                  Current Date
                                </th>
                                <th className="px-2 py-1 text-left font-medium text-purple-800">
                                  Suggested New Date
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedDateAnalysis.map((analysis, index) => (
                                <tr
                                  key={analysis.id}
                                  className="border-b border-purple-100"
                                >
                                  <td className="px-2 py-1 text-gray-900 font-medium">
                                    {analysis.patientName}
                                  </td>
                                  <td className="px-2 py-1 text-gray-700">
                                    {analysis.tbCode}
                                  </td>
                                  <td className="px-2 py-1 text-red-600">
                                    {format(analysis.currentDate, "MMM dd")}
                                  </td>
                                  <td className="px-2 py-1 text-green-600">
                                    {format(analysis.adjustedDate, "MMM dd")}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="bg-orange-50 border border-orange-200 rounded-lg p-2">
                        <p className="text-xs text-orange-700">
                          💡 <strong>Tip:</strong> If you proceed with creating
                          a "Special Non-Working" holiday on this date, these
                          patients will be offered automatic rescheduling
                          options.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-3">
                      <div className="text-green-600 mb-1">✅</div>
                      <p className="text-sm text-green-700 font-medium">
                        No conflicts found
                      </p>
                      <p className="text-xs text-green-600">
                        This date has no scheduled monthly checkups
                      </p>
                    </div>
                  )}
                </div>

                {/* Holiday Form */}
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-800 mb-4">
                    Holiday Details
                  </h3>
                  <HolidayForm
                    onSubmit={handleAddHoliday}
                    onCancel={resetAddModalStates}
                    isSubmitting={isSubmitting || isAnalyzing}
                    initialDate={addModalSelectedDate}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <div className="text-xs text-gray-500">
                🔒 This dialog requires completion or cancellation to close
              </div>
              <div className="text-xs text-gray-500">
                {isAnalyzing && "🔍 Analyzing conflicts..."}
                {isSubmitting && "💾 Saving holiday..."}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Custom Edit Holiday Modal Component
  const CustomEditHolidayModal = () => {
    if (!showEditModal || !selectedHoliday) return null;

    // Prevent body scroll
    React.useEffect(() => {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "unset";
      };
    }, []);

    return (
      <div className="fixed top-0 left-0 right-0 bottom-0 z-50 flex items-center justify-center overflow-hidden">
        {/* Backdrop - non-closeable */}
        <div className="fixed top-0 left-0 right-0 bottom-0 bg-black/60" />

        {/* Modal Content */}
        <div className="relative bg-white rounded-xl shadow-2xl max-w-4xl w-full mx-4 max-h-[95vh] overflow-hidden">
          {/* Header */}
          <div className="bg-white border-b border-gray-200 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="bg-green-100 p-2 rounded-lg">
                <Edit className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Edit Holiday
                </h2>
                <p className="text-gray-600 text-sm">
                  Modify existing holiday information
                </p>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[calc(95vh-200px)]">
            {/* Current Holiday Info */}
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-green-800 mb-3 flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Current Holiday Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium text-green-700">Name:</span>
                  <p className="text-green-600">{selectedHoliday.name}</p>
                </div>
                <div>
                  <span className="font-medium text-green-700">Date:</span>
                  <p className="text-green-600">
                    {format(selectedHoliday.date, "EEEE, MMMM dd, yyyy")}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-green-700">Type:</span>
                  <p className="text-green-600 capitalize">
                    {selectedHoliday.type.replace("_", " ")}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-green-700">Source:</span>
                  <p className="text-green-600 capitalize">
                    {selectedHoliday.source}
                  </p>
                </div>
              </div>
            </div>

            {/* Edit Guidelines */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-blue-800 mb-3 flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Editing Guidelines
              </h3>
              <div className="text-sm text-blue-700 space-y-2">
                <p>
                  • <strong>Date Changes:</strong> Changing the date may affect
                  scheduled reminders
                </p>
                <p>
                  • <strong>Type Changes:</strong> Switching to "Special
                  Non-Working" will trigger conflict analysis
                </p>
                <p>
                  • <strong>Philippine Holidays:</strong> Built-in holidays have
                  limited editing options
                </p>
                <p>
                  • <strong>Recurring Holidays:</strong> Changes affect all
                  future occurrences
                </p>
              </div>
            </div>

            {/* Special Non-Working Holiday Warning */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
              <h3 className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Special Non-Working Holiday Changes
              </h3>
              <p className="text-sm text-amber-700 mb-2">
                If you change this to a{" "}
                <strong>Special Non-Working Holiday</strong>, the system will:
              </p>
              <ul className="text-sm text-amber-700 space-y-1">
                <li>• Check for conflicting appointments on the new date</li>
                <li>• Show detailed impact analysis for affected patients</li>
                <li>• Provide automatic rescheduling options</li>
                <li>• Maintain audit trails for all changes</li>
              </ul>
            </div>

            {/* Edit Form */}
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-800 mb-4">
                Update Holiday Details
              </h3>
              <HolidayForm
                holidayId={selectedHoliday.id}
                onSubmit={handleEditHoliday}
                onCancel={() => {
                  setShowEditModal(false);
                  setSelectedHoliday(null);
                }}
                isSubmitting={isSubmitting || isAnalyzing}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <div className="text-xs text-gray-500">
                🔒 This dialog requires completion or cancellation to close
              </div>
              <div className="text-xs text-gray-500">
                {isAnalyzing && "🔍 Analyzing conflicts..."}
                {isSubmitting && "💾 Updating holiday..."}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Conflict analysis functionality
  const analyzeReminderConflicts = async (
    holidayDate: Date
  ): Promise<any[]> => {
    try {
      const db = getFirestore();

      // Query for pending monthly checkup reminders on the holiday date
      const remindersQuery = query(
        collection(db, "reminders"),
        where("status", "==", "Pending"),
        where("reminder_type", "==", "MonthlyCheckup"),
        where(
          "due_date",
          ">=",
          Timestamp.fromDate(
            new Date(
              holidayDate.getFullYear(),
              holidayDate.getMonth(),
              holidayDate.getDate()
            )
          )
        ),
        where(
          "due_date",
          "<",
          Timestamp.fromDate(
            new Date(
              holidayDate.getFullYear(),
              holidayDate.getMonth(),
              holidayDate.getDate() + 1
            )
          )
        )
      );

      const remindersSnapshot = await getDocs(remindersQuery);
      const conflictingReminders = remindersSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as PendingReminder[];

      // Calculate adjusted dates for each conflicting reminder and fetch patient names
      const conflictsWithAdjustedDates = [];
      for (const reminder of conflictingReminders) {
        const currentDate = reminder.due_date?.toDate
          ? reminder.due_date.toDate()
          : new Date(reminder.due_date);
        const adjustedDate = await findNextBusinessDay(currentDate);

        // Fetch patient name from users collection via patient's user_ref
        let patientName = reminder.patient_name || "Unknown Patient";
        if (reminder.patient_ref) {
          try {
            // First get the patient document
            const patientDoc = await getDoc(reminder.patient_ref);
            if (patientDoc.exists()) {
              const patientData = patientDoc.data() as any;

              // Then get the user document using user_ref from patient
              if (patientData?.user_ref) {
                const userDoc = await getDoc(patientData.user_ref);
                if (userDoc.exists()) {
                  const userData = userDoc.data() as any;
                  // Create display name from users collection
                  const firstName = userData?.first_name || "";
                  const middleName = userData?.middle_name || "";
                  const lastName = userData?.last_name || "";
                  const suffix = userData?.suffix || "";

                  // Build full name with suffix if present
                  let display_name =
                    `${firstName} ${middleName} ${lastName}`.trim();
                  if (suffix) {
                    display_name += ` ${suffix}`;
                  }

                  patientName = display_name || "Unknown Patient";
                }
              }
            }
          } catch (error) {
            console.warn(
              `Failed to fetch patient/user data for reminder ${reminder.id}:`,
              error
            );
            // Keep the fallback name
          }
        }

        conflictsWithAdjustedDates.push({
          id: reminder.id,
          patientName: patientName,
          tbCode: reminder.tb_code || "N/A",
          currentDate: currentDate,
          adjustedDate: adjustedDate,
          monthlyCheckupRef: reminder.monthly_checkup_ref,
          notes: reminder.notes || "",
          daysDifference: Math.ceil(
            (adjustedDate.getTime() - currentDate.getTime()) /
              (1000 * 60 * 60 * 24)
          ),
        });
      }

      return conflictsWithAdjustedDates;
    } catch (error) {
      console.error("Error analyzing reminder conflicts:", error);
      return [];
    }
  };

  // Updated holiday handlers
  const handleAddHoliday = async (data: HolidayFormData) => {
    // Check if it's a special non-working holiday
    if (data.type === "special_non_working") {
      setIsAnalyzing(true);
      setPendingHolidayData(data);
      setIsUpdatingMode(false);

      try {
        const conflicts = await analyzeReminderConflicts(data.date);
        setConflictingReminders(conflicts);

        if (conflicts.length > 0) {
          setShowConflictModal(true);
          setIsAnalyzing(false);
          return; // Don't proceed with adding holiday yet
        }
      } catch (error) {
        console.error("Error analyzing conflicts:", error);
        toast({
          title: "Analysis Error",
          description:
            "Could not analyze reminder conflicts. Proceeding with holiday creation.",
          variant: "destructive",
        });
      }
      setIsAnalyzing(false);
    }

    // Proceed with normal holiday creation
    await proceedWithHolidayAction(data, false);
  };

  // Validate date input
  // Handle date selection in Add modal
  const handleAddModalDateSelect = async (date: Date) => {
    setAddModalSelectedDate(date);
    setSelectedDate(date);

    // Analyze the selected date for conflicts
    await analyzeDateForCheckups(date);
    setShowAddFormFields(true);
  };

  // Handle date selection in Edit modal
  const handleEditModalDateSelect = async (date: Date) => {
    setEditModalSelectedDate(date);
    setSelectedDate(date);

    // Analyze the selected date for conflicts
    await analyzeDateForCheckups(date);
    setShowEditFormFields(true);
  };

  // Reset modal states when closing
  const resetAddModalStates = () => {
    setAddModalSelectedDate(null);
    setShowAddFormFields(false);
    setSelectedDateAnalysis([]);
    setIsAnalyzingDate(false);
    setShowAddModal(false);
  };

  const resetEditModalStates = () => {
    setEditModalSelectedDate(null);
    setShowEditFormFields(false);
    setSelectedDateAnalysis([]);
    setIsAnalyzingDate(false);
    setShowEditModal(false);
    setSelectedHoliday(null);
  };

  // Handle calendar date click
  const handleCalendarDateClick = (arg: any) => {
    const clickedDate = new Date(arg.date);
    setAddModalSelectedDate(clickedDate);
    setSelectedDate(clickedDate);
    setShowAddModal(true);

    // Automatically analyze the selected date
    handleAddModalDateSelect(clickedDate);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Holiday Management
          </h1>
          <p className="text-muted-foreground">
            Manage Philippine holidays and add custom holidays for your facility
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setShowAddModal(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Holiday
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncPhilippineHolidays}
            disabled={isLoading || isSyncing}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            {isSyncing ? "Syncing..." : "Sync Philippine Holidays"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={rescheduleMonthlyCheckupReminders}
            disabled={isLoading || isRescheduling}
            className="gap-2"
          >
            <Clock
              className={`h-4 w-4 ${isRescheduling ? "animate-spin" : ""}`}
            />
            {isRescheduling ? "Rescheduling..." : "Reschedule Reminders"}
          </Button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span className="font-medium">Error loading holidays:</span>
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Global Controls - affects both calendar and table */}
      <div className="space-y-4">
        <div className="text-sm text-muted-foreground">
          Use the filters below each section to customize what you see in the
          calendar and table independently.
        </div>
      </div>

      {/* Holiday Legend */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-3 mb-6">
        <div className="flex items-center gap-2 mb-2">
          <CalendarIcon className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-medium text-blue-900">
            Holiday Color Legend
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {/* National Holidays */}
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#dc2626",
                backgroundColor: "#dc262615",
              }}
            ></div>
            <span className="text-gray-700 font-medium">🇵🇭 Regular</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#2563eb",
                backgroundColor: "#2563eb15",
              }}
            ></div>
            <span className="text-gray-700 font-medium">🇵🇭 Special NW</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#7c3aed",
                backgroundColor: "#7c3aed15",
              }}
            ></div>
            <span className="text-gray-700 font-medium">🇵🇭 Special W</span>
          </div>
          {/* Regional Holidays */}
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#ea580c",
                backgroundColor: "#ea580c15",
              }}
            ></div>
            <span className="text-gray-700 font-medium">🏛️ Regional</span>
          </div>
          {/* Local/Custom Holidays */}
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#059669",
                backgroundColor: "#05966915",
              }}
            ></div>
            <span className="text-gray-700 font-medium">🏢 Local</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded border-l-4 shadow-sm flex-shrink-0"
              style={{
                borderLeftColor: "#6b7280",
                backgroundColor: "#6b728015",
              }}
            ></div>
            <span className="text-gray-700 font-medium">📅 Custom</span>
          </div>
        </div>
        <div className="text-xs text-blue-700 mt-1">
          NW = Non-Working • W = Working Day • Colors match calendar events
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <CalendarIcon className="h-6 w-6 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Total Holidays</p>
                <p className="text-2xl font-bold">{holidays.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Badge className="bg-red-100 text-red-800 border-red-200">
                Regular
              </Badge>
              <div>
                <p className="text-sm font-medium">Regular</p>
                <p className="text-2xl font-bold">
                  {holidays.filter((h) => h.type === "regular").length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Badge className="bg-blue-100 text-blue-800 border-blue-200">
                Special (Non-Working)
              </Badge>
              <div>
                <p className="text-sm font-medium">Special (Non-Working)</p>
                <p className="text-2xl font-bold">
                  {
                    holidays.filter((h) => h.type === "special_non_working")
                      .length
                  }
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Badge className="bg-green-100 text-green-800 border-green-200">
                Special (Working)
              </Badge>
              <div>
                <p className="text-sm font-medium">Special (Working)</p>
                <p className="text-2xl font-bold">
                  {holidays.filter((h) => h.type === "special_working").length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Badge className="bg-purple-100 text-purple-800 border-purple-200">
                Custom
              </Badge>
              <div>
                <p className="text-sm font-medium">Custom</p>
                <p className="text-2xl font-bold">
                  {holidays.filter((h) => h.type === "custom").length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Badge className="bg-orange-100 text-orange-800 border-orange-200">
                Government
              </Badge>
              <div>
                <p className="text-sm font-medium">Government</p>
                <p className="text-2xl font-bold">
                  {holidays.filter((h) => h.source === "government").length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Calendar */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            Holiday Calendar - {currentYear}
          </CardTitle>

          {/* Calendar Filters */}
          <div className="space-y-3 pt-4 border-t">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search calendar holidays..."
                  className="pl-9"
                  value={calendarSearchQuery}
                  onChange={(e) => setCalendarSearchQuery(e.target.value)}
                />
              </div>

              <Select
                value={calendarTypeFilter}
                onValueChange={setCalendarTypeFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="regular">Regular</SelectItem>
                  <SelectItem value="special_non_working">
                    Special (Non-Working)
                  </SelectItem>
                  <SelectItem value="special_working">
                    Special (Working)
                  </SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={calendarSourceFilter}
                onValueChange={setCalendarSourceFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="philippine">Philippine</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                  <SelectItem value="government">Government</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={calendarScopeFilter}
                onValueChange={setCalendarScopeFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Scopes</SelectItem>
                  <SelectItem value="national">National</SelectItem>
                  <SelectItem value="local">Local</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCalendarSearchQuery("");
                  setCalendarTypeFilter("all");
                  setCalendarSourceFilter("all");
                  setCalendarScopeFilter("all");
                }}
                className="w-full sm:w-auto"
              >
                Clear
              </Button>
            </div>

            {/* Calendar Filter Summary */}
            {(calendarSearchQuery ||
              calendarTypeFilter !== "all" ||
              calendarSourceFilter !== "all" ||
              calendarScopeFilter !== "all") && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-green-800">
                    Calendar Filters:
                  </span>
                  {calendarSearchQuery && (
                    <Badge
                      variant="secondary"
                      className="bg-green-100 text-green-800"
                    >
                      "{calendarSearchQuery}"
                    </Badge>
                  )}
                  {calendarTypeFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-green-100 text-green-800"
                    >
                      {calendarTypeFilter.replace("_", " ")}
                    </Badge>
                  )}
                  {calendarSourceFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-green-100 text-green-800"
                    >
                      {calendarSourceFilter}
                    </Badge>
                  )}
                  {calendarScopeFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-green-100 text-green-800"
                    >
                      {calendarScopeFilter}
                    </Badge>
                  )}
                  <span className="text-green-600 ml-auto">
                    {calendarFilteredHolidays.length} holidays shown
                  </span>
                </div>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center py-16">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            <FullCalendar
              plugins={[dayGridPlugin, interactionPlugin]}
              initialView="dayGridMonth"
              headerToolbar={{
                left: "prev,next today",
                center: "title",
                right: "",
              }}
              events={calendarEvents}
              eventClick={handleCalendarEventClick}
              dateClick={handleCalendarDateClick}
              editable={false}
              selectable={true}
              droppable={false}
              eventDurationEditable={false}
              eventStartEditable={false}
              height="auto"
              aspectRatio={1.35}
              dayMaxEvents={3}
              moreLinkText="more"
              fixedWeekCount={false}
              showNonCurrentDates={false}
              dayHeaderFormat={{ weekday: "short" }}
              eventDisplay="block"
              eventMinHeight={72}
              eventContent={renderHolidayEvent}
              eventClassNames={(arg) => {
                const extendedProps = arg.event.extendedProps;
                if (extendedProps?.eventType === "holiday") {
                  return "fc-event-holiday";
                }
                return "";
              }}
            />
          )}
        </CardContent>
      </Card>

      {/* Table Filters and Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <List className="h-5 w-5" />
            Holiday List
          </CardTitle>

          {/* Table Filters */}
          <div className="space-y-3 pt-4 border-t">
            {/* Primary Filter Row */}
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search table holidays..."
                  className="pl-9"
                  value={tableSearchQuery}
                  onChange={(e) => setTableSearchQuery(e.target.value)}
                />
              </div>

              <Select
                value={tableTypeFilter}
                onValueChange={setTableTypeFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="regular">Regular</SelectItem>
                  <SelectItem value="special_non_working">
                    Special (Non-Working)
                  </SelectItem>
                  <SelectItem value="special_working">
                    Special (Working)
                  </SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={tableSourceFilter}
                onValueChange={setTableSourceFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="philippine">Philippine</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                  <SelectItem value="government">Government</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={tableScopeFilter}
                onValueChange={setTableScopeFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Scopes</SelectItem>
                  <SelectItem value="national">National</SelectItem>
                  <SelectItem value="local">Local</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Secondary Filter Row */}
            <div className="flex flex-col sm:flex-row gap-3">
              <Select
                value={tableRecurringFilter}
                onValueChange={setTableRecurringFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Recurrence" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Holidays</SelectItem>
                  <SelectItem value="recurring">Recurring Only</SelectItem>
                  <SelectItem value="one-time">One-time Only</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={tableDateRangeFilter}
                onValueChange={setTableDateRangeFilter}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="Date Range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  <SelectItem value="past">Past Holidays</SelectItem>
                  <SelectItem value="upcoming">Upcoming Holidays</SelectItem>
                  <SelectItem value="this-month">This Month</SelectItem>
                  <SelectItem value="next-month">Next Month</SelectItem>
                  <SelectItem value="this-quarter">This Quarter</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex gap-2">
                <Select
                  value={currentYear.toString()}
                  onValueChange={(value) => setCurrentYear(parseInt(value))}
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 10 }, (_, i) => {
                      const year = new Date().getFullYear() - 2 + i;
                      return (
                        <SelectItem key={year} value={year.toString()}>
                          {year}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadHolidays}
                  disabled={isLoading}
                  className="gap-2"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTableSearchQuery("");
                    setTableTypeFilter("all");
                    setTableSourceFilter("all");
                    setTableScopeFilter("all");
                    setTableRecurringFilter("all");
                    setTableDateRangeFilter("all");
                  }}
                  className="w-full sm:w-auto"
                >
                  Clear Filters
                </Button>
              </div>
            </div>

            {/* Table Filter Summary */}
            {(tableSearchQuery ||
              tableTypeFilter !== "all" ||
              tableSourceFilter !== "all" ||
              tableScopeFilter !== "all" ||
              tableRecurringFilter !== "all" ||
              tableDateRangeFilter !== "all") && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-blue-800">
                    Table Filters:
                  </span>
                  {tableSearchQuery && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      "{tableSearchQuery}"
                    </Badge>
                  )}
                  {tableTypeFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      {tableTypeFilter.replace("_", " ")}
                    </Badge>
                  )}
                  {tableSourceFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      {tableSourceFilter}
                    </Badge>
                  )}
                  {tableScopeFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      {tableScopeFilter}
                    </Badge>
                  )}
                  {tableRecurringFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      {tableRecurringFilter === "recurring"
                        ? "Recurring"
                        : "One-time"}
                    </Badge>
                  )}
                  {tableDateRangeFilter !== "all" && (
                    <Badge
                      variant="secondary"
                      className="bg-blue-100 text-blue-800"
                    >
                      {tableDateRangeFilter.replace("-", " ")}
                    </Badge>
                  )}
                  <span className="text-blue-600 ml-auto">
                    {tableFilteredHolidays.length} of {holidays.length} holidays
                    shown
                  </span>
                </div>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Holiday List */}
          <HolidayList
            holidays={tableFilteredHolidays}
            onEdit={handleEditFromList}
            onDelete={handleDeleteHoliday}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>

      {/* Add Holiday Modal */}
      <CustomAddHolidayModal />

      {/* Edit Holiday Modal */}
      <CustomEditHolidayModal />

      {/* Conflict Resolution Modal */}
      <ConflictResolutionModal />
    </div>
  );
}

export function HolidayManagementPage() {
  return (
    <HolidayErrorBoundary>
      <HolidayManagementPageContent />
    </HolidayErrorBoundary>
  );
}
