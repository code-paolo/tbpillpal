import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ReminderService } from "../services/reminder-service";
import {
  Reminder,
  ReminderStatus,
  ReminderType,
} from "../../common/types/models";

// Aggressive caching with WeakMap for memory efficiency
const reminderCache = new Map<string, Reminder>();
const patientReminderCache = new Map<string, Reminder[]>();
const queryCache = new Map<string, { data: any; timestamp: number }>();

// Cache TTL in milliseconds (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

// Optimized cache key generator
const generateCacheKey = (...parts: (string | number)[]): string =>
  parts.filter(Boolean).join(":");

// Cache utilities
const getCachedData = <T>(key: string): T | null => {
  const cached = queryCache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  queryCache.delete(key);
  return null;
};

const setCachedData = <T>(key: string, data: T): void => {
  queryCache.set(key, { data, timestamp: Date.now() });
};

// Batch operation queue
interface BatchOperation {
  type: "update" | "create" | "delete";
  id?: string;
  data: any;
  resolve: (value: any) => void;
  reject: (error: any) => void;
}

class BatchProcessor {
  private queue: BatchOperation[] = [];
  private processing = false;
  private timeout: NodeJS.Timeout | null = null;

  add(operation: BatchOperation): void {
    this.queue.push(operation);
    this.scheduleProcess();
  }

  private scheduleProcess(): void {
    if (this.timeout) clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.process(), 100); // 100ms debounce
  }

  private async process(): Promise<void> {
    if (this.processing || this.queue.length === 0) return;

    this.processing = true;
    const operations = [...this.queue];
    this.queue.length = 0;

    try {
      // Group operations by type for batch processing
      const updates = operations.filter((op) => op.type === "update");
      const creates = operations.filter((op) => op.type === "create");
      const deletes = operations.filter((op) => op.type === "delete");

      // Process in parallel where possible
      await Promise.all([
        this.processBatchUpdates(updates),
        this.processBatchCreates(creates),
        this.processBatchDeletes(deletes),
      ]);
    } catch (error) {
      console.error("Batch processing error:", error);
      operations.forEach((op) => op.reject(error));
    } finally {
      this.processing = false;
    }
  }

  private async processBatchUpdates(
    operations: BatchOperation[]
  ): Promise<void> {
    if (operations.length === 0) return;

    const reminderService = new ReminderService();

    // Process updates in parallel with limited concurrency
    const concurrency = 5;
    for (let i = 0; i < operations.length; i += concurrency) {
      const batch = operations.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (op) => {
          try {
            const result = await reminderService.updateReminder(
              op.id!,
              op.data
            );
            op.resolve(result);
          } catch (error) {
            op.reject(error);
          }
        })
      );
    }
  }

  private async processBatchCreates(
    operations: BatchOperation[]
  ): Promise<void> {
    if (operations.length === 0) return;

    const reminderService = new ReminderService();

    // Use Firebase batch for creates
    const { writeBatch, db } = await import("firebase/firestore");
    const batch = writeBatch(db);

    try {
      const promises = operations.map(async (op) => {
        try {
          const id = await reminderService.createReminder(op.data, batch);
          op.resolve(id);
        } catch (error) {
          op.reject(error);
        }
      });

      await batch.commit();
      await Promise.all(promises);
    } catch (error) {
      operations.forEach((op) => op.reject(error));
    }
  }

  private async processBatchDeletes(
    operations: BatchOperation[]
  ): Promise<void> {
    if (operations.length === 0) return;

    const reminderService = new ReminderService();

    // Process deletes in parallel
    await Promise.all(
      operations.map(async (op) => {
        try {
          await reminderService.deleteReminder(op.id!);
          op.resolve(true);
        } catch (error) {
          op.reject(error);
        }
      })
    );
  }
}

const batchProcessor = new BatchProcessor();

