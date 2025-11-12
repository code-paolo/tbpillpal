import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { reminderServiceRBAC } from "../services/reminder-service-rbac";
import { useState, useEffect } from "react";

/**
 * Hook for managing reminders with RBAC
 */
export const useRemindersRBAC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const getPendingRemindersByTbCode = (tbCode: string) => {
    return useQuery({
      queryKey: ["reminders", "pending", tbCode],
      queryFn: async () => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.getPendingRemindersByTbCode(
          user.uid,
          user.userType,
          tbCode
        );
      },
      enabled: !!user && !!tbCode,
    });
  };

  const getAllReminders = () => {
    return useQuery({
      queryKey: ["reminders", "all"],
      queryFn: async () => {
        if (!user) throw new Error("User not authenticated");
        try {
          return reminderServiceRBAC.getAllReminders(user.uid, user.userType);
        } catch (error) {
          // Handle "Not implemented" errors gracefully
          if (
            error instanceof Error &&
            error.message.includes("Not implemented")
          ) {
            toast({
              title: "Feature not available",
              description: "This feature is still being implemented.",
              variant: "default",
            });
            return [];
          }
          throw error;
        }
      },
      enabled: !!user,
    });
  };

  const scheduleMedicationReminders = () => {
    return useMutation({
      mutationFn: async ({
        patientId,
        tbCode,
        startDate,
        endDate,
        medicationNames,
      }: {
        patientId: string;
        tbCode: string;
        startDate: Date;
        endDate: Date;
        medicationNames: string[];
      }) => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.scheduleMedicationReminders(
          user.uid,
          user.userType,
          patientId,
          tbCode,
          startDate,
          endDate,
          medicationNames
        );
      },
      onSuccess: (_, variables) => {
        toast({
          title: "Success",
          description: "Medication reminders scheduled successfully",
        });
        queryClient.invalidateQueries({
          queryKey: ["reminders", "pending", variables.tbCode],
        });
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description:
            error.message || "Failed to schedule medication reminders",
          variant: "destructive",
        });
      },
    });
  };

  const scheduleMonthlyCheckups = () => {
    return useMutation({
      mutationFn: async ({
        patientId,
        tbCode,
        startDate,
        months,
      }: {
        patientId: string;
        tbCode: string;
        startDate: Date;
        months: number;
      }) => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.scheduleMonthlyCheckups(
          user.uid,
          user.userType,
          patientId,
          tbCode,
          startDate,
          months
        );
      },
      onSuccess: (_, variables) => {
        toast({
          title: "Success",
          description: "Monthly checkup reminders scheduled successfully",
        });
        queryClient.invalidateQueries({
          queryKey: ["reminders", "pending", variables.tbCode],
        });
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description: error.message || "Failed to schedule checkup reminders",
          variant: "destructive",
        });
      },
    });
  };

  const markReminderAsAcknowledged = () => {
    return useMutation({
      mutationFn: async ({
        reminderId,
        tbCode,
      }: {
        reminderId: string;
        tbCode: string;
      }) => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.markReminderAsAcknowledged(
          user.uid,
          user.userType,
          reminderId,
          tbCode
        );
      },
      onSuccess: (_, variables) => {
        toast({
          title: "Success",
          description: "Reminder acknowledged",
        });
        queryClient.invalidateQueries({
          queryKey: ["reminders", "pending", variables.tbCode],
        });
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description: error.message || "Failed to acknowledge reminder",
          variant: "destructive",
        });
      },
    });
  };

  const markReminderAsCompleted = () => {
    return useMutation({
      mutationFn: async ({
        reminderId,
        tbCode,
      }: {
        reminderId: string;
        tbCode: string;
      }) => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.markReminderAsCompleted(
          user.uid,
          user.userType,
          reminderId,
          tbCode
        );
      },
      onSuccess: (_, variables) => {
        toast({
          title: "Success",
          description: "Reminder marked as completed",
        });
        queryClient.invalidateQueries({
          queryKey: ["reminders", "pending", variables.tbCode],
        });
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description: error.message || "Failed to complete reminder",
          variant: "destructive",
        });
      },
    });
  };

  const cancelAllPendingReminders = () => {
    return useMutation({
      mutationFn: async ({
        patientId,
        tbCode,
      }: {
        patientId: string;
        tbCode: string;
      }) => {
        if (!user) throw new Error("User not authenticated");
        return reminderServiceRBAC.cancelAllPendingReminders(
          user.uid,
          user.userType,
          patientId,
          tbCode
        );
      },
      onSuccess: (_, variables) => {
        toast({
          title: "Success",
          description: "All pending reminders cancelled",
        });
        queryClient.invalidateQueries({
          queryKey: ["reminders", "pending", variables.tbCode],
        });
      },
      onError: (error: Error) => {
        toast({
          title: "Error",
          description: error.message || "Failed to cancel reminders",
          variant: "destructive",
        });
      },
    });
  };

  return {
    getPendingRemindersByTbCode,
    getAllReminders,
    scheduleMedicationReminders,
    scheduleMonthlyCheckups,
    markReminderAsAcknowledged,
    markReminderAsCompleted,
    cancelAllPendingReminders,
  };
};

export function useRemindersList() {
  const { user } = useAuth();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setReminders([]);
      setLoading(false);
      return;
    }

    const loadReminders = async () => {
      try {
        setLoading(true);
        const reminderList = await reminderServiceRBAC.getReminders(
          user.uid,
          user.userType,
          undefined
        );
        setReminders(reminderList);
        setError(null);
      } catch (err) {
        console.error("Error loading reminders:", err);
        setError("Failed to load reminders");
      } finally {
        setLoading(false);
      }
    };

    loadReminders();
  }, [user]);

  const createReminder = async (
    reminderData: Omit<Reminder, "id" | "created_at" | "updated_at">
  ) => {
    try {
      if (!user) throw new Error("User not authenticated");
      return await reminderServiceRBAC.createReminder(
        user.uid,
        user.userType,
        reminderData
      );
    } catch (err) {
      console.error("Error creating reminder:", err);
      throw err;
    }
  };

  // ... rest of the file with similar changes ...
}
