import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { Timestamp } from "firebase/firestore";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CalendarIcon } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useReminders } from "../hooks/use-reminders";
import { usePatients, Patient } from "../../patients/hooks/use-patients";
import {
  doc,
  query,
  collection,
  where,
  orderBy,
  limit,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CheckIcon, ArrowLeftIcon, AlertTriangle } from "lucide-react";

// Define the form schema
const reminderSchema = z.object({
  patient_id: z.string({ required_error: "Please select a patient" }),
  tb_code: z.string({ required_error: "TB code is required" }),
  reminder_type: z.string({ required_error: "Please select a reminder type" }),
  due_date: z.date({ required_error: "Please select a due date" }),
  notes: z.string().optional(),
});

type ReminderFormValues = z.infer<typeof reminderSchema>;

// Define the reminder types
const reminderTypes = [
  { value: "Medication", label: "Medication" },
  { value: "MonthlyCheckup", label: "Monthly Checkup" },
  { value: "Other", label: "Other" },
];

// Interface for patient options in the combobox
interface PatientOption {
  label: string;
  value: string;
  tbCode: string;
}

export function ReminderForm() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [patientOptions, setPatientOptions] = useState<PatientOption[]>([]);
  const [open, setOpen] = useState(false);

  // State for patient treatment status
  const [patientTreatmentStatus, setPatientTreatmentStatus] = useState<
    string | null
  >(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);

  // Hooks for data
  const { createReminder, updateReminder, getReminderById } = useReminders();
  const { getAllPatients } = usePatients();

  // Get patients data
  const {
    data: patientsData = [],
    isLoading: isLoadingPatients,
    error: patientsError,
  } = getAllPatients;

  // For editing existing reminder
  const { data: reminderData, isLoading: isLoadingReminder } = getReminderById(
    id || ""
  );

  // Function to fetch patient treatment status
  const fetchPatientTreatmentStatus = async (patientId: string) => {
    if (!patientId) {
      setPatientTreatmentStatus(null);
      setIsPatientDeceased(false);
      return;
    }
    try {
      const patientRef = doc(db, "patients", patientId);
      const planQuery = query(
        collection(db, "treatment_plan"), // Ensure this collection name is correct
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc"),
        limit(1)
      );
      const planSnapshot = await getDocs(planQuery);
      if (!planSnapshot.empty) {
        const latestPlan = planSnapshot.docs[0].data();
        const status = latestPlan.status as string;
        setPatientTreatmentStatus(status);
        setIsPatientDeceased(status === "Deceased");
      } else {
        setPatientTreatmentStatus("No Plan");
        setIsPatientDeceased(false);
      }
    } catch (error) {
      console.error("Error fetching patient treatment status:", error);
      setPatientTreatmentStatus("Error fetching status");
      setIsPatientDeceased(false); // Default to not deceased on error for safety
    }
  };

  // Cast patients data to ensure type safety
  const patients = patientsData as Patient[];

  // Form setup
  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: {
      patient_id: "",
      tb_code: "",
      reminder_type: "",
      notes: "",
    },
  });

  // Update form values when editing existing reminder
  useEffect(() => {
    if (id && reminderData && !isLoadingReminder) {
      // Convert Firestore Timestamp to JS Date
      const dueDate =
        reminderData.due_date instanceof Timestamp
          ? reminderData.due_date.toDate()
          : new Date();

      form.reset({
        patient_id: reminderData.patient_ref.id,
        tb_code: reminderData.tb_code,
        reminder_type: reminderData.reminder_type,
        due_date: dueDate,
        notes: reminderData.notes || "",
      });

      // Fetch status for existing reminder's patient
      if (reminderData.patient_ref?.id) {
        fetchPatientTreatmentStatus(reminderData.patient_ref.id);
      }

      // When patient is selected, find their TB code
      const selectedPatient = patients.find(
        (p) => p.id === reminderData.patient_ref.id
      );
      if (selectedPatient) {
        form.setValue("tb_code", selectedPatient.tb_code);
      }
    }
  }, [id, reminderData, isLoadingReminder, form, patients]);

  // Fetch patients data
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        // Explicitly type the data received from the hook
        const { data: fetchedPatientsArray } = getAllPatients;
        if (fetchedPatientsArray) {
          const options = (fetchedPatientsArray as Patient[]).map(
            (patient: Patient) => ({
              label: `${patient.first_name} ${patient.last_name} (${patient.tb_code})`,
              value: patient.id,
              tbCode: patient.tb_code,
            })
          );
          setPatientOptions(options);
        }
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          title: "Error",
          description: "Failed to load patients. Please try again.",
          variant: "destructive",
        });
      }
    };

    fetchPatients();
  }, [getAllPatients, toast]);

  // Handle patient selection
  const handlePatientSelect = (patientId: string) => {
    form.setValue("patient_id", patientId);
    fetchPatientTreatmentStatus(patientId); // Fetch status on new selection

    // Set TB code based on selected patient
    const selectedPatient = patientOptions.find((p) => p.value === patientId);
    if (selectedPatient) {
      form.setValue("tb_code", selectedPatient.tbCode);
    }

    setOpen(false);
  };

  // Form submission handler
  const onSubmit = async (values: ReminderFormValues) => {
    if (isPatientDeceased) {
      toast({
        title: "Action Denied",
        description: "Cannot save reminder for a deceased patient.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      // Create patient document reference
      const patientRef = doc(db, "patients", values.patient_id);

      // Prepare reminder data
      const reminderData = {
        patient_ref: patientRef,
        tb_code: values.tb_code,
        reminder_type: values.reminder_type,
        due_date: Timestamp.fromDate(values.due_date),
        status: "Pending", // Default status for new reminders
        notes: values.notes,
      };

      // Create or update reminder
      if (id) {
        await updateReminder.mutateAsync({
          id,
          data: reminderData,
        });

        toast({
          title: "Reminder Updated",
          description: "Your reminder has been updated successfully.",
        });
      } else {
        await createReminder.mutateAsync(reminderData);

        toast({
          title: "Reminder Created",
          description: "Your reminder has been created successfully.",
        });
      }

      // Navigate back to reminders list
      navigate("/dashboard/reminders");
    } catch (error) {
      console.error("Error saving reminder:", error);
      toast({
        title: "Error",
        description: "Failed to save reminder. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingReminder && id) {
    return (
      <div className="flex justify-center items-center h-full">
        <Loader2 className="h-8 w-8 animate-spin" />
        <p className="ml-2">Loading reminder...</p>
      </div>
    );
  }

  if (isPatientDeceased) {
    return (
      <Card className="w-full max-w-lg mx-auto">
        <CardHeader>
          <CardTitle className="text-destructive flex items-center">
            <AlertTriangle className="mr-2 h-5 w-5" /> Action Denied
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertTitle>Patient Deceased</AlertTitle>
            <AlertDescription>
              This patient is marked as Deceased. Reminders cannot be created or
              edited for them.
            </AlertDescription>
          </Alert>
          <Button
            onClick={() => navigate(-1)} // Or a specific path like "/dashboard/reminders"
            variant="outline"
            className="mt-4 w-full"
          >
            <ArrowLeftIcon className="mr-2 h-4 w-4" /> Go Back
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (id && !reminderData && !isLoadingReminder) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Reminder Not Found</CardTitle>
          <CardDescription>
            The reminder you are trying to edit does not exist or has been
            deleted.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button onClick={() => navigate("/dashboard/reminders")}>
            Back to Reminders
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-3xl mx-auto">
      <CardHeader>
        <div className="flex items-center mb-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/dashboard/reminders")}
            className="mr-2"
          >
            <ArrowLeftIcon className="h-4 w-4 mr-1" />
            Back
          </Button>
        </div>
        <CardTitle>{id ? "Edit Reminder" : "Create New Reminder"}</CardTitle>
        <CardDescription>
          {id
            ? "Update the reminder details"
            : "Fill in the details to create a new reminder"}
        </CardDescription>
      </CardHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            {/* Patient Selection */}
            <FormField
              control={form.control}
              name="patient_id"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Patient</FormLabel>
                  <Popover open={open} onOpenChange={setOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={open}
                          className={cn(
                            "w-full justify-between",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value
                            ? patientOptions.find(
                                (option) => option.value === field.value
                              )?.label
                            : "Select patient..."}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-[400px] p-0">
                      <Command>
                        <CommandInput placeholder="Search patients..." />
                        <CommandEmpty>No patient found.</CommandEmpty>
                        <CommandGroup>
                          {patientOptions.map((option) => (
                            <CommandItem
                              key={option.value}
                              value={option.label}
                              onSelect={() => handlePatientSelect(option.value)}
                            >
                              <CheckIcon
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  option.value === field.value
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                              />
                              {option.label}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  {form.formState.errors.patient_id && <FormMessage />}
                </FormItem>
              )}
            />

            {/* Reminder Type */}
            <FormField
              control={form.control}
              name="reminder_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reminder Type</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    value={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select reminder type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {reminderTypes.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Due Date */}
            <FormField
              control={form.control}
              name="due_date"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Due Date</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant={"outline"}
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? (
                            format(field.value, "PPP")
                          ) : (
                            <span>Pick a date</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Add any additional notes about this reminder..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Hidden TB Code field */}
            <FormField
              control={form.control}
              name="tb_code"
              render={({ field }) => <input type="hidden" {...field} />}
            />
          </CardContent>

          <CardFooter className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/dashboard/reminders")}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading
                ? "Saving..."
                : id
                ? "Update Reminder"
                : "Create Reminder"}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
