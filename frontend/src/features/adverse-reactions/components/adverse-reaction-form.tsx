import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  DocumentReference,
  doc,
  Timestamp,
  getDoc,
  collection,
  addDoc,
} from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { AdverseReaction, ReactionSeverity } from "../adverse-reaction-service";
import { useAdverseReactions } from "../use-adverse-reactions";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/use-auth";
import { db } from "@/lib/firebase";
import { EnhancedPatientSearch } from "@/components/patient/enhanced-patient-search";
import {
  Loader2,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAutoFillTbCode } from "@/features/common/useAutoFillTbCode";
import { Patient } from "@/features/patient/patient-schema";
import { createGroqChatCompletion } from "@/services/groq-api-service";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { COLLECTIONS } from "@/lib/constants/collections";

// Define side effects options similar to monthly checkup form
const SIDE_EFFECTS_OPTIONS = [
  { label: "None", value: "None", critical: false },
  { label: "Nausea/vomiting", value: "Nausea/vomiting", critical: false },
  { label: "Skin rash", value: "Skin rash", critical: false },
  { label: "Joint pain", value: "Joint pain", critical: false },
  { label: "Dizziness", value: "Dizziness", critical: false },
  {
    label: "Hearing problems ⚠️ CRITICAL",
    value: "Hearing problems",
    critical: true,
  },
  {
    label: "Vision changes ⚠️ CRITICAL",
    value: "Vision changes",
    critical: true,
  },
  { label: "Numbness/tingling", value: "Numbness/tingling", critical: false },
  { label: "Digestive issues", value: "Digestive issues", critical: false },
  { label: "Other", value: "Other", critical: false },
];

// Extend AdverseReaction with action_taken
interface ExtendedAdverseReaction extends AdverseReaction {
  patient_name: string;
  tb_code: string;
  action_taken?: string;
  explanation_info?: string;
}

