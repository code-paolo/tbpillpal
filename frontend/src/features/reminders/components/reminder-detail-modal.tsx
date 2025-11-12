import React, { useState } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Clock,
  ClipboardCheck,
  X,
  CheckCircle,
  AlertOctagon,
  Calendar,
  User,
  FileText,
  Edit,
} from "lucide-react";
import { format } from "date-fns";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Reminder } from "../services/reminder-service";
import { toast } from "@/components/ui/use-toast";

// Form schema for reminder editing
const reminderFormSchema = z.object({
  reminder_type: z.string(),
  status: z.string(),
  due_date: z.string(),
  notes: z.string().optional(),
});

// Add this interface to extend the Reminder type with possible additional fields
interface ExtendedReminder extends Reminder {
  video_url?: string;
  linked_table?: string;
  linked_id?: string;
}

interface ReminderDetailModalProps {
  reminder: ExtendedReminder | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusChange: (reminderId: string, status: string) => Promise<boolean>;
  onEditReminder: (reminderId: string, updatedData: any) => Promise<boolean>;
  patientName?: string;
}

export function ReminderDetailModal({
  reminder,
  isOpen,
  onClose,
  onStatusChange,
  onEditReminder,
  patientName = "Patient",
}: ReminderDetailModalProps) {
  const [activeTab, setActiveTab] = useState<"details" | "edit" | "video">(
    "details"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingStatus, setIsSavingStatus] = useState(false);

  // Convert Firestore timestamp to Date for form
  const getReminderDate = (reminder: ExtendedReminder | null): string => {
    if (!reminder || !reminder.due_date) return "";
    try {
      // Handle Firebase Timestamp objects
      if (typeof reminder.due_date.toDate === "function") {
        return format(reminder.due_date.toDate(), "yyyy-MM-dd'T'HH:mm");
      }
      // Handle Date objects
      else if (reminder.due_date instanceof Date) {
        return format(reminder.due_date, "yyyy-MM-dd'T'HH:mm");
      }
      // Handle timestamp numbers
      else if (typeof reminder.due_date === "number") {
        return format(new Date(reminder.due_date), "yyyy-MM-dd'T'HH:mm");
      }
      // Handle string dates
      else if (typeof reminder.due_date === "string") {
        return format(new Date(reminder.due_date), "yyyy-MM-dd'T'HH:mm");
      }
      return "";
    } catch (error) {
      console.error("Error formatting date:", error);
      return "";
    }
  };

  // Initialize form
  const form = useForm<z.infer<typeof reminderFormSchema>>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: {
      reminder_type: reminder?.reminder_type || "",
      status: reminder?.status || "Pending",
      due_date: getReminderDate(reminder),
      notes: reminder?.notes || "",
    },
  });

  // Update form when reminder changes
  React.useEffect(() => {
    if (reminder) {
      form.reset({
        reminder_type: reminder.reminder_type || "",
        status: reminder.status || "Pending",
        due_date: getReminderDate(reminder),
        notes: reminder.notes || "",
      });
    }
  }, [reminder, form]);

  // Status update handler
  const handleStatusChange = async (status: string) => {
    if (!reminder) return;

    setIsSavingStatus(true);
    try {
      const success = await onStatusChange(reminder.id, status);

      if (success) {
        // Check if this is a medication-related reminder and update medication_intakes collection
        const isMedicationReminder =
          reminder.reminder_type?.toLowerCase().includes("medication") ||
          reminder.linked_table === "medication_intakes";

        if (isMedicationReminder && reminder.linked_id) {
          try {
            // Import firebase dynamically
            const { doc, updateDoc, getDoc } = await import(
              "firebase/firestore"
            );
            const { db } = await import("@/lib/firebase");

            const medicationRef = doc(
              db,
              "medication_intakes",
              reminder.linked_id
            );

            // Map reminder status to adherence_status
            const adherenceStatus =
              status === "Completed"
                ? "Taken"
                : status === "Missed"
                ? "Missed"
                : "Pending";

            await updateDoc(medicationRef, {
              adherence_status: adherenceStatus,
              updated_at: new Date(),
            });

            console.log(
              `Updated medication intake ${reminder.linked_id} with adherence_status ${adherenceStatus}`
            );
          } catch (error) {
            console.error("Error updating medication intake:", error);
            // Don't fail the whole operation if this update fails
          }
        }

        toast({
          title: "Status updated",
          description: `Reminder status changed to ${status}`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Failed to update",
          description: "There was an error updating the reminder status",
        });
      }
    } catch (error) {
      console.error("Error updating status:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred",
      });
    } finally {
      setIsSavingStatus(false);
    }
  };

  // Form submission handler
  const onSubmit = async (data: z.infer<typeof reminderFormSchema>) => {
    if (!reminder) return;

    setIsSubmitting(true);
    try {
      const updatedData = {
        ...data,
        // Convert date string to a Date object for compatibility with Firestore
        due_date: new Date(data.due_date),
      };

      const success = await onEditReminder(reminder.id, updatedData);

      if (success) {
        toast({
          title: "Reminder updated",
          description: "The reminder has been successfully updated",
        });
        setActiveTab("details");
      } else {
        toast({
          variant: "destructive",
          title: "Update failed",
          description: "There was an error updating the reminder",
        });
      }
    } catch (error) {
      console.error("Error submitting form:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Badge component
  const StatusBadge = ({ status }: { status: string }) => {
    let variant:
      | "default"
      | "success"
      | "warning"
      | "destructive"
      | "outline"
      | "secondary" = "default";

    switch (status) {
      case "Completed":
        variant = "success";
        break;
      case "Pending":
        variant = "warning";
        break;
      case "Missed":
        variant = "destructive";
        break;
      case "Invalid":
        variant = "outline";
        break;
      case "Acknowledged":
        variant = "secondary";
        break;
      default:
        variant = "default";
    }

    return <Badge variant={variant}>{status}</Badge>;
  };

  if (!reminder) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[550px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <span>{reminder.reminder_type || "Reminder"}</span>
            <StatusBadge status={reminder.status || "Pending"} />
          </DialogTitle>
          <DialogDescription>
            {patientName && (
              <span className="text-sm">
                Patient: <strong>{patientName}</strong>
              </span>
            )}
            {reminder.tb_code && (
              <span className="text-sm ml-4">
                TB Code: <strong>{reminder.tb_code}</strong>
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
          <TabsList className="grid grid-cols-3">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="edit">Edit</TabsTrigger>
            <TabsTrigger value="video" disabled={!reminder.video_url}>
              Video Proof
            </TabsTrigger>
          </TabsList>

          {/* Details Tab */}
          <TabsContent value="details" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Calendar className="h-4 w-4" />
                  <span>Due Date:</span>
                </div>
                <p className="font-medium">
                  {reminder.due_date?.toDate
                    ? format(reminder.due_date.toDate(), "PPP")
                    : "Not set"}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Clock className="h-4 w-4" />
                  <span>Time:</span>
                </div>
                <p className="font-medium">
                  {reminder.due_date?.toDate
                    ? format(reminder.due_date.toDate(), "p")
                    : "Not set"}
                </p>
              </div>
            </div>

            {reminder.notes && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <FileText className="h-4 w-4" />
                  <span>Notes:</span>
                </div>
                <div className="bg-gray-50 p-3 rounded-md text-sm">
                  {reminder.notes}
                </div>
              </div>
            )}

            <div className="border-t pt-4">
              <p className="text-sm text-gray-600 mb-2">Update status:</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={isSavingStatus || reminder.status === "Completed"}
                  onClick={() => handleStatusChange("Completed")}
                >
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  Completed
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={isSavingStatus || reminder.status === "Pending"}
                  onClick={() => handleStatusChange("Pending")}
                >
                  <Clock className="h-4 w-4 text-yellow-500" />
                  Pending
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={isSavingStatus || reminder.status === "Missed"}
                  onClick={() => handleStatusChange("Missed")}
                >
                  <X className="h-4 w-4 text-red-500" />
                  Missed
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={isSavingStatus || reminder.status === "Invalid"}
                  onClick={() => handleStatusChange("Invalid")}
                >
                  <AlertOctagon className="h-4 w-4 text-gray-500" />
                  Invalid
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* Edit Tab */}
          <TabsContent value="edit">
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="reminder_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reminder Type</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select reminder type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Medication">Medication</SelectItem>
                          <SelectItem value="MonthlyCheckup">
                            Monthly Checkup
                          </SelectItem>
                          <SelectItem value="MedicationRefill">
                            Medication Refill
                          </SelectItem>
                          <SelectItem value="SputumReEvaluation">
                            Sputum Re-Evaluation
                          </SelectItem>
                          <SelectItem value="LabTest">Lab Test</SelectItem>
                          <SelectItem value="PhaseChange">
                            Phase Change
                          </SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Pending">Pending</SelectItem>
                          <SelectItem value="Completed">Completed</SelectItem>
                          <SelectItem value="Missed">Missed</SelectItem>
                          <SelectItem value="Invalid">Invalid</SelectItem>
                          <SelectItem value="Acknowledged">
                            Acknowledged
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="due_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Due Date & Time</FormLabel>
                      <FormControl>
                        <Input type="datetime-local" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Add any additional notes here"
                          className="min-h-[100px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveTab("details")}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Saving..." : "Save Changes"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </TabsContent>

          {/* Video Proof Tab */}
          <TabsContent value="video">
            {reminder.video_url ? (
              <div className="space-y-4">
                <div className="border rounded-md overflow-hidden bg-black aspect-video">
                  <video
                    src={reminder.video_url}
                    controls
                    className="w-full h-full"
                  >
                    Your browser does not support the video tag.
                  </video>
                </div>
                <p className="text-sm text-gray-600">
                  Video proof for medication intake verification
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-gray-500">
                <p>No video upload available</p>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {activeTab === "details" && (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => setActiveTab("edit")}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Reminder
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
