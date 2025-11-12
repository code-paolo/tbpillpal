import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  addDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import {
  adverseReactionFormSchema,
  AdverseReactionSubmitData,
} from "./adverse-reactions-schema";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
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
import { Textarea } from "@/components/ui/textarea";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  AlertTriangle,
  Calendar,
  Pill,
  Info,
  Edit,
  X,
  ArrowLeft,
  Save,
  ChevronDown,
  Check,
} from "lucide-react";

// Define interfaces for better typing
interface ReactionData {
  id: string;
  medication_name: string;
  reaction_description: string;
  severity: string;
  patient_ref: DocumentReference;
  reported_at: Date;
  reported_by: DocumentReference;
  action_taken: string;
  resolution: string;
  created_at: any;
  updated_at: any;
  [key: string]: any; // Allow for any additional properties
}

interface PatientData {
  id: string;
  tb_code: string;
  user_ref: DocumentReference;
  name: string;
  [key: string]: any; // Allow for any additional properties
}

// Define predefined options for action taken and resolution
const actionTakenOptions = [
  { value: "medication_discontinued", label: "Medication Discontinued" },
  { value: "dosage_reduced", label: "Dosage Reduced" },
  {
    value: "alternative_medication",
    label: "Alternative Medication Prescribed",
  },
  { value: "supportive_treatment", label: "Supportive Treatment Provided" },
  { value: "hospitalization", label: "Hospitalization" },
  { value: "monitoring", label: "Close Monitoring, No Intervention" },
  { value: "other", label: "Other" },
];

const resolutionOptions = [
  { value: "resolved_completely", label: "Resolved Completely" },
  { value: "resolved_with_sequelae", label: "Resolved with Sequelae" },
  { value: "ongoing", label: "Ongoing" },
  { value: "improved", label: "Improved" },
  { value: "not_improving", label: "Not Improving" },
  { value: "recurrent", label: "Recurrent" },
  { value: "other", label: "Other" },
];

// Helper function to safely format dates
const safeFormatDate = (date: Date | Timestamp | any): string => {
  try {
    // Handle Timestamp objects
    if (date instanceof Timestamp) {
      return format(date.toDate(), "PPP 'at' p");
    }

    // Handle Date objects
    if (date instanceof Date && !isNaN(date.getTime())) {
      return format(date, "PPP 'at' p");
    }

    // Try to convert string or number to Date
    if (typeof date === "string" || typeof date === "number") {
      const parsedDate = new Date(date);
      if (!isNaN(parsedDate.getTime())) {
        return format(parsedDate, "PPP 'at' p");
      }
    }

    return "Unknown date";
  } catch (error) {
    console.error("Error formatting date:", error);
    return "Unknown date";
  }
};