export function useRemindersOptimized() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const abortControllerRef = useRef<AbortController | null>(null);

  // Memoized service instance
  const reminderService = useMemo(() => new ReminderService(), []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Optimized query with aggressive caching
  const getAllReminders = useQuery({
    queryKey: ["reminders", "all"],
    queryFn: async () => {
      const cacheKey = "reminders:all";
      const cached = getCachedData<Reminder[]>(cacheKey);
      if (cached) return cached;

      abortControllerRef.current = new AbortController();
      const data = await reminderService.getAllReminders();
      setCachedData(cacheKey, data);
      return data;
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  // Optimized patient reminders with local caching
  const getRemindersByPatientId = useCallback(
    (patientId: string) => {
      return useQuery({
        queryKey: ["reminders", "patient", patientId],
        queryFn: async () => {
          const cacheKey = generateCacheKey("patient", patientId);
          const cached = getCachedData<Reminder[]>(cacheKey);
          if (cached) return cached;

          const data = await reminderService.getRemindersByPatientId(patientId);
          setCachedData(cacheKey, data);
          patientReminderCache.set(patientId, data);
          return data;
        },
        enabled: !!patientId,
        staleTime: 1 * 60 * 1000, // 1 minute for patient-specific data
        gcTime: 5 * 60 * 1000,
      });
    },
    [reminderService]
  );

  // Optimized patient + TB code reminders
  const getRemindersByPatient = useCallback(
    (patientId: string, tbCode: string) => {
      return useQuery({
        queryKey: ["reminders", "patient", patientId, tbCode],
        queryFn: async () => {
          const cacheKey = generateCacheKey("patient", patientId, tbCode);
          const cached = getCachedData<Reminder[]>(cacheKey);
          if (cached) return cached;

          const data = await reminderService.getRemindersByPatient(
            patientId,
            tbCode
          );
          setCachedData(cacheKey, data);
          return data;
        },
        enabled: !!patientId && !!tbCode,
        staleTime: 1 * 60 * 1000,
        gcTime: 5 * 60 * 1000,
      });
    },
    [reminderService]
  );

  // Optimized single reminder query
  const getReminderById = useCallback(
    (id: string) => {
      return useQuery({
        queryKey: ["reminders", id],
        queryFn: async () => {
          const cached = reminderCache.get(id);
          if (cached) return cached;

          const data = await reminderService.getReminderById(id);
          reminderCache.set(id, data);
          return data;
        },
        enabled: !!id,
        staleTime: 5 * 60 * 1000, // Individual reminders change less frequently
        gcTime: 10 * 60 * 1000,
      });
    },
    [reminderService]
  );

  // Optimized type-based query
  const getRemindersByType = useCallback(
    (type: ReminderType) => {
      return useQuery({
        queryKey: ["reminders", "type", type],
        queryFn: async () => {
          const cacheKey = generateCacheKey("type", type);
          const cached = getCachedData<Reminder[]>(cacheKey);
          if (cached) return cached;

          const data = await reminderService.getRemindersByType(type);
          setCachedData(cacheKey, data);
          return data;
        },
        enabled: !!type,
        staleTime: 3 * 60 * 1000,
        gcTime: 8 * 60 * 1000,
      });
    },
    [reminderService]
  );

  // Optimized status-based query
  const getRemindersByStatus = useCallback(
    (status: ReminderStatus) => {
      return useQuery({
        queryKey: ["reminders", "status", status],
        queryFn: async () => {
          const cacheKey = generateCacheKey("status", status);
          const cached = getCachedData<Reminder[]>(cacheKey);
          if (cached) return cached;

          const data = await reminderService.getRemindersByStatus(status);
          setCachedData(cacheKey, data);
          return data;
        },
        enabled: !!status,
        staleTime: 2 * 60 * 1000,
        gcTime: 6 * 60 * 1000,
      });
    },
    [reminderService]
  );

  // Optimized create with batching
  const createReminder = useMutation({
    mutationFn: (reminderData: Omit<Reminder, "id">) => {
      return new Promise((resolve, reject) => {
        batchProcessor.add({
          type: "create",
          data: reminderData,
          resolve,
          reject,
        });
      });
    },
    onSuccess: (data, variables) => {
      // Optimistic updates
      queryClient.setQueryData(
        ["reminders", "all"],
        (old: Reminder[] | undefined) => {
          if (!old) return [{ id: data, ...variables } as Reminder];
          return [...old, { id: data, ...variables } as Reminder];
        }
      );

      // Clear relevant caches
      const patientId = variables.patient_ref?.id;
      if (patientId) {
        patientReminderCache.delete(patientId);
        queryClient.invalidateQueries({
          queryKey: ["reminders", "patient", patientId],
          exact: false,
        });
      }

      toast({
        title: "Reminder created",
        description: "New reminder has been created successfully",
        variant: "default",
      });
    },
    onError: (error) => {
      console.error("Error creating reminder:", error);
      toast({
        title: "Error",
        description: "Failed to create reminder",
        variant: "destructive",
      });
    },
  });

  // Optimized update with batching
  const updateReminder = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Reminder> }) => {
      return new Promise((resolve, reject) => {
        batchProcessor.add({
          type: "update",
          id,
          data,
          resolve,
          reject,
        });
      });
    },
    onSuccess: (data, variables) => {
      // Update caches
      reminderCache.set(variables.id, data);

      // Optimistic updates
      queryClient.setQueryData(["reminders", variables.id], data);
      queryClient.setQueryData(
        ["reminders", "all"],
        (old: Reminder[] | undefined) => {
          if (!old) return [data];
          return old.map((reminder) =>
            reminder.id === variables.id ? data : reminder
          );
        }
      );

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

  // Optimized status update with local state management
  const updateReminderStatus = useCallback(
    async (reminderId: string, status: ReminderStatus): Promise<boolean> => {
      try {
        // Optimistic update
        const currentReminder = reminderCache.get(reminderId);
        if (currentReminder) {
          const updatedReminder = { ...currentReminder, status };
          reminderCache.set(reminderId, updatedReminder);

          // Update query cache optimistically
          queryClient.setQueryData(["reminders", reminderId], updatedReminder);
          queryClient.setQueryData(
            ["reminders", "all"],
            (old: Reminder[] | undefined) => {
              if (!old) return [updatedReminder];
              return old.map((reminder) =>
                reminder.id === reminderId ? updatedReminder : reminder
              );
            }
          );
        }

        await reminderService.updateReminderStatus(reminderId, status);

        // Clear relevant caches
        queryCache.forEach((_, key) => {
          if (key.includes(reminderId) || key.includes("status")) {
            queryCache.delete(key);
          }
        });

        return true;
      } catch (error) {
        console.error("Error updating reminder status:", error);

        // Revert optimistic update on error
        if (currentReminder) {
          reminderCache.set(reminderId, currentReminder);
          queryClient.setQueryData(["reminders", reminderId], currentReminder);
        }

        return false;
      }
    },
    [reminderService, queryClient]
  );

  // Optimized delete with batching
  const deleteReminder = useCallback(
    async (reminderId: string): Promise<boolean> => {
      try {
        // Optimistic update
        reminderCache.delete(reminderId);
        queryClient.setQueryData(
          ["reminders", "all"],
          (old: Reminder[] | undefined) => {
            if (!old) return [];
            return old.filter((reminder) => reminder.id !== reminderId);
          }
        );

        await new Promise<void>((resolve, reject) => {
          batchProcessor.add({
            type: "delete",
            id: reminderId,
            data: null,
            resolve,
            reject,
          });
        });

        // Clear related caches
        queryCache.forEach((_, key) => {
          if (key.includes(reminderId)) {
            queryCache.delete(key);
          }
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

  // Cache management utilities
  const clearCache = useCallback(() => {
    reminderCache.clear();
    patientReminderCache.clear();
    queryCache.clear();
    queryClient.clear();
  }, [queryClient]);

  const getCacheStats = useCallback(() => {
    return {
      reminderCacheSize: reminderCache.size,
      patientCacheSize: patientReminderCache.size,
      queryCacheSize: queryCache.size,
    };
  }, []);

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

    // Cache management
    clearCache,
    getCacheStats,

    // Legacy compatibility
    reminders: getAllReminders.data || [],
    loading: getAllReminders.isLoading,
    error: getAllReminders.error?.message || null,
  };
}
