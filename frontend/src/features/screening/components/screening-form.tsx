import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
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
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/use-auth";
import { useState, useEffect, useRef } from "react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  InfoIcon,
  AlertTriangle,
  ArrowRight,
  Loader2,
  MessageSquare,
  Send,
  UserX,
  Sparkles,
  Stethoscope,
  ClipboardCheck,
  Activity,
  Heart,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import Swal from "sweetalert2";
import { presumptiveTbMasterlistService } from "@/features/presumptive-tb-masterlist/services/presumptive-tb-masterlist-service";
import {
  doc,
  getDoc,
  getDocs,
  query,
  where,
  collection,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { toast } from "sonner";
import { useAutoFillTbCode } from "@/features/common/useAutoFillTbCode";
import { Patient } from "@/features/patient/patient-schema";
import { COLLECTIONS } from "@/lib/constants/collections";
import { sendSms } from "@/services/sms-service";
import { screeningSummaryMessage } from "@/services/sms-fixed-messages/messages";
import { patientNotificationService } from "@/services/patient-notification-service";
import { createGroqChatCompletion } from "@/services/groq-api-service";

// Improve the formatPhoneNumberToE164 function
const formatPhoneNumberToE164 = (phoneNumber: string): string => {
  if (!phoneNumber) return phoneNumber;

  console.log(`Formatting phone number: "${phoneNumber}"`);

  // Clean the number - remove spaces, dashes, etc.
  let cleaned = phoneNumber.replace(/\D/g, "");
  console.log(`Cleaned number: "${cleaned}", length: ${cleaned.length}`);

  // Handle different formats
  if (cleaned.startsWith("09") && cleaned.length === 11) {
    // Convert 09XXXXXXXXX to +639XXXXXXXX
    console.log("Detected 09XX format, converting to +639XX");
    return `+63${cleaned.substring(1)}`;
  }
  if (cleaned.startsWith("639") && cleaned.length === 12) {
    // Add + to 639XXXXXXXX
    console.log("Detected 639XX format, converting to +639XX");
    return `+${cleaned}`;
  }
  if (phoneNumber.startsWith("+") && cleaned.length === 12) {
    // Already in proper format, just clean it
    console.log("Detected +639XX format, keeping as is");
    return `+${cleaned}`;
  }

  // Special case - if it's exactly 10 digits, assume it's missing the country code
  if (cleaned.length === 10) {
    console.log(
      "Detected 10-digit number, assuming 9XX format, converting to +639XX"
    );
    return `+63${cleaned}`;
  }

  // Return original if no formatting rules matched
  console.log("No formatting rule matched, returning original");
  return phoneNumber;
};

const screeningFormSchema = z.object({
  tb_code: z.string().min(1, "TB Code is required"),
  has_cough: z.boolean().default(false),
  has_unexplained_fever: z.boolean().default(false),
  has_unexplained_weightloss: z.boolean().default(false),
  has_nightsweats: z.boolean().default(false),
  additional_info: z.string().min(1, "Additional information is required."),
  tb_classification: z.string().optional(),
  recommendations: z.array(z.string()).optional(),
});

type ScreeningFormValues = z.infer<typeof screeningFormSchema>;

interface SupplementaryUserData {
  id: string;
  contact_number?: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  suffix?: string;
}

interface ScreeningFormProps {
  onSubmit: (
    data: ScreeningFormValues,
    isUpdate?: boolean,
    existingDocId?: string
  ) => Promise<void>;
  isSubmitting?: boolean;
  patient: Patient | null;
  isPatientDeceased?: boolean;
  existingScreeningId?: string;
  isPrinting?: boolean;
}

export function ScreeningForm({
  onSubmit,
  isSubmitting,
  patient,
  isPatientDeceased = false,
  existingScreeningId,
  isPrinting = false,
}: ScreeningFormProps) {
  const { user } = useAuth();
  const [tbClassification, setTbClassification] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [isPresumptiveTB, setIsPresumptiveTB] = useState(false);
  const [isCreatingMasterlist, setIsCreatingMasterlist] = useState(false);
  const [isCheckingExisting, setIsCheckingExisting] = useState(false);
  const [supplementaryUserData, setSupplementaryUserData] =
    useState<SupplementaryUserData | null>(null);
  const [isLoadingSupplementaryData, setIsLoadingSupplementaryData] =
    useState(false);

  // State for AI Symptom Summary generation process
  const [isSummarizingSymptoms, setIsSummarizingSymptoms] = useState(false);

  // Ref for auto-resizing textarea
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Helper function to format complete patient name
  const getCompletePatientName = (): string => {
    // First try to get name from supplementary data (from user collection)
    if (supplementaryUserData) {
      const parts = [
        supplementaryUserData.first_name,
        supplementaryUserData.middle_name,
        supplementaryUserData.last_name,
        supplementaryUserData.suffix,
      ].filter(Boolean);

      if (parts.length > 0) {
        return parts.join(" ");
      }
    }

    // Fallback to patient data
    if (patient) {
      const parts = [
        patient.first_name,
        patient.middle_name,
        patient.last_name,
        patient.suffix,
      ].filter(Boolean);

      if (parts.length > 0) {
        return parts.join(" ");
      }
    }

    return "Patient Name Not Available";
  };

  // Helper function to format screening date
  const getScreeningDate = (): string => {
    const now = new Date();
    return now.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const form = useForm<ScreeningFormValues>({
    resolver: zodResolver(screeningFormSchema),
    defaultValues: {
      tb_code: patient?.tb_code || "",
      has_cough: false,
      has_unexplained_fever: false,
      has_unexplained_weightloss: false,
      has_nightsweats: false,
      additional_info: "",
      tb_classification: "",
      recommendations: [],
    },
  });

  useAutoFillTbCode({ form, patient });

  // Auto-resize textarea function
  const autoResizeTextarea = (textarea: HTMLTextAreaElement) => {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 300) + "px"; // Max height of 300px
  };

  // Effect to auto-resize when form value changes
  useEffect(() => {
    if (textareaRef.current) {
      autoResizeTextarea(textareaRef.current);
    }
  }, [form.watch("additional_info")]);

  const has_cough = form.watch("has_cough");
  const has_unexplained_fever = form.watch("has_unexplained_fever");
  const has_unexplained_weightloss = form.watch("has_unexplained_weightloss");
  const has_nightsweats = form.watch("has_nightsweats");

  useEffect(() => {
    const hasAnySymptomsChecked =
      has_cough ||
      has_unexplained_fever ||
      has_unexplained_weightloss ||
      has_nightsweats;

    setIsPresumptiveTB(hasAnySymptomsChecked);
    let currentClassification = "Needs Further Evaluation";
    let currentRecommendations: string[] = [
      "Record lab results using the system when available",
      "Monitor patient progress through monthly checkups",
      "Track patient timeline and status updates",
    ];

    if (hasAnySymptomsChecked) {
      currentClassification = "Presumptive TB";
      currentRecommendations = [
        "Add patient to Presumptive TB Masterlist",
        "Record GeneXpert results when available",
        "Create treatment plan if MTB detected with no rifampicin resistance",
        "Set up automated reminders and notifications",
        "Schedule follow-up appointments in the system",
      ];
      if (
        has_cough &&
        (has_unexplained_fever || has_unexplained_weightloss || has_nightsweats)
      ) {
        currentClassification = "High suspicion for TB";
        currentRecommendations.unshift(
          "Fast-track lab result recording and workflow progression"
        );
        currentRecommendations.push(
          "Monitor for rifampicin resistance to determine referral needs"
        );
      }
    }
    setTbClassification(currentClassification);
    setRecommendations(currentRecommendations);
    form.setValue("tb_classification", currentClassification);
    form.setValue("recommendations", currentRecommendations);
  }, [
    has_cough,
    has_unexplained_fever,
    has_unexplained_weightloss,
    has_nightsweats,
    form,
  ]);

  useEffect(() => {
    if (patient?.user_ref && !patient.contact_number) {
      setIsLoadingSupplementaryData(true);
      const fetchSuppUserData = async () => {
        try {
          const userDocRef = doc(db, COLLECTIONS.USERS, patient.user_ref.id);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const fetchedUser = userDocSnap.data();
            console.log(
              "Storing supplementary data with first_name:",
              fetchedUser.first_name
            );
            setSupplementaryUserData({
              id: userDocSnap.id,
              contact_number: fetchedUser.contact_number,
              first_name: fetchedUser.first_name,
              middle_name: fetchedUser.middle_name,
              last_name: fetchedUser.last_name,
              suffix: fetchedUser.suffix,
            });
          } else {
            console.error("User document not found for patient");
            toast.error("Patient's full contact details could not be loaded.");
          }
        } catch (error) {
          console.error("Error fetching supplementary user data:", error);
          toast.error("Failed to load patient's full contact details.");
        } finally {
          setIsLoadingSupplementaryData(false);
        }
      };
      fetchSuppUserData();
    } else if (patient) {
      console.log(
        "Patient already has contact_number:",
        patient.contact_number
      );
      console.log("Patient first_name:", patient.first_name);
      setIsLoadingSupplementaryData(false);
    } else {
      console.log("No patient data available yet");
      setIsLoadingSupplementaryData(false);
    }
  }, [patient?.user_ref, patient?.contact_number, patient?.first_name]);

  useEffect(() => {
    if (patient) {
      console.log("=== PATIENT DATA LOADED ===");
      console.log("Patient object:", patient);

      if (patient.user_ref) {
        // User reference exists, fetch full user data
        const fetchCompleteUserData = async () => {
          try {
            console.log("Fetching complete user data from:", patient.user_ref);
            const userDocRef = doc(db, COLLECTIONS.USERS, patient.user_ref.id);
            const userDocSnap = await getDoc(userDocRef);

            if (userDocSnap.exists()) {
              const userData = userDocSnap.data();
              console.log("Complete user data:", userData);
              console.log("User first_name:", userData.first_name);
              console.log("User contact_number:", userData.contact_number);
            } else {
              console.error("Referenced user document not found");
            }
          } catch (error) {
            console.error("Error fetching complete user data:", error);
          }
        };

        fetchCompleteUserData();
      } else {
        console.log("Patient has no user_ref");
      }
    }
  }, [patient]);

  // Add a new useEffect to update supplementary data with the complete user data
  useEffect(() => {
    // If we have patient data with a user_ref, fetch and store complete user data
    if (patient?.user_ref) {
      const fetchAndStoreUserData = async () => {
        try {
          console.log("Fetching and storing complete user data for SMS");
          const userDocRef = doc(db, COLLECTIONS.USERS, patient.user_ref.id);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            console.log("Got complete user data for SMS:", userData);

            // Store both the patient and user data in supplementary data
            setSupplementaryUserData({
              id: userDocSnap.id,
              contact_number: userData.contact_number || patient.contact_number,
              first_name: userData.first_name || patient.first_name,
              middle_name: userData.middle_name,
              last_name: userData.last_name,
              suffix: userData.suffix,
            });

            console.log(
              "Updated supplementary data with user first_name:",
              userData.first_name
            );
          }
        } catch (error) {
          console.error(
            "Error updating supplementary data with user data:",
            error
          );
        }
      };

      fetchAndStoreUserData();
    }
  }, [patient]);

  useEffect(() => {
    if (existingScreeningId) {
      const fetchScreeningData = async () => {
        try {
          const screeningDocRef = doc(
            db,
            COLLECTIONS.SCREENING,
            existingScreeningId
          );
          const screeningDocSnap = await getDoc(screeningDocRef);
          if (screeningDocSnap.exists()) {
            const screeningData =
              screeningDocSnap.data() as ScreeningFormValues;
            form.reset(screeningData);
            setTbClassification(screeningData.tb_classification || null);
            setRecommendations(screeningData.recommendations || []);
            setIsPresumptiveTB(
              screeningData.has_cough ||
                screeningData.has_unexplained_fever ||
                screeningData.has_unexplained_weightloss ||
                screeningData.has_nightsweats ||
                false
            );
          } else {
            toast.error("Screening record not found.");
          }
        } catch (error) {
          console.error("Error fetching screening data:", error);
          toast.error("Failed to load existing screening data.");
        }
      };
      fetchScreeningData();
    }
  }, [existingScreeningId, form]);

  const handleGenerateSymptomSummary = async () => {
    setIsSummarizingSymptoms(true);

    const symptoms: string[] = [];
    if (form.getValues("has_cough")) symptoms.push("cough");
    if (form.getValues("has_unexplained_fever"))
      symptoms.push("unexplained fever");
    if (form.getValues("has_unexplained_weightloss"))
      symptoms.push("unexplained weight loss");
    if (form.getValues("has_nightsweats")) symptoms.push("night sweats");

    if (symptoms.length === 0) {
      const noSymptomsMessage =
        "No TB symptoms selected. Pilly AI workflow recommendations require symptom data to generate system-specific guidance.";
      toast.info(noSymptomsMessage);
      setIsSummarizingSymptoms(false);
      return;
    }

    const systemMessage =
      "You are Pilly AI for the TB treatment system. Write one simple paragraph summarizing the patient's symptoms and the specific workflow steps: automatically adding to Presumptive TB Masterlist, awaiting GeneXpert results to check for rifampicin resistance, creating treatment plans only if MTB detected without resistance, or referring to DR-TB center if resistance found. Keep it concise and specific to the system workflow.";
    const userPrompt = `Patient presents with TB symptoms: ${symptoms.join(
      ", "
    )}. Summarize symptoms and explain the automated workflow steps that will follow.`;

    try {
      const response = await createGroqChatCompletion({
        model: "llama3-8b-8192",
        messages: [
          { role: "system", content: systemMessage },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: 150,
      });

      if (response.choices && response.choices.length > 0) {
        const aiOutput = response.choices[0].message.content.trim();

        const currentAdditionalInfo = form.getValues("additional_info") || "";
        const newAdditionalInfo =
          currentAdditionalInfo +
          (currentAdditionalInfo ? "\n\n" : "") +
          aiOutput;
        form.setValue("additional_info", newAdditionalInfo, {
          shouldValidate: true,
        });
        toast.success(
          "Pilly AI generated text added to Additional Information."
        );
      } else {
        toast.error("Pilly AI did not return a response. Please try again.");
      }
    } catch (error) {
      console.error("Error generating Pilly AI output:", error);
      const errorMessage =
        error instanceof Error ? error.message : "An unknown error occurred.";
      toast.error("Failed to generate Pilly AI output: " + errorMessage);
    } finally {
      setIsSummarizingSymptoms(false);
    }
  };

  const handleSubmit = async (data: ScreeningFormValues) => {
    console.log("=== SCREENING FORM SUBMISSION STARTED ===");
    console.log("Data being submitted:", data);
    console.log("User:", user);
    console.log("Patient:", patient);

    if (isPatientDeceased && !existingScreeningId) {
      await Swal.fire({
        icon: "error",
        title: "Patient Deceased",
        text: "Cannot submit new screening for a deceased patient.",
        allowOutsideClick: false,
        allowEscapeKey: false,
        backdrop: `
          rgba(0,0,0,0.4)
          center
          no-repeat
        `,
        confirmButtonColor: "#dc2626",
        customClass: {
          popup: "rounded-lg",
          title: "text-lg font-semibold",
          htmlContainer: "text-sm text-gray-600",
        },
      });
      console.log("Submission blocked: patient is deceased");
      return;
    }

    // Show confirmation dialog before submission
    const symptoms = [];
    if (data.has_cough) symptoms.push("Cough");
    if (data.has_unexplained_fever) symptoms.push("Unexplained Fever");
    if (data.has_unexplained_weightloss)
      symptoms.push("Unexplained Weight Loss");
    if (data.has_nightsweats) symptoms.push("Night Sweats");

    const confirmationResult = await Swal.fire({
      icon: isPresumptiveTB ? "warning" : "question",
      title: `Confirm ${existingScreeningId ? "Update" : "Submission"}`,
      html: `
        <div class="text-left space-y-3">
          <div class="bg-gray-50 p-3 rounded-lg">
            <p class="font-semibold text-gray-800 mb-2">Patient Information:</p>
            <p class="text-sm"><strong>Name:</strong> ${getCompletePatientName()}</p>
            <p class="text-sm"><strong>TB Code:</strong> ${data.tb_code}</p>
            <p class="text-sm"><strong>Screening Date:</strong> ${getScreeningDate()}</p>
          </div>
          
          <div class="bg-blue-50 p-3 rounded-lg">
            <p class="font-semibold text-blue-800 mb-2">Symptoms Selected:</p>
            ${
              symptoms.length > 0
                ? `<ul class="text-sm list-disc list-inside space-y-1">${symptoms
                    .map((s) => `<li>${s}</li>`)
                    .join("")}</ul>`
                : '<p class="text-sm text-gray-600">No symptoms selected</p>'
            }
          </div>
          
          <div class="bg-${
            isPresumptiveTB ? "amber" : "green"
          }-50 p-3 rounded-lg">
            <p class="font-semibold text-${
              isPresumptiveTB ? "amber" : "green"
            }-800 mb-2">Classification:</p>
            <p class="text-sm font-medium">${tbClassification}</p>
            ${
              isPresumptiveTB
                ? '<p class="text-xs text-amber-600 mt-1">⚠️ Patient will be added to Presumptive TB Masterlist</p>'
                : '<p class="text-xs text-green-600 mt-1">✓ Further evaluation recommended</p>'
            }
          </div>
          
          ${
            data.additional_info
              ? `<div class="bg-purple-50 p-3 rounded-lg">
                <p class="font-semibold text-purple-800 mb-2">Additional Information:</p>
                <div class="text-sm text-gray-700 max-h-32 overflow-y-auto bg-white p-2 rounded border" style="white-space: pre-wrap;">${data.additional_info}</div>
               </div>`
              : ""
          }
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: existingScreeningId
        ? "Update Screening"
        : "Submit Screening",
      cancelButtonText: "Review Again",
      confirmButtonColor: isPresumptiveTB ? "#f59e0b" : "#059669",
      cancelButtonColor: "#6b7280",
      allowOutsideClick: false,
      allowEscapeKey: false,
      backdrop: `
        rgba(0,0,0,0.5)
        center
        no-repeat
      `,
      customClass: {
        popup: "rounded-lg max-w-2xl w-full",
        title: "text-lg font-semibold",
        htmlContainer: "text-sm",
        confirmButton: "font-medium",
        cancelButton: "font-medium",
      },
      width: "800px",
    });

    if (!confirmationResult.isConfirmed) {
      console.log("User cancelled submission");
      return;
    }

    // Show loading dialog with real-time updates
    const loadingDialog = Swal.fire({
      title: "Processing Screening...",
      html: `
        <div class="text-left space-y-3">
          <div class="flex items-center gap-3 p-3 rounded-lg bg-blue-50">
            <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
            <div>
              <p class="font-medium text-blue-800" id="current-step">Initializing submission...</p>
              <p class="text-xs text-blue-600" id="step-details">Preparing patient data</p>
            </div>
          </div>
          
          <div class="space-y-2">
            <div class="flex items-center gap-2 text-sm" id="step-validation">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Validating patient data</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-healthcare-worker">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Verifying healthcare worker</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-existing">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Checking existing records</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-masterlist" ${
              !isPresumptiveTB ? 'style="display:none"' : ""
            }>
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Adding to TB Masterlist</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-submission">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Submitting screening data</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-notifications">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Sending notifications</span>
            </div>
          </div>
        </div>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      backdrop: `
        rgba(0,0,0,0.6)
        center
        no-repeat
      `,
      showConfirmButton: false,
      customClass: {
        popup: "rounded-lg max-w-lg",
        title: "text-lg font-semibold",
        htmlContainer: "text-sm",
      },
    });

    // Helper function to update step status
    const updateStep = (
      stepId: string,
      status: "current" | "completed" | "error",
      message?: string
    ) => {
      const stepElement = document.getElementById(stepId);
      const circle = stepElement?.querySelector("div");
      const text = stepElement?.querySelector("span");

      if (circle && text) {
        if (status === "current") {
          circle.className =
            "w-4 h-4 rounded-full border-2 border-blue-500 bg-blue-100 animate-pulse";
          text.className = "text-blue-700 font-medium";
        } else if (status === "completed") {
          circle.className =
            "w-4 h-4 rounded-full bg-green-500 flex items-center justify-center";
          circle.innerHTML =
            '<svg class="w-2 h-2 text-white" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"></path></svg>';
          text.className = "text-green-700";
        } else if (status === "error") {
          circle.className =
            "w-4 h-4 rounded-full bg-red-500 flex items-center justify-center";
          circle.innerHTML =
            '<svg class="w-2 h-2 text-white" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"></path></svg>';
          text.className = "text-red-700";
        }

        if (message) {
          text.textContent = message;
        }
      }
    };

    // Helper function to update main status
    const updateMainStatus = (title: string, details: string) => {
      const titleElement = document.getElementById("current-step");
      const detailsElement = document.getElementById("step-details");
      if (titleElement) titleElement.textContent = title;
      if (detailsElement) detailsElement.textContent = details;
    };

    try {
      // Step 1: Validate data
      updateStep("step-validation", "current");
      updateMainStatus(
        "Validating Data...",
        "Checking patient and user information"
      );

      await new Promise((resolve) => setTimeout(resolve, 500)); // Small delay for UX

      if (!user || !patient) {
        updateStep("step-validation", "error", "Missing patient or user data");
        throw new Error("User or patient data is missing. Cannot submit.");
      }
      if (!user.uid) {
        updateStep("step-validation", "error", "User ID not found");
        throw new Error("User ID is undefined. Cannot submit.");
      }

      updateStep("step-validation", "completed", "Data validation successful");

      // Step 2: Check existing records
      updateStep("step-existing", "current");
      updateMainStatus(
        "Checking Records...",
        "Looking for existing screening data"
      );

      setIsCheckingExisting(true);
      let isUpdateOperation = false;
      let docIdToUpdate = existingScreeningId || "";

      const screeningRef = collection(db, COLLECTIONS.SCREENING);
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patient.id);

      if (!existingScreeningId) {
        const q = query(
          screeningRef,
          where("patient_ref", "==", patientDocRef),
          where("tb_code", "==", data.tb_code)
        );
        const existingScreenings = await getDocs(q);
        if (!existingScreenings.empty) {
          docIdToUpdate = existingScreenings.docs[0].id;
          isUpdateOperation = true;
          updateMainStatus(
            "Existing Record Found",
            `Will update record ${docIdToUpdate.slice(0, 8)}...`
          );
        }
      } else {
        isUpdateOperation = true;
      }

      updateStep(
        "step-existing",
        "completed",
        isUpdateOperation
          ? "Will update existing record"
          : "Creating new record"
      );

      // Step 3: Verify healthcare worker
      updateStep("step-healthcare-worker", "current");
      updateMainStatus(
        "Verifying Healthcare Worker...",
        "Checking permissions and profile"
      );

      const userRef = doc(db, COLLECTIONS.USERS, user.uid);
      let healthcareWorkerRef;

      console.log("=== HEALTHCARE WORKER LOOKUP DEBUG ===");
      console.log("Looking for healthcare worker with user_ref:", user.uid);
      console.log("User document reference:", userRef);
      console.log("Using collection:", COLLECTIONS.HEALTHCARE_WORKER);

      const healthcareWorkerQuery = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        where("user_ref", "==", userRef)
      );
      console.log("Healthcare worker query created");

      const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);
      console.log("Query executed, empty?", healthcareWorkerSnapshot.empty);
      console.log("Documents found:", healthcareWorkerSnapshot.docs.length);

      if (healthcareWorkerSnapshot.empty) {
        console.error(
          "Healthcare worker document not found for user:",
          user.uid
        );
        console.error("User ref path:", userRef.path);
        updateStep(
          "step-healthcare-worker",
          "error",
          "Healthcare worker profile not found"
        );
        throw new Error(
          "Healthcare worker profile not found. Please contact support."
        );
      }

      const healthcareWorkerDoc = healthcareWorkerSnapshot.docs[0];
      const healthcareWorkerDocId = healthcareWorkerDoc.id;
      const healthcareWorkerData = healthcareWorkerDoc.data();

      console.log("Healthcare worker found:");
      console.log("- Document ID:", healthcareWorkerDocId);
      console.log("- Document data:", healthcareWorkerData);

      // Create reference using the healthcare worker's document ID
      healthcareWorkerRef = doc(
        db,
        COLLECTIONS.HEALTHCARE_WORKER,
        healthcareWorkerDocId
      );
      console.log(
        "Healthcare worker reference created:",
        healthcareWorkerRef.path
      );

      updateStep(
        "step-healthcare-worker",
        "completed",
        "Healthcare worker verified"
      );

      const submitData = {
        ...data,
        patient_ref: patientDocRef,
        healthcare_worker_ref: healthcareWorkerRef,
        tb_classification: tbClassification,
        recommendations: recommendations,
        is_presumptive_tb: isPresumptiveTB,
      };

      if (isPresumptiveTB) {
        // Step 4: Add to TB Masterlist (only if presumptive TB)
        updateStep("step-masterlist", "current");
        updateMainStatus(
          "Adding to TB Masterlist...",
          "Creating presumptive TB record"
        );

        setIsCreatingMasterlist(true);

        try {
          const patientFullDoc = await getDoc(patientDocRef);
          if (!patientFullDoc.exists()) {
            updateStep(
              "step-masterlist",
              "error",
              "Patient document not found"
            );
            throw new Error("Patient document not found for masterlist.");
          }
          const patientDataForMasterlist = patientFullDoc.data() as Patient;

          if (!patientDataForMasterlist.user_ref) {
            toast.error(
              "Patient user reference not found for masterlist details.",
              {
                className:
                  "max-w-[90vw] break-words text-sm sm:text-base p-3 sm:p-4",
              }
            );
            setIsCreatingMasterlist(false);
            setIsCheckingExisting(false);
            return;
          }
          const userFullDoc = await getDoc(patientDataForMasterlist.user_ref);
          if (!userFullDoc.exists()) {
            toast.error("User document not found for masterlist details.", {
              className:
                "max-w-[90vw] break-words text-sm sm:text-base p-3 sm:p-4",
            });
            setIsCreatingMasterlist(false);
            setIsCheckingExisting(false);
            return;
          }

          interface UserMasterlistData {
            first_name?: string;
            middle_name?: string;
            last_name?: string;
            suffix?: string;
            sex?: string;
            birth_date?: any;
            house_no?: string;
            street?: string;
            barangay?: string;
            city?: string;
            province?: string;
            contact_number?: string;
          }
          const fetchedUserDataForMasterlist =
            userFullDoc.data() as UserMasterlistData;

          let age = 0;
          if (fetchedUserDataForMasterlist.birth_date) {
            const birthDate = fetchedUserDataForMasterlist.birth_date.toDate
              ? fetchedUserDataForMasterlist.birth_date.toDate()
              : new Date(fetchedUserDataForMasterlist.birth_date);
            const today = new Date();
            age = today.getFullYear() - birthDate.getFullYear();
            const monthDiff = today.getMonth() - birthDate.getMonth();
            if (
              monthDiff < 0 ||
              (monthDiff === 0 && today.getDate() < birthDate.getDate())
            )
              age--;
          }

          const patientName = `${
            fetchedUserDataForMasterlist.first_name || ""
          } ${fetchedUserDataForMasterlist.middle_name || ""} ${
            fetchedUserDataForMasterlist.last_name || ""
          } ${fetchedUserDataForMasterlist.suffix || ""}`
            .replace(/\s+/g, " ")
            .trim();
          const address = [
            fetchedUserDataForMasterlist.house_no,
            fetchedUserDataForMasterlist.street,
            fetchedUserDataForMasterlist.barangay,
            fetchedUserDataForMasterlist.city,
            fetchedUserDataForMasterlist.province,
          ]
            .filter(Boolean)
            .join(", ");

          const masterlistEntry = {
            patient_name: patientName,
            age: age,
            sex: fetchedUserDataForMasterlist.sex || "",
            address: address,
            contact_number:
              fetchedUserDataForMasterlist.contact_number ||
              patient.contact_number ||
              "",
            screening_date: new Date(),
            symptoms: {
              cough: data.has_cough,
              fever: data.has_unexplained_fever,
              weight_loss: data.has_unexplained_weightloss,
              night_sweats: data.has_nightsweats,
              other: data.additional_info || "",
            },
            chest_xray_done: false,
            genexpert_done: false,
            smear_microscopy_done: false,
            final_diagnosis: "Pending",
            referred_for_treatment: false,
            healthcare_worker_ref: submitData.healthcare_worker_ref,
            patient_ref: submitData.patient_ref,
            workflow_status: "new",
            tb_code: data.tb_code,
            referral_source: "TB Screening Form",
          };

          if (
            !masterlistEntry.patient_name ||
            !masterlistEntry.age ||
            !masterlistEntry.sex ||
            !masterlistEntry.address
          ) {
            toast.error(
              "Missing critical patient details for Presumptive TB Masterlist.",
              {
                description: "Name, age, sex, or address is incomplete.",
                className:
                  "max-w-[90vw] break-words text-sm sm:text-base p-3 sm:p-4",
              }
            );
            setIsCreatingMasterlist(false);
            setIsCheckingExisting(false);
            return;
          }

          await presumptiveTbMasterlistService.createPresumptiveTBRecord(
            masterlistEntry,
            user.uid
          );

          updateStep(
            "step-masterlist",
            "completed",
            "Added to TB Masterlist successfully"
          );
        } catch (error) {
          console.error(
            "Error creating/updating presumptive TB masterlist entry:",
            error
          );
          updateStep(
            "step-masterlist",
            "error",
            "Failed to add to TB Masterlist"
          );
          throw error;
        } finally {
          setIsCreatingMasterlist(false);
        }
      }

      // Step 5: Submit screening data
      updateStep("step-submission", "current");
      updateMainStatus(
        "Submitting Screening...",
        "Saving screening data to database"
      );

      await onSubmit(submitData, isUpdateOperation, docIdToUpdate);

      updateStep(
        "step-submission",
        "completed",
        "Screening data saved successfully"
      );

      // Step 6: Send notifications
      updateStep("step-notifications", "current");
      updateMainStatus(
        "Sending Notifications...",
        "Preparing SMS and in-app notifications"
      );

      console.log("=== SCREENING SUBMITTED, ATTEMPTING SMS ===");
      let contactForSms =
        patient?.contact_number || supplementaryUserData?.contact_number;
      const nameForSms =
        patient?.first_name || supplementaryUserData?.first_name;

      console.log("=== SMS PREPARATION ===");
      console.log("Patient object:", patient);
      console.log("Supplementary data:", supplementaryUserData);
      console.log("Contact for SMS:", contactForSms);
      console.log("Name for SMS:", nameForSms);

      if (contactForSms && nameForSms) {
        console.log("Raw phone number before formatting:", contactForSms);
        const formattedContact = formatPhoneNumberToE164(contactForSms);
        console.log("Formatted phone number (E.164):", formattedContact);

        toast.loading("Sending SMS summary to patient...", {
          id: "sms-sending",
        });

        const smsTxt = screeningSummaryMessage(
          nameForSms,
          tbClassification,
          {
            cough: data.has_cough,
            fever: data.has_unexplained_fever,
            weightLoss: data.has_unexplained_weightloss,
            nightSweats: data.has_nightsweats,
          },
          recommendations
        );
        console.log("SMS text content:", smsTxt);

        try {
          console.log("Attempting to send screening SMS to:", formattedContact);
          const apiKey = import.meta.env.VITE_TEXTBEE_APIKEY;
          const deviceId = import.meta.env.VITE_TEXTBEE_DEV_ID;
          console.log("TextBee API Key available:", !!apiKey, typeof apiKey);
          console.log(
            "TextBee Device ID available:",
            !!deviceId,
            typeof deviceId
          );

          if (!apiKey || !deviceId) {
            console.error("SMS SENDING ERROR: Missing TextBee credentials");
            throw new Error(
              "TextBee credentials not configured. SMS cannot be sent."
            );
          }

          const smsResponse = await sendSms({
            recipients: [formattedContact],
            message: smsTxt,
          });
          console.log("SMS response:", smsResponse);
          toast.success("Screening summary sent via SMS.", {
            icon: <Send className="h-4 w-4" />,
            id: "sms-sending",
            className:
              "max-w-[90vw] break-words text-sm sm:text-base p-3 sm:p-4",
          });
        } catch (smsError) {
          console.error("SMS SENDING ERROR:", smsError);
          let errorDescription = "Please inform patient manually.";
          if (smsError instanceof Error) {
            if (smsError.message.includes("credentials")) {
              errorDescription =
                "SMS service not properly configured. Missing API credentials.";
            } else if (smsError.message.includes("network")) {
              errorDescription = "Network error while contacting SMS service.";
            } else {
              errorDescription = smsError.message;
            }
          }
          toast.error("Failed to send SMS summary.", {
            description: errorDescription,
            icon: <MessageSquare className="h-4 w-4" />,
            id: "sms-sending",
            className:
              "max-w-[90vw] break-words text-sm sm:text-base p-3 sm:p-4",
          });
        }

        if (nameForSms) {
          try {
            await patientNotificationService.createPatientNotification({
              patient_ref: submitData.patient_ref,
              tb_code: data.tb_code,
              notification_type: "screening_summary",
              notification_msg: smsTxt,
              trigger_source: "screening-form",
              notification_isRead: false,
            });
            console.log(
              "In-app screening summary notification created for patient:",
              patient.id
            );
          } catch (notificationError) {
            console.error(
              "Failed to create in-app screening summary notification:",
              notificationError
            );
            toast.warning(
              "Screening submitted, but failed to create in-app notification."
            );
          }
        } else {
          console.warn(
            "Skipping in-app notification for screening due to missing patient name for SMS content generation."
          );
        }
      } else if (patient) {
        console.log("SMS not sent - missing data for contact or name.");
        updateMainStatus(
          "Notifications Complete",
          "SMS not sent - missing contact info"
        );
      }

      updateStep("step-notifications", "completed", "Notifications processed");

      // Close the loading dialog
      Swal.close();

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      if (!isUpdateOperation) {
        await Swal.fire({
          icon: "success",
          title: "Screening Submitted Successfully!",
          html: `
            <div class="text-sm text-gray-600 space-y-2">
              <p><strong>TB Classification:</strong> ${tbClassification}</p>
              <p><strong>Patient:</strong> ${getCompletePatientName()}</p>
              <p><strong>Screening Date:</strong> ${getScreeningDate()}</p>
              <p class="text-green-600">Form has been reset for the next patient</p>
            </div>
          `,
          allowOutsideClick: false,
          allowEscapeKey: false,
          backdrop: `
            rgba(0,0,0,0.4)
            center
            no-repeat
          `,
          confirmButtonColor: "#059669",
          confirmButtonText: "Continue",
          customClass: {
            popup: "rounded-lg",
            title: "text-lg font-semibold text-green-700",
            htmlContainer: "text-sm",
          },
        });
        form.reset({
          tb_code: patient?.tb_code || "",
          has_cough: false,
          has_unexplained_fever: false,
          has_unexplained_weightloss: false,
          has_nightsweats: false,
          additional_info: "",
        });
      } else {
        await Swal.fire({
          icon: "success",
          title: "Screening Updated Successfully!",
          html: `
            <div class="text-sm text-gray-600 space-y-2">
              <p><strong>TB Classification:</strong> ${tbClassification}</p>
              <p><strong>Patient:</strong> ${getCompletePatientName()}</p>
              <p><strong>Screening Date:</strong> ${getScreeningDate()}</p>
              <p class="text-blue-600">Screening record has been updated</p>
            </div>
          `,
          allowOutsideClick: false,
          allowEscapeKey: false,
          backdrop: `
            rgba(0,0,0,0.4)
            center
            no-repeat
          `,
          confirmButtonColor: "#2563eb",
          confirmButtonText: "Continue",
          customClass: {
            popup: "rounded-lg",
            title: "text-lg font-semibold text-blue-700",
            htmlContainer: "text-sm",
          },
        });
      }
    } catch (error) {
      console.error("Error during screening submission process:", error);

      // Close the loading dialog first
      Swal.close();

      // Small delay before showing error
      await new Promise((resolve) => setTimeout(resolve, 200));

      await Swal.fire({
        icon: "error",
        title: "Screening Submission Failed",
        html: `
          <div class="text-sm text-gray-600 space-y-2">
            <p class="text-red-600">An error occurred while processing the screening</p>
            <p><strong>Error details:</strong></p>
            <p class="bg-gray-100 p-2 rounded text-xs font-mono">${
              error instanceof Error
                ? error.message
                : "An unknown error occurred."
            }</p>
            <p class="text-gray-500">Please try again or contact support if the problem persists.</p>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        backdrop: `
          rgba(0,0,0,0.5)
          center
          no-repeat
        `,
        confirmButtonColor: "#dc2626",
        confirmButtonText: "Try Again",
        customClass: {
          popup: "rounded-lg",
          title: "text-lg font-semibold text-red-700",
          htmlContainer: "text-sm",
        },
      });
    } finally {
      setIsCheckingExisting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
        {isPatientDeceased && (
          <Card
            className={`border-red-200 dark:border-red-800 bg-gradient-to-r from-red-50 to-rose-50 dark:from-red-950 dark:to-rose-950 ${
              isPrinting ? "print-hidden" : ""
            }`}
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-300">
                <UserX className="h-5 w-5" />
                Patient Deceased
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Alert
                variant="destructive"
                className="border-red-300 dark:border-red-700"
              >
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Read-Only Form</AlertTitle>
                <AlertDescription>
                  This patient is marked as deceased. The screening form is
                  read-only and cannot be submitted for new records.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        )}

        <Card className="bg-gradient-to-r from-purple-50 to-violet-50 dark:from-purple-950 dark:to-violet-950">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <InfoIcon className="h-5 w-5 text-purple-600" />
              Patient Information
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="tb_code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2 font-medium">
                    TB Code
                    <Badge variant="secondary" className="text-xs">
                      Auto-assigned
                    </Badge>
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="TB Code will be auto-assigned"
                      {...field}
                      disabled={true}
                      className="bg-gray-50 dark:bg-gray-900 border-purple-200 dark:border-purple-800"
                    />
                  </FormControl>
                  <FormDescription className="text-xs text-muted-foreground">
                    This unique identifier is automatically generated for the
                    patient
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card
          className={`${
            isPrinting
              ? "border-0 shadow-none"
              : "bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950"
          }`}
        >
          <CardHeader className={isPrinting ? "pb-2" : ""}>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Stethoscope className="h-5 w-5 text-blue-600" />
              TB Symptoms Assessment
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Check all symptoms that the patient is currently experiencing
            </p>
          </CardHeader>
          <CardContent className={isPrinting ? "pt-0" : ""}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="has_cough"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-lg bg-white dark:bg-gray-900 p-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          form.setValue("additional_info", "");
                        }}
                        disabled={
                          isPatientDeceased || isSubmitting || isPrinting
                        }
                        className="mt-1"
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none flex-1">
                      <FormLabel className="flex items-center gap-2 font-medium">
                        <Activity className="h-4 w-4 text-red-500" />
                        Cough (any duration)
                      </FormLabel>
                      <FormDescription
                        className={`text-xs ${
                          isPrinting ? "print-hidden" : ""
                        }`}
                      >
                        Persistent or recent cough, regardless of duration
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="has_unexplained_fever"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-lg bg-white dark:bg-gray-900 p-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          form.setValue("additional_info", "");
                        }}
                        disabled={
                          isPatientDeceased || isSubmitting || isPrinting
                        }
                        className="mt-1"
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none flex-1">
                      <FormLabel className="flex items-center gap-2 font-medium">
                        <Heart className="h-4 w-4 text-orange-500" />
                        Unexplained Fever
                      </FormLabel>
                      <FormDescription
                        className={`text-xs ${
                          isPrinting ? "print-hidden" : ""
                        }`}
                      >
                        Fever without a clear identifiable cause
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="has_unexplained_weightloss"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-lg bg-white dark:bg-gray-900 p-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          form.setValue("additional_info", "");
                        }}
                        disabled={
                          isPatientDeceased || isSubmitting || isPrinting
                        }
                        className="mt-1"
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none flex-1">
                      <FormLabel className="flex items-center gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4 text-yellow-500" />
                        Unexplained Weight Loss
                      </FormLabel>
                      <FormDescription
                        className={`text-xs ${
                          isPrinting ? "print-hidden" : ""
                        }`}
                      >
                        Unintentional weight loss without known cause
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="has_nightsweats"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-lg bg-white dark:bg-gray-900 p-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          form.setValue("additional_info", "");
                        }}
                        disabled={
                          isPatientDeceased || isSubmitting || isPrinting
                        }
                        className="mt-1"
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none flex-1">
                      <FormLabel className="flex items-center gap-2 font-medium">
                        <InfoIcon className="h-4 w-4 text-blue-500" />
                        Night Sweats
                      </FormLabel>
                      <FormDescription
                        className={`text-xs ${
                          isPrinting ? "print-hidden" : ""
                        }`}
                      >
                        Excessive sweating during sleep that soaks bedding
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-950">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ClipboardCheck className="h-5 w-5 text-green-600" />
              Additional Information
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Include any other symptoms, contact history, or relevant medical
              conditions
            </p>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="additional_info"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Textarea
                      ref={textareaRef}
                      placeholder="Enter any other relevant information or observations...\n\nPilly AI-generated content will be appended here automatically."
                      className="resize-none min-h-[120px] max-h-[300px] overflow-y-auto bg-white dark:bg-gray-900 border-2 focus:border-green-300 dark:focus:border-green-700"
                      {...field}
                      disabled={isPatientDeceased || isSubmitting || isPrinting}
                      onInput={(e) => {
                        const target = e.target as HTMLTextAreaElement;
                        autoResizeTextarea(target);
                      }}
                    />
                  </FormControl>
                  <div className="flex flex-col sm:flex-row gap-2 mt-3">
                    <Button
                      type="button"
                      onClick={handleGenerateSymptomSummary}
                      disabled={
                        isSummarizingSymptoms ||
                        isSubmitting ||
                        isPatientDeceased ||
                        isPrinting
                      }
                      variant="outline"
                      size="sm"
                      className="bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900 dark:to-pink-900 border-purple-300 dark:border-purple-700 hover:from-purple-200 hover:to-pink-200 dark:hover:from-purple-800 dark:hover:to-pink-800"
                    >
                      {isSummarizingSymptoms ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Generating AI Summary...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-2 h-4 w-4" />
                          Generate Pilly AI Summary
                        </>
                      )}
                    </Button>
                    <div className="text-xs text-muted-foreground flex items-center">
                      <InfoIcon className="h-3 w-3 mr-1" />
                      AI-generated content will be added to the text above
                    </div>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card
          className={`${
            isPrinting
              ? "print-hidden border-0 shadow-none"
              : `bg-gradient-to-r ${
                  isPresumptiveTB
                    ? "from-amber-50 to-orange-50 dark:from-amber-950 dark:to-orange-950"
                    : "from-blue-50 to-cyan-50 dark:from-blue-950 dark:to-cyan-950"
                }`
          }`}
        >
          <CardHeader className={isPrinting ? "pb-2" : ""}>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                {isPresumptiveTB ? (
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-blue-600" />
                )}
                TB Classification Result
              </CardTitle>
              <Badge
                variant={isPresumptiveTB ? "destructive" : "secondary"}
                className={`text-sm px-3 py-1 ${
                  isPresumptiveTB
                    ? "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900 dark:text-amber-200"
                    : "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900 dark:text-blue-200"
                }`}
              >
                {tbClassification || "Not classified"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className={isPrinting ? "pt-0" : ""}>
            <div className="mb-6">
              {isPresumptiveTB ? (
                <Alert
                  variant="destructive"
                  className="border-amber-200 dark:border-amber-800"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle className="text-amber-800 dark:text-amber-200">
                    Presumptive TB Detected
                  </AlertTitle>
                  <AlertDescription className="text-amber-700 dark:text-amber-300">
                    Patient exhibits one or more symptoms suggestive of TB.
                    Further testing and evaluation are required to confirm
                    diagnosis.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert className="border-blue-200 dark:border-blue-800">
                  <InfoIcon className="h-4 w-4" />
                  <AlertTitle className="text-blue-800 dark:text-blue-200">
                    Further Evaluation Recommended
                  </AlertTitle>
                  <AlertDescription className="text-blue-700 dark:text-blue-300">
                    No cardinal TB symptoms detected, but continue monitoring
                    and evaluate based on overall clinical picture.
                  </AlertDescription>
                </Alert>
              )}
            </div>

            <Separator className="my-4" />

            <div>
              <h4 className="font-semibold text-base mb-3 flex items-center gap-2">
                <ArrowRight className="h-4 w-4 text-green-600" />
                Next Steps & Recommendations
              </h4>
              <div className="space-y-2">
                {recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  >
                    <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0 text-green-600" />
                    <span className="text-sm">{rec}</span>
                  </div>
                ))}
                {recommendations.length === 0 && (
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                    <InfoIcon className="h-4 w-4 text-gray-500" />
                    <span className="text-sm text-gray-600 dark:text-gray-400">
                      No specific recommendations based on current selections.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card
          className={`${
            isPrinting
              ? "print-hidden"
              : "bg-gradient-to-r from-gray-50 to-slate-50 dark:from-gray-950 dark:to-slate-950"
          }`}
        >
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div className="text-sm text-muted-foreground">
                <InfoIcon className="h-4 w-4 inline mr-2" />
                {isPatientDeceased
                  ? "This form is read-only for deceased patients"
                  : existingScreeningId
                  ? "Updating existing screening record"
                  : "Ready to submit screening assessment"}
              </div>
              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  isPatientDeceased ||
                  isCheckingExisting ||
                  isCreatingMasterlist ||
                  isPrinting
                }
                className={`min-w-[160px] ${
                  isPresumptiveTB
                    ? "bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700"
                    : "bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700"
                } text-white shadow-lg`}
                size="lg"
              >
                {isCheckingExisting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Checking existing records...
                  </>
                ) : isCreatingMasterlist ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Adding to TB Masterlist...
                  </>
                ) : isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {existingScreeningId
                      ? "Updating screening..."
                      : "Saving screening..."}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    {existingScreeningId
                      ? "Update Screening"
                      : "Submit Screening"}
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </Form>
  );
}
