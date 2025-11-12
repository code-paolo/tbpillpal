import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, CheckCircle, AlertCircle, Package } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { ExtendedReminder } from "../types/reminder-types";
import { getStatusMeta } from "../utils/reminder-utils";
import { medicationIntakeService } from "../../medication-intake/medication-intake-service";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { toDate } from "../utils/reminder-utils";
import { format } from "date-fns";

interface BulkMedicationUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedReminders: ExtendedReminder[];
  onUpdateComplete: () => void;
  patientName?: string;
}

export function BulkMedicationUpdateModal({
  isOpen,
  onClose,
  selectedReminders,
  onUpdateComplete,
  patientName = "Patient",
}: BulkMedicationUpdateModalProps) {
  const [bulkStatus, setBulkStatus] = useState<string>("");
  const [bulkNotes, setBulkNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setBulkStatus("");
      setBulkNotes("");
    }
  }, [isOpen]);

  // Define allowed status options for medication intakes
  const medicationStatusOptions = [
    { value: "Pending", label: "Pending", description: "Awaiting intake" },
    {
      value: "Completed",
      label: "Completed",
      description: "Successfully taken",
    },
    { value: "For Review", label: "For Review", description: "Needs review" },
    { value: "Invalid", label: "Invalid", description: "Invalid submission" },
    { value: "Missed", label: "Missed", description: "Dose was missed" },
  ];

  const handleBulkUpdate = async () => {
    if (!bulkStatus) {
      toast({
        variant: "destructive",
        title: "Status Required",
        description: "Please select a status to update all selected reminders.",
      });
      return;
    }

    try {
      setIsSubmitting(true);

      // Prepare updates for each selected reminder
      const updates = [];
      for (const reminder of selectedReminders) {
        if (reminder.medication_intake_ref || reminder.linked_id) {
          const intakeId =
            reminder.linked_id || reminder.medication_intake_ref?.id;
          if (intakeId) {
            updates.push({
              id: intakeId,
              adherence_status: bulkStatus,
              notes: bulkNotes || undefined,
            }); // Also update the reminder document
            if (reminder.id) {
              try {
                const reminderRef = doc(db, COLLECTIONS.REMINDERS, reminder.id);
                await updateDoc(reminderRef, {
                  status: bulkStatus,
                  notes: bulkNotes || reminder.notes,
                });
              } catch (error) {
                console.error(`Error updating reminder ${reminder.id}:`, error);
              }
            }
          }
        }
      }

      if (updates.length === 0) {
        toast({
          variant: "destructive",
          title: "No Valid Reminders",
          description:
            "No medication intake references found in selected reminders.",
        });
        return;
      }

      // Get patient reference from first reminder (all should have same patient)
      const firstReminder = selectedReminders[0];
      const patientRef = firstReminder.patient_ref;
      const tbCode = firstReminder.tb_code;

      if (!patientRef || !tbCode) {
        toast({
          variant: "destructive",
          title: "Patient Information Missing",
          description:
            "Could not find patient reference or TB code for bulk update.",
        });
        return;
      }

      // Perform bulk update
      const result = await medicationIntakeService.bulkUpdateMedicationIntakes(
        tbCode,
        patientRef,
        updates
      );

      if (result.success) {
        toast({
          title: "Bulk Update Successful",
          description: `Updated ${updates.length} medication reminder(s) to "${bulkStatus}".`,
        });
        onUpdateComplete();
        onClose();
      } else {
        throw new Error(result.message || "Bulk update failed");
      }
    } catch (error) {
      console.error("Error performing bulk update:", error);
      toast({
        variant: "destructive",
        title: "Bulk Update Failed",
        description: "Failed to update medication reminders. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadgeVariant = (status: string | undefined) => {
    const statusMeta = getStatusMeta(status);
    return statusMeta.badge as
      | "default"
      | "destructive"
      | "outline"
      | "secondary"
      | "success"
      | "warning";
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-blue-600" />
            Bulk Update Medication Reminders
          </DialogTitle>
          <DialogDescription>
            Update the status of {selectedReminders.length} selected medication
            reminder(s) for {patientName}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-hidden">
          {/* Selected Reminders Preview */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-700">
              Selected Reminders ({selectedReminders.length})
            </h4>
            <ScrollArea className="h-32 border rounded-md p-2">
              <div className="space-y-2">
                {selectedReminders.map((reminder) => (
                  <Card key={reminder.id} className="p-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-blue-500" />
                        <div className="text-sm">
                          <div className="font-medium">
                            {reminder.medication_name || "Medication Dose"}
                          </div>{" "}
                          <div className="text-gray-500 text-xs">
                            {reminder.due_date &&
                              format(
                                toDate(reminder.due_date),
                                "MMM d, h:mm a"
                              )}
                          </div>
                        </div>
                      </div>
                      <Badge variant={getStatusBadgeVariant(reminder.status)}>
                        {reminder.status || "Unknown"}
                      </Badge>
                    </div>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* Bulk Update Form */}
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="bulk-status" className="text-sm font-medium">
                New Status <span className="text-red-500">*</span>
              </label>
              <Select value={bulkStatus} onValueChange={setBulkStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Select new status for all reminders" />
                </SelectTrigger>
                <SelectContent>
                  {medicationStatusOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex flex-col">
                        <span className="font-medium">{option.label}</span>
                        <span className="text-xs text-gray-500">
                          {option.description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label htmlFor="bulk-notes" className="text-sm font-medium">
                Bulk Update Notes (Optional)
              </label>
              <Textarea
                id="bulk-notes"
                placeholder="Add notes for this bulk update (will be applied to all selected reminders)"
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)}
                rows={3}
              />
            </div>

            {/* Status Preview */}
            {bulkStatus && (
              <Card className="border-blue-200 bg-blue-50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-blue-600" />
                    Update Preview
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-sm text-blue-700">
                    All {selectedReminders.length} selected medication
                    reminder(s) will be updated to:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-sm font-medium">Status:</span>
                    <Badge variant={getStatusBadgeVariant(bulkStatus)}>
                      {bulkStatus}
                    </Badge>
                  </div>
                  {bulkNotes && (
                    <div className="mt-2">
                      <span className="text-sm font-medium">Notes:</span>
                      <p className="text-sm text-gray-600 mt-1">{bulkNotes}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <DialogFooter className="flex gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            onClick={handleBulkUpdate}
            disabled={isSubmitting || !bulkStatus}
            className="min-w-24"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                Update {selectedReminders.length} Reminder
                {selectedReminders.length > 1 ? "s" : ""}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
