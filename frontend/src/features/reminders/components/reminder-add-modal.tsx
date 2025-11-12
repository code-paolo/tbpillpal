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
import { Calendar, Clock } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { format } from "date-fns";
import { Reminder } from "../services/reminder-service";
import { toast } from "@/components/ui/use-toast";

// Form schema for adding a reminder
const reminderFormSchema = z.object({
  reminder_type: z.string({
    required_error: "Please select a reminder type",
  }),
  status: z.string().default("Pending"),
  due_date: z.string({
    required_error: "Please select a due date and time",
  }),
  notes: z.string().optional(),
});

interface ReminderAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateReminder: (reminderData: any) => Promise<boolean>;
  initialDate?: Date;
  patientId?: string;
  tbCode?: string;
  patientName?: string;
}

export function ReminderAddModal({
  isOpen,
  onClose,
  onCreateReminder,
  initialDate = new Date(),
  patientId,
  tbCode,
  patientName = "Patient",
}: ReminderAddModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Format the initial date to ISO string format for the form
  const formatDateForInput = (date: Date): string => {
    return format(date, "yyyy-MM-dd'T'HH:mm");
  };

  // Initialize form
  const form = useForm<z.infer<typeof reminderFormSchema>>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: {
      reminder_type: "",
      status: "Pending",
      due_date: formatDateForInput(initialDate),
      notes: "",
    },
  });

  // Update form when initialDate changes
  useEffect(() => {
    form.setValue("due_date", formatDateForInput(initialDate));
  }, [initialDate, form]);

  // Form submission handler
  const onSubmit = async (data: z.infer<typeof reminderFormSchema>) => {
    if (!patientId || !tbCode) {
      toast({
        variant: "destructive",
        title: "Missing information",
        description: "Patient information is required to create a reminder",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Create the reminder data structure
      const reminderData = {
        ...data,
        // Convert date string to a Date object for compatibility with Firestore
        due_date: new Date(data.due_date),
        patient_ref: { id: patientId }, // This should be a DocumentReference in practice
        tb_code: tbCode,
        created_at: new Date(),
        updated_at: new Date(),
      };

      const success = await onCreateReminder(reminderData);

      if (success) {
        toast({
          title: "Reminder created",
          description: "The reminder has been successfully created",
        });
        form.reset();
        onClose();
      } else {
        toast({
          variant: "destructive",
          title: "Failed to create",
          description: "There was an error creating the reminder",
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle>Add New Reminder</DialogTitle>
          <DialogDescription>
            Create a reminder for {patientName} (TB Code: {tbCode || "N/A"})
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                      <SelectItem value="PhaseChange">Phase Change</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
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
                  <div className="relative">
                    <FormControl>
                      <Input
                        type="datetime-local"
                        {...field}
                        className="pl-8"
                      />
                    </FormControl>
                    <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
                  </div>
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
                      placeholder="Add any additional notes or instructions here"
                      className="min-h-[100px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Creating..." : "Create Reminder"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