// Form schema - updated to use side_effects array instead of severity
const formSchema = z.object({
  patient_id: z.string().min(1, "Patient is required"),
  tb_code: z.string().optional(),
  medication_name: z.string().min(1, "Medication name is required"),
  reaction_description: z.string().min(5, "Reaction description is required"),
  side_effects: z.string().optional(), // Store as comma-separated string like monthly checkup
  severity: z.enum(["Mild", "Moderate", "Severe"]), // Keep for backward compatibility
  action_taken: z.string().optional(),
  explanation_info: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

// Define type for data including explanation
interface AdverseReactionSubmitDataFromForm extends FormValues {
  patient_ref: DocumentReference;
  reported_by: DocumentReference | null;
  reported_at: Timestamp;
}

interface AdverseReactionFormProps {
  reaction?: ExtendedAdverseReaction;
  onSubmitSuccess?: () => void;
  onSuccess?: (reactionId: string) => void;
  onCancel?: () => void;
}

export function AdverseReactionForm({
  reaction,
  onSubmitSuccess,
  onSuccess,
  onCancel,
}: AdverseReactionFormProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedPatient, setSelectedPatient] = useState<{
    id: string;
    name: string;
    tb_code: string;
    isDeceased: boolean;
  } | null>(
    reaction
      ? {
          id: reaction.patient_ref.id,
          name: reaction.patient_name,
          tb_code: reaction.tb_code,
          isDeceased: false,
        }
      : null
  );
  const { createAdverseReaction, updateAdverseReaction } =
    useAdverseReactions();

  // State for adverse reactions similar to monthly checkup form
  const [selectedSideEffects, setSelectedSideEffects] = useState<string[]>([]);
  const [otherSideEffect, setOtherSideEffect] = useState<string>("");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      patient_id: reaction?.patient_ref?.id || "",
      tb_code: reaction?.tb_code || selectedPatient?.tb_code || "",
      medication_name: reaction?.medication_name || "",
      reaction_description: reaction?.reaction_description || "",
      side_effects: "", // Will be populated from selectedSideEffects
      severity: reaction?.severity || "Mild",
      action_taken: reaction?.action_taken || "",
      explanation_info: reaction?.explanation_info || "",
    },
  });

  // Helper functions for adverse reactions (similar to monthly checkup form)
  const hasSevereAdverseReactions = (): boolean => {
    const severeReactions = selectedSideEffects.filter(
      (s) => s !== "Other" && s !== "None"
    );
    return severeReactions.length >= 5; // 5 or more reactions considered severe
  };

  // Helper function to check for critical adverse reactions
  const hasCriticalAdverseReactions = (): boolean => {
    const criticalReactions = [
      "Hearing problems",
      "Vision changes",
      "Severe liver dysfunction",
      "Severe skin reactions",
      "Severe allergic reactions",
    ];
    return selectedSideEffects.some((reaction) =>
      criticalReactions.some((critical) =>
        reaction.toLowerCase().includes(critical.toLowerCase())
      )
    );
  };

  // Function to handle referral for severe adverse reactions
  const handleAdverseReactionReferral = () => {
    toast({
      title: "Severe Adverse Reactions Detected",
      description:
        "Patient requires specialist evaluation. Redirecting to NTP referral form...",
      variant: "destructive",
      duration: 5000,
    });

    // Navigate to NTP referral form with pre-filled data
    setTimeout(() => {
      navigate(`/dashboard/referrals/new/${form.getValues().patient_id}`, {
        state: {
          referralReason: "Severe adverse reactions to anti-TB drugs",
          referralType: "For specialist evaluation and management",
          adverseReactions: selectedSideEffects.filter(
            (s) => s !== "Other" && s !== "None"
          ),
          patientId: form.getValues().patient_id,
          tbCode: form.getValues().tb_code,
        },
      });
    }, 2000);
  };

  // Function to update form with side effects
  const updateFormWithSelections = () => {
    let sideEffectsString = selectedSideEffects.join(", ");
    if (selectedSideEffects.includes("Other") && otherSideEffect.trim()) {
      sideEffectsString = sideEffectsString.replace(
        "Other",
        `Other: ${otherSideEffect.trim()}`
      );
    }
    form.setValue("side_effects", sideEffectsString);

    // Auto-determine severity based on selections
    let autoSeverity: "Mild" | "Moderate" | "Severe" = "Mild";
    if (hasCriticalAdverseReactions()) {
      autoSeverity = "Severe";
    } else if (hasSevereAdverseReactions()) {
      autoSeverity = "Severe";
    } else if (
      selectedSideEffects.length > 2 &&
      !selectedSideEffects.includes("None")
    ) {
      autoSeverity = "Moderate";
    }
    form.setValue("severity", autoSeverity);
  };

  useEffect(() => {
    if (reaction) {
      setSelectedPatient({
        id: reaction.patient_ref.id,
        name: reaction.patient_name,
        tb_code: reaction.tb_code,
        isDeceased: false,
      });

      // Parse existing side effects if they exist
      if (reaction.reaction_description) {
        // Try to extract side effects from reaction_description
        // For backward compatibility, parse comma-separated effects
        const effects = reaction.reaction_description
          .split(", ")
          .map((s) => s.trim());
        setSelectedSideEffects(
          effects.filter((e) =>
            SIDE_EFFECTS_OPTIONS.some(
              (opt) => opt.value === e || opt.label === e
            )
          )
        );
      }

      form.reset({
        patient_id: reaction.patient_ref.id,
        tb_code: reaction.tb_code,
        medication_name: reaction.medication_name,
        reaction_description: reaction.reaction_description,
        side_effects: reaction.reaction_description || "",
        severity: reaction.severity,
        action_taken: reaction.action_taken || "",
        explanation_info: reaction.explanation_info || "",
      });
    } else {
      form.reset({
        patient_id: "",
        tb_code: "",
        medication_name: "",
        reaction_description: "",
        side_effects: "",
        severity: "Mild",
        action_taken: "",
        explanation_info: "",
      });
      setSelectedPatient(null);
      setSelectedSideEffects([]);
      setOtherSideEffect("");
    }
  }, [reaction, form]);

  // Effect to update form when side effects change
  useEffect(() => {
    updateFormWithSelections();
  }, [selectedSideEffects, otherSideEffect]);

  const onSubmitHandler = async (data: FormValues) => {
    if (!selectedPatient || !selectedPatient.id) {
      toast({
        title: "Patient Required",
        description: "Please select a patient.",
        variant: "destructive",
      });
      return;
    }
    if (!user?.uid) {
      toast({
        title: "Authentication Error",
        description: "User not logged in.",
        variant: "destructive",
      });
      return;
    }
    if (selectedPatient.isDeceased && !reaction?.id) {
      toast({
        title: "Action Prohibited",
        description:
          "Cannot report new adverse reaction for a deceased patient.",
        variant: "destructive",
      });
      return;
    }

    const patientIdForSubmission = selectedPatient.id;

    const submitData: AdverseReactionSubmitDataFromForm = {
      ...data,
      patient_ref: doc(db, COLLECTIONS.PATIENTS, patientIdForSubmission),
      reported_by: user ? doc(db, COLLECTIONS.USERS, user.uid) : null,
      reported_at: Timestamp.now(),
    };

    const mutationAction = reaction?.id
      ? updateAdverseReaction
      : createAdverseReaction;

    let payload: any;
    if (reaction?.id) {
      payload = {
        id: reaction.id,
        data: {
          medication_name: submitData.medication_name,
          reaction_description: submitData.reaction_description,
          severity: submitData.severity,
          action_taken: submitData.action_taken,
          explanation_info: submitData.explanation_info,
        },
      };
    } else {
      payload = submitData;
    }

    mutationAction.mutate(payload, {
      onSuccess: (createdOrUpdatedReactionId) => {
        toast({
          title: `Success: Adverse Reaction ${
            reaction?.id ? "Updated" : "Created"
          }`,
          description: `Reaction for patient ${selectedPatient.name} has been saved.`,
        });
        form.reset();
        setGeneratedInfo("");
        if (onSubmitSuccess) onSubmitSuccess();
        if (onSuccess) onSuccess(createdOrUpdatedReactionId as string);
        if (!reaction?.id) {
          navigate("/dashboard/adverse-reactions");
        }
      },
      onError: (error) => {
        toast({
          title: `Error: Could not ${
            reaction?.id ? "Update" : "Create"
          } Adverse Reaction`,
          description: error.message,
          variant: "destructive",
        });
      },
    });
  };

  const [generatedInfo, setGeneratedInfo] = useState(
    reaction?.explanation_info ?? ""
  );
  const [isGeneratingInfo, setIsGeneratingInfo] = useState(false);

  const handleGenerateInfo = async () => {
    if (!selectedPatient) {
      toast({
        title: "Patient Not Selected",
        description: "Please select a patient first.",
        variant: "destructive",
      });
      return;
    }
    setIsGeneratingInfo(true);
    setGeneratedInfo("");

    const currentValues = form.getValues();
    if (
      !currentValues.medication_name ||
      !currentValues.reaction_description ||
      !currentValues.severity
    ) {
      toast({
        title: "Missing Information",
        description:
          "Please fill in Medication, Reaction, and Severity before generating.",
      });
      setIsGeneratingInfo(false);
      return;
    }

    const prompt = `You are a helpful assistant providing general information about potential TB medication side effects for a healthcare provider to review.
Context:
- Medication Name: ${currentValues.medication_name}
- Reported Reaction: ${currentValues.reaction_description}
- Reported Severity: ${currentValues.severity}

Task: Generate brief, general information (around 60-80 words) about the reported reaction '${currentValues.reaction_description}' which can sometimes be associated with TB medications like '${currentValues.medication_name}'.
Explain briefly what the reaction is in simple terms. Mention the reported severity '${currentValues.severity}'.
Emphasize that the patient should always discuss concerns with their healthcare provider and that this information does not confirm the medication caused the reaction.
Do NOT give medical advice. Keep the tone informative and neutral for the healthcare provider.`;

    try {
      const response = await createGroqChatCompletion({
        model: "llama3-8b-8192",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.5,
        max_tokens: 180,
      });

      if (
        response.choices &&
        response.choices.length > 0 &&
        response.choices[0].message?.content
      ) {
        const aiText = response.choices[0].message.content.trim();
        setGeneratedInfo(aiText);
        form.setValue("explanation_info", aiText);
        toast({
          title: "Information Generated",
          description: "Review the generated text below.",
          duration: 2000,
        });
      } else {
        throw new Error("Groq API returned an empty response.");
      }
    } catch (error: any) {
      console.error("Error generating adverse reaction info:", error);
      toast({
        title: "Generation Failed",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
      setGeneratedInfo(
        "Error generating information. Please check logs or try again."
      );
    } finally {
      setIsGeneratingInfo(false);
    }
  };

  const handleCancel = () => {
    if (onCancel) onCancel();
    form.reset();
    setSelectedPatient(
      reaction
        ? {
            id: reaction.patient_ref.id,
            name: reaction.patient_name,
            tb_code: reaction.tb_code,
            isDeceased: false,
          }
        : null
    );
    setGeneratedInfo(reaction?.explanation_info ?? "");
  };

  const isSubmitting =
    createAdverseReaction.isPending || updateAdverseReaction.isPending;
  const currentPatientIsDeceased = selectedPatient?.isDeceased || false;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmitHandler)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>
              {reaction?.id ? "Edit" : "Report New"} Adverse Reaction
            </CardTitle>
            <CardDescription>
              {reaction?.id
                ? `Editing reaction for ${selectedPatient?.name || "patient"}.`
                : "Select a patient and describe the adverse reaction."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <FormField
              control={form.control}
              name="patient_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Patient</FormLabel>
                  <FormControl>
                    <EnhancedPatientSearch
                      onPatientSelect={async (patientId: string) => {
                        field.onChange(patientId);

                        if (patientId) {
                          try {
                            const patientDocRef = doc(
                              db,
                              COLLECTIONS.PATIENTS,
                              patientId
                            );
                            const patientDocSnap = await getDoc(patientDocRef);
                            if (patientDocSnap.exists()) {
                              console.log("patient found");
                              const patientData =
                                patientDocSnap.data() as Patient;
                              setSelectedPatient({
                                id: patientId,
                                name: `${patientData.first_name} ${patientData.last_name}`.trim(),
                                tb_code: patientData.tb_code,
                                isDeceased: patientData.status === "deceased",
                              });
                              form.setValue("tb_code", patientData.tb_code);
                            } else {
                              toast({
                                title: "Patient Not Founda",
                                description:
                                  "Could not find details for the selected patient.",
                                variant: "destructive",
                              });
                              setSelectedPatient(null);
                              form.setValue("tb_code", "");
                            }
                          } catch (error) {
                            console.error(
                              "Error fetching patient details:",
                              error
                            );
                            toast({
                              title: "Error Fetching Patient",
                              description:
                                "Failed to load details for the selected patient.",
                              variant: "destructive",
                            });
                            setSelectedPatient(null);
                            form.setValue("tb_code", "");
                          }
                        } else {
                          setSelectedPatient(null);
                          form.setValue("tb_code", "");
                          field.onChange("");
                        }
                      }}
                      selectedPatientId={field.value}
                    />
                  </FormControl>
                  <FormDescription>
                    {selectedPatient?.tb_code
                      ? `Selected: ${selectedPatient.name} (TB Code: ${
                          selectedPatient.tb_code
                        }) ${currentPatientIsDeceased ? "- DECEASED" : ""}`
                      : "Search and select the patient who experienced the reaction."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tb_code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>TB Code</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      readOnly
                      disabled
                      placeholder="TB Code (auto-filled once patient is selected)"
                    />
                  </FormControl>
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
                    <Input
                      placeholder="Enter medication name (e.g., Rifampicin)"
                      {...field}
                      disabled={
                        isSubmitting ||
                        (currentPatientIsDeceased && !reaction?.id)
                      }
                    />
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
                    <Textarea
                      placeholder="Describe the adverse reaction in detail (symptoms, onset, duration, etc.)"
                      {...field}
                      rows={4}
                      disabled={
                        isSubmitting ||
                        (currentPatientIsDeceased && !reaction?.id)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Critical Adverse Reactions Information */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span className="text-sm font-semibold text-amber-800">
                  Critical Adverse Reactions
                </span>
              </div>
              <p className="text-xs text-amber-700">
                Reactions marked with ⚠️ CRITICAL (Hearing problems, Vision
                changes) require immediate attention and specialist referral.
                These may indicate serious drug toxicity that could result in
                permanent damage if not addressed promptly.
              </p>
            </div>
            <FormField
              control={form.control}
              name="side_effects"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reported Side Effects</FormLabel>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-2">
                    {SIDE_EFFECTS_OPTIONS.map((effect) => (
                      <Button
                        key={effect.value}
                        type="button"
                        variant={
                          selectedSideEffects.includes(effect.value)
                            ? effect.critical
                              ? "destructive"
                              : "default"
                            : "outline"
                        }
                        onClick={() => {
                          let newEffects: string[];
                          if (effect.value === "None") {
                            if (selectedSideEffects.includes("None")) {
                              newEffects = []; // Deselect "None"
                            } else {
                              newEffects = ["None"]; // Select only "None"
                            }
                          } else {
                            // If other effect is clicked, deselect "None"
                            newEffects = selectedSideEffects.filter(
                              (s) => s !== "None"
                            );
                            if (newEffects.includes(effect.value)) {
                              newEffects = newEffects.filter(
                                (s) => s !== effect.value
                              ); // Deselect current
                            } else {
                              newEffects.push(effect.value); // Select current
                            }
                          }
                          setSelectedSideEffects(newEffects);
                        }}
                        className={`w-full justify-start text-left h-auto py-2 px-3 text-sm ${
                          effect.critical
                            ? selectedSideEffects.includes(effect.value)
                              ? "border-red-500 bg-red-600 text-white font-semibold"
                              : "border-red-300 hover:border-red-500 hover:bg-red-50 text-red-700 font-medium"
                            : ""
                        }`}
                        disabled={
                          isSubmitting ||
                          currentPatientIsDeceased ||
                          (effect.value !== "None" &&
                            selectedSideEffects.includes("None"))
                        }
                      >
                        {effect.label}
                      </Button>
                    ))}
                  </div>
                  {selectedSideEffects.includes("Other") &&
                    !selectedSideEffects.includes("None") && (
                      <FormControl>
                        <Textarea
                          placeholder="Describe other side effects"
                          value={otherSideEffect}
                          onChange={(e) => {
                            setOtherSideEffect(e.target.value);
                          }}
                          className="mt-2"
                          disabled={
                            isSubmitting ||
                            currentPatientIsDeceased ||
                            selectedSideEffects.includes("None")
                          }
                        />
                      </FormControl>
                    )}

                  {/* Adverse Reactions Meter */}
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-red-700">
                        Adverse Reactions Meter
                      </span>
                      <span className="text-xs text-red-500">
                        {selectedSideEffects.includes("None")
                          ? "0/9"
                          : `${
                              selectedSideEffects.filter((s) => s !== "Other")
                                .length
                            }/${SIDE_EFFECTS_OPTIONS.length - 2}`}{" "}
                        reactions
                      </span>
                    </div>
                    <Progress
                      value={
                        selectedSideEffects.includes("None")
                          ? 0
                          : (selectedSideEffects.filter((s) => s !== "Other")
                              .length /
                              (SIDE_EFFECTS_OPTIONS.length - 2)) *
                            100
                      }
                      className="w-full h-2"
                    />
                    <div className="flex justify-between text-xs text-red-400 mt-1">
                      <span>None</span>
                      <span>Moderate</span>
                      <span>Severe</span>
                    </div>
                    <p className="text-xs text-red-600 mt-1">
                      {selectedSideEffects.includes("None")
                        ? "No adverse reactions reported - Treatment well tolerated"
                        : selectedSideEffects.filter((s) => s !== "Other")
                            .length === 0
                        ? "No adverse reactions selected"
                        : selectedSideEffects.filter((s) => s !== "Other")
                            .length <= 2
                        ? "Mild adverse reactions - Continue monitoring"
                        : selectedSideEffects.filter((s) => s !== "Other")
                            .length <= 5
                        ? "Moderate adverse reactions - Consider dose adjustment"
                        : "Multiple adverse reactions - Review treatment regimen"}
                    </p>

                    {/* Severe Adverse Reaction Alert and Referral Button */}
                    {(hasSevereAdverseReactions() ||
                      hasCriticalAdverseReactions()) && (
                      <div className="mt-3 p-3 bg-red-100 border-2 border-red-300 rounded-lg">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-red-600" />
                            <span className="text-sm font-semibold text-red-800">
                              {hasCriticalAdverseReactions()
                                ? "CRITICAL"
                                : "SEVERE"}{" "}
                              Adverse Reactions Detected
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={handleAdverseReactionReferral}
                            disabled={isSubmitting || currentPatientIsDeceased}
                            className="text-xs px-3 py-1"
                          >
                            Refer to Specialist
                          </Button>
                        </div>
                        <p className="text-xs text-red-700 mt-2">
                          {hasCriticalAdverseReactions()
                            ? "Critical adverse reactions require immediate specialist evaluation and possible treatment modification."
                            : "Multiple adverse reactions detected. Consider specialist referral for treatment review."}
                        </p>
                      </div>
                    )}
                  </div>

                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="severity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Overall Severity Assessment</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      readOnly
                      disabled
                      placeholder="Auto-calculated based on selected reactions"
                      className="bg-muted"
                    />
                  </FormControl>
                  <FormDescription>
                    Severity is automatically determined based on the selected
                    adverse reactions above.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="action_taken"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Action Taken (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Describe any immediate actions taken (e.g., medication stopped, supportive care given)"
                      {...field}
                      rows={3}
                      disabled={
                        isSubmitting ||
                        (currentPatientIsDeceased && !reaction?.id)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {(user?.userType === "admin" ||
          user?.userType === "healthcare_worker") && (
          <Card className="mt-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-md font-semibold flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" /> AI Generated
                Information (For Review)
              </CardTitle>
              <CardDescription className="text-xs">
                Generate general information about the reported reaction. Always
                review and edit as necessary before saving.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateInfo}
                  disabled={
                    isGeneratingInfo ||
                    isSubmitting ||
                    !selectedPatient ||
                    currentPatientIsDeceased
                  }
                  className="w-full sm:w-auto"
                >
                  {isGeneratingInfo ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="mr-2 h-4 w-4" />
                  )}
                  {isGeneratingInfo
                    ? "Generating..."
                    : "Generate Background Info"}
                </Button>
                <FormField
                  control={form.control}
                  name="explanation_info"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">
                        AI Generated Explanation
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="AI-generated information will appear here. You can edit this text."
                          {...field}
                          rows={6}
                          className="text-sm bg-background"
                          disabled={isSubmitting || currentPatientIsDeceased}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end space-x-2 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting || isGeneratingInfo}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              isSubmitting ||
              isGeneratingInfo ||
              !selectedPatient ||
              (currentPatientIsDeceased && !reaction?.id)
            }
          >
            {isSubmitting || isGeneratingInfo ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : null}
            {isGeneratingInfo
              ? "Processing..."
              : reaction?.id
              ? "Update Reaction"
              : "Report Reaction"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
