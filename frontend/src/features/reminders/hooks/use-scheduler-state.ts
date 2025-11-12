import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  startTransition,
  useDeferredValue,
  useRef,
} from "react";
import { format, isSameDay, addMonths } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useToast } from "@/components/ui/use-toast";
import {
  ExtendedReminder,
  ModalType,
  BulkSelectionState,
  FilterState,
  VideoUploadState,
  MedicationIntakeFormState,
  ReminderEditFormState,
  MonthlyCheckupState,
  PatientInfo,
  WeightValidationResult,
} from "../types/scheduler";
import {
  MonthlyCheckupFormData,
  monthlyCheckupSchema,
} from "../../monthly-checkups/monthly-checkups-schema";
import {
  generateSearchableText,
  validateWeightChange,
  debounce,
  toDate,
  getSearchableText,
} from "../lib/scheduler-utils";
import { TIMING, PERFORMANCE_THRESHOLDS } from "../constants/scheduler";
import { useLoadingStore } from "../stores/loading-store";

interface UseSchedulerStateProps {
  reminders: ExtendedReminder[];
  selectedDate?: Date;
  patientName?: string;
  patientInfo: PatientInfo;
}

export function useSchedulerState({
  reminders,
  selectedDate,
  patientName,
  patientInfo,
}: UseSchedulerStateProps) {
  const { toast } = useToast();
  const {
    startLoading,
    stopLoading,
    startIntensiveOperation,
    updateIntensiveOperation,
    stopIntensiveOperation,
    intensiveOperation,
  } = useLoadingStore();

  // ============================================================================
  // CORE STATE
  // ============================================================================

  const [currentViewDate, setCurrentViewDate] = useState<Date>(
    selectedDate || new Date()
  );

  const [modalState, setModalState] = useState<ModalType>(ModalType.NONE);
  const [selectedReminderForDetail, setSelectedReminderForDetail] =
    useState<ExtendedReminder | null>(null);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [selectedDateForModal, setSelectedDateForModal] = useState<Date>(
    new Date()
  );
  const [showAddReminderModal, setShowAddReminderModal] = useState(false);

  // ============================================================================
  // FORM STATES
  // ============================================================================

  const [medicationIntakeForm, setMedicationIntakeForm] =
    useState<MedicationIntakeFormState>({
      medicationName: "",
      dosage: "",
      status: "",
      notes: "",
      videoUpload: {
        isUploading: false,
        progress: 0,
        file: null,
        url: null,
      },
    });

  const [reminderEditForm, setReminderEditForm] =
    useState<ReminderEditFormState>({
      type: "Medication",
      date: format(new Date(), "yyyy-MM-dd"),
      time: format(new Date(), "HH:mm"),
      notes: "",
    });

  const [monthlyCheckupState, setMonthlyCheckupState] =
    useState<MonthlyCheckupState>({
      isModalOpen: false,
      selectedReminder: null,
      isLoadingData: false,
      previousWeight: undefined,
      isLoadingPreviousWeight: false,
    });

  // ============================================================================
  // BULK OPERATIONS STATE
  // ============================================================================

  const [bulkSelection, setBulkSelection] = useState<BulkSelectionState>({
    isActive: false,
    selectedIds: new Set(),
    mode: "medication",
  });

  // ============================================================================
  // SEARCH AND FILTERING STATE
  // ============================================================================

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");

  // ============================================================================
  // VIDEO UPLOAD STATE
  // ============================================================================

  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [isVideoUploading, setIsVideoUploading] = useState(false);

  // ============================================================================
  // LOADING STATE INTEGRATION
  // ============================================================================

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // ============================================================================
  // PERFORMANCE OPTIMIZATIONS
  // ============================================================================

  // Memoized searchable text generation
  const searchableReminders = useMemo(() => {
    return reminders.map((reminder) => ({
      ...reminder,
      _searchableText: generateSearchableText(reminder),
    }));
  }, [reminders]);

  // Optimized filtering with startTransition for non-urgent updates
  const filteredReminders = useMemo(() => {
    let filtered = searchableReminders;

    // Status filtering
    if (statusFilter !== "All") {
      filtered = filtered.filter(
        (reminder) =>
          reminder.status?.toLowerCase() === statusFilter.toLowerCase()
      );
    }

    // Search filtering with deferred query
    if (deferredSearchQuery.trim()) {
      const query = deferredSearchQuery.toLowerCase().trim();
      filtered = filtered.filter((reminder) =>
        reminder._searchableText.includes(query)
      );
    }

    return filtered;
  }, [searchableReminders, statusFilter, deferredSearchQuery]);

  // Virtual scrolling optimization for large datasets
  const shouldUseVirtualScrolling = useMemo(() => {
    return (
      filteredReminders.length > PERFORMANCE_THRESHOLDS.VIRTUAL_SCROLL_THRESHOLD
    );
  }, [filteredReminders.length]);

  // Memoized unique status types for legend
  const uniqueStatusTypes = useMemo(() => {
    const statuses = new Set<string>();
    for (const reminder of filteredReminders) {
      if (reminder.status) {
        statuses.add(reminder.status);
      }
    }
    return Array.from(statuses);
  }, [filteredReminders]);

  // ============================================================================
  // DEBOUNCED SEARCH HANDLER
  // ============================================================================

  const debouncedSetSearchQuery = useMemo(
    () =>
      debounce((query: string) => {
        startTransition(() => {
          setSearchQuery(query);
        });
      }, PERFORMANCE_THRESHOLDS.DEBOUNCE_DELAY),
    []
  );

  // ============================================================================
  // MODAL MANAGEMENT CALLBACKS
  // ============================================================================

  const openMedicationIntakeModal = useCallback(
    (reminder: ExtendedReminder) => {
      setMedicationIntakeForm((prev) => ({
        ...prev,
        isOpen: true,
        selectedReminder: reminder,
        formData: {
          taken: false,
          dose_amount: reminder.dosage || "",
          time_taken: "",
          notes: "",
          side_effects: "",
          video_proof_url: null,
        },
      }));
      setModalState(ModalType.MEDICATION_INTAKE);
    },
    []
  );

  const closeMedicationIntakeModal = useCallback(() => {
    setMedicationIntakeForm((prev) => ({
      ...prev,
      isOpen: false,
      selectedReminder: null,
      isSubmitting: false,
    }));
    setModalState(ModalType.NONE);
  }, []);

  const openMonthlyCheckupModal = useCallback((reminder: ExtendedReminder) => {
    setMonthlyCheckupState((prev) => ({
      ...prev,
      isModalOpen: true,
      selectedReminder: reminder,
    }));
    setModalState(ModalType.MONTHLY_CHECKUP);
  }, []);

  const closeMonthlyCheckupModal = useCallback(() => {
    setMonthlyCheckupState((prev) => ({
      ...prev,
      isModalOpen: false,
      selectedReminder: null,
    }));
    setModalState(ModalType.NONE);
  }, []);

  const openReminderDetailModal = useCallback((reminder: ExtendedReminder) => {
    setSelectedReminderForDetail(reminder);
    setModalState(ModalType.DETAIL);
  }, []);

  const closeReminderDetailModal = useCallback(() => {
    setSelectedReminderForDetail(null);
    setModalState(ModalType.NONE);
  }, []);

  const openDateModal = useCallback((date: Date) => {
    setSelectedDateForModal(date);
    setDateModalOpen(true);
  }, []);

  const closeDateModal = useCallback(() => {
    setDateModalOpen(false);
  }, []);

  const openAddReminderModal = useCallback((date?: Date) => {
    if (date) {
      setSelectedDateForModal(date);
    }
    setShowAddReminderModal(true);
  }, []);

  const closeAddReminderModal = useCallback(() => {
    setShowAddReminderModal(false);
  }, []);

  // ============================================================================
  // BULK OPERATIONS CALLBACKS
  // ============================================================================

  const toggleReminderSelection = useCallback((reminderId: string) => {
    setBulkSelection((prev) => {
      const newSet = new Set(prev.selectedIds);
      if (newSet.has(reminderId)) {
        newSet.delete(reminderId);
      } else {
        newSet.add(reminderId);
      }
      return { ...prev, selectedIds: newSet };
    });
  }, []);

  const selectAllReminders = useCallback(() => {
    const allIds = filteredReminders.map((r) => r.id);
    setBulkSelection((prev) => ({ ...prev, selectedIds: new Set(allIds) }));
  }, [filteredReminders]);

  const clearReminderSelection = useCallback(() => {
    setBulkSelection((prev) => ({ ...prev, selectedIds: new Set() }));
  }, []);

  // ============================================================================
  // FORM DATA MANAGEMENT
  // ============================================================================

  const updateMedicationIntakeFormData = useCallback(
    (updates: Partial<typeof medicationIntakeForm.formData>) => {
      setMedicationIntakeForm((prev) => ({
        ...prev,
        formData: { ...prev.formData, ...updates },
      }));
    },
    []
  );

  const updateMonthlyCheckupFormData = useCallback((updates: any) => {
    setMonthlyCheckupState((prev) => ({
      ...prev,
      formData: { ...prev.formData, ...updates },
    }));
  }, []);

  const updateReminderEditFormData = useCallback(
    (updates: Partial<typeof reminderEditForm.formData>) => {
      setReminderEditForm((prev) => ({
        ...prev,
        formData: { ...prev.formData, ...updates },
      }));
    },
    []
  );

  // ============================================================================
  // WEIGHT VALIDATION
  // ============================================================================

  const validateWeight = useCallback(
    (currentWeight: number, previousWeight: number, checkupDate: Date) => {
      const validation = validateWeightChange(
        currentWeight,
        previousWeight,
        checkupDate,
        patientInfo.patientId
      );

      setMonthlyCheckupState((prev) => ({
        ...prev,
        weightValidation: validation,
      }));

      return validation;
    },
    [patientInfo.patientId]
  );

  // ============================================================================
  // VIDEO UPLOAD MANAGEMENT
  // ============================================================================

  const updateVideoUploadProgress = useCallback((progress: number) => {
    setVideoUploadProgress(progress);
  }, []);

  const setVideoUploading = useCallback((uploading: boolean) => {
    setIsVideoUploading(uploading);
    if (!uploading) {
      setVideoUploadProgress(0);
    }
  }, []);

  // ============================================================================
  // COMPUTED VALUES
  // ============================================================================

  const computedValues = useMemo(
    () => ({
      // Filter statistics
      totalReminders: reminders.length,
      filteredCount: filteredReminders.length,
      selectedCount: bulkSelection.selectedIds.size,

      // Status breakdown
      statusBreakdown: reminders.reduce((acc, reminder) => {
        const status = reminder.status || "unknown";
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),

      // Type breakdown
      typeBreakdown: reminders.reduce((acc, reminder) => {
        const type = reminder.reminder_type || "unknown";
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),

      // Performance metrics
      shouldUseVirtualScrolling,
      hasActiveFilters: !!searchQuery || !!statusFilter,

      // Modal states
      hasOpenModal: modalState !== ModalType.NONE,
      canShowModals: !intensiveOperation.isActive,
    }),
    [
      reminders,
      filteredReminders,
      bulkSelection.selectedIds.size,
      shouldUseVirtualScrolling,
      searchQuery,
      statusFilter,
      modalState,
      intensiveOperation.isActive,
    ]
  );

  // ============================================================================
  // RETURN INTERFACE
  // ============================================================================

  return {
    // Core state
    currentViewDate,
    setCurrentViewDate,
    modalState,
    setModalState,
    selectedReminderForDetail,
    setSelectedReminderForDetail,
    dateModalOpen,
    setDateModalOpen,
    selectedDateForModal,
    setSelectedDateForModal,
    showAddReminderModal,
    setShowAddReminderModal,

    // Form states
    medicationIntakeForm,
    setMedicationIntakeForm,
    reminderEditForm,
    setReminderEditForm,
    monthlyCheckupState,
    setMonthlyCheckupState,

    // Bulk operations
    bulkSelection,
    setBulkSelection,

    // Search and filtering
    searchQuery,
    setSearchQuery: debouncedSetSearchQuery,
    statusFilter,
    setStatusFilter,
    deferredSearchQuery,

    // Video upload
    videoUploadProgress,
    isVideoUploading,

    // Loading state
    intensiveOperation,

    // Computed data
    filteredReminders,
    uniqueStatusTypes,
    computedValues,

    // Modal management callbacks
    openMedicationIntakeModal,
    closeMedicationIntakeModal,
    openMonthlyCheckupModal,
    closeMonthlyCheckupModal,
    openReminderDetailModal,
    closeReminderDetailModal,
    openDateModal,
    closeDateModal,
    openAddReminderModal,
    closeAddReminderModal,

    // Bulk operations callbacks
    toggleReminderSelection,
    selectAllReminders,
    clearReminderSelection,

    // Form data management
    updateMedicationIntakeFormData,
    updateMonthlyCheckupFormData,
    updateReminderEditFormData,

    // Utilities
    validateWeight,
    updateVideoUploadProgress,
    setVideoUploading,

    // Loading store
    startLoading,
    stopLoading,
    startIntensiveOperation,
    updateIntensiveOperation,
    stopIntensiveOperation,

    // Toast
    toast,
  };
}
