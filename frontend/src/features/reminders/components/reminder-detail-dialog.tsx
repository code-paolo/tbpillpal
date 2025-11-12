import { format } from "date-fns";
import { useCallback } from "react";
import { Reminder } from "../reminders-types";
import { useReminderActions } from "../hooks/use-reminder-actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { User, Calendar, Eye } from "lucide-react";

interface ReminderDetailDialogProps {
  reminder: Reminder;
  onStatusChange: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export function ReminderDetailDialog({
  reminder,
  onStatusChange,
  isOpen,
  onClose,
}: ReminderDetailDialogProps) {
  const { markAsSent, markAsAcknowledged, markAsCompleted } =
    useReminderActions();

  // Format date
  const formatDate = useCallback((date: any) => {
    if (!date) return "N/A";

    try {
      // Handle Firebase Timestamp
      if (date && typeof date.toDate === "function") {
        return format(date.toDate(), "PPP p");
      }

      // Handle Date object
      if (date instanceof Date) {
        return format(date, "PPP p");
      }

      // Try to parse as date string
      return format(new Date(date), "PPP p");
    } catch (error) {
      console.error("Error formatting date:", error);
      return "Invalid date";
    }
  }, []);

  // Handle mark as sent
  const handleMarkAsSent = useCallback(async () => {
    const success = await markAsSent(reminder.id);
    if (success) onStatusChange();
    if (onClose) onClose();
  }, [reminder.id, markAsSent, onStatusChange, onClose]);

  // Handle mark as acknowledged
  const handleMarkAsAcknowledged = useCallback(async () => {
    const success = await markAsAcknowledged(reminder.id);
    if (success) onStatusChange();
    if (onClose) onClose();
  }, [reminder.id, markAsAcknowledged, onStatusChange, onClose]);

  // Handle mark as completed
  const handleMarkAsCompleted = useCallback(async () => {
    const success = await markAsCompleted(reminder.id);
    if (success) onStatusChange();
    if (onClose) onClose();
  }, [reminder.id, markAsCompleted, onStatusChange, onClose]);

  // Get the patient name safely
  const getPatientName = () => {
    if ("patientName" in reminder && reminder.patientName) {
      return reminder.patientName;
    }
    return "Patient";
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {!isOpen && (
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            <Eye className="h-4 w-4 mr-1" />
            Details
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reminder Details</DialogTitle>
          <DialogDescription>
            {reminder.reminder_type} for {getPatientName()}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">Patient:</span>
              <span>{getPatientName()}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-medium">TB Code:</span>
              <span>{reminder.tb_code || "N/A"}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-medium">Status:</span>
              <span>{reminder.status || "Unknown"}</span>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">Due Date:</span>
              <span>{formatDate(reminder.due_date)}</span>
            </div>

            <div className="flex items-start gap-2">
              <span className="font-medium">Notes:</span>
              <span>{reminder.notes || "No notes provided"}</span>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="font-medium">Created:</span>
              <span>{formatDate(reminder.created_at)}</span>
            </div>

            {reminder.sent_at && (
              <div className="flex items-center gap-2">
                <span className="font-medium">Sent:</span>
                <span>{formatDate(reminder.sent_at)}</span>
              </div>
            )}

            {reminder.acknowledged_at && (
              <div className="flex items-center gap-2">
                <span className="font-medium">Acknowledged:</span>
                <span>{formatDate(reminder.acknowledged_at)}</span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex flex-col sm:flex-row gap-2">
          {reminder.status?.toLowerCase?.() === "pending" && (
            <Button variant="outline" onClick={handleMarkAsSent}>
              Mark as Sent
            </Button>
          )}

          {(reminder.status?.toLowerCase?.() === "sent" ||
            reminder.status?.toLowerCase?.() === "pending") && (
            <Button variant="outline" onClick={handleMarkAsAcknowledged}>
              Mark as Acknowledged
            </Button>
          )}

          {reminder.status?.toLowerCase?.() !== "completed" &&
            reminder.status?.toLowerCase?.() !== "cancelled" && (
              <Button variant="default" onClick={handleMarkAsCompleted}>
                Mark as Completed
              </Button>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
