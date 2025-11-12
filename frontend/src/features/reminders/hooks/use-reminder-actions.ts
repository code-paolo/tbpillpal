import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { useCallback } from "react";
import { updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Reminder } from "../reminders-types";

/**
 * Hook providing actions for managing reminders
 */
export function useReminderActions() {
  const { toast } = useToast();
  const navigate = useNavigate();

  /**
   * Mark a reminder as sent
   */
  const markAsSent = useCallback(
    async (reminderId: string): Promise<boolean> => {
      try {
        const reminderRef = doc(db, "reminders", reminderId);
        await updateDoc(reminderRef, {
          status: "Sent",
          sent_at: serverTimestamp(),
        });
        toast({
          title: "Success",
          description: "Reminder marked as sent",
        });
        return true;
      } catch (error) {
        console.error("Error marking reminder as sent:", error);
        toast({
          title: "Error",
          description: "Failed to update reminder status",
          variant: "destructive",
        });
        return false;
      }
    },
    [toast]
  );

  /**
   * Mark a reminder as acknowledged
   */
  const markAsAcknowledged = useCallback(
    async (reminderId: string): Promise<boolean> => {
      try {
        const reminderRef = doc(db, "reminders", reminderId);
        await updateDoc(reminderRef, {
          status: "Acknowledged",
          acknowledged_at: serverTimestamp(),
        });
        toast({
          title: "Success",
          description: "Reminder marked as acknowledged",
        });
        return true;
      } catch (error) {
        console.error("Error marking reminder as acknowledged:", error);
        toast({
          title: "Error",
          description: "Failed to update reminder status",
          variant: "destructive",
        });
        return false;
      }
    },
    [toast]
  );

  /**
   * Mark a reminder as completed
   */
  const markAsCompleted = useCallback(
    async (reminderId: string): Promise<boolean> => {
      try {
        const reminderRef = doc(db, "reminders", reminderId);
        await updateDoc(reminderRef, {
          status: "Completed",
        });
        toast({
          title: "Success",
          description: "Reminder marked as completed",
        });
        return true;
      } catch (error) {
        console.error("Error marking reminder as completed:", error);
        toast({
          title: "Error",
          description: "Failed to update reminder status",
          variant: "destructive",
        });
        return false;
      }
    },
    [toast]
  );

  /**
   * Update a reminder's status
   */
  const updateReminderStatus = useCallback(
    async (
      reminderId: string,
      status: "Pending" | "Sent" | "Acknowledged" | "Completed" | "Cancelled"
    ): Promise<boolean> => {
      try {
        const reminderRef = doc(db, "reminders", reminderId);
        const updateData: Record<string, any> = { status };

        // Add timestamps based on status
        if (status === "Sent") {
          updateData.sent_at = serverTimestamp();
        } else if (status === "Acknowledged") {
          updateData.acknowledged_at = serverTimestamp();
        }

        await updateDoc(reminderRef, updateData);
        return true;
      } catch (error) {
        console.error(`Error updating reminder status to ${status}:`, error);
        return false;
      }
    },
    []
  );

  /**
   * Navigate to monthly checkup form with reminder data
   */
  const goToMonthlyCheckup = useCallback(
    (reminder: Reminder) => {
      if (reminder.reminder_type !== "MonthlyCheckup") {
        toast({
          title: "Error",
          description:
            "Only monthly checkup reminders can be processed this way",
          variant: "destructive",
        });
        return false;
      }

      try {
        navigate(
          `/dashboard/monthly-checkups?patient=${reminder.patient_ref.id}&reminder=${reminder.id}&prepopulate=true`
        );
        return true;
      } catch (error) {
        console.error("Error navigating to monthly checkup:", error);
        toast({
          title: "Error",
          description: "Failed to navigate to monthly checkup page",
          variant: "destructive",
        });
        return false;
      }
    },
    [navigate, toast]
  );

  return {
    markAsSent,
    markAsAcknowledged,
    markAsCompleted,
    updateReminderStatus,
    goToMonthlyCheckup,
  };
}