export function AdverseReactionEditPage() {
  const { id: reactionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [reaction, setReaction] = useState<ReactionData | null>(null);
  const [patient, setPatient] = useState<PatientData | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();
  const [customActionTaken, setCustomActionTaken] = useState("");
  const [customResolution, setCustomResolution] = useState("");

  // Initialize the form
  const form = useForm<AdverseReactionSubmitData>({
    resolver: zodResolver(adverseReactionFormSchema),
    defaultValues: {
      patient_id: "",
      tb_code: "",
      medication_name: "",
      reaction_description: "",
      severity: "Mild",
      action_taken: "",
      resolution: "",
    },
  });

  // Fetch reaction details
  useEffect(() => {
    console.log(
      "AdverseReactionDetail: Fetching details for reactionId:",
      reactionId
    );

    const fetchReactionDetails = async () => {
      if (!reactionId) {
        console.error("No reactionId provided");
        return;
      }

      try {
        setLoading(true);
        console.log("Fetching reaction document:", reactionId);
        const reactionRef = doc(db, "adverse_reaction", reactionId);
        const reactionSnapshot = await getDoc(reactionRef);

        if (!reactionSnapshot.exists()) {
          console.error("Reaction document not found");
          toast({
            title: "Error",
            description: "Adverse reaction not found",
            variant: "destructive",
          });
          navigate("/dashboard/adverse-reactions");
          return;
        }

        console.log("Reaction document found:", reactionSnapshot.data());
        const data = reactionSnapshot.data();
        // Create reaction data with all required properties, providing defaults for missing ones
        const reactionData: ReactionData = {
          id: reactionSnapshot.id,
          medication_name: data.medication_name || "",
          reaction_description: data.reaction_description || "",
          severity: data.severity || "Mild",
          patient_ref: data.patient_ref as DocumentReference,
          reported_at: data.reported_at
            ? data.reported_at instanceof Timestamp
              ? data.reported_at.toDate()
              : new Date(data.reported_at)
            : new Date(),
          reported_by: (data.reported_by as DocumentReference) || null,
          action_taken: data.action_taken || "",
          resolution: data.resolution || "",
          created_at: data.created_at,
          updated_at: data.updated_at,
          ...data,
        };

        setReaction(reactionData);

        // Fetch patient details
        if (reactionData.patient_ref) {
          const patientSnapshot = await getDoc(reactionData.patient_ref);

          if (patientSnapshot.exists()) {
            const patientData: PatientData = {
              id: patientSnapshot.id,
              tb_code: patientSnapshot.data().tb_code || "Unknown",
              user_ref: patientSnapshot.data().user_ref as DocumentReference,
              name: "Unknown Patient",
              ...patientSnapshot.data(),
            };

            // Get user data for patient
            if (patientData.user_ref) {
              const userSnapshot = await getDoc(patientData.user_ref);

              if (userSnapshot.exists()) {
                const userData = userSnapshot.data();
                patientData.name = `${userData.first_name || ""} ${
                  userData.last_name || ""
                }`;
              }
            }

            setPatient(patientData);

            // Populate form
            form.reset({
              patient_id: patientSnapshot.id,
              tb_code: patientData.tb_code,
              medication_name: reactionData.medication_name,
              reaction_description: reactionData.reaction_description,
              severity: reactionData.severity as "Mild" | "Moderate" | "Severe",
              action_taken: reactionData.action_taken,
              resolution: reactionData.resolution,
            });
          }
        }
      } catch (error) {
        console.error("Error fetching reaction details:", error);
        toast({
          title: "Error",
          description: "Failed to load reaction details",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchReactionDetails();
  }, [reactionId, navigate, toast, form]);

  // Handle form submission for updates
  const onSubmit = async (data: AdverseReactionSubmitData) => {
    if (!reactionId || !reaction) return;

    try {
      setUpdating(true);
      const reactionRef = doc(db, "adverse_reaction", reactionId);
      const patientRef = doc(db, "patients", data.patient_id);

      // Process action_taken and resolution fields
      let finalActionTaken = data.action_taken;
      let finalResolution = data.resolution;

      // If action_taken is "other", use the custom value
      if (data.action_taken === "other" && customActionTaken) {
        finalActionTaken = customActionTaken;
      }

      // If resolution is "other", use the custom value
      if (data.resolution === "other" && customResolution) {
        finalResolution = customResolution;
      }

      // Update the reaction
      await updateDoc(reactionRef, {
        medication_name: data.medication_name,
        reaction_description: data.reaction_description,
        severity: data.severity,
        action_taken: finalActionTaken || "",
        resolution: finalResolution || "",
        updated_at: serverTimestamp(),
      });

      // Add update to patient timeline
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: data.tb_code,
        info: `Adverse reaction to ${data.medication_name} was updated. Severity: ${data.severity}.`,
        created_at: serverTimestamp(),
      });

      // Update local state with non-nullable values
      setReaction({
        ...reaction,
        medication_name: data.medication_name,
        reaction_description: data.reaction_description,
        severity: data.severity,
        action_taken: finalActionTaken || "",
        resolution: finalResolution || "",
      });

      toast({
        title: "Success",
        description: "Adverse reaction updated successfully",
      });
    } catch (error) {
      console.error("Error updating adverse reaction:", error);
      toast({
        title: "Error",
        description: "Failed to update adverse reaction",
        variant: "destructive",
      });
    } finally {
      setUpdating(false);
    }
  };

  // Initialize custom fields when form is loaded
  useEffect(() => {
    if (reaction) {
      // Check if action_taken matches any predefined option
      const matchingAction = actionTakenOptions.find(
        (option) => option.label === reaction.action_taken
      );
      if (!matchingAction && reaction.action_taken) {
        setCustomActionTaken(reaction.action_taken);
      }

      // Check if resolution matches any predefined option
      const matchingResolution = resolutionOptions.find(
        (option) => option.label === reaction.resolution
      );
      if (!matchingResolution && reaction.resolution) {
        setCustomResolution(reaction.resolution);
      }
    }
  }, [reaction]);

  // Get severity badge variant - ensure severity is always a string
  const getSeverityBadge = (severity: string) => {
    let variant:
      | "default"
      | "destructive"
      | "outline"
      | "secondary"
      | "warning" = "default";

    switch (severity.toLowerCase()) {
      case "mild":
        variant = "outline";
        break;
      case "moderate":
        variant = "warning";
        break;
      case "severe":
        variant = "destructive";
        break;
      default:
        variant = "default";
    }

    return <Badge variant={variant}>{severity}</Badge>;
  };

  if (loading) {
    return (
      <div className="container mx-auto py-6">
        <div className="flex justify-center items-center h-64">
          <p>Loading reaction details...</p>
        </div>
      </div>
    );
  }

  if (!reaction) {
    return (
      <div className="container mx-auto py-6">
        <div className="flex justify-center items-center h-64">
          <p>Reaction not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <div className="flex items-center mb-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/dashboard/adverse-reactions")}
          className="mr-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Adverse Reactions
        </Button>
        <h1 className="text-3xl font-bold">Edit Adverse Reaction</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Main information card */}
        <div className="md:col-span-2">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Pill className="h-5 w-5 text-primary" />
                  <CardTitle>
                    {reaction?.medication_name || "Unknown Medication"}
                  </CardTitle>
                </div>
                {reaction?.severity
                  ? getSeverityBadge(reaction.severity)
                  : null}
              </div>
              <CardDescription>
                Reported on {safeFormatDate(reaction.reported_at)}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4"
                >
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
                    name="reaction_description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Reaction Description</FormLabel>
                        <FormControl>
                          <Textarea className="min-h-[100px]" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="severity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Severity</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select severity" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Mild">Mild</SelectItem>
                            <SelectItem value="Moderate">Moderate</SelectItem>
                            <SelectItem value="Severe">Severe</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="action_taken"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Action Taken</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value
                                  ? actionTakenOptions.find(
                                      (option) => option.value === field.value
                                    )?.label || "Select action taken"
                                  : "Select action taken"}
                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-full p-0">
                            <Command>
                              <CommandInput placeholder="Search actions..." />
                              <CommandEmpty>No action found.</CommandEmpty>
                              <CommandGroup>
                                {actionTakenOptions.map((option) => (
                                  <CommandItem
                                    key={option.value}
                                    value={option.value}
                                    onSelect={() => {
                                      form.setValue(
                                        "action_taken",
                                        option.value
                                      );
                                    }}
                                  >
                                    <Check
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
                        {field.value === "other" && (
                          <Input
                            className="mt-2"
                            placeholder="Specify action taken"
                            value={customActionTaken}
                            onChange={(e) =>
                              setCustomActionTaken(e.target.value)
                            }
                          />
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="resolution"
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Resolution</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn(
                                  "w-full justify-between",
                                  !field.value && "text-muted-foreground"
                                )}
                              >
                                {field.value
                                  ? resolutionOptions.find(
                                      (option) => option.value === field.value
                                    )?.label || "Select resolution"
                                  : "Select resolution"}
                                <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-full p-0">
                            <Command>
                              <CommandInput placeholder="Search resolutions..." />
                              <CommandEmpty>No resolution found.</CommandEmpty>
                              <CommandGroup>
                                {resolutionOptions.map((option) => (
                                  <CommandItem
                                    key={option.value}
                                    value={option.value}
                                    onSelect={() => {
                                      form.setValue("resolution", option.value);
                                    }}
                                  >
                                    <Check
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
                        {field.value === "other" && (
                          <Input
                            className="mt-2"
                            placeholder="Specify resolution"
                            value={customResolution}
                            onChange={(e) =>
                              setCustomResolution(e.target.value)
                            }
                          />
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex gap-2 pt-4">
                    <Button type="submit" disabled={updating}>
                      <Save className="h-4 w-4 mr-2" />
                      {updating ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>

        {/* Side panel with patient info */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle>Patient Information</CardTitle>
            </CardHeader>
            <CardContent>
              {patient ? (
                <div className="space-y-4">
                  <div>
                    <p className="font-semibold">Name</p>
                    <p>{patient.name}</p>
                  </div>
                  <hr className="my-3" />
                  <div>
                    <p className="font-semibold">TB Code</p>
                    <p>{patient.tb_code}</p>
                  </div>
                  <hr className="my-3" />
                  <div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() =>
                        navigate(`/dashboard/patients/${patient.id}`)
                      }
                    >
                      View Patient Profile
                    </Button>
                  </div>
                </div>
              ) : (
                <p>Patient information not available</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
