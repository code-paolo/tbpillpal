import React, { useState } from "react";
import { format } from "date-fns";
import { Reminder } from "../reminders-types";
import { ReminderService } from "../services/reminder-service";
import { useReminderActions } from "../hooks/use-reminder-actions";
import { useCallback } from "react";
import {
  Bell,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  User,
  Eye,
  Pill,
  UserCheck,
  Check,
  ChevronRight,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ReminderDetailDialog } from "./reminder-detail-dialog";
import { REMINDER_TYPES, STATUS_COLORS } from "../reminders-types";
import { useToast } from "@/components/ui/use-toast";
import { getFormattedReminderType } from "../reminders-hooks";

interface ReminderCardProps {
  reminder: Reminder;
  onStatusChange: () => void;
}

export function ReminderCard({ reminder, onStatusChange }: ReminderCardProps) {
  const { markAsSent, goToMonthlyCheckup } = useReminderActions();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const reminderService = new ReminderService();

  // Render reminder type badge
  const renderReminderTypeBadge = (type: string) => {
    return (
      <Badge variant="outline" className="gap-1">
        <Pill className="h-3 w-3" />
        {getFormattedReminderType(type)}
      </Badge>
    );
  };

  // Render reminder status badge
  const renderStatusBadge = (status: string) => {
    // Use type assertion to tell TypeScript this is a valid key
    const color =
      STATUS_COLORS[status as keyof typeof STATUS_COLORS] ||
      "bg-gray-100 text-gray-800";
    return <Badge className={color}>{status}</Badge>;
  };

  // Format date
  const formatDate = (date: any) => {
    if (!date) return "N/A";

    // Handle Firebase Timestamp
    if (date && typeof date.toDate === "function") {
      return format(date.toDate(), "MMM d, yyyy h:mm a");
    }

    // Handle Date object
    if (date instanceof Date) {
      return format(date, "MMM d, yyyy h:mm a");
    }

    // Handle string
    try {
      return format(new Date(date), "MMM d, yyyy h:mm a");
    } catch (e) {
      return "Invalid date";
    }
  };

  // Handle mark as sent
  const handleMarkAsSent = useCallback(async () => {
    // Pass the ID instead of the whole reminder object
    await markAsSent(reminder.id);
  }, [reminder.id, markAsSent]);

  // Handle go to monthly checkup
  const handleGoToMonthlyCheckup = useCallback(async () => {
    await goToMonthlyCheckup(reminder);
  }, [reminder, goToMonthlyCheckup]);

  const handleAction = async (newStatus: string) => {
    setIsLoading(true);
    try {
      await reminderService.updateReminderStatus(reminder.id, newStatus);
      toast({
        title: "Reminder updated",
        description: `Reminder has been ${newStatus.toLowerCase()}`,
      });
      onStatusChange();
    } catch (error) {
      toast({
        title: "Error updating reminder",
        description: "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Helper to get status color
  const getStatusColor = () => {
    if (!reminder.status) return "bg-gray-100 text-gray-800";

    return (
      STATUS_COLORS[reminder.status as keyof typeof STATUS_COLORS] ||
      "bg-gray-100 text-gray-800"
    );
  };

  return (
    <>
      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4">
          <div className="flex justify-between items-start">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h3 className="font-medium text-lg">
                  {reminder.reminder_type === "MedicationIntake" &&
                    "Medication Reminder"}
                  {reminder.reminder_type === "MonthlyCheckup" &&
                    "Monthly Checkup"}
                  {reminder.reminder_type === "MedicationRefill" &&
                    "Medication Refill"}
                  {reminder.reminder_type === "SputumReEvaluation" &&
                    "Sputum Re-evaluation"}
                  {!reminder.reminder_type && "Reminder"}
                </h3>
                <Badge className={getStatusColor()}>
                  {reminder.status || "Unknown"}
                </Badge>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" />
                <span>Due: {formatDate(reminder.due_date)}</span>
              </div>

              {"patientName" in reminder && reminder.patientName && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <User className="h-4 w-4" />
                  <span>
                    Patient: {reminder.patientName} ({reminder.tb_code})
                  </span>
                </div>
              )}

              {reminder.notes && (
                <p className="text-sm line-clamp-2">{reminder.notes}</p>
              )}
            </div>
          </div>
        </CardContent>

        <CardFooter className="p-4 pt-0 flex flex-wrap gap-2 justify-between">
          <div className="flex gap-2">
            {reminder.status?.toLowerCase?.() === "pending" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAction("Sent")}
                disabled={isLoading}
              >
                <Bell className="h-4 w-4 mr-1" />
                Send
              </Button>
            )}

            {reminder.status?.toLowerCase?.() === "sent" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAction("Acknowledged")}
                disabled={isLoading}
              >
                <Check className="h-4 w-4 mr-1" />
                Acknowledge
              </Button>
            )}

            {(reminder.status?.toLowerCase?.() === "sent" ||
              reminder.status?.toLowerCase?.() === "acknowledged") && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAction("Completed")}
                disabled={isLoading}
              >
                <Check className="h-4 w-4 mr-1" />
                Complete
              </Button>
            )}
          </div>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsDialogOpen(true)}
          >
            Details
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </CardFooter>
      </Card>

      <ReminderDetailDialog
        reminder={reminder}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onStatusChange={onStatusChange}
      />
    </>
  );
}
