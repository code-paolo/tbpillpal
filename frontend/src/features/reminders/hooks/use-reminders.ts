import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ReminderService } from "../services/reminder-service";
import { Timestamp } from "firebase/firestore";
import {
  Reminder,
  ReminderStatus,
  ReminderType,
} from "../../common/types/models";

// React Query handles all caching and stale data management
// No need for custom caching layer

export function useReminders() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Memoized service instance
  const reminderService = useMemo(() => new ReminderService(), []);

  // Ultra-fast background prefetching for commonly accessed data
  useEffect(() => {
    const prefetchCommonData = () => {
      // Prefetch reminder statistics for instant dashboard loading
      queryClient.prefetchQuery({
        queryKey: ["reminders", "stats"],
        queryFn: () => reminderService.getAllReminders(),
        staleTime: 5 * 60 * 1000,
      });
    };

    // Prefetch on idle to avoid blocking user interactions
    const timeoutId = setTimeout(prefetchCommonData, 100);
    return () => clearTimeout(timeoutId);
  }, [queryClient, reminderService]);

  const fetchReminders = useCallback(async () => {
    try {
      setLoading(true);
      abortControllerRef.current = new AbortController();
      const fetchedReminders = await reminderService.getAllReminders();
      setReminders(fetchedReminders);
      setError(null);
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        setError("Failed to fetch reminders");
        console.error(err);
      }
    } finally {
      setLoading(false);
    }
  }, [reminderService]);

  useEffect(() => {
    fetchReminders();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchReminders]);

  // Get all reminders - Ultra-fast loading with aggressive optimizations
  const getAllReminders = useQuery({
    queryKey: ["reminders"],
    queryFn: () => reminderService.getAllReminders(),
    staleTime: 10 * 60 * 1000, // Keep data fresh for 10 minutes (reduce refetches)
    gcTime: 30 * 60 * 1000, // Keep in cache for 30 minutes (aggressive caching)
    refetchOnWindowFocus: false, // Disable to prevent unnecessary refetches
    refetchOnMount: false, // Use cached data on mount for instant loading
    refetchInterval: false, // Disable background polling for performance
    refetchIntervalInBackground: false,
    retry: 1, // Reduce retries for faster failure handling
    retryDelay: 500, // Faster retry delay
    networkMode: "online", // Only fetch when online
    notifyOnChangeProps: ["data", "error"], // Only re-render on data/error changes
    structuralSharing: true, // Enable structural sharing for performance
    placeholderData: [], // Immediate placeholder to prevent loading states
  });

  // Get reminders for a specific patient by patient ID - Ultra-fast
  const getRemindersByPatientId = useCallback(
    (patientId: string) => {
      return useQuery({
        queryKey: ["reminders", "patient", patientId],
        queryFn: () => reminderService.getRemindersByPatientId(patientId),
        enabled: !!patientId,
        staleTime: 15 * 60 * 1000, // 15 minutes - patient data changes less frequently
        gcTime: 60 * 60 * 1000, // 1 hour cache
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        retry: 1,
        retryDelay: 300,
        notifyOnChangeProps: ["data", "error"],
        structuralSharing: true,
        placeholderData: [],
        select: useCallback((data: Reminder[]) => data, []), // Memoized selector
      });
    },
    [reminderService]
  );

  // Get reminders for a patient using both patient ID and TB code - Ultra-fast
  const getRemindersByPatient = useCallback(
    (patientId: string, tbCode: string) => {
      return useQuery({
        queryKey: ["reminders", "patient", patientId, tbCode],
        queryFn: () => reminderService.getRemindersByPatient(patientId, tbCode),
        enabled: !!patientId && !!tbCode,
        staleTime: 20 * 60 * 1000, // 20 minutes - specific patient+TB data is very stable
        gcTime: 2 * 60 * 60 * 1000, // 2 hours cache
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        retry: 1,
        retryDelay: 300,
        notifyOnChangeProps: ["data", "error"],
        structuralSharing: true,
        placeholderData: [],
        // keepPreviousData replaced with placeholderData for similar effect
      });
    },
    [reminderService]
  );

  // Get reminder by ID
  const getReminderById = useCallback(
    (id: string) => {
      return useQuery({
        queryKey: ["reminders", id],
        queryFn: () => reminderService.getReminderById(id),
        enabled: !!id,
        staleTime: 5 * 60 * 1000, // Individual reminders change less frequently
        gcTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false, // Individual reminders don't need frequent updates
        retry: 2,
      });
    },
    [reminderService]
  );

  // Get reminders by type
  const getRemindersByType = useCallback(
    (type: ReminderType) => {
      return useQuery({
        queryKey: ["reminders", "type", type],
        queryFn: () => reminderService.getRemindersByType(type),
        enabled: !!type,
        staleTime: 3 * 60 * 1000,
        gcTime: 8 * 60 * 1000,
        refetchOnWindowFocus: true,
        retry: 2,
      });
    },
    [reminderService]
  );

  // Get reminders by status
  const getRemindersByStatus = useCallback(
    (status: ReminderStatus) => {
      return useQuery({
        queryKey: ["reminders", "status", status],
        queryFn: () => reminderService.getRemindersByStatus(status),
        enabled: !!status,
        staleTime: 2 * 60 * 1000,
        gcTime: 6 * 60 * 1000,
        refetchOnWindowFocus: true,
        retry: 2,
      });
    },
    [reminderService]
  );

  // Ultra-fast create reminder with optimistic updates and prefetching
  const createReminder = useMutation({
    mutationFn: (reminderData: Omit<Reminder, "id">) =>
      reminderService.createReminder(reminderData),
    onMutate: async (newReminder) => {
      // Cancel outgoing refetches for instant response
      await queryClient.cancelQueries({ queryKey: ["reminders"] });

      // Snapshot previous value for rollback
      const previousReminders = queryClient.getQueryData(["reminders"]);

      // Ultra-fast optimistic update
      const optimisticReminder = {
        id: `temp-${Date.now()}`,
        ...newReminder,
        created_at: Timestamp.now(),
        updated_at: Timestamp.now(),
      } as Reminder;

      queryClient.setQueryData(["reminders"], (old: Reminder[] = []) => [
        optimisticReminder,
        ...old, // Add to beginning for immediate visibility
      ]);

      // Prefetch related data for instant access
      const patientId = (newReminder as any).patient_id;
      if (patientId) {
        queryClient.prefetchQuery({
          queryKey: ["reminders", "patient", patientId],
          queryFn: () => reminderService.getRemindersByPatientId(patientId),
          staleTime: 10 * 60 * 1000,
        });
      }

      return { previousReminders };
    },
    onSuccess: () => {
      toast({
        title: "Reminder created",
        description: "New reminder has been created successfully",
        variant: "default",
      });
    },
    onError: (error, newReminder, context) => {
      // Instant rollback on error
      if (context?.previousReminders) {
        queryClient.setQueryData(["reminders"], context.previousReminders);
      }
      console.error("Error creating reminder:", error);
      toast({
        title: "Error",
        description: "Failed to create reminder",
        variant: "destructive",
      });
    },
    onSettled: () => {
      // Surgical invalidation for active queries only
      queryClient.invalidateQueries({
        queryKey: ["reminders"],
        refetchType: "active",
      });
    },
  });

  // Update reminder
  const updateReminder = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Reminder> }) =>
      reminderService.updateReminder(id, data),
    onSuccess: (updatedReminder, variables) => {
      // Update specific reminder in cache
      queryClient.setQueryData(["reminders", variables.id], updatedReminder);

      // Update reminder in all reminders list
      queryClient.setQueryData(["reminders"], (old: Reminder[] | undefined) => {
        if (!old) return [updatedReminder];
        return old.map((reminder) =>
          reminder.id === variables.id ? updatedReminder : reminder
        );
      });

      // Invalidate related queries to ensure consistency
      queryClient.invalidateQueries({
        queryKey: ["reminders"],
        exact: false,
      });

      toast({
        title: "Reminder updated",
        description: "Reminder has been updated successfully",
        variant: "default",
      });
    },
    onError: (error) => {
      console.error("Error updating reminder:", error);
      toast({
        title: "Error",
        description: "Failed to update reminder",
        variant: "destructive",
      });
    },
  });

  // Optimized status update with React Query cache management
  const updateReminderStatus = useCallback(
    async (reminderId: string, status: ReminderStatus): Promise<boolean> => {
      try {
        // Optimistic update using React Query's setQueryData
        queryClient.setQueryData(
          ["reminders", reminderId],
          (old: Reminder | undefined) => {
            if (!old) return old;
            return { ...old, status };
          }
        );

        queryClient.setQueryData(
          ["reminders"],
          (old: Reminder[] | undefined) => {
            if (!old) return old;
            return old.map((reminder) =>
              reminder.id === reminderId ? { ...reminder, status } : reminder
            );
          }
        );

        await reminderService.updateReminderStatus(reminderId, status);

        // Update local state
        setReminders((prev) =>
          prev.map((reminder) =>
            reminder.id === reminderId ? { ...reminder, status } : reminder
          )
        );

        // Invalidate related queries to ensure fresh data
        queryClient.invalidateQueries({
          queryKey: ["reminders", "status"],
          exact: false,
        });

        return true;
      } catch (error) {
        console.error("Error updating reminder status:", error);

        // Revert optimistic update by invalidating queries
        queryClient.invalidateQueries({ queryKey: ["reminders", reminderId] });
        queryClient.invalidateQueries({ queryKey: ["reminders"] });

        return false;
      }
    },
    [reminderService, queryClient]
  );

  // Optimized delete with React Query cache management
  const deleteReminder = useCallback(
    async (reminderId: string): Promise<boolean> => {
      try {
        // Optimistic update
        queryClient.setQueryData(
          ["reminders"],
          (old: Reminder[] | undefined) => {
            if (!old) return [];
            return old.filter((reminder) => reminder.id !== reminderId);
          }
        );

        await reminderService.deleteReminder(reminderId);

        // Update local state
        setReminders((prev) =>
          prev.filter((reminder) => reminder.id !== reminderId)
        );

        // Remove from cache and invalidate related queries
        queryClient.removeQueries({ queryKey: ["reminders", reminderId] });
        queryClient.invalidateQueries({
          queryKey: ["reminders"],
          exact: false,
        });

        return true;
      } catch (error) {
        console.error("Error deleting reminder:", error);
        // Invalidate to refresh from server on error
        queryClient.invalidateQueries({ queryKey: ["reminders"] });
        return false;
      }
    },
    [reminderService, queryClient]
  );

  // Send notification for reminder
  const sendReminderNotification = useMutation({
    mutationFn: (reminderId: string) =>
      reminderService.sendReminderNotification(reminderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      toast({
        title: "Notification sent",
        description: "Reminder notification has been sent",
        variant: "default",
      });
    },
    onError: (error) => {
      console.error("Error sending reminder notification:", error);
      toast({
        title: "Error",
        description: "Failed to send reminder notification",
        variant: "destructive",
      });
    },
  });

  // Mark all reminders as sent for a patient
  const markAllRemindersAsSent = useMutation({
    mutationFn: ({
      patientId,
      tbCode,
    }: {
      patientId: string;
      tbCode: string;
    }) => reminderService.markAllRemindersAsSent(patientId, tbCode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      toast({
        title: "Reminders updated",
        description: "All reminders have been marked as sent",
        variant: "default",
      });
    },
    onError: (error) => {
      console.error("Error marking reminders as sent:", error);
      toast({
        title: "Error",
        description: "Failed to mark reminders as sent",
        variant: "destructive",
      });
    },
  });

  return {
    // Queries
    getAllReminders,
    getRemindersByPatientId,
    getRemindersByPatient,
    getReminderById,
    getRemindersByType,
    getRemindersByStatus,

    // Mutations
    createReminder,
    updateReminder,
    updateReminderStatus,
    deleteReminder,
    sendReminderNotification,
    markAllRemindersAsSent,

    // Legacy compatibility
    reminders: getAllReminders.data || reminders,
    loading: getAllReminders.isLoading || loading,
    error: getAllReminders.error?.message || error,
    refetch: getAllReminders.refetch,
  };
}
