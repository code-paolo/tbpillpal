import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  doc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  serverTimestamp,
  updateDoc,
  orderBy,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  Timestamp,
  getDoc,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { medicationIntakeSchema } from "./medication-intake-schema";
import { z } from "zod";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  Pill,
  Check,
  X,
  AlertTriangle,
  Info,
  Edit,
  Eye,
  Filter,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

// Interfaces for fetched data
interface PatientDocData {
  id: string;
  tb_code?: string;
  user_ref?: DocumentReference;
  [key: string]: any; // Allow other fields
}

interface UserDocData {
  first_name?: string;
  last_name?: string;
  [key: string]: any; // Allow other fields
}

interface EnrichedPatientData extends PatientDocData {
  display_name: string;
}

type MedicationIntakeFormValues = z.infer<typeof medicationIntakeSchema>;

// Define filter types
type FilterStatus = "All" | "Taken" | "Missed" | "Pending";
type DateRange = {
  from?: Date;
  to?: Date;
};

// Define medication interface
interface MedicationIntake {
  id: string;
  medication_name: string;
  dosage: string;
  adherence_status: "Pending" | "Taken" | "Missed";
  intake_time: any; // Firestore timestamp
  intake_time_end?: any; // End time for intake window (1 hour after intake_time)
  timestamp: Date;
  tb_code: string;
  notes?: string;
  patient_ref: any;
  treatment_phase_ref: any;
  created_at: any;
  updated_at: any;
  recorded_by?: any;
}

