import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "../../components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs";
import { Progress } from "../../components/ui/progress";
import { Badge } from "../../components/ui/badge";
import {
  Calendar,
  Activity,
  Pill,
  ClipboardCheck,
  AlertTriangle,
  Info,
  X,
  Edit,
  Loader2,
  ShieldAlertIcon,
  Eye,
} from "lucide-react";
import { getPatientById } from "./patient-service";
import { Patient, TreatmentProgress } from "./patient-schema";
import { format } from "date-fns";
import {
  doc,
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  DocumentReference,
  addDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/use-toast";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NOTIFICATION_TYPES } from "@/features/notifications/notification-constants";
import { useNavigate } from "react-router-dom";

export function PatientDashboard() {
  const { patientId } = useParams<{ patientId: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingReactions, setIsLoadingReactions] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [reactions, setReactions] = useState<any[]>([]);
  const [treatmentProgress, setTreatmentProgress] =
    useState<TreatmentProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  // Adverse reaction states
  const [patientReactions, setPatientReactions] = useState<any[]>([]);
  const [selectedReaction, setSelectedReaction] = useState<any | null>(null);
  const [isEditingReaction, setIsEditingReaction] = useState(false);

  // Adverse reaction schema
  const adverseReactionSchema = z.object({
    medication_name: z.string().min(1, "Medication name is required"),
    reaction_description: z.string().min(1, "Reaction description is required"),
    severity: z.enum(["Mild", "Moderate", "Severe"]),
    action_taken: z.string().optional(),
    resolution: z.string().optional(),
  });

  type AdverseReactionFormValues = z.infer<typeof adverseReactionSchema>;

  // Initialize adverse reaction form
  const reactionForm = useForm<AdverseReactionFormValues>({
    resolver: zodResolver(adverseReactionSchema),
    defaultValues: {
      medication_name: "",
      reaction_description: "",
      severity: "Mild",
      action_taken: "",
      resolution: "",
    },
  });

  useEffect(() => {
    const fetchPatientData = async () => {
      if (!patientId) return;

      try {
        setLoading(true);
        // Get patient data with correct typing
        const result = await getPatientById(patientId);
        const patientData = result as unknown as Patient;

        // Set patient data
        setPatient(patientData);

        // In a real app, you would fetch treatment progress separately
        // For now, we'll use mock data based on patient's TB code
        if (patientData && patientData.tb_code) {
          setTreatmentProgress({
            patient_ref: doc(db, "patients", patientId),
            tb_code: patientData.tb_code,
            current_phase: "Intensive",
            total_expected_duration: 180,
            days_completed: 45,
            adherence_rate: 92,
            weight_gain: 3.5,
            lab_conversion: true,
            recovery_percentage: 65,
            last_updated: new Date(),
          });
        }
      } catch (err) {
        setError("Failed to load patient data");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchPatientData();
  }, [patientId]);

  // Fetch adverse reactions for this patient
  useEffect(() => {
    const fetchAdverseReactions = async () => {
      if (!patient || !patientId) return;

      try {
        setIsLoadingReactions(true);
        // Create document reference for patient
        const patientRef = doc(db, "patients", patientId);

        // Query adverse reactions for this patient
        const reactionsQuery = query(
          collection(db, "adverse_reaction"),
          where("patient_ref", "==", patientRef)
        );

        const querySnapshot = await getDocs(reactionsQuery);
        const reactionData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          reported_at: doc.data().reported_at?.toDate() || new Date(),
        }));

        // Sort by reported date (most recent first)
        reactionData.sort((a, b) => b.reported_at - a.reported_at);

        setPatientReactions(reactionData);
      } catch (error) {
        console.error("Error fetching adverse reactions:", error);
        toast({
          title: "Error",
          description: "Failed to fetch adverse reaction data.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingReactions(false);
      }
    };

    fetchAdverseReactions();
  }, [patient, patientId, toast]);

  // Handle selecting a reaction for editing
  const handleEditReaction = (reaction: any) => {
    setSelectedReaction(reaction);
    setIsEditingReaction(true);

    // Switch to adverse-reactions tab
    const reactionsTab = document.querySelector(
      '[data-value="adverse-reactions"]'
    ) as HTMLElement;
    if (reactionsTab) {
      reactionsTab.click();
    }

    // Populate form with reaction data
    reactionForm.reset({
      medication_name: reaction.medication_name || "",
      reaction_description: reaction.reaction_description || "",
      severity: reaction.severity || "Mild",
      action_taken: reaction.action_taken || "",
      resolution: reaction.resolution || "",
    });
  };

  // Reset the reaction form to empty state
  const resetReactionForm = () => {
    reactionForm.reset({
      medication_name: "",
      reaction_description: "",
      severity: "Mild",
      action_taken: "",
      resolution: "",
    });
    setIsEditingReaction(false);
    setSelectedReaction(null);
  };

  // Handle form submission for adverse reactions
  const onSubmitReaction = async (data: AdverseReactionFormValues) => {
    if (!patient || !patientId) return;

    try {
      setIsSubmitting(true);

      // Create proper document reference for patient
      const patientRef = doc(db, "patients", patientId);

      // Get the current user reference
      const userRef = user ? doc(db, "users", user.uid) : null;

      if (isEditingReaction && selectedReaction) {
        // Update existing reaction
        const reactionRef = doc(db, "adverse_reaction", selectedReaction.id);

        await updateDoc(reactionRef, {
          medication_name: data.medication_name,
          reaction_description: data.reaction_description,
          severity: data.severity,
          action_taken: data.action_taken || "",
          resolution: data.resolution || "",
          updated_at: serverTimestamp(),
        });

        // Add update to patient timeline
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: patientRef,
          tb_code: patient.tb_code,
          info: `Adverse reaction to ${data.medication_name} was updated. Severity: ${data.severity}.`,
          created_at: serverTimestamp(),
        });

        toast({
          title: "Success",
          description: "Adverse reaction updated successfully.",
        });
      } else {
        // Create new adverse reaction record
        await addDoc(collection(db, "adverse_reaction"), {
          patient_ref: patientRef,
          tb_code: patient.tb_code,
          medication_name: data.medication_name,
          reaction_description: data.reaction_description,
          severity: data.severity,
          reported_by: userRef,
          reported_at: new Date(),
          action_taken: data.action_taken || "",
          resolution: data.resolution || "",
          created_at: serverTimestamp(),
        });

        // Add to patient timeline
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: patientRef,
          tb_code: patient.tb_code,
          info: `Adverse reaction to ${
            data.medication_name
          } reported. Severity: ${data.severity}. ${
            data.action_taken ? `Action taken: ${data.action_taken}` : ""
          }`,
          created_at: serverTimestamp(),
        });

        // Create notification for healthcare workers
        await addDoc(collection(db, "notifications"), {
          patient_ref: patientRef,
          tb_code: patient.tb_code,
          triggered_by: "healthcare_worker",
          notification_type: NOTIFICATION_TYPES.ADVERSE_REACTION,
          message: `Healthcare worker reported ${data.severity.toLowerCase()} adverse reaction to ${
            data.medication_name
          } for patient with TB code ${patient.tb_code}.`,
          status: "Unread",
          created_at: serverTimestamp(),
        });

        toast({
          title: "Success",
          description: "Adverse reaction reported successfully.",
        });
      }

      // Reset form
      resetReactionForm();

      // Refresh reactions list by re-fetching
      const reactionsQuery = query(
        collection(db, "adverse_reaction"),
        where("patient_ref", "==", patientRef)
      );

      const querySnapshot = await getDocs(reactionsQuery);
      const reactionData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        reported_at: doc.data().reported_at?.toDate() || new Date(),
      }));

      // Sort by reported date (most recent first)
      reactionData.sort((a, b) => b.reported_at - a.reported_at);

      setPatientReactions(reactionData);
    } catch (error) {
      console.error("Error with adverse reaction:", error);
      toast({
        title: "Error",
        description: isEditingReaction
          ? "Failed to update adverse reaction."
          : "Failed to report adverse reaction.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper function to get severity badge variant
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

    return variant;
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        Loading patient data...
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="text-red-500 p-4">{error || "Patient not found"}</div>
    );
  }

  // Safe fallback for missing user data
  const userData = patient.user || {
    first_name: "Unknown",
    middle_name: "",
    last_name: "Patient",
    contact_number: "N/A",
    barangay: "N/A",
    city: "N/A",
    province: "N/A",
  };

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Patient Dashboard</h1>
        <Badge
          variant={patient.patient_type === "new" ? "default" : "secondary"}
        >
          {patient.patient_type.charAt(0).toUpperCase() +
            patient.patient_type.slice(1)}{" "}
          Patient
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Patient Information</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Name:</span>
                <span className="font-medium">
                  {userData.first_name} {userData.middle_name}{" "}
                  {userData.last_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TB Code:</span>
                <span className="font-medium">{patient.tb_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Contact:</span>
                <span className="font-medium">{userData.contact_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Address:</span>
                <span className="font-medium">
                  {userData.barangay}, {userData.city}, {userData.province}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Treatment Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium">Overall Progress</span>
                  <span className="text-sm font-medium">
                    {treatmentProgress?.recovery_percentage}%
                  </span>
                </div>
                <Progress
                  value={treatmentProgress?.recovery_percentage}
                  className="h-2"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium">
                    Treatment Duration
                  </span>
                  <span className="text-sm font-medium">
                    {treatmentProgress?.days_completed} /{" "}
                    {treatmentProgress?.total_expected_duration} days
                  </span>
                </div>
                <Progress
                  value={
                    ((treatmentProgress?.days_completed || 0) /
                      (treatmentProgress?.total_expected_duration || 1)) *
                    100
                  }
                  className="h-2"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium">Adherence Rate</span>
                  <span className="text-sm font-medium">
                    {treatmentProgress?.adherence_rate}%
                  </span>
                </div>
                <Progress
                  value={treatmentProgress?.adherence_rate}
                  className="h-2"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Key Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center">
                <Activity className="mr-2 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Current Phase</p>
                  <p className="text-lg font-bold">
                    {treatmentProgress?.current_phase}
                  </p>
                </div>
              </div>

              <div className="flex items-center">
                <Pill className="mr-2 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Weight Gain</p>
                  <p className="text-lg font-bold">
                    {treatmentProgress?.weight_gain} kg
                  </p>
                </div>
              </div>

              <div className="flex items-center">
                <ClipboardCheck className="mr-2 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Lab Conversion</p>
                  <p className="text-lg font-bold">
                    {treatmentProgress?.lab_conversion ? (
                      <Badge variant="secondary">Converted</Badge>
                    ) : (
                      <Badge variant="destructive">Not Converted</Badge>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="timeline" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="medication">Medication</TabsTrigger>
          <TabsTrigger value="checkups">Checkups</TabsTrigger>
          <TabsTrigger value="labs">Lab Results</TabsTrigger>
          <TabsTrigger value="adverse-reactions">Adverse Reactions</TabsTrigger>
        </TabsList>

        <TabsContent value="timeline" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Treatment Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Timeline items would be rendered here */}
                <div className="flex items-start">
                  <div className="flex flex-col items-center mr-4">
                    <div className="w-3 h-3 rounded-full bg-primary"></div>
                    <div className="w-0.5 h-full bg-border"></div>
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <p className="font-medium">Treatment Started</p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          window.location.href = `/dashboard/patients/${patientId}/treatment-plans/view/1`;
                        }}
                      >
                        View/Edit
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex flex-col items-center mr-4">
                    <div className="w-3 h-3 rounded-full bg-primary"></div>
                    <div className="w-0.5 h-full bg-border"></div>
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <p className="font-medium">First Checkup</p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          window.location.href = `/dashboard/monthly-checkups?patient=${patientId}&action=edit`;
                        }}
                      >
                        View/Edit
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <div className="flex flex-col items-center mr-4">
                    <div className="w-3 h-3 rounded-full bg-primary"></div>
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <p className="font-medium">Lab Results</p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          window.location.href = `/dashboard/lab-results?patient=${patientId}&action=edit`;
                        }}
                      >
                        View/Edit
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="medication" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Medication Schedule</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Medication schedule would be rendered here */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <Pill className="mr-2 h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">Rifampicin</p>
                      <p className="text-sm text-muted-foreground">
                        600mg daily
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Taken</Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        window.location.href = `/dashboard/medication-intake?patient=${patientId}&medication=Rifampicin&action=edit`;
                      }}
                    >
                      View/Edit
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <Pill className="mr-2 h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">Isoniazid</p>
                      <p className="text-sm text-muted-foreground">
                        300mg daily
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Taken</Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        window.location.href = `/dashboard/medication-intake?patient=${patientId}&medication=Isoniazid&action=edit`;
                      }}
                    >
                      View/Edit
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <Pill className="mr-2 h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">Pyrazinamide</p>
                      <p className="text-sm text-muted-foreground">
                        1500mg daily
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Taken</Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        window.location.href = `/dashboard/medication-intake?patient=${patientId}&medication=Pyrazinamide&action=edit`;
                      }}
                    >
                      View/Edit
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <Pill className="mr-2 h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">Ethambutol</p>
                      <p className="text-sm text-muted-foreground">
                        600mg daily
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Taken</Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        navigate(
                          `/dashboard/medication-intake?patient=${patientId}&medication=Ethambutol&action=edit`
                        );
                      }}
                    >
                      View/Edit
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="checkups" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Checkups</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Checkup records would be rendered here */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <p className="font-medium">Monthly Checkup</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(), "MMM d, yyyy")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>Completed</Badge>
                    <a
                      href={`/dashboard/monthly-checkups?patient=${patientId}&date=${format(
                        new Date(),
                        "yyyy-MM-dd"
                      )}`}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-8 px-3 py-2"
                    >
                      View/Edit
                    </a>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <p className="font-medium">Monthly Checkup</p>
                    <p className="text-sm text-muted-foreground">
                      {format(
                        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        "MMM d, yyyy"
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>Completed</Badge>
                    <a
                      href={`/dashboard/monthly-checkups?patient=${patientId}&date=${format(
                        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        "yyyy-MM-dd"
                      )}`}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-8 px-3 py-2"
                    >
                      View/Edit
                    </a>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="labs" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Lab Results</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Lab results would be rendered here */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <p className="font-medium">Sputum Test</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(), "MMM d, yyyy")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Negative</Badge>
                    <a
                      href={`/dashboard/lab-results?patient=${patientId}&type=Sputum&date=${format(
                        new Date(),
                        "yyyy-MM-dd"
                      )}`}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-8 px-3 py-2"
                    >
                      View/Edit
                    </a>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <p className="font-medium">Chest X-Ray</p>
                    <p className="text-sm text-muted-foreground">
                      {format(
                        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        "MMM d, yyyy"
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">Improving</Badge>
                    <a
                      href={`/dashboard/lab-results?patient=${patientId}&type=Chest X-Ray&date=${format(
                        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                        "yyyy-MM-dd"
                      )}`}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-8 px-3 py-2"
                    >
                      View/Edit
                    </a>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="adverse-reactions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Adverse Reactions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center">
                    <AlertTriangle className="mr-2 h-5 w-5 text-destructive" />
                    <div>
                      <p className="font-medium">Rash from Isoniazid</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(), "MMM d, yyyy")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="warning">Moderate</Badge>
                    <a
                      href={`/dashboard/adverse-reactions?patient=${patientId}`}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-8 px-3 py-2"
                    >
                      View/Edit
                    </a>
                  </div>
                </div>

                <div className="flex justify-center">
                  <a
                    href={`/dashboard/adverse-reactions?patient=${patientId}&new=true`}
                    className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2"
                  >
                    Report New Adverse Reaction
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
