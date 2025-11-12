import { useState, useCallback } from "react";
import {
  Reminder,
  ReminderService,
} from "@/features/reminders/services/reminder-service";
import { useToast } from "@/components/ui/use-toast";
import { useReminderNotifications } from "./use-reminder-notifications";
import { useAuth } from "./use-auth";
import { doc, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { format } from "date-fns";

export function useReminderService() {
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const reminderService = new ReminderService();
  const { user } = useAuth();
  const {
    notifyMissedDose,
    notifyUpcomingCheckup,
    notifyReminderStatusChange,
  } = useReminderNotifications();

  // Create a new reminder
  const createReminder = useCallback(
    async (data: Partial<Reminder>) => {
      if (!user?.uid) {
        toast({
          variant: "destructive",
          title: "Authentication required",
          description: "You must be logged in to create reminders",
        });
        return null;
      }

      setIsLoading(true);
      try {
        // Ensure required fields are present
        if (!data.patient_ref || !data.reminder_type || !data.due_date) {
          throw new Error("Missing required fields for reminder");
        }

        const newReminder = {
          ...data,
          status: data.status || "Pending",
          created_at: Timestamp.now(),
          updated_at: Timestamp.now(),
          created_by: doc(db, "users", user.uid),
        };

        const reminderId = await reminderService.createReminder(
          newReminder as Omit<Reminder, "id">
        );

        // If this is a monthly checkup reminder, notify about upcoming checkup
        if (
          data.reminder_type === "MonthlyCheckup" ||
          data.reminder_type === "monthly_checkup"
        ) {
          const dueDate =
            data.due_date instanceof Timestamp
              ? data.due_date.toDate()
              : new Date(data.due_date as any);

          const formattedDate = format(dueDate, "PPP");

          await notifyUpcomingCheckup({
            message: `Monthly checkup scheduled for ${formattedDate}`,
            patientId: (data.patient_ref as any).id,
            tbCode: data.tb_code,
            reminderId,
          });
        }

        toast({
          title: "Reminder created",
          description: "The reminder has been successfully created",
        });

        return reminderId;
      } catch (error) {
        console.error("Error creating reminder:", error);
        toast({
          variant: "destructive",
          title: "Failed to create reminder",
          description:
            error instanceof Error
              ? error.message
              : "An unknown error occurred",
        });
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [user?.uid, toast, reminderService, notifyUpcomingCheckup]
  );

  // Update a reminder's status
  const updateReminderStatus = useCallback(
    async (
      reminderId: string,
      status: string,
      reminderData?: Partial<Reminder>
    ) => {
      if (!reminderId) return false;

      setIsLoading(true);
      try {
        // First fetch the current reminder to get the old status
        const currentReminder = await reminderService.getReminderById(
          reminderId
        );
        if (!currentReminder) {
          throw new Error("Reminder not found");
        }

        const oldStatus = currentReminder.status;

        // Update the reminder status
        await reminderService.updateReminder(reminderId, {
          status,
          updated_at: Timestamp.now(),
        });

        // Create a notification about the status change
        if (oldStatus !== status) {
          await notifyReminderStatusChange({
            message: `Reminder status changed from ${oldStatus} to ${status}`,
            patientId: (currentReminder.patient_ref as any).id,
            tbCode: currentReminder.tb_code,
            reminderId,
            oldStatus,
            newStatus: status,
            reminderType: currentReminder.reminder_type || "Unknown",
          });

          // Special handling for "Missed" status
          if (status === "Missed") {
            await notifyMissedDose({
              message: `${
                currentReminder.reminder_type || "Reminder"
              } was missed`,
              patientId: (currentReminder.patient_ref as any).id,
              tbCode: currentReminder.tb_code,
              reminderId,
            });
          }
        }

        return true;
      } catch (error) {
        console.error("Error updating reminder status:", error);
        toast({
          variant: "destructive",
          title: "Failed to update reminder",
          description:
            error instanceof Error
              ? error.message
              : "An unknown error occurred",
        });
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [reminderService, toast, notifyReminderStatusChange, notifyMissedDose]
  );

  // Update any reminder fields
  const updateReminder = useCallback(
    async (reminderId: string, data: Partial<Reminder>) => {
      if (!reminderId) return false;

      setIsLoading(true);
      try {
        // Update with timestamp
        await reminderService.updateReminder(reminderId, {
          ...data,
          updated_at: Timestamp.now(),
        });

        // If status was changed, handle notifications
        if (data.status) {
          const currentReminder = await reminderService.getReminderById(
            reminderId
          );
          if (currentReminder && currentReminder.status !== data.status) {
            // Status was changed, handle notifications through the status update function
            await updateReminderStatus(reminderId, data.status);
          }
        }

        return true;
      } catch (error) {
        console.error("Error updating reminder:", error);
        toast({
          variant: "destructive",
          title: "Failed to update reminder",
          description:
            error instanceof Error
              ? error.message
              : "An unknown error occurred",
        });
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [reminderService, toast, updateReminderStatus]
  );

  // Delete a reminder
  const deleteReminder = useCallback(
    async (reminderId: string) => {
      if (!reminderId) return false;

      setIsLoading(true);
      try {
        await reminderService.deleteReminder(reminderId);

        toast({
          title: "Reminder deleted",
          description: "The reminder has been successfully deleted",
        });

        return true;
      } catch (error) {
        console.error("Error deleting reminder:", error);
        toast({
          variant: "destructive",
          title: "Failed to delete reminder",
          description:
            error instanceof Error
              ? error.message
              : "An unknown error occurred",
        });
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [reminderService, toast]
  );

  // Get a reminder by ID
  const getReminderById = useCallback(
    async (reminderId: string) => {
      if (!reminderId) return null;

      try {
        return await reminderService.getReminderById(reminderId);
      } catch (error) {
        console.error("Error fetching reminder:", error);
        return null;
      }
    },
    [reminderService]
  );

  // Get reminders for a patient
  const getRemindersForPatient = useCallback(
    async (patientId: string) => {
      if (!patientId) return [];

      setIsLoading(true);
      try {
        return await reminderService.getRemindersByPatientId(patientId);
      } catch (error) {
        console.error("Error fetching patient reminders:", error);
        toast({
          variant: "destructive",
          title: "Failed to load reminders",
          description: "Could not fetch patient reminders",
        });
        return [];
      } finally {
        setIsLoading(false);
      }
    },
    [reminderService, toast]
  );

  return {
    isLoading,
    createReminder,
    updateReminderStatus,
    updateReminder,
    deleteReminder,
    getReminderById,
    getRemindersForPatient,
  };
}
