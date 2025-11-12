import { useState, useEffect } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  doc,
  collection,
  getDocs,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/firebase";
import {
  RecoveryJourneyEntry,
  RECOVERY_MILESTONES,
} from "../patient-recovery-service";
import { patientRecoveryService } from "../patient-recovery-service";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { searchPatients } from "../patient-service";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const formSchema = z.object({
  recovery_subject: z.string().min(1, "Subject is required"),
  recovery_description: z.string().min(1, "Description is required"),
  recovery_score: z.coerce.number().min(1).max(10),
  tb_code: z.string().min(1, "TB code is required"),
});

interface MilestoneOption {
  value: string;
  description: string;
  score: number;
}

interface AddRecoveryEntryFormProps {
  patientId: string;
  tbCode: string;
  onSubmitSuccess: () => void;
  onCancel: () => void;
}

interface PatientSearchResult {
  id: string;
  tb_code: string;
  full_name: string;
  details: string;
}

export function AddRecoveryEntryForm({
  patientId,
  tbCode,
  onSubmitSuccess,
  onCancel,
}: AddRecoveryEntryFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [milestoneOptions, setMilestoneOptions] = useState<MilestoneOption[]>(
    []
  );
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PatientSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [openPatientSearch, setOpenPatientSearch] = useState(false);
  const [selectedPatient, setSelectedPatient] =
    useState<PatientSearchResult | null>(null);
  const [milestoneTerm, setMilestoneTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const MILESTONE_CATEGORIES = {
    TREATMENT: "Treatment Milestones",
    HEALTH: "Health Improvements",
    ADHERENCE: "Adherence Milestones",
    OTHER: "Other Achievements",
  };

  const categorizeMilestone = (subject: string): string => {
    const lowerSubject = subject.toLowerCase();
    if (
      lowerSubject.includes("treatment") ||
      lowerSubject.includes("phase") ||
      lowerSubject.includes("medication")
    ) {
      return MILESTONE_CATEGORIES.TREATMENT;
    } else if (
      lowerSubject.includes("weight") ||
      lowerSubject.includes("symptom") ||
      lowerSubject.includes("health")
    ) {
      return MILESTONE_CATEGORIES.HEALTH;
    } else if (
      lowerSubject.includes("adherence") ||
      lowerSubject.includes("intake") ||
      lowerSubject.includes("dose")
    ) {
      return MILESTONE_CATEGORIES.ADHERENCE;
    } else {
      return MILESTONE_CATEGORIES.OTHER;
    }
  };

  const getFilteredMilestones = () => {
    return milestoneOptions.filter((milestone) => {
      const matchesSearch =
        milestoneTerm === "" ||
        milestone.value.toLowerCase().includes(milestoneTerm.toLowerCase()) ||
        milestone.description
          .toLowerCase()
          .includes(milestoneTerm.toLowerCase());

      const matchesCategory =
        !categoryFilter ||
        categorizeMilestone(milestone.value) === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      recovery_subject: "",
      recovery_description: "",
      recovery_score: 5,
      tb_code: tbCode,
    },
  });

  // Fetch milestone data from the database
  useEffect(() => {
    const fetchMilestones = async () => {
      try {
        setIsLoading(true);

        // First check for existing patient recovery journey entries
        const patientRef = doc(db, "patients", patientId);
        let existingEntries: MilestoneOption[] = [];

        try {
          // Get existing recovery entries for this patient
          const patientEntries =
            await patientRecoveryService.getPatientRecoveryJourney(
              patientRef,
              tbCode
            );

          // Map to milestone options format
          existingEntries = patientEntries.map((entry) => ({
            value: entry.recovery_subject,
            description: entry.recovery_description,
            score: entry.recovery_score,
          }));
        } catch (error) {
          console.error("Error fetching patient recovery entries:", error);
        }

        // Create a set of existing subjects to avoid duplicates
        const existingSubjects = new Set(
          existingEntries.map((entry) => entry.value)
        );

        // Add predefined milestones from RECOVERY_MILESTONES
        const predefinedMilestones = Object.values(RECOVERY_MILESTONES)
          .map((milestone) => ({
            value: milestone.subject,
            description: milestone.description,
            score: milestone.defaultScore,
          }))
          .filter((milestone) => !existingSubjects.has(milestone.value));

        // Combine unique entries
        const combinedMilestones = [
          ...existingEntries,
          ...predefinedMilestones,
          { value: "Other Milestone", description: "", score: 5 },
        ];

        setMilestoneOptions(combinedMilestones);
      } catch (error) {
        console.error("Error fetching milestones:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMilestones();
  }, [patientId, tbCode]);

  const handleSubmit = async (values: z.infer<typeof formSchema>) => {
    if (
      !milestoneOptions.some(
        (option) => option.value === values.recovery_subject
      )
    ) {
      toast({
        variant: "destructive",
        title: "Invalid selection",
        description: "Please select a valid milestone",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const patientRef = doc(db, "patients", patientId);

      // Check for duplicates before submitting
      const existingEntries =
        await patientRecoveryService.getPatientRecoveryJourney(
          patientRef,
          tbCode
        );

      const isDuplicate = existingEntries.some(
        (entry) =>
          entry.recovery_subject === values.recovery_subject &&
          entry.recovery_description === values.recovery_description
      );

      if (isDuplicate) {
        form.setError("recovery_subject", {
          type: "manual",
          message: "This milestone has already been recorded for this patient",
        });
        setIsSubmitting(false);
        return;
      }

      await patientRecoveryService.addRecoveryEntry({
        patient_ref: patientRef,
        tb_code: values.tb_code,
        recovery_subject: values.recovery_subject,
        recovery_description: values.recovery_description,
        recovery_score: values.recovery_score,
      });

      toast({
        title: "Success",
        description: "Recovery milestone added successfully",
      });
      onSubmitSuccess();
    } catch (error) {
      console.error("Error adding recovery entry:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMilestoneChange = (value: string) => {
    const selectedMilestone = milestoneOptions.find(
      (option) => option.value === value
    );

    if (selectedMilestone) {
      form.setValue("recovery_subject", selectedMilestone.value);
      form.setValue("recovery_description", selectedMilestone.description);
      form.setValue("recovery_score", selectedMilestone.score);
    }
  };

  const handlePatientSearch = async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      // Get patients from the search service
      const patients = await searchPatients(query);

      // Transform results to the search result format
      const formattedResults: PatientSearchResult[] = patients.map(
        (patient) => ({
          id: patient.id,
          tb_code: patient.tb_code || "No TB Code",
          full_name: `${patient.first_name} ${
            patient.middle_name ? patient.middle_name + " " : ""
          }${patient.last_name}`,
          details: `${patient.sex}, ${patient.barangay}, ${patient.city}`,
        })
      );

      setSearchResults(formattedResults);
    } catch (error) {
      console.error("Error searching patients:", error);
      toast({
        variant: "destructive",
        title: "Search Error",
        description: "Failed to search for patients",
      });
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchQuery) {
        handlePatientSearch(searchQuery);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const selectPatient = async (patient: PatientSearchResult) => {
    setSelectedPatient(patient);
    form.setValue("tb_code", patient.tb_code);
    setOpenPatientSearch(false);

    try {
      // Fetch milestone data for this patient
      const patientRef = doc(db, "patients", patient.id);

      // Get existing recovery entries for this patient
      const patientEntries =
        await patientRecoveryService.getPatientRecoveryJourney(
          patientRef,
          patient.tb_code
        );

      // Map to milestone options format
      const existingEntries = patientEntries.map((entry) => ({
        value: entry.recovery_subject,
        description: entry.recovery_description,
        score: entry.recovery_score,
      }));

      // Create a set of existing subjects to avoid duplicates
      const existingSubjects = new Set(
        existingEntries.map((entry) => entry.value)
      );

      // Add predefined milestones from RECOVERY_MILESTONES
      const predefinedMilestones = Object.values(RECOVERY_MILESTONES)
        .map((milestone) => ({
          value: milestone.subject,
          description: milestone.description,
          score: milestone.defaultScore,
        }))
        .filter((milestone) => !existingSubjects.has(milestone.value));

      // Combine unique entries
      const combinedMilestones = [
        ...existingEntries,
        ...predefinedMilestones,
        { value: "Other Milestone", description: "", score: 5 },
      ];

      setMilestoneOptions(combinedMilestones);
    } catch (error) {
      console.error("Error fetching patient data:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to fetch patient milestone data",
      });
    }
  };

  if (isLoading) {
    return (
      <Card className="w-full">
        <CardContent className="pt-6 flex items-center justify-center h-64">
          <div className="flex flex-col items-center space-y-2">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p>Loading milestone data...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardContent className="pt-6">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <div className="space-y-4 mb-6">
              <FormField
                control={form.control}
                name="tb_code"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Patient</FormLabel>
                    <Popover
                      open={openPatientSearch}
                      onOpenChange={setOpenPatientSearch}
                    >
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className={cn(
                              "justify-between w-full font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {selectedPatient ? (
                              <div className="flex flex-col items-start text-left">
                                <span className="font-medium">
                                  {selectedPatient.full_name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {selectedPatient.tb_code}
                                </span>
                              </div>
                            ) : (
                              <span>
                                {field.value
                                  ? field.value
                                  : "Search for a patient..."}
                              </span>
                            )}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="p-0 w-full min-w-[320px]">
                        <Command shouldFilter={false}>
                          <div className="flex items-center border-b px-3">
                            <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                            <CommandInput
                              placeholder="Search by name, TB code, or barangay..."
                              value={searchQuery}
                              onValueChange={setSearchQuery}
                              className="h-9 flex-1"
                            />
                          </div>
                          <CommandList>
                            <CommandEmpty>
                              {isSearching ? (
                                <div className="py-6 text-center text-sm flex justify-center items-center">
                                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                  Searching...
                                </div>
                              ) : searchQuery.length < 2 ? (
                                <p className="py-6 text-center text-sm">
                                  Type at least 2 characters to search
                                </p>
                              ) : (
                                <p className="py-6 text-center text-sm">
                                  No patients found
                                </p>
                              )}
                            </CommandEmpty>
                            <CommandGroup heading="Search Results">
                              {searchResults.map((patient) => (
                                <CommandItem
                                  key={patient.id}
                                  value={patient.id}
                                  onSelect={() => selectPatient(patient)}
                                  className="cursor-pointer"
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      selectedPatient?.id === patient.id
                                        ? "opacity-100"
                                        : "opacity-0"
                                    )}
                                  />
                                  <div className="flex flex-col">
                                    <span className="font-medium">
                                      {patient.full_name}
                                    </span>
                                    <div className="flex gap-2 text-xs text-muted-foreground">
                                      <span className="bg-primary/10 rounded px-1">
                                        {patient.tb_code}
                                      </span>
                                      <span>{patient.details}</span>
                                    </div>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormDescription>
                      Search for a patient by name, TB code, or location
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="recovery_subject"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-base font-medium">
                    Recovery Milestone
                  </FormLabel>
                  <div className="space-y-4">
                    <div className="flex gap-2 flex-wrap">
                      {Object.values(MILESTONE_CATEGORIES).map((category) => (
                        <Button
                          key={category}
                          type="button"
                          size="sm"
                          variant={
                            categoryFilter === category ? "default" : "outline"
                          }
                          onClick={() =>
                            setCategoryFilter(
                              categoryFilter === category ? null : category
                            )
                          }
                          className="text-xs"
                        >
                          {category}
                        </Button>
                      ))}
                    </div>

                    <div className="relative">
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn(
                                "w-full justify-between font-normal",
                                !field.value && "text-muted-foreground"
                              )}
                            >
                              {field.value ? (
                                <span>{field.value}</span>
                              ) : (
                                <span>Select a milestone or achievement</span>
                              )}
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent
                          className="w-full p-0 max-h-[400px] overflow-y-auto"
                          align="start"
                        >
                          <Command>
                            <div className="flex items-center border-b px-3">
                              <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                              <CommandInput
                                placeholder="Search milestones..."
                                value={milestoneTerm}
                                onValueChange={setMilestoneTerm}
                              />
                            </div>
                            <CommandEmpty>No milestones found</CommandEmpty>
                            <CommandGroup>
                              {getFilteredMilestones().length === 0 ? (
                                <div className="py-6 text-center text-muted-foreground">
                                  No matching milestones found
                                </div>
                              ) : (
                                // Group by category and render
                                Object.values(MILESTONE_CATEGORIES).map(
                                  (category) => {
                                    const categoryMilestones =
                                      getFilteredMilestones().filter(
                                        (m) =>
                                          categorizeMilestone(m.value) ===
                                          category
                                      );

                                    if (categoryMilestones.length === 0)
                                      return null;

                                    return (
                                      <div key={category}>
                                        <CommandGroup heading={category}>
                                          {categoryMilestones.map(
                                            (milestone) => (
                                              <CommandItem
                                                key={milestone.value}
                                                value={milestone.value}
                                                onSelect={() => {
                                                  field.onChange(
                                                    milestone.value
                                                  );
                                                  handleMilestoneChange(
                                                    milestone.value
                                                  );
                                                }}
                                                className="flex items-start py-2 cursor-pointer"
                                              >
                                                <div className="flex flex-col">
                                                  <span className="font-medium">
                                                    {milestone.value}
                                                  </span>
                                                  {milestone.description && (
                                                    <span className="text-xs text-muted-foreground line-clamp-2">
                                                      {milestone.description}
                                                    </span>
                                                  )}
                                                  <div className="mt-1">
                                                    <Badge
                                                      variant="outline"
                                                      className="text-xs"
                                                    >
                                                      Score: {milestone.score}
                                                    </Badge>
                                                  </div>
                                                </div>
                                                <Check
                                                  className={cn(
                                                    "ml-auto h-4 w-4",
                                                    field.value ===
                                                      milestone.value
                                                      ? "opacity-100"
                                                      : "opacity-0"
                                                  )}
                                                />
                                              </CommandItem>
                                            )
                                          )}
                                        </CommandGroup>
                                      </div>
                                    );
                                  }
                                )
                              )}
                            </CommandGroup>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>
                  <FormDescription>
                    Select a milestone or achievement in the patient's recovery
                    journey
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="recovery_description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-base font-medium">
                    Description
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe the recovery milestone in detail..."
                      className="resize-none min-h-[120px]"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Provide specific details about this recovery milestone.
                    Include what happened, when it occurred, and why it's
                    significant.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="recovery_score"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-base font-medium">
                    Recovery Score (1-10)
                  </FormLabel>
                  <FormControl>
                    <div className="space-y-2">
                      <div className="flex items-center gap-4">
                        <Input
                          type="range"
                          min={1}
                          max={10}
                          step={1}
                          {...field}
                          className="w-full"
                          onInput={(e) =>
                            field.onChange(
                              parseInt((e.target as HTMLInputElement).value)
                            )
                          }
                        />
                        <div className="w-12 h-12 rounded-full flex items-center justify-center bg-primary font-bold text-primary-foreground text-xl">
                          {field.value}
                        </div>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground px-1">
                        <span>Minor</span>
                        <span>Moderate</span>
                        <span>Major</span>
                      </div>
                    </div>
                  </FormControl>
                  <FormDescription>
                    Rate the significance of this milestone in the patient's
                    recovery journey
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end space-x-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save Milestone"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
