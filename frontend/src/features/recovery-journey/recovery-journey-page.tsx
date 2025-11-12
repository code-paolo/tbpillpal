import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Calendar } from "@/components/ui/calendar";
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
import { CalendarIcon, FilterIcon, X } from "lucide-react";
import { format } from "date-fns";
import { DateRange } from "react-day-picker";

// Import components
import RecoveryProgressCard from "./components/recovery-progress-card";
import MilestoneTimeline from "./components/milestone-timeline";
import MilestoneForm from "./components/milestone-form";

// Import utility functions and data
import { MILESTONE_OPTIONS_WITH_DESCRIPTIONS } from "./utils/milestone-data";
import { filterMilestones } from "./utils/milestone-utils";

// Import services
import {
  fetchPatients,
  fetchPatientProgress,
} from "./services/patient-service";
import { fetchMonthlyCheckups, Checkup } from "./services/checkup-service";
import {
  fetchRecoveryEntries,
  addRecoveryEntry,
  checkTreatmentCompletion,
  RecoveryFormData,
} from "./services/recovery-service";

// Define the schema for recovery journey entry
const recoveryJourneySchema = z.object({
  patient_id: z.string().min(1, "Patient is required"),
  tb_code: z.string().min(1, "TB Code is required"),
  recovery_score: z.coerce.number().min(-5).max(5),
  recovery_trend: z.enum(["positive", "negative", "neutral"]),
  recovery_subject: z.string().min(1, "Subject is required"),
  recovery_description: z.string().min(1, "Description is required"),
});

type RecoveryJourneyFormValues = z.infer<typeof recoveryJourneySchema>;

interface MilestoneOption {
  value: string;
  label: string;
  description?: string;
}