export function MedicationIntakePage() {
  const [patients, setPatients] = useState<EnrichedPatientData[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [medications, setMedications] = useState<MedicationIntake[]>([]);
  const [allMedications, setAllMedications] = useState<MedicationIntake[]>([]); // Store all medications for filtering
  const [loading, setLoading] = useState(false);
  const [selectedMedication, setSelectedMedication] =
    useState<MedicationIntake | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Pagination state
  const [pageSize] = useState(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastVisible, setLastVisible] = useState<QueryDocumentSnapshot | null>(
    null
  );
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalItems, setTotalItems] = useState(0);

  // Filter state
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("All");
  const [dateRange, setDateRange] = useState<DateRange>({});
  const [isFilterApplied, setIsFilterApplied] = useState(false);

  // State for selected patient's treatment status
  const [patientTreatmentStatus, setPatientTreatmentStatus] = useState<
    string | null
  >(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);

  // Define form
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

  // Reset form to create mode
  const resetForm = () => {
    if (selectedPatient) {
      const patient = patients.find((p) => p.id === selectedPatient);
      if (patient) {
        form.reset({
          patient_id: selectedPatient,
          tb_code: patient.tb_code,
          medication_name: "",
          dosage: "",
          adherence_status: "Pending",
          notes: "",
        });
      }
    } else {
      form.reset();
    }
    setIsEditing(false);
    setSelectedMedication(null);
  };

  // Handle selecting a medication for editing
  const handleEditMedication = (medication: any) => {
    setSelectedMedication(medication);
    setIsEditing(true);

    // Switch to record tab
    const recordTab = document.querySelector(
      '[data-value="record"]'
    ) as HTMLElement;
    if (recordTab) {
      recordTab.click();
    }

    // Populate form with medication data
    form.reset({
      patient_id: selectedPatient || "",
      tb_code: medication.tb_code || "",
      medication_name: medication.medication_name || "",
      dosage: medication.dosage || "",
      adherence_status: medication.adherence_status || "Pending",
      notes: medication.notes || "",
    });
  };

  // Reset filters
  const resetFilters = () => {
    setStatusFilter("All");
    setDateRange({});
    setIsFilterApplied(false);

    // If we have a selected patient, apply the first page of unfiltered results
    if (selectedPatient) {
      setCurrentPage(1);
      setLastVisible(null);
      fetchMedicationHistory(selectedPatient, true);
    }
  };

  // Apply filters to the medication list
  const applyFilters = () => {
    if (!selectedPatient) return;

    setIsFilterApplied(true);
    setCurrentPage(1);

    // Apply filters to the already loaded data
    if (allMedications.length > 0) {
      const filteredData = getFilteredMedications(allMedications);
      setTotalItems(filteredData.length);

      // Apply pagination to filtered data
      setMedications(filteredData.slice(0, pageSize));

      // Update hasMore based on filtered data length
      setHasMore(filteredData.length > pageSize);
    } else {
      // If we don't have data yet, fetch with filters
      fetchMedicationHistory(selectedPatient, true);
    }
  };

  // Filter medications based on current filters
  const getFilteredMedications = (medicationData: MedicationIntake[]) => {
    let filtered = [...medicationData];

    // Apply status filter
    if (statusFilter !== "All") {
      filtered = filtered.filter(
        (med) => med.adherence_status === statusFilter
      );
    }

    // Apply date range filter
    if (dateRange.from) {
      const fromDate = new Date(dateRange.from);
      fromDate.setHours(0, 0, 0, 0);
      filtered = filtered.filter(
        (med) => new Date(med.timestamp).getTime() >= fromDate.getTime()
      );
    }

    if (dateRange.to) {
      const toDate = new Date(dateRange.to);
      toDate.setHours(23, 59, 59, 999);
      filtered = filtered.filter(
        (med) => new Date(med.timestamp).getTime() <= toDate.getTime()
      );
    }

    return filtered;
  };

  // Fix timestamp comparison in sorting
  const sortMedicationsByTimestamp = (data: MedicationIntake[]) => {
    return [...data].sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  };

  // Fetch patient list on component mount
  useEffect(() => {
    const fetchPatients = async () => {
      setLoading(true);
      try {
        const patientsSnapshot = await getDocs(
          query(collection(db, "patients"))
        );
        const patientsData: PatientDocData[] = patientsSnapshot.docs.map(
          (doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<PatientDocData, "id">), // Apply type here
          })
        );

        // Enrich with user names
        const enrichedPatients: EnrichedPatientData[] = await Promise.all(
          patientsData.map(async (patient) => {
            let patientName = patient.tb_code || "Unknown"; // Use typed patient
            if (patient.user_ref) {
              // Use typed patient
              try {
                const userDoc = await getDoc(patient.user_ref);
                if (userDoc.exists()) {
                  const userData = userDoc.data() as UserDocData; // Type user data
                  patientName = `${userData.first_name || ""} ${
                    userData.last_name || ""
                  } (${patient.tb_code || ""})`; // Use typed patient
                }
              } catch (err) {
                console.error("Error fetching user data for patient:", err);
              }
            }
            // Construct EnrichedPatientData
            const enrichedPatient: EnrichedPatientData = {
              ...patient,
              display_name: patientName,
            };
            return enrichedPatient;
          })
        );

        setPatients(enrichedPatients);
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({ title: "Error fetching patients", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };

    fetchPatients();
  }, [toast]);

  // Fetch medication history and treatment status when patient changes
  useEffect(() => {
    if (selectedPatient) {
      fetchMedicationHistory(selectedPatient, true);
      fetchPatientTreatmentStatus(selectedPatient);
      // Optionally reset form when patient changes
      const patient = patients.find((p) => p.id === selectedPatient);
      if (patient) {
        form.reset({
          patient_id: selectedPatient,
          tb_code: patient.tb_code,
          medication_name: "",
          dosage: "",
          adherence_status: "Pending",
          notes: "",
        });
      }
    } else {
      setMedications([]);
      setAllMedications([]);
      setTotalItems(0);
      setPatientTreatmentStatus(null); // Clear status when no patient is selected
      setIsPatientDeceased(false);
    }
  }, [selectedPatient]); // Rerun when selectedPatient changes

  // Fetch Patient Treatment Status
  const fetchPatientTreatmentStatus = async (patientId: string) => {
    try {
      const patientRef = doc(db, "patients", patientId);
      // Find the latest treatment plan for this patient
      const planQuery = query(
        collection(db, "treatment_plan"),
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc"),
        limit(1)
      );
      const planSnapshot = await getDocs(planQuery);

      if (!planSnapshot.empty) {
        const latestPlan = planSnapshot.docs[0].data();
        const status = latestPlan.status;
        setPatientTreatmentStatus(status);
        setIsPatientDeceased(status === "Deceased");
        console.log(`Patient ${patientId} treatment status: ${status}`);
      } else {
        setPatientTreatmentStatus("No Plan"); // Indicate no plan found
        setIsPatientDeceased(false);
        console.log(`Patient ${patientId} has no treatment plan.`);
      }
    } catch (error) {
      console.error("Error fetching patient treatment status:", error);
      setPatientTreatmentStatus("Error"); // Indicate error fetching status
      setIsPatientDeceased(false);
    }
  };

  // Fetch medication history with pagination and optional filtering
  const fetchMedicationHistory = async (
    patientId: string,
    isFirstPage: boolean = false
  ) => {
    try {
      const isLoadingMore = !isFirstPage;
      isFirstPage ? setLoading(true) : setLoadingMore(true);

      // Find the TB code for the selected patient
      const patient = patients.find((p) => p.id === patientId);
      if (!patient) return;

      // Update form with patient data if needed
      if (isFirstPage) {
        form.setValue("patient_id", patientId);
        form.setValue("tb_code", patient.tb_code);
      }

      // Base query - we'll always get all records for a patient
      // since we need to do client-side filtering
      let medicationQuery = query(
        collection(db, "medication_intakes"),
        where("patient_ref", "==", doc(db, "patients", patientId)),
        orderBy("intake_time", "desc")
      );

      // If we're not doing client-side filtering, apply pagination
      if (!isFilterApplied) {
        if (isFirstPage) {
          medicationQuery = query(medicationQuery, limit(pageSize));
        } else if (lastVisible) {
          medicationQuery = query(
            medicationQuery,
            startAfter(lastVisible),
            limit(pageSize)
          );
        }
      }

      // Execute query
      const querySnapshot = await getDocs(medicationQuery);

      // Get total count if first page
      if (isFirstPage) {
        // For simplicity, we'll use the count from the current query
        // This means filtered counts won't be accurate, but it avoids an extra query
        setTotalItems(querySnapshot.size);
      }

      // Process results
      const medicationData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().intake_time
          ? doc.data().intake_time.toDate()
          : new Date(),
        // Process intake_time_end if available
        intake_time_end: doc.data().intake_time_end || null,
      })) as MedicationIntake[];

      // Save all data for client-side operations
      const sortedData = sortMedicationsByTimestamp(medicationData);

      // Apply filters if needed
      let displayData = sortedData;
      if (isFilterApplied) {
        displayData = getFilteredMedications(sortedData);
        // If it's the first page, update the total items count for filtered data
        if (isFirstPage) {
          setTotalItems(displayData.length);
        }
      }

      // Add pagination for filtered data if needed
      if (isFilterApplied) {
        const start = 0;
        const end = isFirstPage ? pageSize : currentPage * pageSize;
        displayData = displayData.slice(start, end);
      }

      // Store the last document for pagination (only if not filtering)
      if (!isFilterApplied) {
        const lastDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
        setLastVisible(lastDoc || null);

        // Determine if there are more results
        setHasMore(querySnapshot.docs.length === pageSize);
      } else {
        // For filtered data, we have more if there are more items than we're currently showing
        setHasMore(sortedData.length > currentPage * pageSize);
      }

      // Update state
      if (isFirstPage) {
        setMedications(displayData);
        // Store all medications for filtering
        setAllMedications(sortedData);
      } else {
        // For load more, append new items
        if (isFilterApplied) {
          // For filtered data, we recalculate the whole set
          setMedications(displayData);
        } else {
          // For unfiltered data, we append
          setMedications((prev) => [...prev, ...displayData]);
        }
        // Always update the full dataset
        setAllMedications((prev) => [...prev, ...sortedData]);
      }

      // Update page number
      if (isLoadingMore) {
        setCurrentPage((prev) => prev + 1);
      } else {
        setCurrentPage(1);
      }
    } catch (error) {
      console.error("Error fetching medications:", error);
      toast({
        title: "Error",
        description: "Failed to fetch medication data.",
        variant: "destructive",
      });
    } finally {
      isFirstPage ? setLoading(false) : setLoadingMore(false);
    }
  };

  // Load more medication records
  const handleLoadMore = () => {
    if (!hasMore || loadingMore || !selectedPatient) return;

    if (isFilterApplied) {
      // For filtered data, load the next page from the client-side filtered data
      const nextPage = currentPage + 1;
      const start = currentPage * pageSize;
      const end = nextPage * pageSize;

      const filteredData = getFilteredMedications(allMedications);
      const nextPageData = filteredData.slice(start, end);

      if (nextPageData.length > 0) {
        setMedications((prev) => [...prev, ...nextPageData]);
        setCurrentPage(nextPage);
        setHasMore(filteredData.length > end);
      } else {
        setHasMore(false);
      }
    } else {
      // For unfiltered data, fetch the next page from the server
      fetchMedicationHistory(selectedPatient);
    }
  };

  // Handle form submission
  const onSubmit = async (data: MedicationIntakeFormValues) => {
    // Prevent submission if patient is deceased
    if (isPatientDeceased) {
      toast({
        title: "Action Denied",
        description: "Cannot record intake for a deceased patient.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedPatient) {
      toast({ title: "No patient selected", variant: "destructive" });
      return;
    }

    try {
      setLoading(true);
      const patientRef = doc(db, "patients", data.patient_id);

      // Check if patient has active treatment plan
      const treatmentPlansQuery = query(
        collection(db, "treatment_plan"),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing")
      );

      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

      if (treatmentPlansSnapshot.empty) {
        toast({
          title: "No active treatment plan",
          description:
            "This patient doesn't have an active treatment plan. Create one first.",
          variant: "destructive",
        });
        return;
      }

      // Get treatment phase for the patient
      const phasesQuery = query(
        collection(db, "treatment_phases"),
        where("patient_ref", "==", patientRef),
        where("treatment_status", "==", "Ongoing")
      );

      const phasesSnapshot = await getDocs(phasesQuery);
      const currentPhase = phasesSnapshot.docs[0];

      if (!currentPhase) {
        toast({
          title: "Error",
          description: "No active treatment phase found for this patient.",
          variant: "destructive",
        });
        return;
      }

      if (isEditing && selectedMedication) {
        // Update existing medication intake
        const medicationRef = doc(
          db,
          "medication_intakes",
          selectedMedication.id
        );

        await updateDoc(medicationRef, {
          medication_name: data.medication_name,
          dosage: data.dosage,
          adherence_status: data.adherence_status,
          notes: data.notes,
          updated_at: serverTimestamp(),
        });

        toast({
          title: "Success",
          description: "Medication intake updated successfully.",
        });
      } else {
        // Create new medication intake
        await addDoc(collection(db, "medication_intakes"), {
          patient_ref: patientRef,
          tb_code: data.tb_code,
          treatment_phase_ref: currentPhase.ref,
          medication_name: data.medication_name,
          dosage: data.dosage,
          intake_time: serverTimestamp(),
          // Add intake_time_end field, which will be used for the medication window
          // In a real implementation, this should be a calculated value based on intake_time
          // For testing purposes, we're setting it to 1 hour after current time
          intake_time_end: Timestamp.fromDate(
            new Date(Date.now() + 60 * 60 * 1000)
          ),
          adherence_status: data.adherence_status,
          notes: data.notes,
          recorded_by: user ? doc(db, "users", user.uid || "") : null,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });

        toast({
          title: "Success",
          description: "Medication intake recorded successfully.",
        });
      }

      // Reset form
      resetForm();

      // Refresh medications list - fetch first page again
      if (selectedPatient) {
        fetchMedicationHistory(selectedPatient, true);
      }
    } catch (error) {
      console.error("Error with medication intake:", error);
      toast({
        title: "Error",
        description: isEditing
          ? "Failed to update medication intake."
          : "Failed to record medication intake.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Add function to count active filters
  const getActivatedFilterCount = () => {
    let count = 0;
    if (statusFilter !== "All") count++;
    if (dateRange.from) count++;
    if (dateRange.to) count++;
    return count;
  };

  // Format time window helper
  const formatTimeWindow = (intake: MedicationIntake) => {
    try {
      // Format the start time
      const startTime = intake.timestamp
        ? intake.timestamp.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "Unknown";

      // If we have an end time, format it and display a window
      if (intake.intake_time_end) {
        const endTime = new Date(
          intake.intake_time_end.seconds * 1000
        ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        return `${startTime} - ${endTime}`;
      }

      return startTime;
    } catch (error) {
      console.error("Error formatting time window:", error);
      return "Time window unavailable";
    }
  };

  // Format date only (for clearer display)
  const formatDateOnly = (date: Date) => {
    try {
      return date.toLocaleDateString();
    } catch (error) {
      return "Date unavailable";
    }
  };

  return (
    <div className="container mx-auto py-6">
      <h1 className="text-3xl font-bold mb-6">Medication Intake</h1>

      <Tabs defaultValue="record" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="record">
            {isEditing ? "Edit Intake" : "Record Intake"}
          </TabsTrigger>
          <TabsTrigger value="history">Intake History</TabsTrigger>
        </TabsList>

        <TabsContent value="record">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>
                    {isEditing
                      ? "Edit Medication Intake"
                      : "Record Medication Intake"}
                  </CardTitle>
                  <CardDescription>
                    {patients.length === 0
                      ? "No patients with active treatment plans available"
                      : "Select a patient and record their medication intake"}
                  </CardDescription>
                </div>
                {isEditing && (
                  <Button variant="outline" size="sm" onClick={resetForm}>
                    <X className="h-4 w-4 mr-2" /> Cancel Edit
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {patients.length === 0 ? (
                <div className="p-4 border rounded-md bg-muted/40">
                  <p className="text-center mb-4">
                    No patients with active treatment plans were found. You need
                    to:
                  </p>
                  <ol className="list-decimal ml-6 space-y-2">
                    <li>Ensure patients are registered in the system</li>
                    <li>Complete screening for the patient</li>
                    <li>Create an active treatment plan</li>
                  </ol>
                  <div className="mt-4 flex justify-center gap-4">
                    <Button
                      variant="outline"
                      onClick={() => navigate("/dashboard/patients")}
                    >
                      Manage Patients
                    </Button>
                    <Button onClick={() => navigate("/dashboard/screening")}>
                      Go to Screening
                    </Button>
                  </div>
                </div>
              ) : (
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="space-y-6"
                  >
                    <FormField
                      control={form.control}
                      name="patient_id"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Patient</FormLabel>
                          <Select
                            onValueChange={(value) => {
                              field.onChange(value);
                              setSelectedPatient(value);
                            }}
                            value={field.value}
                            disabled={isEditing}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select a patient" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {patients.map((patient) => (
                                <SelectItem key={patient.id} value={patient.id}>
                                  {patient.display_name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            Select a patient to record medication intake
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="medication_name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Medication Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., Rifampicin" {...field} />
                          </FormControl>
                          <FormDescription>
                            Enter the name of the medication
                          </FormDescription>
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
                            <Input placeholder="e.g., 600mg" {...field} />
                          </FormControl>
                          <FormDescription>
                            Enter the dosage of the medication
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="adherence_status"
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
                              <SelectItem value="Taken">Taken</SelectItem>
                              <SelectItem value="Missed">Missed</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription>
                            Select the adherence status for this medication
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
                          <FormLabel>Notes (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Any additional notes"
                              {...field}
                            />
                          </FormControl>
                          <FormDescription>
                            Enter any additional notes about this intake
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex justify-between">
                      <Button
                        type="submit"
                        disabled={loading || isPatientDeceased}
                      >
                        {loading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : null}
                        {isEditing ? "Update Intake" : "Record Intake"}
                      </Button>
                    </div>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Medication Intake History</CardTitle>
                  <CardDescription>
                    {selectedPatient
                      ? `View medication history for ${
                          patients.find((p) => p.id === selectedPatient)
                            ?.display_name || ""
                        }`
                      : "Select a patient above to view their medication history"}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {isFilterApplied && (
                    <Badge
                      variant="outline"
                      className="bg-primary/5 text-primary text-xs"
                    >
                      {getActivatedFilterCount()}{" "}
                      {getActivatedFilterCount() === 1 ? "Filter" : "Filters"}{" "}
                      Applied
                    </Badge>
                  )}
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "h-8 gap-1",
                          isFilterApplied && "bg-primary/10 border-primary/20"
                        )}
                      >
                        <Filter
                          className={cn(
                            "h-3.5 w-3.5",
                            isFilterApplied && "text-primary"
                          )}
                        />
                        <span>
                          {isFilterApplied
                            ? statusFilter !== "All"
                              ? `Filter: ${statusFilter}`
                              : "Filters"
                            : "Filter"}
                        </span>
                        {isFilterApplied && (
                          <Badge
                            variant="secondary"
                            className="ml-1 h-5 px-1.5 text-[10px]"
                          >
                            {getActivatedFilterCount()}
                          </Badge>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80">
                      <div className="space-y-4">
                        <h4 className="font-medium">
                          Filter Medication History
                        </h4>

                        <div className="space-y-2">
                          <h5 className="text-sm font-medium">Status</h5>
                          <Select
                            value={statusFilter}
                            onValueChange={(value: FilterStatus) =>
                              setStatusFilter(value)
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                "w-full",
                                statusFilter !== "All" &&
                                  "bg-primary/5 text-primary border-primary/20"
                              )}
                            >
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="All">All Statuses</SelectItem>
                              <SelectItem value="Taken">Taken</SelectItem>
                              <SelectItem value="Missed">Missed</SelectItem>
                              <SelectItem value="Pending">Pending</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <h5 className="text-sm font-medium">Date Range</h5>
                          <div className="flex flex-col gap-2">
                            <div className="grid gap-2">
                              <div className="flex items-center">
                                <span className="text-sm text-muted-foreground w-12">
                                  From:
                                </span>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className={cn(
                                        "w-full justify-start text-left font-normal h-8",
                                        dateRange.from &&
                                          "bg-primary/5 text-primary border-primary/20"
                                      )}
                                    >
                                      <Calendar className="mr-2 h-4 w-4" />
                                      {dateRange.from ? (
                                        format(dateRange.from, "PPP")
                                      ) : (
                                        <span>Pick a date</span>
                                      )}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0">
                                    <CalendarComponent
                                      mode="single"
                                      selected={dateRange.from}
                                      onSelect={(date) =>
                                        setDateRange({
                                          ...dateRange,
                                          from: date,
                                        })
                                      }
                                      initialFocus
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>

                              <div className="flex items-center">
                                <span className="text-sm text-muted-foreground w-12">
                                  To:
                                </span>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      className={cn(
                                        "w-full justify-start text-left font-normal h-8",
                                        dateRange.to &&
                                          "bg-primary/5 text-primary border-primary/20"
                                      )}
                                    >
                                      <Calendar className="mr-2 h-4 w-4" />
                                      {dateRange.to ? (
                                        format(dateRange.to, "PPP")
                                      ) : (
                                        <span>Pick a date</span>
                                      )}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0">
                                    <CalendarComponent
                                      mode="single"
                                      selected={dateRange.to}
                                      onSelect={(date) =>
                                        setDateRange({ ...dateRange, to: date })
                                      }
                                      initialFocus
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-between">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={resetFilters}
                          >
                            Reset
                          </Button>
                          <Button size="sm" onClick={applyFilters}>
                            Apply Filters
                          </Button>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {!selectedPatient ? (
                <div className="text-center p-4">
                  <Info className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
                  <p>
                    Please select a patient from the "Record Intake" tab to view
                    their medication history.
                  </p>
                </div>
              ) : loading ? (
                <div className="text-center p-4">
                  <Loader2 className="mx-auto h-10 w-10 text-primary animate-spin mb-2" />
                  <p>Loading medication history...</p>
                </div>
              ) : medications.length === 0 ? (
                <div className="text-center p-4">
                  <AlertTriangle className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
                  <p>
                    {isFilterApplied
                      ? "No medication intake records match the current filters."
                      : "No medication intake records found for this patient."}
                  </p>
                  {isFilterApplied && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={resetFilters}
                    >
                      Reset Filters
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    {medications.map((medication) => (
                      <div
                        key={medication.id}
                        className="flex items-center p-4 border rounded-lg"
                      >
                        <Pill className="h-10 w-10 text-primary mr-4" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h3 className="font-medium">
                              {medication.medication_name}
                            </h3>
                            <Badge
                              variant={
                                medication.adherence_status === "Taken"
                                  ? "success"
                                  : medication.adherence_status === "Missed"
                                  ? "destructive"
                                  : "default"
                              }
                            >
                              {medication.adherence_status}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {medication.dosage} • Date:{" "}
                            {formatDateOnly(medication.timestamp)} • Time
                            window: {formatTimeWindow(medication)}
                          </p>
                          {medication.notes && (
                            <p className="text-sm mt-1">{medication.notes}</p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditMedication(medication)}
                          className="ml-2"
                        >
                          <Edit className="h-4 w-4 mr-2" /> Edit
                        </Button>
                      </div>
                    ))}
                  </div>

                  {/* Pagination Controls */}
                  <div className="mt-6 flex justify-between items-center">
                    <div className="text-sm text-muted-foreground">
                      Showing{" "}
                      {Math.min(medications.length, pageSize * currentPage)} of{" "}
                      {totalItems} records
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === 1}
                        onClick={() => {
                          setCurrentPage(1);
                          setLastVisible(null);
                          fetchMedicationHistory(
                            selectedPatient as string,
                            true
                          );
                        }}
                      >
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        First
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!hasMore}
                        onClick={handleLoadMore}
                      >
                        {loadingMore ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-1" />
                        ) : (
                          <ChevronRight className="h-4 w-4 mr-1" />
                        )}
                        Load More
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
