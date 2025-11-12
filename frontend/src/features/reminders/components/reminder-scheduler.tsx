import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { format, isSameDay, addMonths } from "date-fns";
import {
  CalendarIcon,
  Plus,
  Search,
  RefreshCw,
  CalendarCheck,
  Pill,
  PlusCircle,
  CheckCircle,
  X,
  FileVideo,
  Loader2,
  ExternalLink,
  User,
  Clock,
  AlertCircle,
  Beaker,
  CheckSquare,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import {
  getFirestore,
  doc,
  updateDoc,
  serverTimestamp,
  collection,
  addDoc,
  DocumentReference,
  getDoc,
  Timestamp,
  writeBatch,
  getDocs,
  query,
  where,
  limit,
  orderBy,
} from "firebase/firestore";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "firebase/storage";

// Import our newly created modules
import {
  ReminderSchedulerProps,
  ExtendedReminder,
  ModalType,
  IntensiveOperationState,
} from "../types/reminder-types";
import {
  toDate,
  formatReminderType,
  isFirebaseTimestamp,
} from "../utils/reminder-utils";
import { useReminderCalendar } from "../hooks/use-reminder-calendar";
import { CalendarEventRenderer } from "./calendar-event-renderer";
import { DateReminderModal } from "./date-reminder-modal";
import { ReminderLegend } from "./reminder-legend";
import { IntensiveOperationOverlay } from "./intensive-operation-overlay";
import { Spinner } from "./spinner";

// Import the Zustand loading store
import { useLoadingStore } from "../stores/loading-store";

// Import existing components that we'll keep
import { ReminderDetailModal } from "./reminder-detail-modal";
import { ReminderAddModal } from "./reminder-add-modal";
import { BulkMedicationUpdateModal } from "./bulk-medication-update-modal";
import { MonthlyCheckupForm } from "@/features/monthly-checkups/components/monthly-checkup-form";
import {
  MonthlyCheckupFormData,
  monthlyCheckupSchema,
} from "../../monthly-checkups/monthly-checkups-schema";
import { useReminderNotifications } from "@/hooks/use-reminder-notifications";
// Import lab results service and constants
import { labResultsService } from "@/features/lab-results/lab-results-service";
import { COLLECTIONS } from "@/lib/constants/collections";
import { recordPatientWeight } from "../../patient/patient-weights-service";
import { treatmentPlanService } from "@/features/treatment-plan/treatment-plan-service";
import { db } from "@/lib/firebase";
import { ReminderService } from "../services/reminder-service";
import { treatmentCompletionService } from "../../treatment-plan/treatment-completion/treatment-completion-service";
import { treatmentFailureService } from "../../treatment-plan/treatment-failure/treatment-failure-service";

// Import notification services
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import {
  monthlyCheckupCompletedMessage,
  phaseTransitionMessage,
  intensivePhaseExtensionMessage,
} from "@/services/sms-fixed-messages/messages";

// Utility function to get status metadata
const getStatusMeta = (status: string) => {
  const statusMap: Record<string, { badge: string; label: string }> = {
    Pending: { badge: "warning", label: "Pending" },
    Completed: { badge: "success", label: "Completed" },
    "For Review": { badge: "secondary", label: "For Review" },
    Invalid: { badge: "outline", label: "Invalid" },
    Missed: { badge: "destructive", label: "Missed" },
  };
  return statusMap[status] || { badge: "default", label: status };
};

export function ReminderScheduler({
  reminders = [],
  isLoading = false,
  onRefresh,
  patientName,
  selectedDate,
  onDateChange,
  onCreateReminder,
  onViewReminder,
  onUpdateStatus,
  onUpdateReminder,
}: ReminderSchedulerProps) {
  // State management
  const { toast } = useToast();

  // Get Zustand loading store methods
  const {
    startLoading,
    stopLoading,
    startIntensiveOperation,
    updateIntensiveOperation,
    stopIntensiveOperation,
    intensiveOperation,
  } = useLoadingStore();

  const [currentViewDate, setCurrentViewDate] = useState<Date>(
    selectedDate || new Date()
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredStatus, setFilteredStatus] = useState<string | null>(null);
  const [selectedReminderForDetail, setSelectedReminderForDetail] =
    useState<ExtendedReminder | null>(null);
  const [modalState, setModalState] = useState<ModalType>(ModalType.NONE);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [selectedDateForModal, setSelectedDateForModal] = useState<Date>(
    new Date()
  );
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [showAddReminderModal, setShowAddReminderModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("All");

  // Bulk selection state
  const [bulkSelectionMode, setBulkSelectionMode] = useState(false);
  const [selectedReminderIds, setSelectedReminderIds] = useState<Set<string>>(
    new Set()
  );
  const [isBulkUpdate, setIsBulkUpdate] = useState(false);

  // Monthly checkup form state
  const [monthlyCheckupModalOpen, setMonthlyCheckupModalOpen] = useState(false);
  const [selectedMonthlyCheckupReminder, setSelectedMonthlyCheckupReminder] =
    useState<ExtendedReminder | null>(null);

  // Medication intake form state
  const [uploadingVideo, setUploadingVideo] = useState<boolean>(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoadError, setVideoLoadError] = useState<boolean>(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [medicationName, setMedicationName] = useState<string>("");
  const [dosage, setDosage] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState<string>("");

  // Edit Reminder Modal state
  const [reminderType, setReminderType] = useState<string>("Medication");
  const [reminderDate, setReminderDate] = useState<string>(
    format(new Date(), "yyyy-MM-dd")
  );
  const [reminderTime, setReminderTime] = useState<string>(
    format(new Date(), "HH:mm")
  );
  const [reminderNotes, setReminderNotes] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Additional state for monthly checkup loading
  const [isLoadingMonthlyCheckupData, setIsLoadingMonthlyCheckupData] =
    useState(false);

  // State for previous weight
  const [previousWeight, setPreviousWeight] = useState<number | undefined>(
    undefined
  );
  const [isLoadingPreviousWeight, setIsLoadingPreviousWeight] = useState(false);

  // Create the form for monthly checkups
  const monthlyCheckupForm = useForm<MonthlyCheckupFormData>({
    resolver: zodResolver(monthlyCheckupSchema),
    defaultValues: {
      tb_code: "",
      patient_id: "",
      checkup_date: new Date(),
      weight: 0,
      symptom_review: "",
      physical_exam_notes: "",
      adherence_check: "",
      side_effects: "",
      labs_requested: "",
      lab_results_summary: "",
      nutrition_status: "",
      mental_health_notes: "",
      counseling_notes: "",
      followup_plan: "",
      next_checkup_date: addMonths(new Date(), 1),
      notes: "",
    },
  });

  // Hooks for local reminder management
  const reminderService = new ReminderService();
  const { notifyReminderStatusChange } = useReminderNotifications();

  // Use our custom hook for calendar events
  const { calendarEvents, isLoadingHolidays } = useReminderCalendar(reminders);

  // Synchronize with parent component's date if provided
  useEffect(() => {
    if (selectedDate) {
      setCurrentViewDate(selectedDate);
    }
  }, [selectedDate]);

  // Effect to fetch previous weight when monthly checkup reminder changes
  useEffect(() => {
    if (selectedMonthlyCheckupReminder) {
      const patientId = selectedMonthlyCheckupReminder.patient_ref?.id;
      const checkupDate = selectedMonthlyCheckupReminder.due_date
        ? toDate(selectedMonthlyCheckupReminder.due_date)
        : new Date();
      const tbCode = selectedMonthlyCheckupReminder.tb_code;

      if (patientId && tbCode) {
        // Define fetchPreviousWeight inside the effect
        const fetchPreviousWeight = async (
          patientId: string,
          checkupDate: Date,
          tbCode: string
        ) => {
          try {
            setIsLoadingPreviousWeight(true);
            const db = getFirestore();
            const patientDocRef = doc(db, "patients", patientId);

            // Query patient_weights collection with proper filtering
            const patientWeightsQuery = query(
              collection(db, "patient_weights"),
              where("patient_ref", "==", patientDocRef),
              where("created_at", "<", Timestamp.fromDate(checkupDate)),
              orderBy("created_at", "desc"),
              limit(1)
            );

            const weightsSnapshot = await getDocs(patientWeightsQuery);

            if (!weightsSnapshot.empty) {
              const weightRecord = weightsSnapshot.docs[0].data();
              const weight = weightRecord.weight;

              if (weight && weight > 0) {
                return weight;
              }
            }
            return undefined;
          } catch (error) {
            console.error("Failed to fetch previous weight:", error);
            return undefined;
          } finally {
            setIsLoadingPreviousWeight(false);
          }
        };

        fetchPreviousWeight(patientId, checkupDate, tbCode)
          .then((weight) => setPreviousWeight(weight))
          .catch((error) => {
            console.error("Failed to fetch previous weight:", error);
            setPreviousWeight(undefined);
          });
      } else {
        setPreviousWeight(undefined);
      }
    } else {
      setPreviousWeight(undefined);
    }
  }, [selectedMonthlyCheckupReminder]);

  // Filter reminders based on search query and selected status

  const baseFilteredReminders = useMemo(() => {
    if (!reminders) return [];

    return reminders.filter((reminder) => {
      // Filter by status if a status filter is selected
      if (filteredStatus && reminder.status !== filteredStatus) {
        return false;
      }

      // Filter by search query
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const searchFields = [
          reminder.patient_name,
          reminder.tb_code,
          reminder.reminder_type,
          reminder.notes,
          reminder.status,
        ];

        const matches = searchFields.some((field) =>
          field?.toLowerCase().includes(query)
        );

        if (!matches) return false;
      }

      return true;
    });
  }, [reminders, searchQuery, filteredStatus]);

  // Filter by statusFilter
  const filteredRemindersByStatus = useMemo(() => {
    if (statusFilter === "All") return baseFilteredReminders;
    return baseFilteredReminders.filter(
      (reminder) => reminder.status === statusFilter
    );
  }, [baseFilteredReminders, statusFilter]);

  // Update videoUrl and medication details when a reminder is selected
  useEffect(() => {
    if (selectedReminderForDetail) {
      console.log("useEffect for selectedReminderForDetail triggered with:", {
        id: selectedReminderForDetail.id,
        type: selectedReminderForDetail.reminder_type,
        medication_name: selectedReminderForDetail.medication_name,
        dosage: selectedReminderForDetail.dosage,
        currentValues: { medicationName, dosage },
        hasLinkedObject: !!selectedReminderForDetail.linkedObject,
        hasMedicationIntakeRef:
          !!selectedReminderForDetail.medication_intake_ref,
      });

      setVideoUrl(selectedReminderForDetail.video_url || null);
      setVideoLoadError(false); // Reset video error state

      // Check if we have linkedObject with medication data
      if (selectedReminderForDetail.linkedObject) {
        console.log("Setting medication data from linkedObject:", {
          medication_name:
            selectedReminderForDetail.linkedObject.medication_name,
          dosage: selectedReminderForDetail.linkedObject.dosage,
          fullData: selectedReminderForDetail.linkedObject,
        });

        setMedicationName(
          selectedReminderForDetail.linkedObject.medication_name || ""
        );
        setDosage(selectedReminderForDetail.linkedObject.dosage || "");
      } else {
        console.log("Setting medication data directly from reminder:", {
          medication_name: selectedReminderForDetail.medication_name,
          dosage: selectedReminderForDetail.dosage,
        });

        setMedicationName(selectedReminderForDetail.medication_name || "");
        setDosage(selectedReminderForDetail.dosage || "");

        // If we have a linked document but no linkedObject data, fetch it
        if (
          selectedReminderForDetail.linked_table === "medication_intakes" &&
          selectedReminderForDetail.linked_id
        ) {
          console.log("Will fetch linked medication data for:", {
            linked_table: selectedReminderForDetail.linked_table,
            linked_id: selectedReminderForDetail.linked_id,
          });
          // Fetch the medication intake data from Firestore
          const fetchLinkedMedicationData = async () => {
            try {
              const db = getFirestore();
              const medicationDoc = doc(
                db,
                "medication_intakes",
                selectedReminderForDetail.linked_id!
              );
              const medicationSnap = await getDoc(medicationDoc);

              if (medicationSnap.exists()) {
                const medicationData = medicationSnap.data();
                // Update medication details from linked document
                console.log("Fetched medication data successfully:", {
                  id: selectedReminderForDetail.linked_id,
                  medication_name: medicationData.medication_name,
                  dosage: medicationData.dosage,
                  fullData: medicationData,
                });

                // Log what values we're about to set
                console.log("Setting medication values to:", {
                  medication_name: medicationData.medication_name || "",
                  dosage: medicationData.dosage || "",
                });

                setMedicationName(medicationData.medication_name || "");
                setDosage(medicationData.dosage || "");

                // Log values right after setting them
                setTimeout(() => {
                  console.log("Current state after update:", {
                    medicationName,
                    dosage,
                  });
                }, 0);
              } else {
                console.log(
                  "No medication data found for linked document:",
                  selectedReminderForDetail.linked_id
                );
              }
            } catch (error) {
              console.error("Error fetching linked medication data:", error);
            }
          };

          fetchLinkedMedicationData();
        }
      }

      // Always update selectedStatus
      setSelectedStatus(selectedReminderForDetail.status || "Pending");
    }
  }, [selectedReminderForDetail]);

  // Update reminderType, date, time and notes when selectedReminderForDetail changes
  useEffect(() => {
    if (selectedReminderForDetail) {
      // Set the reminder type
      setReminderType(selectedReminderForDetail.reminder_type || "Medication");

      // Set the date and time
      if (selectedReminderForDetail.due_date) {
        const date = selectedReminderForDetail.due_date.toDate
          ? selectedReminderForDetail.due_date.toDate()
          : new Date(selectedReminderForDetail.due_date as any);
        setReminderDate(format(date, "yyyy-MM-dd"));
        setReminderTime(format(date, "HH:mm"));
      }

      // Set notes
      setReminderNotes(selectedReminderForDetail.notes || "");
    }
  }, [selectedReminderForDetail]);

  // Prevent navigation during intensive operations
  useEffect(() => {
    // Only add listeners if intensive operation is active
    if (intensiveOperation.isActive) {
      // Handler for browser back/forward buttons and page refresh
      const handleBeforeUnload = (e: BeforeUnloadEvent) => {
        const message =
          "Operation in progress. Are you sure you want to leave?";
        e.preventDefault();
        e.returnValue = message;
        return message;
      };

      // Handler for React Router navigation
      const handlePopState = (e: PopStateEvent) => {
        if (intensiveOperation.isActive) {
          // Prevent the navigation
          e.preventDefault();
          // Show a warning toast
          toast({
            variant: "destructive",
            title: "Operation in Progress",
            description:
              "Please wait until the current operation completes before navigating away.",
            duration: 5000,
          });
          // Push the current state back to prevent navigation
          window.history.pushState(null, "", window.location.pathname);
        }
      };

      // Add event listeners
      window.addEventListener("beforeunload", handleBeforeUnload);
      window.addEventListener("popstate", handlePopState);

      // Initial history state to catch navigation attempts
      window.history.pushState(null, "", window.location.pathname);

      // Clean up
      return () => {
        window.removeEventListener("beforeunload", handleBeforeUnload);
        window.removeEventListener("popstate", handlePopState);
      };
    }
  }, [intensiveOperation.isActive, toast]);

  // Prevent body scrolling when modal is open
  useEffect(() => {
    if (modalState === ModalType.MEDICATION_INTAKE) {
      // Store current scroll position
      const scrollY = window.scrollY;

      // Disable body scrolling
      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = "100%";

      return () => {
        // Re-enable scrolling and restore position
        document.body.style.overflow = "unset";
        document.body.style.position = "unset";
        document.body.style.top = "unset";
        document.body.style.width = "unset";
        window.scrollTo(0, scrollY);
      };
    }
  }, [modalState]);

  // Handler for calendar event click
  const handleCalendarEventClick = (clickInfo: any) => {
    const extendedProps = clickInfo.event.extendedProps;

    // Check if this is a holiday event
    if (extendedProps?.eventType === "holiday") {
      const holiday = extendedProps.holiday;

      // Determine the title based on the holiday source
      let title = "Philippine Holiday";
      if (holiday?.source === "local") {
        title = "Local Holiday";
      } else if (holiday?.source === "custom") {
        title = "Custom Holiday";
      }

      // For holidays, just show a simple toast with the holiday name
      toast({
        title: title,
        description:
          extendedProps.holidayName || holiday?.name || clickInfo.event.title,
        duration: 3000,
      });
      return; // Don't open any modals for holidays
    }

    // Handle reminder events
    const reminder = extendedProps as ExtendedReminder;

    // If in bulk selection mode and this is a medication reminder, handle selection
    if (
      bulkSelectionMode &&
      reminder.reminder_type?.toLowerCase().includes("medication")
    ) {
      const isSelected = selectedReminderIds.has(reminder.id);
      // Use the handleReminderSelect function defined in the component
      const newSelectedIds = new Set(selectedReminderIds);
      if (!isSelected) {
        newSelectedIds.add(reminder.id);
      } else {
        newSelectedIds.delete(reminder.id);
      }
      setSelectedReminderIds(newSelectedIds);
      return;
    }

    console.log("Calendar event clicked:", {
      reminder_type: reminder.reminder_type,
      id: reminder.id,
      title: clickInfo.event.title,
      modalState: modalState,
    });
    handleReminderClick(reminder);
  };

  // Handler for calendar date click
  const handleCalendarDateClick = (arg: any) => {
    const clickedDate = new Date(arg.date);
    setSelectedDateForModal(clickedDate);

    // Find reminders for this date
    const remindersForDate = baseFilteredReminders.filter((reminder) => {
      const reminderDate = toDate(reminder.due_date);
      return isSameDay(reminderDate, clickedDate);
    });

    if (remindersForDate.length > 0) {
      setDateModalOpen(true);
    } else {
      // No reminders for this date, show add reminder modal
      setShowAddReminderModal(true);
    }
  };
  // Handler for reminder click
  const handleReminderClick = async (reminder: ExtendedReminder) => {
    console.log("handleReminderClick called with:", {
      id: reminder.id,
      type: reminder.reminder_type,
      isMonthlyCheckup:
        reminder.reminder_type === "MonthlyCheckup" ||
        reminder.reminder_type?.toLowerCase()?.includes("monthlycheckup") ||
        reminder.reminder_type?.toLowerCase().includes("monthly checkup"),
    });

    // Show immediate loading modal for better UX
    const Swal = (await import("sweetalert2")).default;
    const loadingModal = Swal.fire({
      title: "Loading",
      html: `
        <div class="space-y-4">
          <div class="text-center">
            <div class="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <svg class="w-8 h-8 text-blue-600 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
                        <p class="text-lg font-semibold text-gray-900 mb-2">Preparing ${
                          reminder.reminder_type
                            ?.replace(/([A-Z])/g, " $1")
                            .trim() || "reminder"
                        }</p>
            <p class="text-sm text-gray-600">
              Loading reminder details and preparing the form...
            </p>
          </div>
        </div>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      width: "400px",
      customClass: {
        popup: "rounded-lg shadow-xl",
      },
      didOpen: () => {
        const swalContainer = document.querySelector(".swal2-container");
        if (swalContainer) {
          (swalContainer as HTMLElement).style.zIndex = "10000";
        }
      },
    });

    // Check if it's a Monthly Checkup type
    if (
      reminder.reminder_type === "MonthlyCheckup" ||
      reminder.reminder_type?.toLowerCase().includes("monthlycheckup") ||
      reminder.reminder_type?.toLowerCase().includes("monthly checkup")
    ) {
      console.log("Setting monthly checkup modal to open");
      // Set the selected reminder and open the monthly checkup modal
      setSelectedMonthlyCheckupReminder(reminder);

      // Check if we have a monthly_checkup_ref to fetch existing data
      if (
        reminder.monthly_checkup_ref ||
        (reminder.linked_table === "monthly_check_up" && reminder.linked_id)
      ) {
        const fetchMonthlyCheckupData = async () => {
          setIsLoadingMonthlyCheckupData(true);
          try {
            console.log("Fetching monthly checkup data...");
            const db = getFirestore();

            // First, try to get the data from monthly_checkup_ref if available
            if (reminder.monthly_checkup_ref) {
              console.log(
                "Using monthly_checkup_ref:",
                reminder.monthly_checkup_ref.id
              );
              try {
                const monthlyCheckupDoc = await getDoc(
                  reminder.monthly_checkup_ref
                );

                if (monthlyCheckupDoc.exists()) {
                  const monthlyCheckupData = monthlyCheckupDoc.data();
                  console.log(
                    "Found monthly checkup from ref:",
                    monthlyCheckupData
                  );

                  // Get treatment plan reference from the monthly checkup
                  let treatmentPlanId: string | undefined = undefined;
                  let currentPhase: string | undefined = undefined;

                  if (monthlyCheckupData.treatment_plan_ref) {
                    treatmentPlanId = monthlyCheckupData.treatment_plan_ref.id;

                    // Try to get current phase from the treatment plan
                    try {
                      const treatmentPlanDoc = await getDoc(
                        monthlyCheckupData.treatment_plan_ref
                      );
                      if (treatmentPlanDoc.exists()) {
                        const treatmentPlanData = treatmentPlanDoc.data();
                        // Use type assertion and access with bracket notation to avoid TypeScript error
                        currentPhase =
                          (treatmentPlanData as any)["current_phase"] ||
                          monthlyCheckupData.phase ||
                          "intensive";
                      }
                    } catch (phaseError) {
                      console.error(
                        "Error fetching treatment phase:",
                        phaseError
                      );
                      // Use phase from monthly_checkup_data as fallback
                      currentPhase = monthlyCheckupData.phase || "intensive";
                    }
                  }

                  // Create an enriched reminder object with data from monthly checkup
                  const enrichedReminder = {
                    ...reminder,
                    linkedObject: monthlyCheckupData,
                    treatmentPlanId,
                    currentPhase,
                    // Copy important fields directly to reminder level for easier access
                    month_number:
                      monthlyCheckupData.month_number ||
                      monthlyCheckupData.overall_month,
                    phase_relative_month:
                      monthlyCheckupData.phase_relative_month,
                    sputum_required: monthlyCheckupData.sputum_required,
                    transition_point: monthlyCheckupData.transition_point,
                    is_critical_checkpoint:
                      monthlyCheckupData.is_critical_checkpoint,
                    // Create metadata object if it doesn't exist
                    metadata: {
                      ...(reminder.metadata || {}),
                      phase_relative_month:
                        monthlyCheckupData.phase_relative_month,
                      phase: monthlyCheckupData.phase,
                      month_in_phase: monthlyCheckupData.phase_relative_month,
                      checkup_month:
                        monthlyCheckupData.month_number ||
                        monthlyCheckupData.overall_month,
                    },
                  };

                  // Log the enriched reminder
                  console.log("Enriched reminder with monthly checkup data:", {
                    id: enrichedReminder.id,
                    month_number: enrichedReminder.month_number,
                    phase_relative_month: enrichedReminder.phase_relative_month,
                    metadata: enrichedReminder.metadata,
                    linkedObject: enrichedReminder.linkedObject,
                    treatmentPlanId: enrichedReminder.treatmentPlanId,
                    currentPhase: enrichedReminder.currentPhase,
                  });

                  // Set the enriched reminder
                  setSelectedMonthlyCheckupReminder(enrichedReminder);

                  // Populate form with data from monthly checkup
                  monthlyCheckupForm.setValue(
                    "patient_id",
                    reminder.patient_ref?.id || ""
                  );
                  monthlyCheckupForm.setValue("tb_code", reminder.tb_code);

                  if (monthlyCheckupData.checkup_date) {
                    monthlyCheckupForm.setValue(
                      "checkup_date",
                      isFirebaseTimestamp(monthlyCheckupData.checkup_date)
                        ? new Date(monthlyCheckupData.checkup_date.toDate())
                        : new Date(monthlyCheckupData.checkup_date)
                    );
                  }

                  // Populate remaining form fields
                  monthlyCheckupForm.setValue(
                    "weight",
                    monthlyCheckupData.weight || 0
                  );
                  monthlyCheckupForm.setValue(
                    "symptom_review",
                    monthlyCheckupData.symptom_review || ""
                  );
                  monthlyCheckupForm.setValue(
                    "physical_exam_notes",
                    monthlyCheckupData.physical_exam_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "adherence_check",
                    monthlyCheckupData.adherence_check || ""
                  );
                  monthlyCheckupForm.setValue(
                    "side_effects",
                    monthlyCheckupData.side_effects || ""
                  );
                  monthlyCheckupForm.setValue(
                    "labs_requested",
                    monthlyCheckupData.labs_requested || ""
                  );
                  monthlyCheckupForm.setValue(
                    "lab_results_summary",
                    monthlyCheckupData.lab_results_summary || ""
                  );
                  monthlyCheckupForm.setValue(
                    "nutrition_status",
                    monthlyCheckupData.nutrition_status || ""
                  );
                  monthlyCheckupForm.setValue(
                    "mental_health_notes",
                    monthlyCheckupData.mental_health_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "counseling_notes",
                    monthlyCheckupData.counseling_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "followup_plan",
                    monthlyCheckupData.followup_plan || ""
                  );
                  monthlyCheckupForm.setValue(
                    "notes",
                    monthlyCheckupData.notes || ""
                  );

                  toast({
                    title: "Loaded monthly checkup data",
                    description:
                      "Form has been filled with existing monthly checkup information.",
                    variant: "default",
                  });

                  // Close loading modal and open the checkup modal
                  Swal.close();
                  setMonthlyCheckupModalOpen(true);
                  return;
                }
              } catch (error) {
                console.error(
                  "Error fetching data from monthly_checkup_ref:",
                  error
                );
                // Continue to other methods if this fails
              }
            }

            // If monthly_checkup_ref approach failed, try linked_table and linked_id approach
            if (
              reminder.linked_table === "monthly_checkup" &&
              reminder.linked_id
            ) {
              console.log(
                "Fetching linked monthly checkup:",
                reminder.linked_id
              );
              try {
                const monthlyCheckupDoc = await getDoc(
                  doc(db, "monthly_checkup", reminder.linked_id)
                );

                if (monthlyCheckupDoc.exists()) {
                  const monthlyCheckupData = monthlyCheckupDoc.data();
                  console.log(
                    "Found linked monthly checkup:",
                    monthlyCheckupData
                  );

                  // Get treatment plan reference from the monthly checkup
                  let treatmentPlanId: string | undefined = undefined;
                  let currentPhase: string | undefined = undefined;

                  if (monthlyCheckupData.treatment_plan_ref) {
                    treatmentPlanId = monthlyCheckupData.treatment_plan_ref.id;

                    // Try to get current phase from the treatment plan
                    try {
                      const treatmentPlanDoc = await getDoc(
                        monthlyCheckupData.treatment_plan_ref
                      );
                      if (treatmentPlanDoc.exists()) {
                        const treatmentPlanData = treatmentPlanDoc.data();
                        // Use type assertion and access with bracket notation to avoid TypeScript error
                        currentPhase =
                          (treatmentPlanData as any)["current_phase"] ||
                          monthlyCheckupData.phase ||
                          "intensive";
                      }
                    } catch (phaseError) {
                      console.error(
                        "Error fetching treatment phase:",
                        phaseError
                      );
                      // Use phase from monthly_checkup_data as fallback
                      currentPhase = monthlyCheckupData.phase || "intensive";
                    }
                  } else {
                    // No direct treatment plan reference, try to get it from the patient
                    try {
                      const { treatmentPlanService } = await import(
                        "../../treatment-plan/treatment-plan-service"
                      );
                      const patientId = reminder.patient_ref?.id;

                      if (patientId) {
                        const activePlan =
                          await treatmentPlanService.getActiveTreatmentPlan(
                            patientId
                          );
                        if (activePlan) {
                          treatmentPlanId = activePlan.id;
                          // Try to get phase from monthly checkup data
                          currentPhase =
                            monthlyCheckupData.phase || "intensive";
                        }
                      }
                    } catch (planError) {
                      console.error(
                        "Error fetching treatment plan:",
                        planError
                      );
                    }
                  }

                  // Create an enriched reminder with data from monthly checkup
                  const enrichedReminder = {
                    ...reminder,
                    linkedObject: monthlyCheckupData,
                    treatmentPlanId,
                    currentPhase,
                    // Copy important fields directly to reminder level for easier access
                    month_number:
                      monthlyCheckupData.month_number ||
                      monthlyCheckupData.overall_month,
                    phase_relative_month:
                      monthlyCheckupData.phase_relative_month,
                    sputum_required: monthlyCheckupData.sputum_required,
                    transition_point: monthlyCheckupData.transition_point,
                    is_critical_checkpoint:
                      monthlyCheckupData.is_critical_checkpoint,
                    // Create metadata object if it doesn't exist
                    metadata: {
                      ...(reminder.metadata || {}),
                      phase_relative_month:
                        monthlyCheckupData.phase_relative_month,
                      phase: monthlyCheckupData.phase,
                      month_in_phase: monthlyCheckupData.phase_relative_month,
                      checkup_month:
                        monthlyCheckupData.month_number ||
                        monthlyCheckupData.overall_month,
                    },
                  };

                  console.log(
                    "Enriched reminder with linked monthly checkup data:",
                    {
                      id: enrichedReminder.id,
                      month_number: enrichedReminder.month_number,
                      phase_relative_month:
                        enrichedReminder.phase_relative_month,
                      metadata: enrichedReminder.metadata,
                      linkedObject: enrichedReminder.linkedObject,
                      treatmentPlanId: enrichedReminder.treatmentPlanId,
                      currentPhase: enrichedReminder.currentPhase,
                    }
                  );

                  setSelectedMonthlyCheckupReminder(enrichedReminder);

                  // Populate form with data from monthly checkup
                  monthlyCheckupForm.setValue(
                    "patient_id",
                    reminder.patient_ref?.id || ""
                  );
                  monthlyCheckupForm.setValue("tb_code", reminder.tb_code);

                  if (monthlyCheckupData.checkup_date) {
                    monthlyCheckupForm.setValue(
                      "checkup_date",
                      isFirebaseTimestamp(monthlyCheckupData.checkup_date)
                        ? new Date(monthlyCheckupData.checkup_date.toDate())
                        : new Date(monthlyCheckupData.checkup_date)
                    );
                  }

                  // Populate remaining form fields with proper null checks
                  monthlyCheckupForm.setValue(
                    "weight",
                    monthlyCheckupData.weight || 0
                  );
                  monthlyCheckupForm.setValue(
                    "symptom_review",
                    monthlyCheckupData.symptom_review || ""
                  );
                  monthlyCheckupForm.setValue(
                    "physical_exam_notes",
                    monthlyCheckupData.physical_exam_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "adherence_check",
                    monthlyCheckupData.adherence_check || ""
                  );
                  monthlyCheckupForm.setValue(
                    "side_effects",
                    monthlyCheckupData.side_effects || ""
                  );
                  monthlyCheckupForm.setValue(
                    "labs_requested",
                    monthlyCheckupData.labs_requested || ""
                  );
                  monthlyCheckupForm.setValue(
                    "lab_results_summary",
                    monthlyCheckupData.lab_results_summary || ""
                  );
                  monthlyCheckupForm.setValue(
                    "nutrition_status",
                    monthlyCheckupData.nutrition_status || ""
                  );
                  monthlyCheckupForm.setValue(
                    "mental_health_notes",
                    monthlyCheckupData.mental_health_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "counseling_notes",
                    monthlyCheckupData.counseling_notes || ""
                  );
                  monthlyCheckupForm.setValue(
                    "followup_plan",
                    monthlyCheckupData.followup_plan || ""
                  );
                  monthlyCheckupForm.setValue(
                    "notes",
                    monthlyCheckupData.notes || ""
                  );

                  toast({
                    title: "Loaded monthly checkup data",
                    description:
                      "Form has been filled with existing monthly checkup information.",
                    variant: "default",
                  });

                  // Close loading modal and open the checkup modal
                  Swal.close();
                  setMonthlyCheckupModalOpen(true);
                  return;
                }
              } catch (error) {
                console.error("Error fetching linked monthly checkup:", error);
                // Continue to default population if this fails
              }
            }

            // If both approaches failed, use default values
            (async () => {
              await defaultPopulateMonthlyCheckupForm(reminder);
              // Close loading modal after form is populated
              Swal.close();
            })();
          } catch (error) {
            console.error("Error fetching monthly checkup data:", error);
            (async () => {
              await defaultPopulateMonthlyCheckupForm(reminder);
              // Close loading modal after form is populated
              Swal.close();
            })();
          } finally {
            setIsLoadingMonthlyCheckupData(false);
          }
        };

        fetchMonthlyCheckupData();
      } else {
        // No existing reference, use default population
        (async () => {
          await defaultPopulateMonthlyCheckupForm(reminder);
          // Close loading modal after form is populated
          Swal.close();
        })();
      }
      return;
    } // Check if it's a Medication Intake type
    if (
      reminder.reminder_type === "Medication" ||
      reminder.reminder_type === "MedicationIntake" ||
      reminder.reminder_type?.toLowerCase().includes("medication")
    ) {
      console.log(
        "Setting medication intake modal to open for:",
        reminder.reminder_type
      );

      // Add detailed logging for medication intake data
      console.log("Medication intake reminder data:", {
        id: reminder.id,
        type: reminder.reminder_type,
        medication_name: reminder.medication_name,
        dosage: reminder.dosage,
        hasMedicationIntakeRef: !!reminder.medication_intake_ref,
        linkedTable: reminder.linked_table,
        linkedId: reminder.linked_id,
      });

      // If there's a medication_intake_ref, use it to enrich the reminder before setting
      if (reminder.medication_intake_ref) {
        const fetchMedicationData = async () => {
          try {
            const db = getFirestore();
            const medicationDoc = await getDoc(reminder.medication_intake_ref);

            if (medicationDoc.exists()) {
              const medicationData = medicationDoc.data();
              console.log(
                "Fetched medication data from reference:",
                medicationData
              );

              // Set selected reminder with enriched data
              setSelectedReminderForDetail({
                ...reminder,
                medication_name:
                  medicationData.medication_name ||
                  reminder.medication_name ||
                  "",
                dosage: medicationData.dosage || reminder.dosage || "",
                linkedObject: {
                  ...medicationData,
                  medication_name: medicationData.medication_name,
                  dosage: medicationData.dosage,
                },
              });
            } else {
              setSelectedReminderForDetail(reminder);
            }
            // Close loading modal and open medication intake modal
            Swal.close();
            setModalState(ModalType.MEDICATION_INTAKE);
          } catch (error) {
            console.error("Error fetching medication data:", error);
            setSelectedReminderForDetail(reminder);
            // Close loading modal and open medication intake modal
            Swal.close();
            setModalState(ModalType.MEDICATION_INTAKE);
          }
        };

        fetchMedicationData();
        return;
      }

      // Set the selected reminder and open the medication intake modal
      setSelectedReminderForDetail(reminder);
      // Close loading modal and open medication intake modal
      Swal.close();
      setModalState(ModalType.MEDICATION_INTAKE);
      return;
    }

    // For other reminder types, use the existing logic
    setSelectedReminderForDetail(reminder);
    // Close loading modal before opening other modals
    Swal.close();
    // If parent component provided a handler, use that
    if (onViewReminder) {
      onViewReminder(reminder);
      return;
    }
    // Otherwise use our internal modal
    setModalState(ModalType.DETAIL);
  };

  // Function to calculate adherence rate for monthly checkups
  const calculateAdherenceRate = async (
    patientRef: DocumentReference,
    tbCode: string
  ) => {
    try {
      console.log("Calculating adherence rate for monthly checkup:", {
        patientRef,
        tbCode,
      });

      // Import the treatment progress service
      const { treatmentProgressService } = await import(
        "../../treatment-plan/treatment-progress-service"
      );

      // Calculate adherence rate using the service
      const adherenceResult =
        await treatmentProgressService.calculateAdherenceRateFromReminders(
          patientRef,
          tbCode
        );

      console.log("Adherence calculation result:", adherenceResult);

      return {
        adherenceRate: adherenceResult.adherenceRate || 0,
        calculatedAdherence: `${
          adherenceResult.adherenceRate || 0
        }% adherence rate in the last 30 days`,
      };
    } catch (error) {
      console.error("Error calculating adherence rate:", error);
      return {
        adherenceRate: 0,
        calculatedAdherence: "Error calculating adherence rate",
      };
    }
  };

  const defaultPopulateMonthlyCheckupForm = async (
    reminder: ExtendedReminder
  ) => {
    if (!reminder || !reminder.id) return;

    console.log("Populating monthly checkup form with reminder:", {
      id: reminder.id,
      month_number: reminder.month_number,
      metadata: reminder.metadata,
      linkedObject: reminder.linkedObject,
    });

    let treatmentPlanId: string | undefined = undefined;
    let currentPhase: string | undefined = undefined;
    let adherenceData = {
      adherenceRate: 0,
      calculatedAdherence: "Not calculated",
    };

    // Fetch active treatment plan
    if (reminder.patient_ref?.id) {
      try {
        const activePlan = await treatmentPlanService.getActiveTreatmentPlan(
          reminder.patient_ref.id
        );
        if (activePlan) {
          treatmentPlanId = activePlan.id;
          console.log("Fetched active plan for default population:", {
            treatmentPlanId,
          });

          // Try to get the current phase from the treatment plan directly
          // Make sure it's lowercase to match configuration
          try {
            const treatmentPlanDoc = await getDoc(
              doc(db, "treatment_plan", activePlan.id)
            );
            if (treatmentPlanDoc.exists()) {
              const planData = treatmentPlanDoc.data();
              if (planData.current_phase) {
                currentPhase = planData.current_phase.toLowerCase();
                console.log(
                  "Using current_phase from treatment plan:",
                  currentPhase
                );
              }
            }
          } catch (error) {
            console.error("Error fetching treatment plan phase:", error);
          }
        }

        // Calculate adherence rate
        if (reminder.patient_ref && reminder.tb_code) {
          adherenceData = await calculateAdherenceRate(
            reminder.patient_ref,
            reminder.tb_code
          );
          console.log("Calculated adherence data:", adherenceData);
        }
      } catch (error) {
        console.error(
          "Error fetching active plan for default population:",
          error
        );
      }
    }

    // Use month number from various possible sources
    const checkupMonth =
      reminder.month_number || // Prioritize month_number first
      reminder.checkupMonth ||
      reminder.metadata?.checkup_month ||
      (reminder.linkedObject?.month_number as number) || // Try linkedObject as well
      0;

    console.log(
      "Monthly checkup form - month detected:",
      checkupMonth,
      "for reminder:",
      reminder.id
    );

    // Set currentPhase based on checkup month if not already set from treatment plan
    // First two months are usually intensive phase, after that continuation phase
    if (!currentPhase) {
      if (checkupMonth <= 2) {
        currentPhase = "intensive"; // Lowercase to match configuration
      } else {
        currentPhase = "continuation"; // Lowercase to match configuration
      }
      console.log("Set default phase based on month:", currentPhase);
    }

    // Determine if sputum test is required based on month number and phase
    const sputumTestRequired =
      reminder.sputum_required ||
      reminder.linkedObject?.sputum_required === true ||
      (checkupMonth === 2 && currentPhase === "intensive") ||
      // For intensive_extension, the end of extension (month 2) requires sputum
      (currentPhase === "intensive_extension" &&
        (reminder.metadata?.phase_relative_month === 2 ||
          reminder.metadata?.month_in_phase === 2)) ||
      checkupMonth === 5 ||
      checkupMonth === 6;

    // Set reason based on month and phase
    let sputumTestReason = reminder.sputum_test_reason;
    if (!sputumTestReason) {
      if (checkupMonth === 2 && currentPhase === "intensive") {
        sputumTestReason = "End of intensive phase evaluation";
      } else if (
        currentPhase === "intensive_extension" &&
        (reminder.metadata?.phase_relative_month === 2 ||
          reminder.metadata?.month_in_phase === 2)
      ) {
        sputumTestReason = "End of extended intensive phase evaluation";
      } else if (checkupMonth === 5) {
        sputumTestReason = "Continuation phase evaluation";
      } else if (checkupMonth === 6) {
        sputumTestReason = "Treatment completion evaluation";
      } else {
        sputumTestReason = "";
      }
    }

    // Critical checkpoints are at months 2, 5, and 6 or at the end of intensive_extension
    const isCriticalCheckpoint =
      reminder.is_critical_checkpoint ||
      (checkupMonth === 2 && currentPhase === "intensive") ||
      (currentPhase === "intensive_extension" &&
        (reminder.metadata?.phase_relative_month === 2 ||
          reminder.metadata?.month_in_phase === 2)) ||
      checkupMonth === 5 ||
      checkupMonth === 6;

    // Determine if this is a transition point based on the treatment phase configuration
    const isTransitionPoint =
      reminder.transition_point ||
      (checkupMonth === 2 && currentPhase === "intensive") ||
      // For intensive_extension, the end of extension is a transition point
      (currentPhase === "intensive_extension" &&
        (reminder.metadata?.phase_relative_month === 2 ||
          reminder.metadata?.month_in_phase === 2)) ||
      (checkupMonth === 4 && currentPhase === "continuation");

    // Set phase based on month
    const requiredForPhase =
      reminder.required_for_phase ||
      (checkupMonth === 2
        ? "intensive"
        : checkupMonth === 5
        ? "continuation"
        : "");

    // Set transition type based on month
    const transitionType =
      reminder.transition_type ||
      (checkupMonth === 2
        ? "phase_evaluation"
        : checkupMonth === 5
        ? "treatment_evaluation"
        : checkupMonth === 6
        ? "treatment_completion"
        : "");

    // Resolve patient ID from reference
    const patientId = reminder.patient_ref
      ? reminder.patient_ref.id
      : reminder.linked_id || "";

    // Reset the form before populating
    monthlyCheckupForm.reset({
      tb_code: reminder.tb_code || "",
      patient_id: patientId,
      checkup_date: reminder.due_date ? toDate(reminder.due_date) : new Date(),
      weight: 0,
      symptom_review: "",
      physical_exam_notes: "",
      adherence_check: adherenceData.calculatedAdherence,
      side_effects: "",
      labs_requested: sputumTestRequired ? "Sputum" : "",
      lab_results_summary: "",
      nutrition_status: "",
      mental_health_notes: "",
      counseling_notes: "",
      followup_plan: "",
      next_checkup_date: addMonths(
        reminder.due_date ? toDate(reminder.due_date) : new Date(),
        1
      ), // Note: This sets the form field but won't create duplicate reminders (automatic scheduling disabled in monthly checkup service)
      notes: reminder.notes || "",
    });
    // Copy properties to reminder to ensure they are available
    const updatedReminder = {
      ...reminder,
      month_number: checkupMonth,
      treatmentPlanId,
      currentPhase,
      adherenceRate: adherenceData.adherenceRate,
      calculatedAdherence: adherenceData.calculatedAdherence,
    };

    // Log the updated reminder with added properties
    console.log("Monthly checkup reminder with added properties:", {
      id: updatedReminder.id,
      month_number: updatedReminder.month_number,
      treatmentPlanId: updatedReminder.treatmentPlanId,
      currentPhase: updatedReminder.currentPhase,
      adherenceRate: updatedReminder.adherenceRate,
      calculatedAdherence: updatedReminder.calculatedAdherence,
    });

    // Set the reminder for use in submission
    setSelectedMonthlyCheckupReminder(updatedReminder);
    setMonthlyCheckupModalOpen(true);
  };

  // Handler for updating reminder status
  const handleUpdateReminderStatus = async (
    reminderId: string,
    status: string
  ) => {
    setIsUpdatingStatus(true);
    try {
      // Find the reminder from our current reminders
      const reminder = baseFilteredReminders.find((r) => r.id === reminderId);

      if (onUpdateStatus) {
        const success = await onUpdateStatus(reminderId, status);
        if (success) {
          toast({
            title: "Status updated",
            description: `Reminder status changed to ${status}`,
          });
          notifyReminderStatusChange({
            message: `Reminder status changed to ${status}`,
            reminderId,
            newStatus: status,
            oldStatus: reminder?.status || "Unknown",
            reminderType: reminder?.reminder_type || "Unknown",
            patientId: reminder?.patient_ref?.id,
            tbCode: reminder?.tb_code,
          });
          if (onRefresh) onRefresh();
        }
      }
      return true;
    } catch (error) {
      console.error("Error updating reminder status:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to update reminder status",
      });
      return false;
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Handler for status change
  const handleStatusChange = async (reminderId: string, status: string) => {
    return await handleUpdateReminderStatus(reminderId, status);
  };

  // Helper function to validate weight changes
  const validateWeightChange = (
    currentWeight: number,
    previousWeight: number,
    checkupDate: Date,
    patientId: string
  ): { isValid: boolean; message?: string; severity?: "warning" | "error" } => {
    if (!previousWeight || previousWeight <= 0) {
      // No previous weight to compare, allow any reasonable weight
      if (currentWeight < 10 || currentWeight > 200) {
        return {
          isValid: false,
          message:
            "Weight must be between 10kg and 200kg. Please verify the entered weight.",
          severity: "error",
        };
      }
      return { isValid: true };
    }

    const weightDiff = currentWeight - previousWeight;
    const weightDiffAbs = Math.abs(weightDiff);
    const percentChange = (weightDiffAbs / previousWeight) * 100;

    // Define thresholds for TB patients
    const maxReasonableWeightLossPerMonth = 5; // kg per month
    const maxReasonableWeightGainPerMonth = 4; // kg per month
    const maxPercentChangePerMonth = 10; // 10% of body weight per month

    // Check for extreme weight loss (concerning for TB patients)
    if (weightDiff < 0 && weightDiffAbs > maxReasonableWeightLossPerMonth) {
      return {
        isValid: false,
        message: `Significant weight loss detected: ${weightDiffAbs.toFixed(
          1
        )}kg loss from ${previousWeight}kg to ${currentWeight}kg. This may indicate worsening TB symptoms or medication side effects. Please verify the weight and consider clinical evaluation.`,
        severity: "error",
      };
    }

    // Check for extreme weight gain (could indicate fluid retention or measurement error)
    if (weightDiff > 0 && weightDiffAbs > maxReasonableWeightGainPerMonth) {
      return {
        isValid: false,
        message: `Unusual weight gain detected: ${weightDiffAbs.toFixed(
          1
        )}kg gain from ${previousWeight}kg to ${currentWeight}kg. Please verify the measurement. Rapid weight gain could indicate fluid retention or measurement error.`,
        severity: "error",
      };
    }

    // Check percentage-based changes
    if (percentChange > maxPercentChangePerMonth) {
      return {
        isValid: false,
        message: `Extreme weight change detected: ${percentChange.toFixed(
          1
        )}% change (${weightDiff > 0 ? "+" : ""}${weightDiff.toFixed(
          1
        )}kg). Changes >10% of body weight in one month are unusual. Please verify the weight measurement.`,
        severity: "error",
      };
    }

    // Warning for moderate but concerning changes
    if (
      weightDiff < 0 &&
      weightDiffAbs > 2.5 &&
      weightDiffAbs <= maxReasonableWeightLossPerMonth
    ) {
      return {
        isValid: true,
        message: `Moderate weight loss noted: ${weightDiffAbs.toFixed(
          1
        )}kg loss. Monitor closely for TB symptoms and medication adherence.`,
        severity: "warning",
      };
    }

    if (
      weightDiff > 0 &&
      weightDiffAbs > 2.5 &&
      weightDiffAbs <= maxReasonableWeightGainPerMonth
    ) {
      return {
        isValid: true,
        message: `Good weight gain noted: ${weightDiffAbs.toFixed(
          1
        )}kg gain. This is positive progress for TB treatment.`,
        severity: "warning",
      };
    }

    // Weight change is within normal ranges
    return { isValid: true };
  };

  // Handler for checkup submission
  const handleMonthlyCheckupSubmit = async (data: MonthlyCheckupFormData) => {
    try {
      if (!selectedMonthlyCheckupReminder) return;

      // ✨ WEIGHT VALIDATION ✨
      if (
        data.weight &&
        data.weight > 0 &&
        previousWeight &&
        previousWeight > 0
      ) {
        const weightValidation = validateWeightChange(
          data.weight,
          previousWeight,
          data.checkup_date,
          selectedMonthlyCheckupReminder.patient_ref?.id || ""
        );

        if (!weightValidation.isValid) {
          toast({
            variant: "destructive",
            title: "Weight Validation Error",
            description: weightValidation.message,
            duration: 10000, // Longer duration for important validation messages
          });
          return; // Prevent form submission
        }

        // Show warning messages but allow submission
        if (
          weightValidation.message &&
          weightValidation.severity === "warning"
        ) {
          toast({
            title: "Weight Change Note",
            description: weightValidation.message,
            duration: 8000,
          });
        }
      }

      // Get the checkup month from the reminder object
      const checkupMonth =
        selectedMonthlyCheckupReminder.month_number ||
        selectedMonthlyCheckupReminder.checkupMonth ||
        0;

      // Get phase information
      const currentPhase =
        selectedMonthlyCheckupReminder.currentPhase ||
        selectedMonthlyCheckupReminder.linkedObject?.phase ||
        "intensive";

      // Check for sputum result and determine if positive
      let isPositiveSputum: boolean = false;
      if (data.lab_results_summary) {
        const resultLower = data.lab_results_summary.toLowerCase();
        const negativeIndicators = [
          "negative",
          "no afb",
          "afb not seen",
          "not detected",
        ];
        const positiveIndicators = [
          "positive",
          "scanty",
          "1+",
          "2+",
          "3+",
          "detected",
        ];

        isPositiveSputum =
          !negativeIndicators.some((term) => resultLower.includes(term)) &&
          positiveIndicators.some((term) => resultLower.includes(term));
      }

      // Check if this is a treatment completion or failure scenario
      const isTreatmentCompletion =
        currentPhase.toLowerCase() === "continuation" &&
        (selectedMonthlyCheckupReminder.linkedObject?.phase_relative_month ===
          4 ||
          selectedMonthlyCheckupReminder.metadata?.phase_relative_month === 4 ||
          checkupMonth === 6) &&
        !isPositiveSputum;

      const isTreatmentFailure =
        (checkupMonth === 5 || checkupMonth === 6) && isPositiveSputum;

      // Set appropriate intensive operation type based on scenario
      let operationType = "generating_treatment_plan";

      if (isTreatmentCompletion) {
        operationType = "treatment_completion";
      } else if (isTreatmentFailure) {
        operationType = "treatment_failure";
      } else if (checkupMonth === 2 && isPositiveSputum) {
        operationType = "extending_intensive_phase";
      } else if (checkupMonth === 2 && !isPositiveSputum) {
        operationType = "starting_continuation_phase";
      }

      // Activate intensive operation overlay - this will handle all loading UI
      startIntensiveOperation(operationType, 5);

      const db = getFirestore();
      let monthlyCheckupId: string | null = null;

      // Use the monthly checkup service instead of direct Firestore operations

      // Update overlay - Step 1: Creating/updating checkup records
      updateIntensiveOperation(1);

      // Import the monthly checkup service
      const { monthlyCheckupService } = await import(
        "../../monthly-checkups/monthly-checkup-service"
      );

      // Check if we already have a reference to a monthly checkup document
      if (selectedMonthlyCheckupReminder.monthly_checkup_ref) {
        // Update existing monthly checkup using the service
        monthlyCheckupId = await monthlyCheckupService.updateExistingCheckup(
          selectedMonthlyCheckupReminder.monthly_checkup_ref.id,
          {
            weight: data.weight,
            symptom_review: data.symptom_review || "",
            physical_exam_notes: data.physical_exam_notes || "",
            adherence_check: data.adherence_check || "",
            side_effects: data.side_effects || "",
            labs_requested: data.labs_requested || "",
            lab_results_summary: data.lab_results_summary || "",
            nutrition_status: data.nutrition_status || "",
            mental_health_notes: data.mental_health_notes || "",
            counseling_notes: data.counseling_notes || "",
            followup_plan: data.followup_plan || "",
            next_checkup_date: data.next_checkup_date || null,
            notes: data.notes || "",
            conducted_by: data.conducted_by || "",
            checkup_documentation_files: data.checkup_documentation_files || [],
          },
          selectedMonthlyCheckupReminder.patient_ref!,
          data.tb_code
        );
        console.log(
          "Updated existing monthly checkup via service:",
          monthlyCheckupId
        );
      }
      // Check if we have a linked document
      else if (
        selectedMonthlyCheckupReminder.linked_table === "monthly_checkup" &&
        selectedMonthlyCheckupReminder.linked_id
      ) {
        // Update existing linked checkup using the service
        monthlyCheckupId = await monthlyCheckupService.updateExistingCheckup(
          selectedMonthlyCheckupReminder.linked_id,
          {
            weight: data.weight,
            symptom_review: data.symptom_review || "",
            physical_exam_notes: data.physical_exam_notes || "",
            adherence_check: data.adherence_check || "",
            side_effects: data.side_effects || "",
            labs_requested: data.labs_requested || "",
            lab_results_summary: data.lab_results_summary || "",
            nutrition_status: data.nutrition_status || "",
            mental_health_notes: data.mental_health_notes || "",
            counseling_notes: data.counseling_notes || "",
            followup_plan: data.followup_plan || "",
            next_checkup_date: data.next_checkup_date || null,
            notes: data.notes || "",
            conducted_by: data.conducted_by || "",
            checkup_documentation_files: data.checkup_documentation_files || [],
          },
          selectedMonthlyCheckupReminder.patient_ref!,
          data.tb_code
        );
        console.log(
          "Updated linked monthly checkup via service:",
          monthlyCheckupId
        );
      } else {
        // Create new monthly checkup using the service
        monthlyCheckupId =
          await monthlyCheckupService.createCheckupFromReminder(
            {
              weight: data.weight,
              symptom_review: data.symptom_review || "",
              physical_exam_notes: data.physical_exam_notes || "",
              adherence_check: data.adherence_check || "",
              side_effects: data.side_effects || "",
              labs_requested: data.labs_requested || "",
              lab_results_summary: data.lab_results_summary || "",
              nutrition_status: data.nutrition_status || "",
              mental_health_notes: data.mental_health_notes || "",
              counseling_notes: data.counseling_notes || "",
              followup_plan: data.followup_plan || "",
              next_checkup_date: data.next_checkup_date || null,
              notes: data.notes || "",
              conducted_by: data.conducted_by || "",
              checkup_documentation_files:
                data.checkup_documentation_files || [],
              // Enhanced sputum test fields
              sputum_test_date: data.sputum_test_date || "",
              sputum_facility_name: data.sputum_facility_name || "",
              sputum_interpreting_physician:
                data.sputum_interpreting_physician || "",
              sputum_medical_technologist_name:
                data.sputum_medical_technologist_name || "",
              sputum_medical_technologist_license:
                data.sputum_medical_technologist_license || "",
              sputum_file_upload: data.sputum_file_upload || "",
              // Additional lab results - filter and transform to match expected type
              additional_lab_results: (data.additional_lab_results || [])
                .filter(
                  (item) =>
                    item.test_type &&
                    item.result &&
                    item.test_date &&
                    item.facility_name &&
                    item.interpreting_physician &&
                    item.medical_technologist_name &&
                    item.medical_technologist_license
                )
                .map((item) => ({
                  test_type: item.test_type as string,
                  result: item.result as string,
                  test_date: item.test_date as string,
                  facility_name: item.facility_name as string,
                  interpreting_physician: item.interpreting_physician as string,
                  file_upload: item.file_upload,
                  medical_technologist_name:
                    item.medical_technologist_name as string,
                  medical_technologist_license:
                    item.medical_technologist_license as string,
                })),
            },
            selectedMonthlyCheckupReminder.patient_ref!,
            data.tb_code,
            null, // healthcareWorkerRef - can be null
            selectedMonthlyCheckupReminder.id // linkedReminderId
          );
        console.log(
          "Created new monthly checkup via service:",
          monthlyCheckupId
        );
      }

      // Get the document reference for the created/updated checkup
      const monthlyCheckupDocRef = doc(db, "monthly_checkup", monthlyCheckupId);

      // Update overlay - Step 2: Recording patient weight
      updateIntensiveOperation(2);

      // ✨ RECORD PATIENT WEIGHT ✨
      if (data.weight !== null && data.weight > 0) {
        try {
          console.log(
            "📏 Recording patient weight using patient-weights-service"
          );
          const { recordPatientWeight } = await import(
            "../../patient/patient-weights-service"
          );
          await recordPatientWeight(
            selectedMonthlyCheckupReminder.patient_ref!.id,
            data.tb_code,
            data.weight,
            `Weight recorded during monthly checkup from reminder. Checkup ID: ${monthlyCheckupDocRef.id}`
          );
          console.log("✅ Patient weight recorded successfully");
        } catch (weightError) {
          console.error("❌ Error recording patient weight:", weightError);
          // Don't throw - we don't want to fail the checkup submission
        }
      }

      // ✨ CREATE PATIENT PROGRESS ENTRY ✨
      try {
        console.log("📊 Creating patient progress entry for monthly checkup");
        const { createMonthlyCheckupProgressEntry } = await import(
          "../../patient-progress/services/patient-progress-service"
        );

        const checkupAssessmentData = {
          weight: data.weight,
          symptom_review: data.symptom_review,
          side_effects: data.side_effects,
          lab_results_summary: data.lab_results_summary,
          checkup_completed: true,
        };

        await createMonthlyCheckupProgressEntry(
          selectedMonthlyCheckupReminder.patient_ref!.id,
          selectedMonthlyCheckupReminder.patient_ref!,
          data.tb_code,
          checkupAssessmentData,
          data.checkup_date
        );
        console.log("✅ Patient progress entry created successfully");
      } catch (progressError) {
        console.error(
          "❌ Error creating patient progress entry:",
          progressError
        );
        // Don't throw - we don't want to fail the checkup submission
      }

      // Update overlay - Step 3: Updating reminder status
      updateIntensiveOperation(3);

      // Now update the reminder with the completed status and reference
      if (
        monthlyCheckupDocRef &&
        onUpdateReminder &&
        selectedMonthlyCheckupReminder.id
      ) {
        const updateData: Record<string, any> = {
          status: "Completed",
          updated_at: serverTimestamp(),
          monthly_checkup_ref: monthlyCheckupDocRef,
          linked_table: "monthly_checkup",
          linked_id: monthlyCheckupDocRef.id,
        };

        // Only add notes if it's defined
        if (data.notes !== undefined) {
          updateData.notes = data.notes || "";
        }

        console.log("Updating reminder with data:", updateData);
        const success = await onUpdateReminder(
          selectedMonthlyCheckupReminder.id,
          updateData
        );

        if (success) {
          // Update overlay - Step 4: Processing phase transitions
          updateIntensiveOperation(4);

          // ✨ PROCESS PHASE TRANSITIONS ✨
          // Get the checkup month from the reminder object
          const checkupMonth =
            selectedMonthlyCheckupReminder.month_number ||
            selectedMonthlyCheckupReminder.checkupMonth ||
            0;

          // Import and use the phase transition processor
          try {
            // Import the standalone processPhaseTransition function dynamically
            const { processPhaseTransition } = await import(
              "../../monthly-checkups/hooks/use-phase-transition-processor"
            );

            // Check if this is a critical checkpoint requiring potential phase transition
            const isCriticalCheckpoint =
              checkupMonth === 2 || checkupMonth === 5 || checkupMonth === 6;
            const isSputumRequired =
              checkupMonth === 2 || checkupMonth === 5 || checkupMonth === 6;
            const isMonth2 = checkupMonth === 2;

            // Check for sputum result and determine if positive
            let isPositiveSputum: boolean = false;
            if (data.lab_results_summary) {
              const resultLower = data.lab_results_summary.toLowerCase();
              const negativeIndicators = [
                "negative",
                "no afb",
                "afb not seen",
                "not detected",
              ];
              const positiveIndicators = [
                "positive",
                "scanty",
                "1+",
                "2+",
                "3+",
                "detected",
              ];

              isPositiveSputum =
                !negativeIndicators.some((term) =>
                  resultLower.includes(term)
                ) &&
                positiveIndicators.some((term) => resultLower.includes(term));

              console.log("🔬 Sputum result analysis:", {
                resultText: data.lab_results_summary,
                resultLower,
                hasNegativeIndicator: negativeIndicators.some((term) =>
                  resultLower.includes(term)
                ),
                hasPositiveIndicator: positiveIndicators.some((term) =>
                  resultLower.includes(term)
                ),
                isPositiveSputum,
              });
            }

            // Get treatment plan ID
            const treatmentPlanId =
              selectedMonthlyCheckupReminder.treatmentPlanId;
            const currentPhase =
              selectedMonthlyCheckupReminder.currentPhase ||
              (isMonth2 ? "intensive" : "continuation");

            // Add detailed debug for phase and month information
            console.log("🔍 PHASE TRANSITION DEBUG:", {
              checkupMonth,
              phaseRelativeMonth:
                selectedMonthlyCheckupReminder.metadata?.phase_relative_month ||
                selectedMonthlyCheckupReminder.linkedObject
                  ?.phase_relative_month,
              reminderPhase: selectedMonthlyCheckupReminder.currentPhase,
              linkedObjectPhase:
                selectedMonthlyCheckupReminder.linkedObject?.phase,
              metadataPhase: selectedMonthlyCheckupReminder.metadata?.phase,
              normalizedPhase: currentPhase.toLowerCase(),
              isContinuationMonth4:
                currentPhase.toLowerCase() === "continuation" &&
                (selectedMonthlyCheckupReminder.metadata
                  ?.phase_relative_month === 4 ||
                  selectedMonthlyCheckupReminder.linkedObject
                    ?.phase_relative_month === 4),
              isTreatmentCompletion:
                (currentPhase.toLowerCase() === "continuation" &&
                  (selectedMonthlyCheckupReminder.metadata
                    ?.phase_relative_month === 4 ||
                    selectedMonthlyCheckupReminder.linkedObject
                      ?.phase_relative_month === 4)) ||
                checkupMonth === 6 ||
                checkupMonth === 8,
              sputumResult: isPositiveSputum ? "positive" : "negative",
              shouldCompleteOnNegative:
                !isPositiveSputum &&
                currentPhase.toLowerCase() === "continuation" &&
                (selectedMonthlyCheckupReminder.metadata
                  ?.phase_relative_month === 4 ||
                  selectedMonthlyCheckupReminder.linkedObject
                    ?.phase_relative_month === 4),
            });

            // Additional debugging for Month 2 sputum results
            if (checkupMonth === 2 && data.lab_results_summary) {
              console.log("⚠️ MONTH 2 SPUTUM RESULT DETECTED:", {
                isPositive: isPositiveSputum,
                fullResult: data.lab_results_summary,
                patientId: selectedMonthlyCheckupReminder.patient_ref?.id,
                tbCode: data.tb_code,
                treatmentPlanId,
                checkupMonth,
                currentPhase,
                action: isPositiveSputum
                  ? "SHOULD EXTEND INTENSIVE PHASE"
                  : "Should proceed to continuation phase",
              });
            }

            console.log("⚠️ CRITICAL CHECKPOINT DETECTION:", {
              isCriticalCheckpoint,
              treatmentPlanId: !!treatmentPlanId,
              isSputumRequired,
              hasLabResults: !!data.lab_results_summary,
              currentPhase,
              checkupMonth,
            });

            // 🐛 DEBUG: Add detailed logging for phase transition date calculation
            console.log("🕒 PHASE TRANSITION DATE DEBUG:", {
              checkupDate_form: data.checkup_date,
              checkupDate_ISO: data.checkup_date.toISOString(),
              checkupDate_dayOfWeek: data.checkup_date.toLocaleDateString(
                "en-US",
                { weekday: "long" }
              ),
              expectedNextDay: new Date(
                data.checkup_date.getTime() + 24 * 60 * 60 * 1000
              ).toISOString(),
              expectedNextDay_dayOfWeek: new Date(
                data.checkup_date.getTime() + 24 * 60 * 60 * 1000
              ).toLocaleDateString("en-US", { weekday: "long" }),
              currentPhase,
              checkupMonth,
              sputumResult: isPositiveSputum ? "positive" : "negative",
            });

            // If we have all required information and the checkup is a critical checkpoint
            if (
              isCriticalCheckpoint &&
              treatmentPlanId &&
              isSputumRequired &&
              data.lab_results_summary
            ) {
              console.log("🩺 ENTERING PHASE TRANSITION PROCESSING BLOCK");
              console.log("🔍 PHASE TRANSITION ENTRY CONDITIONS:", {
                isCriticalCheckpoint,
                hasTreatmentPlanId: !!treatmentPlanId,
                treatmentPlanId,
                isSputumRequired,
                hasLabResults: !!data.lab_results_summary,
                labResults: data.lab_results_summary,
                currentPhase,
                checkupMonth,
                patientIdFromReminder:
                  selectedMonthlyCheckupReminder.patient_ref?.id,
              });

              const patientId = selectedMonthlyCheckupReminder.patient_ref?.id;

              if (patientId) {
                // Import TREATMENT_PHASE_CONFIG for debugging
                const { TREATMENT_PHASE_CONFIG } = await import(
                  "../../treatment-plan/config/phase-transition-config"
                );

                console.log("📊 Available phase configurations:", {
                  configKeys: Object.keys(TREATMENT_PHASE_CONFIG),
                  configValues: Object.keys(TREATMENT_PHASE_CONFIG).map(
                    (key) => ({
                      key,
                      hasMonth2: TREATMENT_PHASE_CONFIG[
                        key
                      ]?.requiredCheckups?.some((c) => c.month === 2),
                    })
                  ),
                });

                // Special debug for Month 2 positive sputum
                if (checkupMonth === 2) {
                  console.log("🔍 Month 2 sputum test data:", {
                    labResultsSummary: data.lab_results_summary,
                    isPositiveSputum,
                    currentPhase,
                    lowercasePhase: currentPhase.toLowerCase(),
                    treatmentPlanId,
                    checkupMonth,
                  });
                }

                console.log("🩺 Processing phase transition:", {
                  patientId,
                  tbCode: data.tb_code,
                  treatmentPlanId,
                  currentPhase,
                  lowercasePhase: currentPhase.toLowerCase(),
                  checkupMonth,
                  sputumResult: isPositiveSputum ? "positive" : "negative",
                });

                // If this is a Month 2 positive result, update the UI to show extended processing
                if (checkupMonth === 2 && isPositiveSputum) {
                  startIntensiveOperation("extending_intensive_phase", 0);
                }

                // Add overlay for Month 2 negative result (transition to continuation phase)
                else if (checkupMonth === 2 && !isPositiveSputum) {
                  startIntensiveOperation("starting_continuation_phase", 0);
                }

                // Add overlay for Month 5 or 6 checkups in continuation phase
                else if (
                  (checkupMonth === 5 || checkupMonth === 6) &&
                  currentPhase.toLowerCase() === "continuation"
                ) {
                  startIntensiveOperation("processing_continuation_phase", 0);
                }

                // Check if we have a continuation phase month 4 with negative result (treatment completion)
                console.log("🔍 DETAILED TREATMENT COMPLETION ANALYSIS:", {
                  // Current form data
                  formLabResults: data.lab_results_summary,
                  formLabResultsLower: data.lab_results_summary?.toLowerCase(),
                  formSputumIsPositive: isPositiveSputum,

                  // Phase information
                  currentPhaseDetected: currentPhase,
                  currentPhaseLower: currentPhase.toLowerCase(),
                  linkedObjectPhase:
                    selectedMonthlyCheckupReminder.linkedObject?.phase,
                  linkedObjectPhaseLower:
                    selectedMonthlyCheckupReminder.linkedObject?.phase?.toLowerCase(),

                  // Phase relative month information
                  linkedObjectPhaseRelativeMonth:
                    selectedMonthlyCheckupReminder.linkedObject
                      ?.phase_relative_month,
                  metadataPhaseRelativeMonth:
                    selectedMonthlyCheckupReminder.metadata
                      ?.phase_relative_month,

                  // Overall month information
                  checkupMonth,
                  linkedObjectOverallMonth:
                    selectedMonthlyCheckupReminder.linkedObject
                      ?.overall_treatment_month,

                  // Condition checks
                  isCurrentPhaseContinuation:
                    currentPhase.toLowerCase() === "continuation",
                  isLinkedObjectPhaseContinuation:
                    selectedMonthlyCheckupReminder.linkedObject?.phase?.toLowerCase() ===
                    "continuation",
                  isPhaseRelativeMonth4:
                    selectedMonthlyCheckupReminder.linkedObject
                      ?.phase_relative_month === 4 ||
                    selectedMonthlyCheckupReminder.metadata
                      ?.phase_relative_month === 4,
                  isSputumNegative: !isPositiveSputum,
                });

                const isContinuationMonth4WithNegativeResult =
                  // Check the phase from multiple sources, prioritizing the Firestore document
                  (currentPhase.toLowerCase() === "continuation" ||
                    selectedMonthlyCheckupReminder.linkedObject?.phase?.toLowerCase() ===
                      "continuation") &&
                  // Check either phase_relative_month is 4 OR checkupMonth is 6 or 5
                  (selectedMonthlyCheckupReminder.linkedObject
                    ?.phase_relative_month === 4 ||
                    selectedMonthlyCheckupReminder.metadata
                      ?.phase_relative_month === 4 ||
                    checkupMonth === 6 || // Explicitly include month 6 as a treatment completion point
                    (checkupMonth === 5 &&
                      currentPhase.toLowerCase() === "continuation")) &&
                  // Check for negative sputum result in either lab_results_summary or sputumResult
                  (!isPositiveSputum ||
                    data.lab_results_summary
                      ?.toLowerCase()
                      .includes("negative") ||
                    data.lab_results_summary
                      ?.toLowerCase()
                      .includes("no afb") ||
                    selectedMonthlyCheckupReminder.linkedObject?.lab_results_summary
                      ?.toLowerCase()
                      .includes("negative") ||
                    selectedMonthlyCheckupReminder.linkedObject?.lab_results_summary
                      ?.toLowerCase()
                      .includes("no afb"));

                console.log("🎯 TREATMENT COMPLETION CONDITION RESULT:", {
                  isContinuationMonth4WithNegativeResult,
                  willTriggerTreatmentCompletion:
                    isContinuationMonth4WithNegativeResult,
                  isMonth6: checkupMonth === 6,
                  isNegativeSputum:
                    !isPositiveSputum ||
                    data.lab_results_summary
                      ?.toLowerCase()
                      .includes("negative"),
                  isContinuationPhase:
                    currentPhase.toLowerCase() === "continuation",
                  checkupMonth,
                  phaseRelativeMonth:
                    selectedMonthlyCheckupReminder.metadata
                      ?.phase_relative_month ||
                    selectedMonthlyCheckupReminder.linkedObject
                      ?.phase_relative_month,
                });

                // Log special case for continuation phase completion
                if (isContinuationMonth4WithNegativeResult) {
                  console.log("🚀 TREATMENT COMPLETION TRIGGERED!");
                  console.log("📋 TREATMENT COMPLETION DETECTED:", {
                    phase: currentPhase.toLowerCase(),
                    phaseRelativeMonth:
                      selectedMonthlyCheckupReminder.metadata
                        ?.phase_relative_month ||
                      selectedMonthlyCheckupReminder.linkedObject
                        ?.phase_relative_month,
                    sputumResult: "negative",
                    checkupMonth,
                  });
                } else {
                  console.log(
                    "❌ TREATMENT COMPLETION NOT TRIGGERED - Conditions not met"
                  );
                }

                // Get the actual values directly from linkedObject when available
                const firestorePhase =
                  selectedMonthlyCheckupReminder.linkedObject?.phase?.toLowerCase();
                const firestoreCheckupMonth =
                  selectedMonthlyCheckupReminder.linkedObject
                    ?.overall_treatment_month ||
                  selectedMonthlyCheckupReminder.linkedObject?.checkup_month;
                const firestorePhaseRelativeMonth =
                  selectedMonthlyCheckupReminder.linkedObject
                    ?.phase_relative_month;
                const firestoreSputumResult =
                  selectedMonthlyCheckupReminder.linkedObject
                    ?.lab_results_summary;

                // Determine if sputum is negative based on Firestore data
                let firestoreIsPositiveSputum = false;
                if (firestoreSputumResult) {
                  const resultLower = firestoreSputumResult.toLowerCase();
                  firestoreIsPositiveSputum =
                    !resultLower.includes("negative") &&
                    !resultLower.includes("no afb") &&
                    !resultLower.includes("not detected") &&
                    (resultLower.includes("positive") ||
                      resultLower.includes("scanty") ||
                      resultLower.includes("1+") ||
                      resultLower.includes("2+") ||
                      resultLower.includes("3+") ||
                      resultLower.includes("detected"));
                }

                // Log the parameters being sent to processPhaseTransition
                console.log("🧪 PHASE TRANSITION PARAMETERS:", {
                  currentPhaseFromFirestore: firestorePhase,
                  checkupMonthFromFirestore: firestoreCheckupMonth,
                  phaseRelativeMonthFromFirestore: firestorePhaseRelativeMonth,
                  sputumResultFromFirestore: firestoreSputumResult,
                  isPositiveFromFirestore: firestoreIsPositiveSputum,
                  currentPhaseDetected: currentPhase.toLowerCase(),
                  isContinuationMonth4WithNegativeResult,
                  finalPhaseToUse: firestorePhase || currentPhase.toLowerCase(),
                  finalCheckupMonthToUse: firestoreCheckupMonth || checkupMonth,
                });

                // Process the phase transition using the standalone function
                const phaseResult = await processPhaseTransition({
                  patientId,
                  tbCode: data.tb_code,
                  treatmentPlanId,
                  // Use Firestore values when available, otherwise fallback to derived values
                  currentPhase: firestorePhase || currentPhase.toLowerCase(),
                  checkupMonth: firestoreCheckupMonth || checkupMonth,
                  checkupDate: new Date(data.checkup_date),
                  sputumResult: firestoreSputumResult
                    ? firestoreIsPositiveSputum
                      ? "positive"
                      : "negative"
                    : isPositiveSputum
                    ? "positive"
                    : "negative",
                  isCriticalCheckpoint: true,
                });

                // For month 2 positive result, show step by step progress
                if (checkupMonth === 2 && isPositiveSputum) {
                  let step = 1;
                  const totalSteps = 8;

                  const operations = [
                    "Updating treatment plan records...",
                    "Completing current phase...",
                    "Cleaning up existing schedules...",
                    "Creating intensive extension phase...",
                    "Generating medication schedule...",
                    "Creating monthly checkups...",
                    "Recording progress...",
                    "Finalizing changes...",
                  ];

                  // Simulate steps through the intensive phase extension process
                  for (const operation of operations) {
                    startIntensiveOperation(
                      "extending_intensive_phase",
                      step++
                    );

                    // Short delay to show progress
                    await new Promise((resolve) => setTimeout(resolve, 300));
                  }
                }

                // For month 2 negative result (transition to continuation phase)
                else if (checkupMonth === 2 && !isPositiveSputum) {
                  let step = 1;
                  const totalSteps = 8;

                  const operations = [
                    "Completing intensive phase...",
                    "Calculating continuation phase start date...",
                    "Creating continuation phase...",
                    "Generating medication schedule...",
                    "Scheduling monthly checkups...",
                    "Updating treatment plan...",
                    "Recording progress...",
                    "Finalizing transition...",
                  ];

                  // Simulate steps through the continuation phase transition process
                  for (const operation of operations) {
                    startIntensiveOperation(
                      "starting_continuation_phase",
                      step++
                    );

                    // Short delay to show progress
                    await new Promise((resolve) => setTimeout(resolve, 300));
                  }
                }

                // For month 5 or 6 checkups in continuation phase
                else if (
                  (checkupMonth === 5 || checkupMonth === 6) &&
                  currentPhase.toLowerCase() === "continuation"
                ) {
                  let step = 1;
                  const totalSteps = 6;

                  const operations = [
                    "Evaluating sputum results...",
                    "Updating treatment records...",
                    "Processing continuation phase...",
                    "Updating medication schedule...",
                    "Recording progress...",
                    "Finalizing changes...",
                  ];

                  // Simulate steps through the continuation phase processing
                  for (const operation of operations) {
                    startIntensiveOperation(
                      "processing_continuation_phase",
                      step++
                    );

                    // Short delay to show progress
                    await new Promise((resolve) => setTimeout(resolve, 300));
                  }
                }

                // For continuation phase month 4 with negative result (treatment completion)
                else if (isContinuationMonth4WithNegativeResult) {
                  console.log("🚀 EXECUTING TREATMENT COMPLETION PROCESS!");
                  console.log("📋 Treatment completion conditions confirmed:", {
                    isContinuationMonth4WithNegativeResult,
                    currentPhase,
                    checkupMonth,
                    phaseRelativeMonth:
                      selectedMonthlyCheckupReminder.linkedObject
                        ?.phase_relative_month ||
                      selectedMonthlyCheckupReminder.metadata
                        ?.phase_relative_month,
                    sputumResult: isPositiveSputum ? "positive" : "negative",
                  });

                  // Set the operation state for treatment completion
                  startIntensiveOperation("completing_treatment", 0);

                  let step = 1;
                  const totalSteps = 7;

                  const operations = [
                    "Verifying treatment completion criteria...",
                    "Processing final sputum results...",
                    "Completing continuation phase...",
                    "Finalizing treatment plan...",
                    "Recording treatment outcome...",
                    "Generating completion report...",
                    "Closing patient record...",
                  ];

                  // Simulate steps through the treatment completion process
                  for (const operation of operations) {
                    console.log(
                      `🎯 Treatment completion step ${step}/${totalSteps}: ${operation}`
                    );
                    updateIntensiveOperation(step++);

                    // Short delay to show progress
                    await new Promise((resolve) => setTimeout(resolve, 300));
                  }

                  console.log("✅ Treatment completion UI steps completed");
                }

                console.log("Phase transition result:", phaseResult);

                // Show notification from the result if available
                if (phaseResult.notification) {
                  toast({
                    title: phaseResult.notification.title,
                    description: phaseResult.notification.description,
                    variant: phaseResult.notification.variant as any,
                    duration: 8000,
                  });
                }
                // Special case for continuation phase month 4 with negative result
                else if (
                  isContinuationMonth4WithNegativeResult &&
                  phaseResult.success
                ) {
                  console.log(
                    "🔥 ENTERING TREATMENT COMPLETION DATABASE UPDATE SECTION!"
                  );
                  console.log("📊 Database update conditions:", {
                    isContinuationMonth4WithNegativeResult,
                    phaseResultSuccess: phaseResult.success,
                    treatmentPlanId,
                    patientId,
                  });

                  // Ensure the continuation phase is marked as completed in Firestore
                  try {
                    if (treatmentPlanId) {
                      const db = getFirestore();
                      const treatmentPlanRef = doc(
                        db,
                        "treatment_plan",
                        treatmentPlanId
                      );

                      // Get the current treatment plan document
                      const treatmentPlanDoc = await getDoc(treatmentPlanRef);
                      if (treatmentPlanDoc.exists()) {
                        const treatmentPlanData = treatmentPlanDoc.data();

                        // Find the continuation phase in the phases array
                        if (
                          treatmentPlanData.phases &&
                          Array.isArray(treatmentPlanData.phases)
                        ) {
                          const continuationPhase =
                            treatmentPlanData.phases.find(
                              (phase: any) =>
                                phase.phase_name?.toLowerCase() ===
                                "continuation"
                            );

                          // If we found the continuation phase and it's not already completed
                          if (
                            continuationPhase &&
                            continuationPhase.status !== "Completed"
                          ) {
                            console.log(
                              "📋 Marking Continuation phase as Completed"
                            );

                            // Update the phase status to Completed
                            await updateDoc(treatmentPlanRef, {
                              phases: treatmentPlanData.phases.map(
                                (phase: any) => {
                                  if (phase.phase_name === "Continuation") {
                                    return {
                                      ...phase,
                                      status: "Completed",
                                      completed_at: serverTimestamp(),
                                      completion_reason: "treatment_success",
                                    };
                                  }
                                  return phase;
                                }
                              ),
                              status: "Completed",
                              outcome: "Cured",
                              completed_at: serverTimestamp(),
                              updated_at: serverTimestamp(),
                            });

                            console.log(
                              "✅ Successfully marked Continuation phase and treatment plan as Completed"
                            );

                            // ✨ UPDATE PATIENT RECORD ✨
                            // Mark the patient's treatment status as Completed
                            const patientRef = doc(db, "patients", patientId);
                            await updateDoc(patientRef, {
                              treatment_status: "Completed",
                              treatment_outcome: "Cured",
                              status: "cured",
                              treatment_completed_at: serverTimestamp(),
                              updated_at: serverTimestamp(),
                            });

                            console.log(
                              "✅ Successfully updated patient treatment status to Completed and outcome to Cured"
                            );
                          }
                        }
                      }
                    }
                  } catch (error) {
                    console.error(
                      "❌ Error marking Continuation phase as completed:",
                      error
                    );
                  }

                  toast({
                    title: "Treatment Completed Successfully",
                    description:
                      "Patient has completed the full TB treatment course with negative sputum result. Patient marked as CURED.",
                    variant: "default",
                    duration: 8000,
                  });
                }
                // Otherwise show a specific message for Month 2 positive sputum
                else if (isMonth2 && isPositiveSputum && phaseResult.success) {
                  toast({
                    title: "Intensive Phase Extended",
                    description:
                      "Due to positive sputum result at Month 2, the intensive phase has been extended for 2 months.",
                    duration: 8000,
                  });
                }
                // Show specific message for Month 2 negative sputum (starting continuation phase)
                else if (isMonth2 && !isPositiveSputum && phaseResult.success) {
                  toast({
                    title: "Continuation Phase Started",
                    description:
                      "With negative sputum result at Month 2, patient has now transitioned to continuation phase.",
                    duration: 8000,
                  });
                }
                // Show specific message for Month 5 checkup
                else if (checkupMonth === 5 && phaseResult.success) {
                  toast({
                    title: "Continuation Phase Evaluation",
                    description:
                      "Month 5 evaluation completed. Treatment plan updated successfully.",
                    duration: 8000,
                  });
                }
                // Show specific message for Month 6 checkup
                else if (checkupMonth === 6 && phaseResult.success) {
                  toast({
                    title: "Treatment Completion Evaluation",
                    description:
                      "Month 6 evaluation completed. Please review treatment outcome assessment.",
                    duration: 8000,
                  });
                }
              } // Close the patientId check
            } // Close the isCriticalCheckpoint check

            // Final step - Complete
            try {
              // Send SMS notification for monthly checkup completion
              if (patientName && data.patient_id && data.tb_code) {
                try {
                  // Get patient data to find contact information
                  const patientRef = doc(
                    db,
                    COLLECTIONS.PATIENTS,
                    data.patient_id
                  );
                  const patientDoc = await getDoc(patientRef);

                  if (patientDoc.exists()) {
                    const patientData = patientDoc.data();

                    if (patientData.contact_number) {
                      // Calculate next checkup date (1 month later)
                      const nextCheckupDate = new Date(data.checkup_date);
                      nextCheckupDate.setMonth(nextCheckupDate.getMonth() + 1);

                      // Get current month in treatment
                      const treatmentMonthInfo = checkupMonth
                        ? `Month ${checkupMonth}`
                        : "Regular monthly checkup";

                      // Determine result summary
                      let resultSummary = "Completed successfully";
                      if (data.lab_results_summary) {
                        resultSummary = `${data.lab_results_summary}`;
                      }

                      // Send SMS notification
                      await sendSms({
                        recipients: [patientData.contact_number],
                        message: monthlyCheckupCompletedMessage(
                          patientName,
                          treatmentMonthInfo,
                          resultSummary,
                          nextCheckupDate
                        ),
                      });

                      console.log("✅ Monthly checkup SMS notification sent");

                      // Create in-app notification
                      await patientNotificationService.createPatientNotification(
                        {
                          patient_ref: patientRef,
                          tb_code: data.tb_code,
                          notification_type: "monthly_checkup_completed",
                          notification_msg: `Your monthly checkup has been completed. Next checkup scheduled for ${nextCheckupDate.toLocaleDateString()}.`,
                          trigger_source: "reminder_scheduler",
                          notification_isRead: false,
                        }
                      );

                      console.log(
                        "✅ Monthly checkup in-app notification created"
                      );
                    }
                  }
                } catch (notificationError) {
                  console.error(
                    "❌ Error sending monthly checkup notifications:",
                    notificationError
                  );
                  // Don't throw - we don't want to fail the checkup submission because of notification issues
                }
              }

              updateIntensiveOperation(intensiveOperation.totalSteps);

              toast({
                title: "Monthly checkup recorded successfully",
                description:
                  monthlyCheckupDocRef &&
                  selectedMonthlyCheckupReminder.monthly_checkup_ref
                    ? "The existing monthly checkup has been updated."
                    : monthlyCheckupDocRef &&
                      selectedMonthlyCheckupReminder.linked_id
                    ? "The linked monthly checkup has been updated."
                    : "A new monthly checkup has been added to the patient's record.",
              });

              // Close modal and refresh data
              setMonthlyCheckupModalOpen(false);
              if (onRefresh) onRefresh();
            } catch (error) {
              console.error("Error submitting monthly checkup:", error);
              toast({
                variant: "destructive",
                title: "Failed to record checkup",
                description: "Please try again or contact support.",
              });
            } finally {
              // Disable the overlay when done (success or error)
              stopIntensiveOperation();
            }
          } catch (error) {
            console.error("Error in phase transition processing:", error);
            toast({
              variant: "destructive",
              title: "Failed to record checkup",
              description: "Please try again or contact support.",
            });
            stopIntensiveOperation();
          }
        }
      }
    } catch (error) {
      console.error("Error submitting monthly checkup:", error);
      toast({
        variant: "destructive",
        title: "Failed to record checkup",
        description: "Please try again or contact support.",
      });
      stopIntensiveOperation();
    }
  };

  // Calculate unique status types for legend
  const uniqueStatusTypes = useMemo(() => {
    const statuses = new Set<string>();
    reminders.forEach((reminder) => {
      if (reminder.status) {
        statuses.add(reminder.status);
      }
    });
    return Array.from(statuses);
  }, [reminders]);

  // Render the medication intake modal (supports both single and bulk updates)
  const renderMedicationIntakeModal = () => {
    if (intensiveOperation.isActive) return null;
    if (
      modalState !== ModalType.MEDICATION_INTAKE ||
      !selectedReminderForDetail
    )
      return null;

    // Log state at render time
    console.log("Medication intake modal render state:", {
      modal_medication_name: medicationName,
      modal_dosage: dosage,
      reminder_medication_name: selectedReminderForDetail.medication_name,
      reminder_dosage: selectedReminderForDetail.dosage,
      linked_object: selectedReminderForDetail.linkedObject,
      linked_id: selectedReminderForDetail.linked_id,
      linked_table: selectedReminderForDetail.linked_table,
    });

    // Display special title for bulk update mode
    const modalTitle = isBulkUpdate
      ? `Bulk Update (${selectedReminderIds.size} reminders)`
      : "Medication Intake";

    // Get status meta and ensure the badge variant is properly typed
    const statusMeta = getStatusMeta(selectedReminderForDetail.status);
    const badgeVariant = statusMeta.badge as
      | "default"
      | "destructive"
      | "outline"
      | "secondary"
      | "success"
      | "warning";

    // Define allowed status options for medication intakes
    const medicationStatusOptions = [
      "Pending",
      "Completed",
      "For Review",
      "Invalid",
      "Missed",
    ];

    const handleCloseModal = () => {
      setModalState(ModalType.NONE);
      // Re-enable body scrolling when modal closes
      document.body.style.overflow = "unset";
      document.body.style.position = "unset";
    };

    // Handle saving all changes (supports both single and bulk updates)
    const handleSaveMedicationIntake = async () => {
      console.log("=== MEDICATION UPDATE SAVE STARTED ===");
      console.log("selectedReminderForDetail:", selectedReminderForDetail);
      console.log("isBulkUpdate:", isBulkUpdate);
      console.log("selectedStatus:", selectedStatus);
      console.log("selectedReminderIds:", Array.from(selectedReminderIds));

      // Validation checks
      if (!selectedReminderForDetail) {
        console.error("No selected reminder");
        toast({
          variant: "destructive",
          title: "No reminder selected",
          description: "Please select a reminder to update.",
        });
        return;
      }

      if (!selectedReminderForDetail.id) {
        console.error(
          "Selected reminder missing ID:",
          selectedReminderForDetail
        );
        toast({
          variant: "destructive",
          title: "Invalid reminder",
          description: "Selected reminder is missing a valid ID.",
        });
        return;
      }

      if (!selectedStatus) {
        console.error("No status selected");
        toast({
          variant: "destructive",
          title: "No status selected",
          description: "Please select a status before saving.",
        });
        return;
      }

      // Show SweetAlert2 confirmation for both single and bulk updates
      const Swal = (await import("sweetalert2")).default;

      let confirmationResult;

      if (isBulkUpdate) {
        // Bulk update confirmation
        const remindersToPreview = baseFilteredReminders.filter((reminder) => {
          return (
            selectedReminderIds.has(reminder.id) &&
            (reminder.reminder_type === "Medication" ||
              reminder.reminder_type === "MedicationIntake" ||
              reminder.reminder_type?.toLowerCase().includes("medication"))
          );
        });

        confirmationResult = await Swal.fire({
          title: "Confirm Bulk Update",
          html: `
            <div class="space-y-4">
              <div class="text-center">
                <div class="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
                  <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                  </svg>
                </div>
                <p class="text-lg font-semibold text-gray-900 mb-2">Save Bulk Update</p>
                <p class="text-sm text-gray-600">
                  You are about to update ${
                    remindersToPreview.length
                  } medication reminder${
            remindersToPreview.length !== 1 ? "s" : ""
          }.
                  ${
                    videoFile
                      ? " Video proof will be attached to all updates."
                      : ""
                  }
                </p>
              </div>
              
              <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 class="font-medium text-blue-900 mb-2">Update Details:</h4>
                                 <div class="text-sm text-blue-800 space-y-1">
                   <div><strong>New Status:</strong> ${selectedStatus}</div>
                   <div><strong>Medication Details:</strong> Preserved individually for each reminder</div>
                   ${
                     videoFile
                       ? `<div><strong>Video Proof:</strong> ${
                           videoFile.name
                         } (${Math.round(videoFile.size / 1024)} KB)</div>`
                       : ""
                   }
                   ${
                     reminderNotes
                       ? `<div><strong>Notes:</strong> ${reminderNotes}</div>`
                       : ""
                   }
                </div>
              </div>

              <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 max-h-32 overflow-y-auto">
                <h4 class="font-medium text-gray-900 mb-2">Reminders to Update:</h4>
                <div class="space-y-1">
                  ${remindersToPreview
                    .map((reminder) => {
                      const displayPatientName =
                        reminder.patient_name ||
                        patientName ||
                        "Unknown Patient";
                      return `
                      <div class="text-sm text-gray-700">
                        • ${displayPatientName} - ${
                        reminder.medication_name || "Medication"
                      } 
                        ${reminder.dosage ? `(${reminder.dosage})` : ""}
                      </div>
                    `;
                    })
                    .join("")}
                </div>
              </div>
            </div>
          `,
          icon: undefined,
          showCancelButton: true,
          confirmButtonText: "Save All Updates",
          cancelButtonText: "Cancel",
          confirmButtonColor: "#2563eb",
          cancelButtonColor: "#6b7280",
          reverseButtons: true,
          focusConfirm: false,
          width: "550px",
          customClass: {
            popup: "rounded-lg shadow-xl",
            confirmButton: "px-6 py-2 rounded-lg font-medium",
            cancelButton: "px-6 py-2 rounded-lg font-medium",
          },
          didOpen: () => {
            const swalContainer = document.querySelector(".swal2-container");
            if (swalContainer) {
              (swalContainer as HTMLElement).style.zIndex = "10000";
            }
          },
        });
      } else {
        // Single update confirmation
        confirmationResult = await Swal.fire({
          title: "Update Medication Intake",
          html: `
            <div class="space-y-4">
              <div class="text-center">
                <div class="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
                  <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                  </svg>
                </div>
                <p class="text-lg font-semibold text-gray-900 mb-2">Confirm Medication Update</p>
                <p class="text-sm text-gray-600">
                  You are about to update this medication intake record.
                  ${
                    videoFile
                      ? " The video will be uploaded as proof of intake."
                      : ""
                  }
                </p>
              </div>
              
              <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 class="font-medium text-blue-900 mb-2">Medication Details:</h4>
                <div class="text-sm text-blue-800">
                  <div><strong>Patient:</strong> ${
                    patientName ||
                    selectedReminderForDetail.patient_name ||
                    "Unknown"
                  }</div>
                  <div><strong>Medication:</strong> ${
                    medicationName ||
                    selectedReminderForDetail.medication_name ||
                    "Unknown"
                  }</div>
                  <div><strong>Dosage:</strong> ${
                    dosage ||
                    selectedReminderForDetail.dosage ||
                    "Not specified"
                  }</div>
                  <div><strong>New Status:</strong> ${selectedStatus}</div>
                  ${
                    videoFile
                      ? `<div><strong>Video Proof:</strong> ${
                          videoFile.name
                        } (${Math.round(videoFile.size / 1024)} KB)</div>`
                      : ""
                  }
                  ${
                    reminderNotes
                      ? `<div><strong>Notes:</strong> ${reminderNotes}</div>`
                      : ""
                  }
                </div>
              </div>
            </div>
          `,
          icon: undefined,
          showCancelButton: true,
          confirmButtonText: "Update Medication",
          cancelButtonText: "Cancel",
          confirmButtonColor: "#059669",
          cancelButtonColor: "#6b7280",
          reverseButtons: true,
          focusConfirm: false,
          width: "500px",
          customClass: {
            popup: "rounded-lg shadow-xl",
            confirmButton: "px-6 py-2 rounded-lg font-medium",
            cancelButton: "px-6 py-2 rounded-lg font-medium",
          },
          didOpen: () => {
            const swalContainer = document.querySelector(".swal2-container");
            if (swalContainer) {
              (swalContainer as HTMLElement).style.zIndex = "10000";
            }
          },
        });
      }

      if (!confirmationResult.isConfirmed) {
        return; // User cancelled
      }

      // Determine reminders to update
      console.log("=== DEBUGGING REMINDERS TO UPDATE ===");
      console.log("isBulkUpdate:", isBulkUpdate);
      console.log("selectedReminderForDetail:", selectedReminderForDetail);
      console.log("selectedReminderIds:", Array.from(selectedReminderIds));
      console.log(
        "baseFilteredReminders length:",
        baseFilteredReminders.length
      );

      const remindersToUpdate = isBulkUpdate
        ? baseFilteredReminders.filter((reminder) => {
            const hasId = !!reminder.id;
            const isSelected = selectedReminderIds.has(reminder.id);
            const isMedicationType =
              reminder.reminder_type === "Medication" ||
              reminder.reminder_type === "MedicationIntake" ||
              reminder.reminder_type?.toLowerCase().includes("medication");

            console.log(`Reminder ${reminder.id}:`, {
              hasId,
              isSelected,
              isMedicationType,
              reminder_type: reminder.reminder_type,
              patient_name: reminder.patient_name,
            });

            return hasId && isSelected && isMedicationType;
          })
        : selectedReminderForDetail
        ? [selectedReminderForDetail]
        : [];

      console.log("Filtered reminders to update:", remindersToUpdate.length);
      console.log(
        "Reminders to update details:",
        remindersToUpdate.map((r) => ({
          id: r.id,
          type: r.reminder_type,
          patient: r.patient_name,
        }))
      );

      if (remindersToUpdate.length === 0) {
        console.error("No reminders to update found");

        // Enhanced error message for better debugging
        const errorDetails = isBulkUpdate
          ? `Bulk update: ${selectedReminderIds.size} selected, ${baseFilteredReminders.length} total reminders`
          : `Single update: selectedReminderForDetail is ${
              selectedReminderForDetail ? "present" : "null"
            }`;

        toast({
          variant: "destructive",
          title: "No reminders to update",
          description: `No valid medication reminders found for update. ${errorDetails}`,
        });
        return;
      }

      // For bulk updates, always preserve individual medication details
      const preserveMedicationDetails = isBulkUpdate;

      if (isBulkUpdate) {
        console.log(
          "Bulk update mode - preserving individual medication details for all reminders"
        );
      }

      try {
        console.log("Starting medication update process...");
        startLoading("medication_update", "Updating medication intake...");

        // Prepare base update data
        const updateData: Record<string, any> = {
          status: selectedStatus,
          updated_at: new Date(),
        };

        // Add medication details only for single updates (never for bulk updates)
        if (!isBulkUpdate && !preserveMedicationDetails) {
          if (medicationName?.trim()) {
            updateData.medication_name = medicationName;
          }
          if (dosage?.trim()) {
            updateData.dosage = dosage;
          }
        }

        // Handle video upload if needed
        let progressModal: any = null;
        if (videoFile) {
          console.log("Starting video upload...");
          setUploadingVideo(true);
          setVideoUploadProgress(0);

          // Show progress modal
          const Swal = (await import("sweetalert2")).default;
          progressModal = Swal.fire({
            title: "Uploading Video Proof",
            html: `
              <div class="space-y-4">
                <div class="text-center">
                  <div class="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
                    <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
                    </svg>
                  </div>
                  <p class="text-lg font-semibold text-gray-900 mb-2">Uploading Video</p>
                  <p class="text-sm text-gray-600 mb-4">Please wait while we upload your video proof...</p>
                </div>
                
                <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div class="text-sm text-blue-800 mb-3">
                    <div><strong>File:</strong> ${videoFile.name}</div>
                    <div><strong>Size:</strong> ${Math.round(
                      videoFile.size / 1024
                    )} KB</div>
                  </div>
                  
                  <div class="w-full bg-gray-200 rounded-full h-2 mb-2">
                    <div id="progress-bar" class="bg-blue-600 h-2 rounded-full transition-all duration-300" style="width: 0%"></div>
                  </div>
                  <div id="progress-text" class="text-center text-sm font-medium text-blue-900">
                    Preparing upload...
                  </div>
                </div>
              </div>
            `,
            allowOutsideClick: false,
            allowEscapeKey: false,
            showConfirmButton: false,
            width: "500px",
            customClass: {
              popup: "rounded-lg shadow-xl",
            },
            didOpen: () => {
              const swalContainer = document.querySelector(".swal2-container");
              if (swalContainer) {
                (swalContainer as HTMLElement).style.zIndex = "10000";
              }
            },
          });

          try {
            const storage = getStorage();
            const userId = selectedReminderForDetail.tb_code || "unknown";
            const videoFileName = `videos/users/${userId}/${Date.now()}_${
              videoFile.name
            }`;
            const videoRef = ref(storage, videoFileName);
            const uploadTask = uploadBytesResumable(videoRef, videoFile);

            // Monitor upload progress
            uploadTask.on(
              "state_changed",
              (snapshot) => {
                const progress =
                  (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                setVideoUploadProgress(progress);

                // Update progress bar
                const progressBar = document.getElementById("progress-bar");
                const progressText = document.getElementById("progress-text");

                if (progressBar) {
                  progressBar.style.width = `${progress}%`;
                }
                if (progressText) {
                  if (progress < 100) {
                    progressText.textContent = `Uploading: ${Math.round(
                      progress
                    )}%`;
                  } else {
                    progressText.textContent = "Processing upload...";
                  }
                }
              },
              (error) => {
                console.error("Video upload error:", error);
                throw error;
              }
            );

            // Wait for upload completion
            await uploadTask;

            // Get download URL
            const downloadURL = await getDownloadURL(videoRef);
            updateData.video_url = downloadURL;
            setVideoUrl(downloadURL);

            console.log("Video upload completed successfully");

            // Close progress modal
            if (progressModal) {
              progressModal.close();
            }
          } catch (videoError) {
            console.error("Video upload failed:", videoError);

            if (progressModal) {
              progressModal.close();
            }

            setUploadingVideo(false);
            setVideoFile(null);
            setVideoUploadProgress(0);
            stopLoading("medication_update");

            toast({
              variant: "destructive",
              title: "Video upload failed",
              description: "Failed to upload video. Please try again.",
            });

            return; // Exit early on video upload failure
          }
        }

        // Update reminders and linked documents
        const db = getFirestore();
        const batch = writeBatch(db);
        let updateCount = 0;

        for (const reminder of remindersToUpdate) {
          if (!reminder.id || selectedStatus === reminder.status) continue;

          // Prepare reminder update data
          const reminderUpdateData = {
            status: selectedStatus,
            updated_at: serverTimestamp(),
            ...(updateData.video_url && { video_url: updateData.video_url }),
            // For bulk updates, always preserve original medication details
            // For single updates, use updated values if provided
            ...(isBulkUpdate || preserveMedicationDetails
              ? {
                  ...(reminder.medication_name && {
                    medication_name: reminder.medication_name,
                  }),
                  ...(reminder.dosage && { dosage: reminder.dosage }),
                }
              : {
                  medication_name:
                    updateData.medication_name ||
                    reminder.medication_name ||
                    "",
                  dosage: updateData.dosage || reminder.dosage || "",
                }),
          };

          // Update reminder
          const reminderRef = doc(db, "reminders", reminder.id);
          batch.update(reminderRef, reminderUpdateData);
          updateCount++;

          // Update linked medication intake documents
          if (
            reminder.linked_table === "medication_intakes" &&
            reminder.linked_id
          ) {
            const intakeRef = doc(db, "medication_intakes", reminder.linked_id);
            const intakeUpdateData = {
              ...reminderUpdateData,
              adherence_status: selectedStatus,
            };
            batch.update(intakeRef, intakeUpdateData);
          } else if (reminder.medication_intake_ref) {
            const intakeUpdateData = {
              ...reminderUpdateData,
              adherence_status: selectedStatus,
            };
            batch.update(reminder.medication_intake_ref, intakeUpdateData);
          }
        }

        // Commit all updates
        await batch.commit();
        console.log(`Successfully updated ${updateCount} reminders`);

        // Show success message
        if (isBulkUpdate) {
          toast({
            title: "Bulk update completed",
            description: `Successfully updated ${updateCount} medication intake${
              updateCount !== 1 ? "s" : ""
            }`,
          });
        } else {
          // Show success modal for single updates
          const Swal = (await import("sweetalert2")).default;
          await Swal.fire({
            title: "Update Successful!",
            html: `
              <div class="space-y-4">
                <div class="text-center">
                  <div class="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
                    <svg class="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                    </svg>
                  </div>
                  <p class="text-lg font-semibold text-gray-900 mb-2">Medication Updated Successfully</p>
                  <p class="text-sm text-gray-600">The medication intake record has been updated.</p>
                </div>
                
                <div class="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div class="text-sm text-green-800">
                    <div><strong>Status:</strong> ${selectedStatus}</div>
                    ${
                      updateData.video_url
                        ? "<div><strong>Video Proof:</strong> Uploaded successfully</div>"
                        : ""
                    }
                  </div>
                </div>
              </div>
            `,
            icon: undefined,
            confirmButtonText: "Close",
            confirmButtonColor: "#059669",
            width: "500px",
            customClass: {
              popup: "rounded-lg shadow-xl",
              confirmButton: "px-6 py-2 rounded-lg font-medium",
            },
            didOpen: () => {
              const swalContainer = document.querySelector(".swal2-container");
              if (swalContainer) {
                (swalContainer as HTMLElement).style.zIndex = "10000";
              }
            },
          });
        }

        // Clean up and close
        if (isBulkUpdate) {
          handleBulkUpdateComplete();
        } else {
          setModalState(ModalType.NONE);
        }

        // Reset states
        setUploadingVideo(false);
        setVideoFile(null);
        setVideoUploadProgress(0);
        stopLoading("medication_update");

        // Refresh data
        if (onRefresh) {
          onRefresh();
        }
      } catch (error) {
        console.error("❌ Error in medication update:", error);

        stopLoading("medication_update");
        setUploadingVideo(false);
        setVideoFile(null);
        setVideoUploadProgress(0);

        toast({
          variant: "destructive",
          title: "Update failed",
          description: "Failed to update medication intake. Please try again.",
        });

        // Reset states
        if (isBulkUpdate) {
          setModalState(ModalType.NONE);
          setIsBulkUpdate(false);
          setSelectedReminderIds(new Set());
          setBulkSelectionMode(false);
        } else {
          setModalState(ModalType.NONE);
        }
      }
    };

    return (
      <div
        className="fixed top-0 left-0 w-screen h-screen bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 9999,
          margin: 0,
        }}
        onWheel={(e) => e.preventDefault()}
        onTouchMove={(e) => e.preventDefault()}
        onScroll={(e) => e.preventDefault()}
      >
        <div
          className="bg-white rounded-lg shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Custom Header with guided design */}
          <div className="flex items-center justify-between p-6 border-b bg-gradient-to-r from-primary/5 to-primary/10">
            <div className="flex items-center space-x-3">
              <div className="flex items-center justify-center w-12 h-12 bg-gradient-to-br from-primary to-primary/80 rounded-full shadow-lg">
                <Pill className="w-6 h-6 text-primary-foreground" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  {isBulkUpdate
                    ? `Bulk Medication Update`
                    : "Medication Intake"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {isBulkUpdate
                    ? `Updating ${selectedReminderIds.size} medication reminders`
                    : "Record patient medication intake and proof"}
                </p>
              </div>
            </div>
            <button
              onClick={handleCloseModal}
              className="flex items-center justify-center w-8 h-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Content Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Step 1: Patient Information */}
            <div className="bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-3">
                <div className="flex items-center justify-center w-8 h-8 bg-primary text-primary-foreground rounded-full text-sm font-bold">
                  1
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Patient Information
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center space-x-3">
                  <User className="w-5 h-5 text-primary" />
                  <div>
                    <p className="text-sm text-muted-foreground font-medium">
                      Patient Name
                    </p>
                    <p className="text-foreground font-semibold">
                      {patientName || "Unknown Patient"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-3">
                  <Clock className="w-5 h-5 text-primary" />
                  <div>
                    <p className="text-sm text-muted-foreground font-medium">
                      Current Status
                    </p>
                    <Badge variant={badgeVariant} className="mt-1">
                      {selectedReminderForDetail.status}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Medication Details */}
            <div className="bg-gradient-to-r from-primary/8 to-primary/4 border border-primary/15 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-primary text-primary-foreground rounded-full text-sm font-bold">
                  2
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Medication Details
                </h3>
              </div>

              <div className="flex items-start space-x-2 mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                <AlertCircle className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Medication Information Guide
                  </p>
                  <p>
                    Enter the exact medication name and dosage as prescribed.
                    This information will be recorded for treatment tracking.
                  </p>
                </div>
              </div>

              {isBulkUpdate && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <p className="text-sm font-medium text-amber-800">
                      Bulk Update Mode
                    </p>
                  </div>
                  <p className="text-sm text-amber-700 mt-1">
                    Medication names and dosages cannot be changed during bulk
                    updates to preserve individual medication details. Only
                    status updates are allowed.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Pill className="w-4 h-4 text-primary" />
                    <Label
                      htmlFor="medication_name"
                      className={`font-medium ${
                        isBulkUpdate
                          ? "text-muted-foreground"
                          : "text-foreground"
                      }`}
                    >
                      Medication Name
                      {isBulkUpdate && (
                        <span className="ml-1 text-xs">(Read-only)</span>
                      )}
                    </Label>
                  </div>
                  <Input
                    id="medication_name"
                    value={medicationName}
                    onChange={(e) => setMedicationName(e.target.value)}
                    placeholder="e.g., Isoniazid, Rifampin"
                    className="w-full"
                    disabled={isBulkUpdate}
                    readOnly={isBulkUpdate}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Beaker className="w-4 h-4 text-primary" />
                    <Label
                      htmlFor="dosage"
                      className={`font-medium ${
                        isBulkUpdate
                          ? "text-muted-foreground"
                          : "text-foreground"
                      }`}
                    >
                      Dosage
                      {isBulkUpdate && (
                        <span className="ml-1 text-xs">(Read-only)</span>
                      )}
                    </Label>
                  </div>
                  <Input
                    id="dosage"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder="e.g., 300mg, 150mg twice daily"
                    className="w-full"
                    disabled={isBulkUpdate}
                    readOnly={isBulkUpdate}
                  />
                </div>
              </div>
            </div>

            {/* Step 3: Status Update */}
            <div className="bg-gradient-to-r from-accent/10 to-accent/5 border border-accent/20 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-accent text-accent-foreground rounded-full text-sm font-bold">
                  3
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Update Status
                </h3>
              </div>

              <div className="flex items-start space-x-2 mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                <CheckSquare className="w-5 h-5 text-accent mt-0.5 flex-shrink-0" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Status Selection Guide
                  </p>
                  <p>
                    Choose the appropriate status: <strong>Completed</strong>{" "}
                    for taken medication, <strong>Missed</strong> for skipped
                    doses, <strong>For Review</strong> if verification needed.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {medicationStatusOptions.map((status) => {
                  const isActiveStatus = selectedStatus === status;

                  // Get appropriate colors based on status
                  let colorClass = "";
                  switch (status) {
                    case "Completed":
                      colorClass = isActiveStatus
                        ? "bg-primary/20 border-primary text-primary"
                        : "hover:bg-primary/10 text-primary/80";
                      break;
                    case "For Review":
                      colorClass = isActiveStatus
                        ? "bg-secondary/20 border-secondary text-secondary-foreground"
                        : "hover:bg-secondary/10 text-secondary-foreground/80";
                      break;
                    case "Invalid":
                      colorClass = isActiveStatus
                        ? "bg-muted border-muted-foreground text-muted-foreground"
                        : "hover:bg-muted/50 text-muted-foreground/80";
                      break;
                    case "Missed":
                      colorClass = isActiveStatus
                        ? "bg-destructive/20 border-destructive text-destructive"
                        : "hover:bg-destructive/10 text-destructive/80";
                      break;
                    default: // Pending
                      colorClass = isActiveStatus
                        ? "bg-accent/20 border-accent text-accent-foreground"
                        : "hover:bg-accent/10 text-accent-foreground/80";
                  }

                  return (
                    <button
                      key={status}
                      type="button"
                      className={`px-3 py-2 rounded-md border text-sm font-medium transition-colors
                        ${
                          isActiveStatus
                            ? `border-2 ${colorClass}`
                            : `border ${colorClass}`
                        }`}
                      onClick={() => setSelectedStatus(status)}
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        {isActiveStatus && (
                          <CheckCircle className="h-3.5 w-3.5" />
                        )}
                        {status}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Video Upload */}
            <div className="bg-gradient-to-r from-secondary/10 to-secondary/5 border border-secondary/20 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-secondary text-secondary-foreground rounded-full text-sm font-bold">
                  4
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Video Proof Upload
                </h3>
              </div>

              <div className="flex items-start space-x-2 mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                <FileVideo className="w-5 h-5 text-secondary mt-0.5 flex-shrink-0" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Video Proof Guidelines
                  </p>
                  <p>
                    Upload a video showing the patient taking their medication.
                    This serves as proof of intake and helps with treatment
                    adherence monitoring.
                  </p>
                </div>
              </div>

              {videoUrl ? (
                <div className="border rounded-lg overflow-hidden">
                  <div className="aspect-video relative rounded-t-lg overflow-hidden">
                    {videoLoadError ? (
                      <div className="w-full h-full bg-muted relative">
                        <iframe
                          src={videoUrl}
                          className="w-full h-full border-none"
                          title="Video Preview"
                          allowFullScreen
                          onLoad={() => {
                            console.log(
                              "✅ Video loaded successfully via iframe"
                            );
                          }}
                          onError={(e) => {
                            console.error(
                              "❌ Iframe also failed to load video"
                            );
                          }}
                        />
                        <div className="absolute inset-0 bg-black/20 flex items-end justify-between p-2">
                          <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-1 text-xs">
                            Video loaded via iframe fallback
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="bg-white/90 backdrop-blur-sm"
                            onClick={() => {
                              console.log("🔄 Retrying video element...");
                              setVideoLoadError(false);
                            }}
                          >
                            🔄 Try Video Player
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <video
                          key={videoUrl} // Force re-render when URL changes
                          controls
                          preload="metadata"
                          playsInline
                          className="w-full h-full object-contain bg-black"
                          onLoadStart={() => {
                            console.log("🎥 Video load started");
                            console.log("📍 Video URL:", videoUrl);
                            console.log("🔗 URL type:", typeof videoUrl);
                            console.log(
                              "🌐 URL protocol:",
                              new URL(videoUrl).protocol
                            );
                          }}
                          onLoadedData={() => {
                            console.log("✅ Video data loaded successfully");
                          }}
                          onLoadedMetadata={() => {
                            console.log("📊 Video metadata loaded");
                          }}
                          onCanPlay={() => {
                            console.log("▶️ Video can start playing");
                          }}
                          onError={(e) => {
                            console.error("❌ Video loading error:", e);
                            console.error("🔗 Video URL:", videoUrl);
                            const videoElement = e.target as HTMLVideoElement;
                            const error = videoElement.error;
                            console.error("📋 Video error details:", {
                              code: error?.code,
                              message: error?.message,
                              networkState: videoElement.networkState,
                              readyState: videoElement.readyState,
                              currentSrc: videoElement.currentSrc,
                            });

                            // Try to provide helpful error messages
                            if (error?.code === 4) {
                              console.error(
                                "💡 Video format not supported - trying iframe fallback"
                              );
                            } else if (error?.code === 3) {
                              console.error(
                                "💡 Network/CORS error - trying iframe fallback"
                              );
                            } else if (error?.code === 2) {
                              console.error(
                                "💡 Video corrupted - trying iframe fallback"
                              );
                            }

                            // Set error state to show iframe fallback
                            console.log("🔄 Switching to iframe fallback...");
                            setVideoLoadError(true);
                          }}
                          onProgress={() => {
                            console.log("📥 Video buffering progress");
                          }}
                        >
                          <source src={videoUrl} type="video/mp4" />
                          <source src={videoUrl} type="video/webm" />
                          <source src={videoUrl} type="video/mov" />
                          <source src={videoUrl} type="video/quicktime" />
                          Your browser doesn't support video playback.
                        </video>

                        {/* Enhanced debugging overlay */}
                        <div className="absolute bottom-2 left-2 right-2 bg-black/80 text-white text-xs p-2 rounded opacity-0 hover:opacity-100 transition-opacity">
                          <div className="font-mono text-[10px]">
                            <div>🔗 URL: {videoUrl.substring(0, 40)}...</div>
                            <div>📁 Domain: {new URL(videoUrl).hostname}</div>
                            <div>🌐 Protocol: {new URL(videoUrl).protocol}</div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="p-2 bg-muted/30 space-y-2">
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => window.open(videoUrl, "_blank")}
                      >
                        <ExternalLink className="h-4 w-4 mr-1" />
                        Open in New Tab
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          // Test video URL accessibility
                          console.log("🧪 Testing video URL accessibility...");
                          fetch(videoUrl, { method: "HEAD" })
                            .then((response) => {
                              console.log("✅ Video URL is accessible");
                              console.log(
                                "📊 Response status:",
                                response.status
                              );
                              console.log(
                                "📋 Response headers:",
                                response.headers
                              );
                              console.log("🔒 CORS headers:", {
                                "access-control-allow-origin":
                                  response.headers.get(
                                    "access-control-allow-origin"
                                  ),
                                "access-control-allow-methods":
                                  response.headers.get(
                                    "access-control-allow-methods"
                                  ),
                              });
                            })
                            .catch((error) => {
                              console.error(
                                "❌ Video URL not accessible:",
                                error
                              );
                            });
                        }}
                      >
                        🧪 Test URL
                      </Button>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="w-full"
                      onClick={() => setVideoUrl(null)}
                    >
                      <X className="h-4 w-4 mr-1" />
                      Remove Video
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed rounded-lg p-6 text-center">
                  <Label
                    htmlFor="video_proof"
                    className="cursor-pointer flex flex-col items-center gap-3"
                  >
                    <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                      <FileVideo className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="text-sm font-medium block">
                        Click to upload video proof
                      </span>
                      <span className="text-xs text-muted-foreground">
                        MP4, WebM, or MOV files
                      </span>
                    </div>
                    <input
                      id="video_proof"
                      type="file"
                      accept="video/*"
                      capture="user"
                      className="hidden"
                      ref={videoInputRef}
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setVideoFile(e.target.files[0]);
                        }
                      }}
                    />
                  </Label>

                  {videoFile && (
                    <div className="mt-3 text-sm bg-muted/30 p-2 rounded-md">
                      <span className="font-medium block">Selected file:</span>
                      {videoFile.name.length > 30
                        ? videoFile.name.substring(0, 27) + "..."
                        : videoFile.name}
                      ({Math.round(videoFile.size / 1024)} KB)
                    </div>
                  )}
                </div>
              )}

              {uploadingVideo && !intensiveOperation.isActive && (
                <div className="space-y-2 mt-3">
                  <Progress
                    value={videoUploadProgress}
                    className="w-full h-2"
                  />
                  <p className="text-xs text-center text-muted-foreground">
                    Uploading: {Math.round(videoUploadProgress)}%
                  </p>
                </div>
              )}
            </div>

            {/* Step 5: Additional Notes */}
            <div className="bg-gradient-to-r from-muted/20 to-muted/10 border border-muted/30 rounded-lg p-4">
              <div className="flex items-center space-x-3 mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-muted text-muted-foreground rounded-full text-sm font-bold">
                  5
                </div>
                <h3 className="text-lg font-semibold text-foreground">
                  Additional Notes
                </h3>
              </div>

              <div className="flex items-start space-x-2 mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                <AlertCircle className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Notes Guidelines
                  </p>
                  <p>
                    Add any relevant observations, side effects, or special
                    circumstances related to this medication intake.
                  </p>
                </div>
              </div>

              <Textarea
                value={selectedReminderForDetail.notes || ""}
                onChange={(e) => {
                  setReminderNotes(e.target.value);
                }}
                placeholder="e.g., Patient reported mild nausea, took with food, no adverse reactions observed..."
                className="min-h-[100px] resize-none"
              />
            </div>
          </div>

          {/* Custom Footer */}
          <div className="flex-shrink-0 border-t bg-muted/30 px-6 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                <Shield className="w-4 h-4" />
                <span>All data is encrypted and secure</span>
              </div>
              <div className="flex space-x-3">
                <Button
                  variant="outline"
                  onClick={handleCloseModal}
                  className="px-6 py-2"
                >
                  <X className="w-4 h-4 mr-2" />
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    console.log("=== SAVE BUTTON CLICKED ===");
                    handleSaveMedicationIntake();
                  }}
                  disabled={uploadingVideo || intensiveOperation.isActive}
                  className="px-6 py-2 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-primary-foreground shadow-lg"
                >
                  {uploadingVideo && !intensiveOperation.isActive ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Save Changes
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Similar approach for EditReminderModal
  const renderEditReminderModal = () => {
    if (intensiveOperation.isActive) return null; // Prevent rendering if overlay is active
    if (modalState !== ModalType.ADD) return null;

    const handleSaveReminder = async () => {
      try {
        startLoading("reminder_save", "Saving reminder...");

        // Create a combined date+time JavaScript Date object
        const [year, month, day] = reminderDate.split("-").map(Number);
        const [hours, minutes] = reminderTime.split(":").map(Number);
        const combinedDate = new Date(year, month - 1, day, hours, minutes);

        if (isNaN(combinedDate.getTime())) {
          throw new Error("Invalid date or time");
        }

        // Prepare data to save
        const reminderData: Record<string, any> = {
          reminder_type: reminderType,
          due_date: Timestamp.fromDate(combinedDate),
          notes: reminderNotes,
          status: "Pending",
          updated_at: serverTimestamp(),
          priority: "Medium",
        };

        // If we have a patient name from props, include it
        if (patientName) {
          reminderData.patient_name = patientName;
        }

        // If we're editing an existing reminder (has ID), use updateReminder
        if (selectedReminderForDetail?.id && onUpdateReminder) {
          await onUpdateReminder(selectedReminderForDetail.id, reminderData);
        } else {
          // Create a new reminder directly in Firestore
          try {
            const db = getFirestore();
            const remindersCollection = collection(db, "reminders");

            // Add patient_ref if we have patientId available
            // This would typically be passed from the parent component
            if (selectedReminderForDetail?.patient_ref) {
              reminderData.patient_ref = selectedReminderForDetail.patient_ref;
            }

            if (selectedReminderForDetail?.tb_code) {
              reminderData.tb_code = selectedReminderForDetail.tb_code;
            }

            // Add created_at timestamp
            reminderData.created_at = serverTimestamp();

            // Add the document to Firestore
            await addDoc(remindersCollection, reminderData);

            console.log("New reminder created:", reminderData);
          } catch (err) {
            console.error("Error creating new reminder:", err);
            throw err;
          }
        }

        // Close the modal and refresh the calendar
        setModalState(ModalType.NONE);
        if (onRefresh) {
          onRefresh();
        }

        toast({
          title: selectedReminderForDetail?.id
            ? "Reminder updated"
            : "Reminder added",
          description: "The reminder has been saved successfully",
        });
      } catch (error) {
        console.error("Error saving reminder:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to save reminder. Please try again.",
        });
      } finally {
        stopLoading("reminder_save");
        setIsSaving(false);
      }
    };

    return (
      <Dialog
        open={true}
        onOpenChange={(open) => !open && setModalState(ModalType.NONE)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-primary" />
              {selectedReminderForDetail?.id ? "Edit Reminder" : "Add Reminder"}
            </DialogTitle>
            <DialogDescription>
              {selectedReminderForDetail?.id
                ? "Update the reminder details below"
                : "Add a new reminder for the selected date and time"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label htmlFor="reminder_type">Reminder Type</Label>
              <Select value={reminderType} onValueChange={setReminderType}>
                <SelectTrigger id="reminder_type">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Medication">Medication Intake</SelectItem>
                  <SelectItem value="MonthlyCheckup">
                    Monthly Checkup
                  </SelectItem>
                  <SelectItem value="MedicationRefill">
                    Medication Refill
                  </SelectItem>
                  <SelectItem value="LabTest">Lab Test</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="reminder_date">Date</Label>
                <Input
                  id="reminder_date"
                  type="date"
                  value={reminderDate}
                  onChange={(e) => setReminderDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reminder_time">Time</Label>
                <Input
                  id="reminder_time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reminder_notes">Notes</Label>
              <Textarea
                id="reminder_notes"
                value={reminderNotes}
                onChange={(e) => setReminderNotes(e.target.value)}
                placeholder="Add any notes or details about this reminder"
                className="min-h-[100px]"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between sm:flex-row flex-col">
            <Button
              variant="outline"
              onClick={() => setModalState(ModalType.NONE)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveReminder}
              disabled={isSaving || intensiveOperation.isActive}
            >
              {isSaving && !intensiveOperation.isActive ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>Save Reminder</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  };
  // Handle monthly checkup form submission
  // This was a duplicate of the function on line 611
  // Add a function to render the Monthly Checkup Modal
  const renderMonthlyCheckupModal = () => {
    if (intensiveOperation.isActive) return null; // Prevent rendering if overlay is active
    // If no reminder is selected, don't render the modal
    if (!selectedMonthlyCheckupReminder) return null;

    // Log the complete reminder object to debug
    console.log("Monthly checkup modal - complete reminder:", {
      id: selectedMonthlyCheckupReminder.id,
      month_number: selectedMonthlyCheckupReminder.month_number,
      metadata: selectedMonthlyCheckupReminder.metadata,
      linkedObject: selectedMonthlyCheckupReminder.linkedObject,
      treatmentPlanId: selectedMonthlyCheckupReminder.treatmentPlanId,
      currentPhase: selectedMonthlyCheckupReminder.currentPhase,
      status: selectedMonthlyCheckupReminder.status,
    });

    // Check if the checkup is already completed
    const isCompleted = selectedMonthlyCheckupReminder.status === "Completed";

    // Use month number from various possible sources
    const checkupMonth =
      selectedMonthlyCheckupReminder.month_number ||
      selectedMonthlyCheckupReminder.checkupMonth ||
      selectedMonthlyCheckupReminder.metadata?.checkup_month ||
      selectedMonthlyCheckupReminder.linkedObject?.checkup_month ||
      selectedMonthlyCheckupReminder.linkedObject?.overall_treatment_month ||
      0;

    // Define isMonth2 based on checkupMonth
    const isMonth2 = checkupMonth === 2 || checkupMonth === "2";

    // Get phase_relative_month from metadata if available
    const phaseRelativeMonth =
      selectedMonthlyCheckupReminder.metadata?.phase_relative_month ||
      selectedMonthlyCheckupReminder.metadata?.month_in_phase ||
      selectedMonthlyCheckupReminder.linkedObject?.phase_relative_month ||
      (selectedMonthlyCheckupReminder.linkedObject?.metadata
        ?.phase_relative_month as number) ||
      (selectedMonthlyCheckupReminder.linkedObject?.metadata
        ?.month_in_phase as number);

    // Get phase from metadata, linkedObject or direct property
    const currentPhase =
      selectedMonthlyCheckupReminder.linkedObject?.phase || // Prioritize the phase from the linkedObject (Firestore document)
      selectedMonthlyCheckupReminder.currentPhase ||
      selectedMonthlyCheckupReminder.phase ||
      selectedMonthlyCheckupReminder.metadata?.phase ||
      (isMonth2 ? "intensive" : "continuation"); // Default fallback

    const normalizedPhase = currentPhase?.toLowerCase() || "intensive";

    // Add debug logs for the treatment completion issue
    console.log("🔍 TREATMENT COMPLETION DEBUG INFO:", {
      firestorePhase: selectedMonthlyCheckupReminder.linkedObject?.phase,
      linkedObjectCheckupMonth:
        selectedMonthlyCheckupReminder.linkedObject?.checkup_month,
      linkedObjectOverallMonth:
        selectedMonthlyCheckupReminder.linkedObject?.overall_treatment_month,
      linkedObjectPhaseRelativeMonth:
        selectedMonthlyCheckupReminder.linkedObject?.phase_relative_month,
      finalDetectedCheckupMonth: checkupMonth,
      finalDetectedPhase: currentPhase,
      normalizedPhase,
      finalPhaseRelativeMonth: phaseRelativeMonth,
      isContinuationPhase: currentPhase.toLowerCase() === "continuation",
      isPhaseRelativeMonth4:
        phaseRelativeMonth === 4 || phaseRelativeMonth === "4",
      isTreatmentCompletionScenario:
        currentPhase.toLowerCase() === "continuation" &&
        (phaseRelativeMonth === 4 || phaseRelativeMonth === "4"),
      labResults:
        selectedMonthlyCheckupReminder.linkedObject?.lab_results_summary,
      isNegativeSputum:
        selectedMonthlyCheckupReminder.linkedObject?.lab_results_summary
          ?.toLowerCase()
          ?.includes("negative"),
    });

    // Check if this checkup has transition_point explicitly set
    const hasTransitionPointSet =
      selectedMonthlyCheckupReminder.transition_point !== undefined ||
      selectedMonthlyCheckupReminder.metadata?.transition_point !== undefined ||
      selectedMonthlyCheckupReminder.linkedObject?.transition_point !==
        undefined;

    // Check if sputum_required is explicitly set
    const hasSputumRequiredSet =
      selectedMonthlyCheckupReminder.sputum_required !== undefined ||
      selectedMonthlyCheckupReminder.metadata?.sputum_required !== undefined ||
      selectedMonthlyCheckupReminder.linkedObject?.sputum_required !==
        undefined;

    console.log(
      "Monthly checkup modal - month detected:",
      checkupMonth,
      "phase:",
      normalizedPhase,
      "phaseRelativeMonth:",
      phaseRelativeMonth,
      "Sputum required:",
      hasSputumRequiredSet
        ? selectedMonthlyCheckupReminder.sputum_required ||
            selectedMonthlyCheckupReminder.metadata?.sputum_required ||
            selectedMonthlyCheckupReminder.linkedObject?.sputum_required
        : // Handle both conditions: Month 2 in intensive phase AND Month 2 in intensive_extension phase
          (checkupMonth === 2 && normalizedPhase === "intensive") ||
            (normalizedPhase === "intensive_extension" &&
              phaseRelativeMonth === 2) ||
            checkupMonth === 5 ||
            checkupMonth === 6
    );

    // Determine if sputum test is required based on clear rules
    const sputumTestRequired =
      // First check if it's explicitly set
      selectedMonthlyCheckupReminder.sputum_required === true ||
      selectedMonthlyCheckupReminder.metadata?.sputum_required === true ||
      selectedMonthlyCheckupReminder.linkedObject?.sputum_required === true ||
      // If not explicitly set, use logic based on month and phase
      ((checkupMonth === 2 || checkupMonth === "2") &&
        normalizedPhase === "intensive") ||
      // For intensive_extension, the end of extension (month 2 in phase) requires sputum
      (normalizedPhase === "intensive_extension" &&
        (phaseRelativeMonth === 2 || phaseRelativeMonth === "2")) ||
      checkupMonth === 5 ||
      checkupMonth === "5" ||
      checkupMonth === 6 ||
      checkupMonth === "6";

    console.log("SPUTUM REQUIREMENT CHECK:", {
      checkupMonth,
      normalizedPhase,
      phaseRelativeMonth,
      hasSputumRequiredSet,
      explicitRequirement:
        selectedMonthlyCheckupReminder.sputum_required ||
        selectedMonthlyCheckupReminder.metadata?.sputum_required ||
        selectedMonthlyCheckupReminder.linkedObject?.sputum_required,
      finalDecision: sputumTestRequired,
    });

    // Set reason based on month and phase
    let sputumTestReason = selectedMonthlyCheckupReminder.sputum_test_reason;
    if (!sputumTestReason) {
      if (checkupMonth === 2 && normalizedPhase === "intensive") {
        sputumTestReason = "End of intensive phase evaluation";
      } else if (
        normalizedPhase === "intensive_extension" &&
        phaseRelativeMonth === 2
      ) {
        sputumTestReason = "End of extended intensive phase evaluation";
      } else if (checkupMonth === 5) {
        sputumTestReason = "Continuation phase evaluation";
      } else if (checkupMonth === 6) {
        sputumTestReason = "Treatment completion evaluation";
      } else {
        sputumTestReason = "";
      }
    }

    // Critical checkpoints
    const isCriticalCheckpoint =
      selectedMonthlyCheckupReminder.is_critical_checkpoint ||
      selectedMonthlyCheckupReminder.metadata?.is_critical_checkpoint ||
      selectedMonthlyCheckupReminder.linkedObject?.is_critical_checkpoint ||
      (checkupMonth === 2 && normalizedPhase === "intensive") ||
      (normalizedPhase === "intensive_extension" && phaseRelativeMonth === 2) ||
      checkupMonth === 5 ||
      checkupMonth === 6;

    // Transition points
    const isTransitionPoint =
      // Check if it's explicitly set first
      selectedMonthlyCheckupReminder.transition_point ||
      selectedMonthlyCheckupReminder.metadata?.transition_point ||
      selectedMonthlyCheckupReminder.linkedObject?.transition_point ||
      // If not explicitly set, use logic
      (checkupMonth === 2 && normalizedPhase === "intensive") ||
      // For intensive_extension, check phase_relative_month
      (normalizedPhase === "intensive_extension" && phaseRelativeMonth === 2) ||
      (checkupMonth === 4 && normalizedPhase === "continuation");

    // Set phase based on month
    const requiredForPhase =
      selectedMonthlyCheckupReminder.required_for_phase ||
      (checkupMonth === 2
        ? "intensive"
        : checkupMonth === 5
        ? "continuation"
        : "");

    // Set transition type based on month
    const transitionType =
      selectedMonthlyCheckupReminder.transition_type ||
      (checkupMonth === 2
        ? "phase_evaluation"
        : checkupMonth === 5
        ? "treatment_evaluation"
        : checkupMonth === 6
        ? "treatment_completion"
        : "");

    return (
      <Dialog
        open={monthlyCheckupModalOpen}
        onOpenChange={setMonthlyCheckupModalOpen}
      >
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Monthly Checkup</DialogTitle>
            <DialogDescription>
              {patientName
                ? `Complete monthly checkup for ${patientName}`
                : "Complete monthly checkup form"}
              {checkupMonth > 0 && ` (Month ${checkupMonth})`}
              {normalizedPhase === "intensive_extension" &&
                phaseRelativeMonth === 2 && (
                  <Badge variant="warning" className="ml-2">
                    End of Intensive Extension - Sputum Required
                  </Badge>
                )}
              {normalizedPhase === "intensive" && checkupMonth === 2 && (
                <Badge variant="warning" className="ml-2">
                  End of Intensive Phase - Sputum Required
                </Badge>
              )}
              {checkupMonth === 5 && (
                <Badge variant="warning" className="ml-2">
                  Continuation Evaluation - Sputum Required
                </Badge>
              )}
              {checkupMonth === 6 && (
                <Badge variant="warning" className="ml-2">
                  Treatment Completion - Sputum Required
                </Badge>
              )}
              {sputumTestRequired &&
                !(
                  (normalizedPhase === "intensive_extension" &&
                    phaseRelativeMonth === 2) ||
                  (normalizedPhase === "intensive" && checkupMonth === 2) ||
                  checkupMonth === 5 ||
                  checkupMonth === 6
                ) && (
                  <Badge variant="warning" className="ml-2">
                    Sputum Test Required
                  </Badge>
                )}
              {isCompleted && (
                <Badge variant="success" className="ml-2">
                  Completed
                </Badge>
              )}
            </DialogDescription>
          </DialogHeader>

          <MonthlyCheckupForm
            form={monthlyCheckupForm}
            onSubmit={handleMonthlyCheckupSubmit}
            patientName={patientName}
            tbCode={selectedMonthlyCheckupReminder.tb_code}
            isSubmitting={
              intensiveOperation.isActive ? false : isUpdatingStatus
            }
            // Pass adherence data
            adherenceRate={selectedMonthlyCheckupReminder.adherenceRate || 0}
            calculatedAdherence={
              selectedMonthlyCheckupReminder.calculatedAdherence ||
              "Not calculated"
            }
            // Pass previous weight information
            previousWeight={previousWeight}
            isLoadingPreviousWeight={isLoadingPreviousWeight}
            // Pass required lab tests and sputum information
            requiredLabTests={sputumTestRequired ? ["Sputum"] : []}
            sputumTestRequired={sputumTestRequired}
            sputumTestReason={sputumTestReason}
            // Pass phase transition props
            isCriticalCheckpoint={isCriticalCheckpoint}
            isTransitionPoint={isTransitionPoint}
            requiredForPhase={requiredForPhase}
            transitionType={transitionType}
            treatmentMonth={checkupMonth}
            treatmentPlanId={selectedMonthlyCheckupReminder.treatmentPlanId}
            currentPhase={normalizedPhase}
            readOnly={isCompleted}
            showButtons={!isCompleted}
          />
        </DialogContent>
      </Dialog>
    );
  };

  // Simplify handleCreateReminder to use flattened fields
  const handleCreateReminder = async (reminderData: any): Promise<boolean> => {
    try {
      setIsSaving(true);

      // Add sputum test requirement and other critical fields directly
      if (reminderData.reminder_type === "Monthly Checkup") {
        // Get checkup month from either direct property or metadata
        const checkupMonth =
          reminderData.checkupMonth ||
          reminderData.month_number ||
          (reminderData.metadata?.checkup_month as number) ||
          0;

        // Always set the month number in both places for consistency
        reminderData.month_number = checkupMonth;

        // For month 2, 5, and 6 checkups, set required fields
        if (checkupMonth === 2 || checkupMonth === 5 || checkupMonth === 6) {
          // Ensure both metadata and direct property are set
          if (!reminderData.metadata) {
            reminderData.metadata = {};
          }
          reminderData.metadata.checkup_month = checkupMonth;

          // Add flattened fields
          reminderData.sputum_required = true;
          reminderData.metadata.sputum_required = true;

          const sputumReason =
            checkupMonth === 2
              ? "End of intensive phase evaluation"
              : checkupMonth === 5
              ? "Continuation phase evaluation"
              : "Treatment completion evaluation";

          reminderData.sputum_test_reason = sputumReason;
          reminderData.metadata.sputum_test_reason = sputumReason;

          reminderData.is_critical_checkpoint = true;
          reminderData.metadata.is_critical_checkpoint = true;

          // Only month 2 is a transition point
          const isTransitionPoint = checkupMonth === 2;
          reminderData.transition_point = isTransitionPoint;
          reminderData.metadata.transition_point = isTransitionPoint;

          const phaseRequired =
            checkupMonth === 2
              ? "intensive"
              : checkupMonth === 5
              ? "continuation"
              : "";

          reminderData.required_for_phase = phaseRequired;
          reminderData.metadata.required_for_phase = phaseRequired;

          const transitionType =
            checkupMonth === 2
              ? "phase_evaluation"
              : checkupMonth === 5
              ? "treatment_evaluation"
              : "treatment_completion";

          reminderData.transition_type = transitionType;
          reminderData.metadata.transition_type = transitionType;
        }
      }

      await onCreateReminder(reminderData);
      setIsSaving(false);
      return true;
    } catch (error) {
      console.error("Error creating reminder:", error);
      setIsSaving(false);
      toast({
        title: "Error",
        description: "Failed to create reminder.",
        variant: "destructive",
      });
      return false;
    }
  };

  // Get patient ID and TB code for the add reminder modal
  const patientInfo = useMemo(() => {
    // Try to get patient info from any existing reminder
    const firstReminder = reminders[0];
    if (firstReminder) {
      return {
        patientId: firstReminder.patient_ref?.id || "",
        tbCode: firstReminder.tb_code || "",
      };
    }
    return { patientId: "", tbCode: "" };
  }, [reminders]);

  // Bulk selection handlers
  const handleBulkSelectionToggle = () => {
    setBulkSelectionMode(!bulkSelectionMode);
    setSelectedReminderIds(new Set());
  };

  const handleReminderSelect = (reminderId: string, isSelected: boolean) => {
    const newSelectedIds = new Set(selectedReminderIds);
    if (isSelected) {
      newSelectedIds.add(reminderId);
    } else {
      newSelectedIds.delete(reminderId);
    }
    setSelectedReminderIds(newSelectedIds);
  };

  // OPTIMIZATION 10: Memoized medication reminder IDs for efficient select all
  const medicationReminderIds = useMemo(() => {
    return new Set(
      baseFilteredReminders
        .filter(
          (reminder) =>
            reminder.reminder_type === "Medication" ||
            reminder.reminder_type === "MedicationIntake"
        )
        .map((r) => r.id)
        .filter(Boolean)
    );
  }, [baseFilteredReminders]);

  const handleSelectAll = useCallback(() => {
    setSelectedReminderIds(new Set(medicationReminderIds));
  }, [medicationReminderIds]);

  const handleDeselectAll = () => {
    setSelectedReminderIds(new Set());
  };

  const handleBulkUpdateMedication = async () => {
    // Debug output to console
    console.log("Selected reminder IDs:", Array.from(selectedReminderIds));
    console.log("Total selected count:", selectedReminderIds.size);

    // Fix: Ensure we're properly handling string IDs and nullish values
    if (selectedReminderIds.size === 0) {
      toast({
        variant: "destructive",
        title: "No reminders selected",
        description:
          "Please select at least one medication reminder to update.",
      });
      return;
    }

    // Get the selected medication reminders with improved ID comparison
    const selectedMedicationReminders = baseFilteredReminders.filter(
      (reminder) => {
        // Ensure ID is always a string for comparison
        const reminderId = reminder.id?.toString() || "";
        const isSelected = selectedReminderIds.has(reminderId);
        const isMedication = reminder.reminder_type
          ?.toLowerCase()
          .includes("medication");

        // Debug info
        if (isSelected) {
          console.log(
            "Found selected reminder:",
            reminderId,
            "Is medication:",
            isMedication
          );
        }

        return isSelected && isMedication;
      }
    );

    console.log(
      "Selected medication reminders:",
      selectedMedicationReminders.length
    );

    if (selectedMedicationReminders.length === 0) {
      toast({
        variant: "destructive",
        title: "No medication reminders selected",
        description:
          "Please select at least one medication reminder to update.",
      });
      return;
    }

    // Show SweetAlert2 confirmation dialog
    const Swal = (await import("sweetalert2")).default;

    const result = await Swal.fire({
      title: "Bulk Update Medication Reminders",
      html: `
        <div class="space-y-4">
          <div class="text-center">
            <div class="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
              <svg class="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
              </svg>
            </div>
            <p class="text-lg font-semibold text-gray-900 mb-2">Update ${
              selectedMedicationReminders.length
            } medication reminder${
        selectedMedicationReminders.length !== 1 ? "s" : ""
      }</p>
            <p class="text-sm text-gray-600">
              You are about to update multiple medication reminders at once. 
              You'll be able to set the status, add video proof, and include notes.
            </p>
          </div>
          
          <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h4 class="font-medium text-blue-900 mb-2">Selected Reminders:</h4>
            <div class="space-y-1 max-h-32 overflow-y-auto">
              ${selectedMedicationReminders
                .map((reminder) => {
                  // Try to get patient name from multiple sources
                  const displayPatientName =
                    reminder.patient_name || patientName || "Unknown Patient";

                  return `
                <div class="text-sm text-blue-800">
                  • ${displayPatientName} - ${
                    reminder.medication_name || "Medication"
                  } 
                  ${reminder.dosage ? `(${reminder.dosage})` : ""}
                </div>
              `;
                })
                .join("")}
            </div>
          </div>
        </div>
      `,
      icon: undefined,
      showCancelButton: true,
      confirmButtonText: "Continue to Update",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#6b7280",
      reverseButtons: true,
      focusConfirm: false,
      width: "500px",
      customClass: {
        popup: "rounded-lg shadow-xl",
        confirmButton: "px-6 py-2 rounded-lg font-medium",
        cancelButton: "px-6 py-2 rounded-lg font-medium",
      },
      didOpen: () => {
        const swalContainer = document.querySelector(".swal2-container");
        if (swalContainer) {
          (swalContainer as HTMLElement).style.zIndex = "10000";
        }
      },
    });

    if (result.isConfirmed) {
      // Set the first reminder as the selected one (for UI display)
      setSelectedReminderForDetail(selectedMedicationReminders[0]);

      // Enable bulk update mode
      setIsBulkUpdate(true);

      // Open the medication intake modal
      setModalState(ModalType.MEDICATION_INTAKE);
    }
  };
  const handleBulkUpdateComplete = () => {
    console.log("Handling bulk update completion...");

    try {
      // First, make sure to stop any active intensive operations
      stopIntensiveOperation();

      // Also stop any regular loading states
      stopLoading("medication_update");

      // Close the modal
      setModalState(ModalType.NONE);

      // Reset bulk update flag
      setIsBulkUpdate(false);

      // Clear the selection
      setSelectedReminderIds(new Set());

      // Exit bulk selection mode
      setBulkSelectionMode(false);

      // Reset video states
      setUploadingVideo(false);
      setVideoFile(null);
      setVideoUploadProgress(0);

      // Show success toast
      toast({
        title: "Bulk update completed",
        description:
          "Selected medication reminders have been updated successfully.",
      });

      // Refresh the calendar data
      if (onRefresh) {
        onRefresh();
      }
    } catch (error) {
      console.error("Error during bulk update completion cleanup:", error);

      // Make sure we still reset all UI states even if there's an error
      stopIntensiveOperation();
      stopLoading("medication_update");
      setModalState(ModalType.NONE);
      setIsBulkUpdate(false);
      setSelectedReminderIds(new Set());
      setBulkSelectionMode(false);
      setUploadingVideo(false);
      setVideoFile(null);
      setVideoUploadProgress(0);

      // Show error toast
      toast({
        variant: "destructive",
        title: "Update cleanup issue",
        description: "There was a problem completing the update process.",
      });
    }
  };

  // Function to fetch previous weight

  // Main component render
  return (
    <div className="flex flex-col space-y-6">
      {/* Controls Section */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between">
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center flex-grow">
          <div className="w-full md:max-w-xs">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search reminders..."
                className="w-full pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-[180px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Status</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Completed">Completed</SelectItem>
              <SelectItem value="For Review">For Review</SelectItem>
              <SelectItem value="Missed">Missed</SelectItem>
            </SelectContent>
          </Select>
        </div>{" "}
        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            variant={bulkSelectionMode ? "default" : "outline"}
            size="sm"
            onClick={handleBulkSelectionToggle}
            className="w-full sm:w-auto"
          >
            <CheckCircle className="h-3.5 w-3.5 mr-1" />
            {bulkSelectionMode ? "Exit" : "Select"} Bulk
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading || intensiveOperation.isActive}
            className="w-full sm:w-auto"
          >
            {isLoading && !intensiveOperation.isActive ? (
              <Spinner size="sm" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 mr-1" />
            )}
            {isLoading && !intensiveOperation.isActive
              ? "Loading..."
              : "Refresh"}
          </Button>
        </div>
      </div>
      {/* Bulk Selection Toolbar */}
      {bulkSelectionMode && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-blue-800">
                Bulk Selection Mode Active
              </span>
              <span className="text-sm text-blue-600">
                {selectedReminderIds.size} medication reminder(s) selected
              </span>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAll}
                className="text-blue-700 border-blue-300 hover:bg-blue-100"
              >
                Select All Medications
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDeselectAll}
                className="text-blue-700 border-blue-300 hover:bg-blue-100"
              >
                Clear Selection
              </Button>
              <Button
                size="sm"
                onClick={handleBulkUpdateMedication}
                disabled={selectedReminderIds.size === 0}
                className="bg-blue-600 hover:bg-blue-700"
              >
                <Pill className="h-3.5 w-3.5 mr-1" />
                Bulk Update
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Calendar Section */}
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        {(isLoading || isLoadingHolidays) && !intensiveOperation.isActive ? (
          <div className="flex justify-center items-center py-16">
            <Spinner size="lg" />
            <span className="ml-2 text-sm text-muted-foreground">
              {isLoading && isLoadingHolidays
                ? "Loading reminders and holidays..."
                : isLoading
                ? "Loading reminders..."
                : "Loading holidays..."}
            </span>
          </div>
        ) : filteredRemindersByStatus.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <CalendarIcon className="h-12 w-12 text-gray-300 mb-3" />
            <h3 className="text-lg font-medium text-gray-700">
              No reminders found
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {searchQuery || filteredStatus
                ? "Try adjusting your filters"
                : "Get started by adding a reminder"}
            </p>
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
            eventContent={(eventInfo) => (
              <CalendarEventRenderer
                eventInfo={eventInfo}
                bulkSelectionMode={bulkSelectionMode}
                selectedReminderIds={selectedReminderIds}
                onReminderSelect={handleReminderSelect}
              />
            )}
            dayCellClassNames={(arg) => {
              const today = new Date();
              const cellDate = arg.date;

              if (
                cellDate.getDate() === today.getDate() &&
                cellDate.getMonth() === today.getMonth() &&
                cellDate.getFullYear() === today.getFullYear()
              ) {
                return "fc-day-today-custom";
              }
              return "";
            }}
            eventClassNames={(arg) => {
              const extendedProps = arg.event.extendedProps;
              if (extendedProps?.eventType === "holiday") {
                return "fc-event-holiday";
              }
              return "fc-event-reminder";
            }}
          />
        )}
      </div>
      <div>
        <ReminderLegend uniqueStatusTypes={uniqueStatusTypes} />
      </div>
      {/* Modals */}
      {modalState === ModalType.DETAIL &&
        !intensiveOperation.isActive && // Prevent rendering if overlay is active
        selectedReminderForDetail &&
        !(
          selectedReminderForDetail.reminder_type === "Medication" ||
          selectedReminderForDetail.reminder_type
            ?.toLowerCase()
            .includes("medication")
        ) && (
          <ReminderDetailModal
            reminder={selectedReminderForDetail}
            isOpen={true}
            onClose={() => setModalState(ModalType.NONE)}
            onStatusChange={handleStatusChange}
            onEditReminder={handleStatusChange}
            patientName={patientName}
          />
        )}
      {/* Date Modal for showing reminders on a specific date */}
      {dateModalOpen &&
        !intensiveOperation.isActive && ( // Prevent rendering if overlay is active
          <DateReminderModal
            isOpen={dateModalOpen}
            onClose={() => setDateModalOpen(false)}
            date={selectedDateForModal}
            reminders={baseFilteredReminders.filter((reminder) => {
              const reminderDate = toDate(reminder.due_date);
              return isSameDay(reminderDate, selectedDateForModal);
            })}
            patientName={patientName}
            onStatusChange={handleStatusChange}
          />
        )}{" "}
      {/* Monthly Checkup Modal */}
      {renderMonthlyCheckupModal()}
      {/* Medication Intake Modal */}
      {renderMedicationIntakeModal()}
      {/* Add Reminder Modal */}
      <ReminderAddModal
        isOpen={showAddReminderModal && !intensiveOperation.isActive} // Prevent opening if overlay is active
        onClose={() => setShowAddReminderModal(false)}
        onCreateReminder={handleCreateReminder}
        initialDate={selectedDateForModal}
        patientId={patientInfo.patientId}
        tbCode={patientInfo.tbCode}
        patientName={patientName}
      />
      {/* Bulk Medication Update Modal has been replaced by the Medication Intake Modal */}
      {/* Intensive operation overlay */}
      <IntensiveOperationOverlay
        isActive={intensiveOperation.isActive}
        operation={intensiveOperation.operation}
        step={intensiveOperation.step}
        totalSteps={intensiveOperation.totalSteps}
      />
    </div>
  );
}

export default ReminderScheduler;
