import { useState, useCallback, useMemo, useDeferredValue } from "react";
import { ExtendedReminder, ModalType } from "../types/reminder-types";

interface UseSchedulerCoreProps {
  reminders: ExtendedReminder[];
  patientName?: string;
}

export function useSchedulerCore({
  reminders,
  patientName,
}: UseSchedulerCoreProps) {
  // Core modal state
  const [modalState, setModalState] = useState<ModalType>(ModalType.NONE);
  const [selectedReminder, setSelectedReminder] =
    useState<ExtendedReminder | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());

  // Search and filtering
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Modal management
  const openModal = useCallback(
    (type: ModalType, reminder?: ExtendedReminder) => {
      setModalState(type);
      if (reminder) {
        setSelectedReminder(reminder);
      }
    },
    []
  );

  const closeModal = useCallback(() => {
    setModalState(ModalType.NONE);
    setSelectedReminder(null);
  }, []);

  // Selection management
  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Filtered reminders
  const filteredReminders = useMemo(() => {
    let filtered = reminders;

    if (statusFilter) {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }

    if (deferredSearchQuery) {
      const query = deferredSearchQuery.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.patient_name?.toLowerCase().includes(query) ||
          r.tb_code?.toLowerCase().includes(query) ||
          r.reminder_type?.toLowerCase().includes(query) ||
          r.notes?.toLowerCase().includes(query)
      );
    }

    return filtered;
  }, [reminders, statusFilter, deferredSearchQuery]);

  // Unique statuses for filter options
  const uniqueStatuses = useMemo(() => {
    const statuses = new Set<string>();
    reminders.forEach((r) => {
      if (r.status) statuses.add(r.status);
    });
    return Array.from(statuses);
  }, [reminders]);

  return {
    // State
    modalState,
    selectedReminder,
    selectedDate,
    searchQuery,
    statusFilter,
    selectedIds,

    // Computed
    filteredReminders,
    uniqueStatuses,
    hasSelection: selectedIds.size > 0,

    // Actions
    setSelectedDate,
    setSearchQuery,
    setStatusFilter,
    openModal,
    closeModal,
    toggleSelection,
    clearSelection,
  };
}
