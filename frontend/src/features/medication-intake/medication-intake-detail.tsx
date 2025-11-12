import { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { useParams, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  addDoc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { medicationIntakeSchema } from "./medication-intake-schema";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { Pill, Calendar, User } from "lucide-react";
import { format } from "date-fns";
import {
  medicationIntakeService,
  updateMedicationIntake,
} from "./medication-intake-service";

type MedicationIntakeFormValues = z.infer<typeof medicationIntakeSchema>;

interface MedicationIntakeData {
  id: string;
  patient_ref: DocumentReference;
  tb_code?: string;
  medication_name: string;
  dosage: string;
  adherence_status: "Pending" | "Taken" | "Missed";
  notes?: string;
  intake_time: Timestamp;
  created_at: Timestamp;
  updated_at?: Timestamp;
  [key: string]: any;
}

export function MedicationIntakeDetail() {
  const { intakeId } = useParams<{ intakeId: string }>();
  const [medicationIntake, setMedicationIntake] =
    useState<MedicationIntakeData | null>(null);
  const [patientName, setPatientName] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Initialize form
  const form = useForm<MedicationIntakeFormValues>({
    resolver: zodResolver(medicationIntakeSchema),
    defaultValues: {
      patient_id: "",
      tb_code: "",
      medication_name: "",
      dosage: "",
      adherence_status: "Pending",
      notes: "",
    },
  });

  // Load medication intake details
  const fetchMedicationIntake = useCallback(async () => {
    if (!intakeId) {
      toast({
        title: "Error",
        description: "No medication intake ID provided.",
        variant: "destructive",
      });
      navigate("/dashboard/medication-intake");
      return;
    }

    try {
      setLoading(true);
      const intakeDoc = await getDoc(doc(db, "medication_intakes", intakeId));

      if (!intakeDoc.exists()) {
        toast({
          title: "Not Found",
          description: "The medication intake record was not found.",
          variant: "destructive",
        });
        navigate("/dashboard/medication-intake");
        return;
      }

      const intakeData = {
        id: intakeDoc.id,
        ...intakeDoc.data(),
      } as MedicationIntakeData;

      setMedicationIntake(intakeData);

      // Fetch patient name
      try {
        const patientDoc = await getDoc(intakeData.patient_ref);
        if (patientDoc.exists()) {
          const patientData = patientDoc.data();
          setPatientName(patientData.name || "Unknown Patient");
        }
      } catch (error) {
        console.error("Error fetching patient:", error);
      }

      // Set form values
      form.reset({
        patient_id: intakeData.patient_ref.id,
        tb_code: intakeData.tb_code || "",
        medication_name: intakeData.medication_name,
        dosage: intakeData.dosage,
        adherence_status: intakeData.adherence_status,
        notes: intakeData.notes || "",
      });

      setLoading(false);
    } catch (error) {
      console.error("Error fetching medication intake:", error);
      toast({
        title: "Error",
        description: "Failed to load medication intake details.",
        variant: "destructive",
      });
    }
  }, [intakeId, form, toast, navigate]);

  // Submit form
  const onSubmit = async (data: MedicationIntakeFormValues) => {
    if (!medicationIntake || !intakeId) return;

    try {
      setSubmitting(true);

      // Get references
      const patientRef = doc(db, "patients", data.patient_id);

      // Check if status is changing
      const statusChanging =
        data.adherence_status !== medicationIntake.adherence_status;

      // First update all fields
      await updateDoc(doc(db, "medication_intakes", intakeId), {
        medication_name: data.medication_name,
        dosage: data.dosage,
        adherence_status: data.adherence_status,
        notes: data.notes,
        updated_at: serverTimestamp(),
      });

      // If adherence status changed, ensure treatment progress is recalculated
      if (statusChanging) {
        console.log(
          "Adherence status changed, recalculating treatment progress"
        );
        await medicationIntakeService.recalculateTreatmentProgress(
          data.tb_code,
          patientRef
        );

        // Add to patient timeline if status changed
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: patientRef,
          tb_code: data.tb_code,
          info: `Medication intake status updated from ${medicationIntake.adherence_status} to ${data.adherence_status} for ${data.medication_name}.`,
          created_at: serverTimestamp(),
        });
      }

      toast({
        title: "Success",
        description: "Medication intake updated successfully.",
      });

      // Refresh data
      const updatedIntakeDoc = await getDoc(
        doc(db, "medication_intakes", intakeId)
      );
      if (updatedIntakeDoc.exists()) {
        setMedicationIntake({
          id: updatedIntakeDoc.id,
          ...updatedIntakeDoc.data(),
        } as MedicationIntakeData);
      }
    } catch (error) {
      console.error("Error updating medication intake:", error);
      toast({
        title: "Error",
        description: "Failed to update medication intake.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Helper function to get status badge variant
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Taken":
        return "success";
      case "Missed":
        return "destructive";
      case "Pending":
      default:
        return "default";
    }
  };

  // Format timestamp
  const formatTimestamp = (timestamp: any) => {
    if (!timestamp) return "N/A";

    if (timestamp instanceof Timestamp) {
      return format(timestamp.toDate(), "PPpp");
    }

    if (timestamp.toDate) {
      return format(timestamp.toDate(), "PPpp");
    }

    return format(new Date(timestamp), "PPpp");
  };

  if (loading) {
    return (
      <div className="container mx-auto py-6">
        <div className="text-center">Loading medication intake details...</div>
      </div>
    );
  }

  if (!medicationIntake) {
    return (
      <div className="container mx-auto py-6">
        <div className="text-center">Medication intake not found.</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Medication Intake Details</h1>
        <Button variant="outline" onClick={() => navigate(-1)}>
          Back to List
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Medication Details Card */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Edit Medication Intake</CardTitle>
            <CardDescription>
              Update details of this medication intake record
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="medication_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Medication Name</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dosage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dosage</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="adherence_status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Adherence Status</FormLabel>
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
                          <SelectItem value="Taken">Taken</SelectItem>
                          <SelectItem value="Missed">Missed</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Current status of this medication intake
                      </FormDescription>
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
                        <Input {...field} />
                      </FormControl>
                      <FormDescription>
                        Any additional notes about this intake
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting ? "Updating..." : "Update Medication Intake"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        {/* Metadata Card */}
        <Card>
          <CardHeader>
            <CardTitle>Record Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-medium">Patient</h3>
              <div className="flex items-center space-x-2">
                <User className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm">{patientName}</p>
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-medium">TB Code</h3>
              <p className="text-sm">{medicationIntake.tb_code || "N/A"}</p>
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-medium">Status</h3>
              <Badge
                variant={getStatusBadge(medicationIntake.adherence_status)}
              >
                {medicationIntake.adherence_status}
              </Badge>
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-medium">Intake Time</h3>
              <div className="flex items-center space-x-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm">
                  {formatTimestamp(medicationIntake.intake_time)}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-medium">Created At</h3>
              <p className="text-sm">
                {formatTimestamp(medicationIntake.created_at)}
              </p>
            </div>

            {medicationIntake.updated_at && (
              <div className="space-y-1">
                <h3 className="text-sm font-medium">Last Updated</h3>
                <p className="text-sm">
                  {formatTimestamp(medicationIntake.updated_at)}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