export function RecoveryJourneyPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(
    patientId || null
  );
  const [recoveryEntries, setRecoveryEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [patientStats, setPatientStats] = useState({
    recoveryPercentage: 0,
    streak: 0,
    isImproving: true,
    latestCheckup: null as Checkup | null,
    previousCheckup: null as Checkup | null,
  });

  // State for combobox
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [milestoneSearch, setMilestoneSearch] = useState("");

  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // List of milestone options
  const milestoneOptions = useMemo(
    () => Object.keys(MILESTONE_OPTIONS_WITH_DESCRIPTIONS),
    []
  );

  // Filtered milestone options based on search
  const filteredMilestones = useMemo(
    () => filterMilestones(milestoneOptions, milestoneSearch),
    [milestoneOptions, milestoneSearch]
  );

  // Create milestone filter options from MILESTONE_OPTIONS_WITH_DESCRIPTIONS
  const milestoneFilterOptions = useMemo<MilestoneOption[]>(() => {
    return [
      { value: "all", label: "All Milestones" },
      ...Object.entries(MILESTONE_OPTIONS_WITH_DESCRIPTIONS).map(
        ([key, value]) => ({
          value: key,
          label: key, // Use the key as the label since that's what we match against
          description: value.description,
        })
      ),
    ];
  }, []);

  // Add filter states
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();

  // Filter entries based on selected filters
  const filteredEntries = useMemo(() => {
    return recoveryEntries.filter((entry) => {
      // Milestone filter
      if (statusFilter !== "all") {
        if (entry.recovery_subject !== statusFilter) return false;
      }

      // Date range filter
      if (dateRange?.from || dateRange?.to) {
        const entryDate = entry.created_at?.toDate();
        if (!entryDate) return false;

        if (dateRange.from && entryDate < dateRange.from) return false;
        if (dateRange.to) {
          const endOfDay = new Date(dateRange.to);
          endOfDay.setHours(23, 59, 59, 999);
          if (entryDate > endOfDay) return false;
        }
      }

      return true;
    });
  }, [recoveryEntries, statusFilter, dateRange]);

  // Reset filters
  const resetFilters = () => {
    setStatusFilter("all");
    setDateRange(undefined);
  };

  // Define form
  const form = useForm<RecoveryJourneyFormValues>({
    resolver: zodResolver(recoveryJourneySchema),
    defaultValues: {
      patient_id: patientId || "",
      tb_code: "",
      recovery_score: 0,
      recovery_trend: "neutral",
      recovery_subject: "",
      recovery_description: "",
    },
  });

  // Fetch patients
  useEffect(() => {
    const loadPatients = async () => {
      try {
        setLoading(true);
        console.log("Fetching patients list...");
        const patientData = await fetchPatients();
        console.log(`Found ${patientData.length} patients`);
        setPatients(patientData);

        // Set selected patient from URL param
        if (patientId && !selectedPatient) {
          console.log("Setting selected patient from URL param:", patientId);
          setSelectedPatient(patientId);
          const patient = patientData.find((p) => p.id === patientId);
          if (patient) {
            console.log("Found patient in list:", patient.name);
            form.setValue("patient_id", patientId);
            form.setValue("tb_code", patient.tb_code);
          } else {
            console.warn(
              "Patient from URL not found in patient list:",
              patientId
            );
            toast({
              title: "Patient Not Found",
              description:
                "The selected patient could not be found in your list.",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          title: "Error",
          description:
            "Failed to fetch patient data. Check console for details.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    loadPatients();
  }, [patientId, form, selectedPatient, toast]);

  // Fetch recovery entries and patient stats when patient is selected
  useEffect(() => {
    const loadPatientData = async () => {
      if (!selectedPatient) {
        console.log("No patient selected, skipping data load");
        return;
      }

      try {
        setLoading(true);
        console.log("Loading data for patient:", selectedPatient);

        // Find the TB code for the selected patient
        const patient = patients.find((p) => p.id === selectedPatient);
        if (!patient) {
          console.warn("Patient not found in patients list:", selectedPatient);
          toast({
            title: "Patient Not Found",
            description:
              "The selected patient could not be found in your list.",
            variant: "destructive",
          });
          return;
        }

        // Update form with patient data
        form.setValue("patient_id", selectedPatient);
        form.setValue("tb_code", patient.tb_code || "");

        // Create proper document reference
        const patientRef = doc(db, "patients", selectedPatient);

        // Verify patient document exists
        try {
          const patientDoc = await getDoc(patientRef);
          if (!patientDoc.exists()) {
            console.warn("Patient document does not exist:", selectedPatient);
            toast({
              title: "Patient Not Found",
              description:
                "The selected patient record could not be found in the database.",
              variant: "destructive",
            });
            return;
          }
          console.log("Patient document verified:", patientDoc.id);
        } catch (error) {
          console.error("Error verifying patient document:", error);
          toast({
            title: "Database Error",
            description:
              "Could not verify patient record. Check console for details.",
            variant: "destructive",
          });
          return;
        }

        // Fetch patient stats from treatment_progress
        try {
          console.log(
            "Fetching progress for patient:",
            selectedPatient,
            "with TB code:",
            patient.tb_code
          );
          const { recoveryPercentage, streak } = await fetchPatientProgress(
            patientRef,
            patient.tb_code || ""
          );

          console.log("Patient progress stats:", {
            recoveryPercentage,
            streak,
          });

          // Update initial stats while we fetch checkups
          setPatientStats((prev) => ({
            ...prev,
            recoveryPercentage,
            streak,
          }));
        } catch (error) {
          console.error("Error fetching patient progress:", error);
          // Continue with defaults instead of returning
        }

        // Try multiple query strategies for monthly checkups
        try {
          console.log("Fetching monthly checkups...");
          const checkupResult = await fetchMonthlyCheckups(patient, patientRef);
          console.log("Checkup results:", checkupResult);

          // Update with checkup data
          setPatientStats((prev) => ({
            ...prev,
            isImproving: checkupResult.isImproving,
            latestCheckup: checkupResult.latestCheckup,
            previousCheckup: checkupResult.previousCheckup,
          }));
        } catch (error) {
          console.error("Error fetching monthly checkups:", error);
          // Continue with defaults instead of returning
        }

        // Fetch current recovery entries
        try {
          console.log("Fetching recovery entries...");
          const entries = await fetchRecoveryEntries(patient, patientRef);
          console.log("Found recovery entries:", entries.length);
          setRecoveryEntries(entries);
        } catch (error) {
          console.error("Error fetching recovery entries:", error);
          toast({
            title: "Error",
            description:
              "Failed to fetch recovery entries. Check console for details.",
            variant: "destructive",
          });
          setRecoveryEntries([]);
        }
      } catch (error) {
        console.error("Error in loadPatientData:", error);
        toast({
          title: "Error",
          description:
            "Failed to fetch patient data. Please check console for details.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    loadPatientData();
  }, [selectedPatient, patients, form, toast]);

  // Handle form submission
  const onSubmit = async (data: RecoveryJourneyFormValues) => {
    try {
      setLoading(true);
      console.log("Submitting recovery entry:", data);

      // Validate patient exists
      const patientRef = doc(db, "patients", data.patient_id);

      try {
        const patientDoc = await getDoc(patientRef);
        if (!patientDoc.exists()) {
          console.warn("Patient does not exist:", data.patient_id);
          toast({
            title: "Patient Not Found",
            description:
              "Selected patient does not exist. Please select a valid patient.",
            variant: "destructive",
          });
          setLoading(false);
          return;
        }
        console.log("Patient document verified for entry:", patientDoc.id);
      } catch (error) {
        console.error("Error verifying patient for recovery entry:", error);
        toast({
          title: "Database Error",
          description: "Could not verify patient. Check console for details.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      // Validate TB code
      if (!data.tb_code || data.tb_code.trim() === "") {
        console.warn("Missing TB code for recovery entry");
        toast({
          title: "Missing Data",
          description: "TB Code is required to add a recovery entry.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      console.log("Adding recovery entry:", {
        patient_id: data.patient_id,
        tb_code: data.tb_code,
        recovery_score: data.recovery_score,
        subject: data.recovery_subject,
      });

      // Add the entry
      try {
        await addRecoveryEntry(
          data as RecoveryFormData,
          patientStats.isImproving
        );
        console.log("Successfully added recovery entry");
      } catch (error) {
        console.error("Error in addRecoveryEntry:", error);
        toast({
          title: "Error",
          description:
            "Failed to add recovery entry. Check console for details.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      // Check if recovery has reached 100% and plan is ongoing
      try {
        const hasOngoingTreatment = await checkTreatmentCompletion(
          patientRef,
          data.tb_code
        );

        // If treatment is ongoing, show suggestion
        if (hasOngoingTreatment) {
          console.log("Patient has ongoing treatment");
          toast({
            title: "Treatment Goal Reached!",
            description:
              "Patient has reached 100% recovery. Consider updating treatment status to Completed.",
            variant: "default",
            duration: 10000,
          });
        }
      } catch (error) {
        console.error("Error checking treatment completion:", error);
        // Continue without showing treatment completion message
      }

      toast({
        title: "Success",
        description: "Recovery milestone recorded successfully.",
      });

      // Reset form
      form.reset({
        patient_id: data.patient_id,
        tb_code: data.tb_code,
        recovery_score: 0,
        recovery_trend: "neutral",
        recovery_subject: "",
        recovery_description: "",
      });

      // Refresh entries
      console.log("Refreshing recovery entries after submission");
      try {
        const refreshedEntries = await fetchRecoveryEntries(
          { id: data.patient_id, tb_code: data.tb_code },
          patientRef
        );
        console.log(`Found ${refreshedEntries.length} refreshed entries`);
        setRecoveryEntries(refreshedEntries);

        // Update patient stats
        const { recoveryPercentage, streak } = await fetchPatientProgress(
          patientRef,
          data.tb_code
        );

        console.log("Updated patient stats:", { recoveryPercentage, streak });
        setPatientStats((prev) => ({
          ...prev,
          recoveryPercentage,
          streak,
        }));
      } catch (error) {
        console.error("Error refreshing data after submission:", error);
        // Toast already shown for success, so don't show another error
      }
    } catch (error) {
      console.error("Error in onSubmit:", error);
      toast({
        title: "Error",
        description:
          "Failed to add recovery journey entry. See console for details.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Function to handle the "Add first milestone" button click
  const handleAddFirstMilestone = () => {
    const tabsList = document.querySelector('[role="tablist"]');
    if (tabsList) {
      const addTabButton = tabsList.querySelector('[value="add"]');
      if (addTabButton && addTabButton instanceof HTMLElement) {
        addTabButton.click();
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header Section */}
      <div className="bg-white border-b">
        <div className="container mx-auto py-6">
          <h1 className="text-3xl font-bold text-gray-900">Recovery Journey</h1>
          <p className="mt-2 text-gray-600">
            Track and monitor patient recovery progress
          </p>
        </div>
      </div>

      {/* Progress Card Section */}
      <div className="container mx-auto py-6">
        {selectedPatient && (
          <div className="mb-8">
            <RecoveryProgressCard stats={patientStats} />
          </div>
        )}
      </div>

      {/* Main Content Section */}
      <div className="container mx-auto pb-6">
        <div className="bg-white rounded-lg shadow-sm border">
          <Tabs defaultValue="history" className="w-full">
            <div className="border-b px-6 py-4">
              <TabsList className="grid w-full max-w-[400px] grid-cols-2 bg-gray-100">
                <TabsTrigger
                  value="history"
                  className="data-[state=active]:bg-white"
                >
                  Timeline
                </TabsTrigger>
                <TabsTrigger
                  value="add"
                  className="data-[state=active]:bg-white"
                >
                  Add Milestone
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="p-6">
              <TabsContent value="history" className="mt-0">
                <div className="space-y-4">
                  <div className="flex flex-col space-y-4 md:flex-row md:items-center md:justify-between md:space-y-0">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Recovery Timeline
                    </h2>
                    <div className="flex flex-wrap items-center gap-4">
                      {/* Filters */}
                      <div className="flex items-center gap-2">
                        <Select
                          value={statusFilter}
                          onValueChange={setStatusFilter}
                        >
                          <SelectTrigger className="w-[240px]">
                            <SelectValue placeholder="Filter by milestone" />
                          </SelectTrigger>
                          <SelectContent>
                            {milestoneFilterOptions.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                                className="flex flex-col items-start py-2"
                              >
                                <span className="font-medium">
                                  {option.label}
                                </span>
                                {option.description && (
                                  <span className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                                    {option.description}
                                  </span>
                                )}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={`w-[240px] justify-start text-left font-normal ${
                                dateRange?.from
                                  ? "text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {dateRange?.from ? (
                                dateRange.to ? (
                                  <>
                                    {format(dateRange.from, "LLL dd, y")} -{" "}
                                    {format(dateRange.to, "LLL dd, y")}
                                  </>
                                ) : (
                                  format(dateRange.from, "LLL dd, y")
                                )
                              ) : (
                                <span>Pick a date range</span>
                              )}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="end">
                            <Calendar
                              initialFocus
                              mode="range"
                              selected={dateRange}
                              onSelect={setDateRange}
                              numberOfMonths={2}
                            />
                          </PopoverContent>
                        </Popover>

                        {(statusFilter !== "all" ||
                          dateRange?.from ||
                          dateRange?.to) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={resetFilters}
                            className="h-9 w-9"
                            title="Clear filters"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <Button
                        onClick={handleAddFirstMilestone}
                        className="ml-auto"
                      >
                        Add New Milestone
                      </Button>
                    </div>
                  </div>
                  <MilestoneTimeline
                    loading={loading}
                    selectedPatient={selectedPatient}
                    patientName={
                      patients.find((p) => p.id === selectedPatient)?.name || ""
                    }
                    recoveryEntries={filteredEntries}
                    onAddFirstMilestone={handleAddFirstMilestone}
                  />
                </div>
              </TabsContent>

              <TabsContent value="add" className="mt-0">
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold text-gray-900">
                    Add Recovery Milestone
                  </h2>
                  <div className="bg-gray-50 rounded-lg p-6">
                    <MilestoneForm
                      form={form}
                      onSubmit={onSubmit}
                      loading={loading}
                      patients={patients}
                      patientId={patientId}
                      selectedPatient={selectedPatient}
                      setSelectedPatient={setSelectedPatient}
                      milestoneOpen={milestoneOpen}
                      setMilestoneOpen={setMilestoneOpen}
                      milestoneSearch={milestoneSearch}
                      setMilestoneSearch={setMilestoneSearch}
                      filteredMilestones={filteredMilestones}
                      milestoneOptions={milestoneOptions}
                    />
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
