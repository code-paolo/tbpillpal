import { useForm, useFieldArray } from "react-hook-form";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { LabResult, labResultsService } from "./lab-results-service";
import { useState, useEffect } from "react";
import { useAutoFillTbCode } from "../common/useAutoFillTbCode";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { Patient } from "@/features/patient/patient-schema";
import {
  Loader2,
  X,
  Upload,
  FileImage,
  Send,
  FileText,
  File,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { db } from "@/lib/firebase";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import { sendSms } from "@/services/sms-service";
import { labResultsMessage } from "@/services/sms-fixed-messages/messages";
import { COLLECTIONS } from "@/lib/constants/collections";
import { patientNotificationService } from "@/services/patient-notification-service";
import {
  createLabResultProgressEntry,
  LabResultAssessmentData,
} from "../patient-progress/services/patient-progress-service";
import Swal from "sweetalert2";

// Schema for individual lab result entry
const singleLabResultSchema = z.object({
  test_type: z.enum(["Sputum", "Smear", "GeneXpert", "LFT", "CBC"] as const, {
    required_error: "Test type is required",
  }),
  result: z.string().min(1, "Result is required"),
  test_date: z.string().min(1, "Test date is required"),
  facility_name: z.string().min(1, "Facility name is required"),
  interpreting_physician: z
    .string()
    .min(1, "Interpreting physician is required"),
  file_upload: z.string().optional(),
  medical_technologist_name: z
    .string()
    .min(1, "Medical Technologist name is required"),
  medical_technologist_license: z
    .string()
    .min(1, "Medical Technologist license number is required"),
});

// Main form schema that supports multiple lab results
const labResultsFormSchema = z.object({
  tb_code: z.string().min(1, "TB Code is required"),
  lab_results: z
    .array(singleLabResultSchema)
    .min(1, "At least one lab result is required"),
});

type SingleLabResult = z.infer<typeof singleLabResultSchema>;
type LabResultsFormValues = z.infer<typeof labResultsFormSchema>;

interface LabResultsFormProps {
  onSubmit: (data: Omit<LabResult, "created_at" | "updated_at">[]) => void;
  isSubmitting?: boolean;
  patient: Patient | null;
  initialData?: Partial<LabResult> & { id?: string };
  isEditing?: boolean;
  isPatientDeceased?: boolean;
  onClose?: () => void;
  isTestTypeReadOnly?: boolean;
}

const PREDEFINED_RESULTS = {
  Sputum: [
    "Negative (No AFB seen)",
    "Scanty (1-9 AFB/100 fields)",
    "1+ (10-99 AFB/100 fields)",
    "2+ (1-10 AFB/field)",
    "3+ (>10 AFB/field)",
  ],
  Smear: [
    "Negative (No AFB seen)",
    "Scanty (1-9 AFB/100 fields)",
    "1+ (10-99 AFB/100 fields)",
    "2+ (1-10 AFB/field)",
    "3+ (>10 AFB/field)",
    "ZN Stain - Negative",
    "ZN Stain - Positive",
    "Auramine Stain - Negative",
    "Auramine Stain - Positive",
  ],
  GeneXpert: [
    "MTB Not Detected",
    "MTB Detected, Rifampicin Resistance Not Detected",
    "MTB Detected, Rifampicin Resistance Detected",
    "MTB Detected, Rifampicin Resistance Indeterminate",
    "Error/Invalid/No Result",
  ],
  LFT: [
    "Normal liver function",
    "Mild hepatic dysfunction",
    "Moderate hepatic dysfunction",
    "Severe hepatic dysfunction",
    "Drug-induced liver injury (DILI)",
  ],
  CBC: [
    "Normal blood count",
    "Anemia present",
    "Leukocytosis (elevated white blood cells)",
    "Leukopenia (low white blood cells)",
    "Thrombocytopenia (low platelets)",
  ],
};

export function LabResultsForm({
  onSubmit,
  isSubmitting = false,
  patient,
  initialData,
  isEditing = false,
  isPatientDeceased = false,
  onClose,
  isTestTypeReadOnly = false,
}: LabResultsFormProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  // Helper function to format complete patient name
  const getCompletePatientName = (): string => {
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

  // Helper function to format test date
  const getTestDate = (): string => {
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

  // State for file uploads per lab result
  const [uploadStates, setUploadStates] = useState<
    Record<
      number,
      {
        uploadedFile: File | null;
        previewUrl: string;
        isUploading: boolean;
        existingFileUrl?: string;
        existingFileName?: string;
      }
    >
  >({});

  // Helper function to safely convert Firestore Timestamp or Date to ISO string
  const convertToDateString = (dateValue: any): string => {
    if (!dateValue) {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;
    }

    try {
      let date: Date;

      // Check if it's a Firestore Timestamp with toDate method
      if (dateValue && typeof dateValue.toDate === "function") {
        date = dateValue.toDate();
      }
      // Check if it's already a Date object
      else if (dateValue instanceof Date) {
        date = dateValue;
      }
      // Try to parse as a date string or number
      else {
        date = new Date(dateValue);
        if (isNaN(date.getTime())) {
          // Fallback to current date
          date = new Date();
        }
      }

      // Use local date formatting to avoid timezone issues
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");

      return `${year}-${month}-${day}`;
    } catch (error) {
      console.error("Error converting date:", error, dateValue);
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;
    }
  };

  const form = useForm<LabResultsFormValues>({
    resolver: zodResolver(labResultsFormSchema),
    defaultValues: {
      tb_code: initialData?.tb_code || patient?.tb_code || "",
      lab_results: [
        {
          test_type: (initialData?.test_type as any) || "Sputum",
          result: initialData?.result || "",
          test_date: convertToDateString(initialData?.test_date),
          facility_name: (initialData as any)?.facility_name || "",
          interpreting_physician:
            (initialData as any)?.interpreting_physician || "",
          file_upload: initialData?.file_upload || "",
          medical_technologist_name:
            initialData?.medical_technologist_name || "",
          medical_technologist_license:
            initialData?.medical_technologist_license || "",
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "lab_results",
  });

  useAutoFillTbCode({ form, patient });

  // Initialize upload state for existing files when editing
  useEffect(() => {
    if (isEditing && initialData?.file_upload) {
      const existingFileUrl = initialData.file_upload;
      // Check if the existing file is an image by trying to load it
      const isImage = /\.(jpg|jpeg|png|gif|bmp|webp)$/i.test(existingFileUrl);

      setUploadStates({
        0: {
          uploadedFile: null,
          previewUrl: isImage ? existingFileUrl : "",
          isUploading: false,
          existingFileUrl: existingFileUrl,
          existingFileName: isImage ? "Existing Image" : "Existing Document",
        },
      });
    }
  }, [isEditing, initialData?.file_upload]);

  // Add new lab result entry
  const addLabResult = () => {
    append({
      test_type: "Sputum",
      result: "",
      test_date: convertToDateString(new Date()),
      facility_name: "",
      interpreting_physician: "",
      file_upload: "",
      medical_technologist_name: "",
      medical_technologist_license: "",
    });
  };

  // Remove lab result entry
  const removeLabResult = (index: number) => {
    if (fields.length > 1) {
      remove(index);
      // Clean up upload states for this index
      setUploadStates((prev) => {
        const newStates = { ...prev };
        delete newStates[index];
        return newStates;
      });
    }
  };

  // Handle file upload for specific lab result
  const handleFileChange = async (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check for allowed file types: images, PDF, and DOCX
    const allowedTypes = [
      "image/", // All image types
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // DOCX
      "application/msword", // DOC (legacy)
    ];

    const isValidType = allowedTypes.some(
      (type) => file.type.startsWith(type) || file.type === type
    );

    if (!isValidType) {
      toast({
        title: "Invalid file type",
        description: "Only image files, PDF, and Word documents are allowed",
        variant: "destructive",
      });
      e.target.value = "";
      return;
    }

    // Check file size (15MB limit for documents, 10MB for images)
    const maxSize = file.type.startsWith("image/")
      ? 10 * 1024 * 1024
      : 15 * 1024 * 1024;
    if (file.size > maxSize) {
      const sizeLimit = file.type.startsWith("image/") ? "10MB" : "15MB";
      toast({
        title: "File too large",
        description: `Please select a file smaller than ${sizeLimit}`,
        variant: "destructive",
      });
      e.target.value = "";
      return;
    }

    // Update upload state for this index
    setUploadStates((prev) => ({
      ...prev,
      [index]: {
        uploadedFile: file,
        previewUrl: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : "",
        isUploading: false,
        // Clear existing file references when new file is uploaded
        existingFileUrl: undefined,
        existingFileName: undefined,
      },
    }));

    e.target.value = "";
  };

  // Remove file for specific lab result
  const handleRemoveFile = async (index: number) => {
    setUploadStates((prev) => {
      const newStates = { ...prev };
      if (
        newStates[index]?.previewUrl &&
        newStates[index].previewUrl.startsWith("blob:")
      ) {
        URL.revokeObjectURL(newStates[index].previewUrl);
      }
      delete newStates[index];
      return newStates;
    });

    form.setValue(`lab_results.${index}.file_upload`, "");
  };

  const handleSubmit = async (data: LabResultsFormValues) => {
    console.log("=== LAB RESULTS FORM SUBMISSION STARTED ===");
    console.log("Data being submitted:", data);
    console.log("User:", user);
    console.log("Patient:", patient);

    if (isPatientDeceased && !isEditing) {
      await Swal.fire({
        icon: "error",
        title: "Patient Deceased",
        text: "Cannot add new lab results for a deceased patient.",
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
          container: "!z-[99999]",
        },
      });
      console.log("Submission blocked: patient is deceased");
      return;
    }

    if (!user || !patient) {
      await Swal.fire({
        icon: "error",
        title: "Missing Information",
        text: "User or patient data is missing.",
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
          container: "!z-[99999]",
        },
      });
      return;
    }
    if (!user.uid) {
      await Swal.fire({
        icon: "error",
        title: "Authentication Error",
        text: "User ID is missing. Cannot record lab result.",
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
          container: "!z-[99999]",
        },
      });
      return;
    }

    // Show confirmation dialog before submission
    const labResultsList = data.lab_results
      .map(
        (result, index) => `
      <li class="text-sm">
        <strong>${result.test_type}</strong> - ${result.result} 
        <span class="text-gray-500">(${new Date(
          result.test_date
        ).toLocaleDateString()})</span>
        <br/>
        <span class="text-xs text-gray-400">Med Tech: ${
          result.medical_technologist_name
        } (License: ${result.medical_technologist_license})</span>
      </li>
    `
      )
      .join("");

    // Build comparison HTML for editing mode and detect changes
    let hasChanges = true; // Default to true for non-editing mode
    const buildComparisonHTML = () => {
      if (!isEditing || !initialData) return "";

      const newResult = data.lab_results[0];
      const changes = [];

      // Compare each field
      if (initialData.test_type !== newResult.test_type) {
        changes.push(
          `<li><strong>Test Type:</strong> ${initialData.test_type} → ${newResult.test_type}</li>`
        );
      }
      if (initialData.result !== newResult.result) {
        changes.push(
          `<li><strong>Result:</strong> ${initialData.result} → ${newResult.result}</li>`
        );
      }
      if (initialData.facility_name !== newResult.facility_name) {
        changes.push(
          `<li><strong>Laboratory Facility:</strong> ${
            initialData.facility_name || "Not set"
          } → ${newResult.facility_name}</li>`
        );
      }
      if (
        initialData.interpreting_physician !== newResult.interpreting_physician
      ) {
        changes.push(
          `<li><strong>Interpreting Physician:</strong> ${
            initialData.interpreting_physician || "Not set"
          } → ${newResult.interpreting_physician}</li>`
        );
      }
      if (
        initialData.medical_technologist_name !==
        newResult.medical_technologist_name
      ) {
        changes.push(
          `<li><strong>Medical Technologist:</strong> ${
            initialData.medical_technologist_name || "Not set"
          } → ${newResult.medical_technologist_name}</li>`
        );
      }
      if (
        initialData.medical_technologist_license !==
        newResult.medical_technologist_license
      ) {
        changes.push(
          `<li><strong>License Number:</strong> ${
            initialData.medical_technologist_license || "Not set"
          } → ${newResult.medical_technologist_license}</li>`
        );
      }

      const originalTestDate = initialData.test_date
        ? typeof initialData.test_date === "string"
          ? initialData.test_date
          : new Date(initialData.test_date).toLocaleDateString()
        : "Not set";
      const newTestDate = new Date(newResult.test_date).toLocaleDateString();
      if (originalTestDate !== newTestDate) {
        changes.push(
          `<li><strong>Test Date:</strong> ${originalTestDate} → ${newTestDate}</li>`
        );
      }

      // Set hasChanges based on whether we found any changes
      hasChanges = changes.length > 0;

      if (changes.length === 0) {
        return `
          <div class="bg-blue-50 p-4 rounded-lg">
            <div class="flex items-center gap-3 mb-2">
              <p class="font-bold text-blue-800 text-lg">No Changes Detected</p>
            </div>
            <p class="text-sm text-blue-700">
               All fields have the same values as the original lab result. No database update is needed.
            </p>
          </div>
        `;
      }

      return `
        <div class="bg-orange-50 p-3 rounded-lg">
          <p class="font-semibold text-orange-800 mb-2">Changes to be Applied:</p>
          <ul class="text-sm space-y-1 list-disc list-inside">${changes.join(
            ""
          )}</ul>
        </div>
      `;
    };

    const confirmationResult = await Swal.fire({
      icon: "question",
      title: `Confirm Lab Result${data.lab_results.length > 1 ? "s" : ""} ${
        isEditing ? "Update" : "Submission"
      }`,
      html: `
        <div class="text-left space-y-3">
          <div class="bg-gray-50 p-3 rounded-lg">
            <p class="font-semibold text-gray-800 mb-2">Patient Information:</p>
            <p class="text-sm"><strong>Name:</strong> ${getCompletePatientName()}</p>
            <p class="text-sm"><strong>TB Code:</strong> ${data.tb_code}</p>
            <p class="text-sm"><strong>Date:</strong> ${getTestDate()}</p>
          </div>
          
          <div class="bg-blue-50 p-3 rounded-lg">
            <p class="font-semibold text-blue-800 mb-2">Lab Results (${
              data.lab_results.length
            }):</p>
            <ul class="space-y-1">${labResultsList}</ul>
          </div>
          
          ${buildComparisonHTML()}
          
          ${
            !isEditing
              ? `
          <div class="bg-green-50 p-3 rounded-lg">
            <p class="font-semibold text-green-800 mb-2">Actions:</p>
            <p class="text-sm">✓ Save lab result${
              data.lab_results.length > 1 ? "s" : ""
            } to patient record</p>
            <p class="text-sm">✓ Update patient progress tracking</p>
            <p class="text-sm">✓ Send SMS notification to patient</p>
            <p class="text-sm">✓ Create in-app notification</p>
          </div>
          `
              : `
          <div class="bg-amber-50 p-3 rounded-lg">
            <p class="font-semibold text-amber-800 mb-2">Update:</p>
            <p class="text-sm">Lab result${
              data.lab_results.length > 1 ? "s" : ""
            } will be updated in patient record</p>
          </div>
          `
          }
        </div>
      `,
      showCancelButton: !(isEditing && !hasChanges), // Hide cancel button when no changes in edit mode
      confirmButtonText:
        isEditing && !hasChanges
          ? "Close"
          : isEditing
          ? "Update Lab Results"
          : "Submit Lab Results",
      cancelButtonText: isEditing && !hasChanges ? undefined : "Review Again",
      confirmButtonColor: isEditing && !hasChanges ? "#6b7280" : "#059669",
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
        container: "!z-[99999]",
      },
      width: "800px",
    });

    if (!confirmationResult.isConfirmed) {
      console.log("User cancelled submission");
      return;
    }

    // If we're editing and there are no changes, just close the modal
    if (isEditing && !hasChanges) {
      console.log("No changes detected, closing edit modal");
      if (onClose) {
        onClose();
      }
      return;
    }

    // Show loading dialog with real-time updates
    const loadingDialog = Swal.fire({
      title: "Processing Lab Results...",
      html: `
        <div class="text-left space-y-3">
          <div class="flex items-center gap-3 p-3 rounded-lg bg-blue-50">
            <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
            <div>
              <p class="font-medium text-blue-800" id="current-step">Initializing submission...</p>
              <p class="text-xs text-blue-600" id="step-details">Preparing lab result data</p>
            </div>
          </div>
          
          <div class="space-y-2">
            <div class="flex items-center gap-2 text-sm" id="step-validation">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Validating healthcare worker</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-files">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Processing file uploads</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-submission">
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Saving lab results</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-progress" ${
              isEditing ? 'style="display:none"' : ""
            }>
              <div class="w-4 h-4 rounded-full border-2 border-gray-300"></div>
              <span class="text-gray-500">Updating patient progress</span>
            </div>
            <div class="flex items-center gap-2 text-sm" id="step-notifications" ${
              isEditing ? 'style="display:none"' : ""
            }>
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
        container: "!z-[99999]",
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
      // Validate patient data first
      if (!patient || !patient.id) {
        throw new Error(
          "Patient information is missing. Please select a valid patient before submitting lab results."
        );
      }

      // Step 1: Validate healthcare worker
      updateStep("step-validation", "current");
      updateMainStatus(
        "Validating Healthcare Worker...",
        "Checking permissions and profile"
      );

      await new Promise((resolve) => setTimeout(resolve, 500)); // Small delay for UX

      let healthcareWorkerRefForLabResult: any = null;
      const userDocRef = doc(db, COLLECTIONS.USERS, user.uid);
      const hwQuery = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        where("user_ref", "==", userDocRef)
      );
      const healthcareWorkerSnapshot = await getDocs(hwQuery);

      if (healthcareWorkerSnapshot.empty) {
        updateStep(
          "step-validation",
          "error",
          "Healthcare worker profile not found"
        );
        throw new Error(
          "No healthcare worker record found for your user account. Lab results can only be recorded by healthcare workers."
        );
      }
      const healthcareWorkerDoc = healthcareWorkerSnapshot.docs[0];
      healthcareWorkerRefForLabResult = doc(
        db,
        COLLECTIONS.HEALTHCARE_WORKER,
        healthcareWorkerDoc.id
      );

      // Additional validation to ensure we have a valid DocumentReference
      if (!healthcareWorkerRefForLabResult) {
        throw new Error(
          "Failed to create healthcare worker reference. Cannot proceed with lab result submission."
        );
      }

      console.log("✅ Healthcare worker reference created:", {
        healthcareWorkerId: healthcareWorkerDoc.id,
        healthcareWorkerPath: healthcareWorkerRefForLabResult.path,
      });

      updateStep("step-validation", "completed", "Healthcare worker verified");

      // Step 2: Process file uploads
      updateStep("step-files", "current");
      updateMainStatus(
        "Processing Files...",
        "Uploading lab result attachments"
      );

      const createdLabResults: Omit<LabResult, "created_at" | "updated_at">[] =
        [];

      // Process each lab result individually
      for (let i = 0; i < data.lab_results.length; i++) {
        const labResult = data.lab_results[i];
        const uploadState = uploadStates[i];

        let finalFileUrl = labResult.file_upload;

        // Handle file upload if there's an uploaded file
        if (uploadState?.uploadedFile) {
          updateMainStatus(
            `Uploading File ${i + 1}...`,
            `Processing attachment for ${labResult.test_type}`
          );

          setUploadStates((prev) => ({
            ...prev,
            [i]: { ...prev[i], isUploading: true },
          }));

          finalFileUrl = await labResultsService.uploadImage(
            uploadState.uploadedFile,
            data.tb_code
          );

          setUploadStates((prev) => ({
            ...prev,
            [i]: { ...prev[i], isUploading: false },
          }));
        }

        // Create the lab result data
        if (!patient?.id) {
          throw new Error(
            "Patient ID is missing. Cannot create patient reference for lab result."
          );
        }

        // Ensure we have a valid healthcare worker reference before creating lab result data
        if (!healthcareWorkerRefForLabResult) {
          throw new Error(
            `Healthcare worker reference is missing for lab result ${
              i + 1
            }. Cannot create lab result without prepared_by field.`
          );
        }

        const labResultData = {
          patient_ref: doc(db, "patients", patient.id),
          tb_code: data.tb_code,
          test_type: labResult.test_type,
          result: labResult.result,
          test_date: new Date(labResult.test_date),
          facility_name: labResult.facility_name,
          // Always ensure prepared_by is set, especially important for editing existing records that might not have it
          prepared_by: healthcareWorkerRefForLabResult,
          interpreting_physician: labResult.interpreting_physician,
          file_upload: finalFileUrl,
          medical_technologist_name: labResult.medical_technologist_name,
          medical_technologist_license: labResult.medical_technologist_license,
          // Include ID when editing
          ...(isEditing && initialData?.id && { id: initialData.id }),
        };

        // Log the lab result data to confirm prepared_by is included
        console.log(`📋 Lab result ${i + 1} data created with prepared_by:`, {
          labResultIndex: i + 1,
          testType: labResultData.test_type,
          preparedByPath: labResultData.prepared_by.path,
          isEditing,
          hasId: !!labResultData.id,
        });

        createdLabResults.push(labResultData);
      }

      updateStep("step-files", "completed", "Files processed successfully");

      // Step 3: Save lab results
      updateStep("step-submission", "current");
      updateMainStatus(
        "Saving Lab Results...",
        `Processing ${data.lab_results.length} lab result${
          data.lab_results.length > 1 ? "s" : ""
        }`
      );

      // Create patient progress entries for each lab result (only if not editing)
      if (!isEditing) {
        updateStep("step-progress", "current");
        updateMainStatus(
          "Updating Patient Progress...",
          "Creating progress tracking entries"
        );

        for (let i = 0; i < data.lab_results.length; i++) {
          const labResult = data.lab_results[i];
          try {
            console.log(
              "📊 Creating patient progress entry for lab result",
              i + 1
            );

            const labResultAssessmentData: LabResultAssessmentData = {
              test_type: labResult.test_type as any,
              result: labResult.result,
              test_date: new Date(labResult.test_date),
              is_follow_up: true,
              is_final_evaluation: false,
            };

            if (!patient?.id) {
              throw new Error(
                "Patient ID is missing for progress entry creation"
              );
            }

            await createLabResultProgressEntry(
              patient.id,
              doc(db, "patients", patient.id),
              data.tb_code,
              labResultAssessmentData,
              new Date(labResult.test_date)
            );

            console.log(
              `✅ Patient progress entry ${
                i + 1
              } created successfully for lab result`
            );
          } catch (progressError) {
            console.error(
              `❌ Error creating patient progress entry ${
                i + 1
              } for lab result:`,
              progressError
            );
          }
        }

        updateStep("step-progress", "completed", "Patient progress updated");
      }

      // Update patient's TB status based on GeneXpert results (only for first GeneXpert result)
      if (!isEditing && data.lab_results.length > 0) {
        const firstGeneXpertResult = data.lab_results.find(
          (result) => result.test_type === "GeneXpert"
        );
        if (firstGeneXpertResult && patient?.id) {
          try {
            const patientDocRef = doc(db, "patients", patient.id);

            if (
              firstGeneXpertResult.result.includes(
                "Rifampicin Resistance Detected"
              )
            ) {
              await updateDoc(patientDocRef, {
                ds_tb_status: "dr_tb_detected",
                updated_at: serverTimestamp(),
              });

              console.log(
                `Patient ${patient.id} updated with DR-TB status due to GeneXpert result`
              );
            } else if (
              firstGeneXpertResult.result.includes("MTB Detected") &&
              firstGeneXpertResult.result.includes(
                "Rifampicin Resistance Not Detected"
              )
            ) {
              await updateDoc(patientDocRef, {
                ds_tb_status: "ds_tb_detected",
                updated_at: serverTimestamp(),
              });

              console.log(
                `Patient ${patient.id} updated with DS-TB status due to GeneXpert result`
              );
            }
          } catch (error) {
            console.error("Error updating patient TB status:", error);
          }
        }
      }

      updateStep("step-submission", "completed", "Lab results prepared");

      // Final validation: Ensure all lab results have prepared_by field
      const labResultsWithoutPreparedBy = createdLabResults.filter(
        (labResult) => !labResult.prepared_by
      );

      if (labResultsWithoutPreparedBy.length > 0) {
        throw new Error(
          `${labResultsWithoutPreparedBy.length} lab result(s) are missing the prepared_by field. All lab results must have a healthcare worker reference.`
        );
      }

      console.log(
        "✅ Final validation passed - all lab results have prepared_by field:",
        {
          totalLabResults: createdLabResults.length,
          allHavePreparedBy: createdLabResults.every((lr) => lr.prepared_by),
          isEditing,
        }
      );

      // Close the loading dialog and let parent handle the actual creation
      Swal.close();

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Call the onSubmit callback with all created lab results
      onSubmit(createdLabResults);

      // Early return - let parent component handle database creation and notifications
      return;

      // The code below is now handled by the parent component
      // Send SMS notification ONLY for new lab results (not when editing)
      if (!isEditing && data.lab_results.length > 0) {
        updateStep("step-notifications", "current");
        updateMainStatus(
          "Sending Notifications...",
          "Notifying patient of lab results"
        );

        try {
          console.log("=== SENDING LAB RESULT SMS NOTIFICATION ===");

          let patientName = patient.first_name;
          let contactNumber = patient.contact_number;

          if (!patientName || !contactNumber) {
            if (patient.user_ref) {
              const userDocRef = doc(
                db,
                COLLECTIONS.USERS,
                patient.user_ref.id
              );
              const userDocSnap = await getDoc(userDocRef);

              if (userDocSnap.exists()) {
                const userData = userDocSnap.data();
                patientName = patientName || userData.first_name;
                contactNumber = contactNumber || userData.contact_number;
              }
            }
          }

          if (patientName && contactNumber) {
            if (contactNumber.startsWith("09")) {
              contactNumber = "+63" + contactNumber.substring(1);
            }

            // Send SMS for the first lab result (or combine if multiple)
            const firstResult = data.lab_results[0];
            const resultsText =
              data.lab_results.length > 1
                ? `${data.lab_results.length} lab results`
                : `${firstResult.test_type} result`;

            const message = labResultsMessage(
              patientName,
              resultsText,
              new Date(firstResult.test_date),
              firstResult.result
            );

            await sendSms({
              recipients: [contactNumber],
              message: message,
            });

            console.log("Lab result SMS sent successfully");

            // Create in-app notification
            try {
              if (!patient?.id) {
                throw new Error(
                  "Patient ID is missing for notification creation"
                );
              }

              await patientNotificationService.createPatientNotification({
                patient_ref: doc(db, "patients", patient.id),
                tb_code: data.tb_code,
                notification_type: "lab_result",
                notification_msg: message,
                trigger_source: "lab-results-form",
                notification_isRead: false,
              });
              console.log(
                "In-app lab result notification created for patient:",
                patient.id
              );
            } catch (notificationError) {
              console.error(
                "Failed to create in-app lab result notification:",
                notificationError
              );
            }
          }
        } catch (smsError) {
          console.error("Failed to send SMS notification:", smsError);
        }

        updateStep("step-notifications", "completed", "Notifications sent");
      }

      // Close the loading dialog
      Swal.close();

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Show success dialog
      if (!isEditing) {
        await Swal.fire({
          icon: "success",
          title: "Lab Results Submitted Successfully!",
          html: `
            <div class="text-sm text-gray-600 space-y-2">
              <p><strong>Patient:</strong> ${getCompletePatientName()}</p>
              <p><strong>TB Code:</strong> ${data.tb_code}</p>
              <p><strong>Lab Results:</strong> ${
                data.lab_results.length
              } result${data.lab_results.length > 1 ? "s" : ""} processed</p>
              <p class="text-green-600">Results have been saved and notifications sent</p>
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
            container: "!z-[99999]",
          },
        });
      } else {
        await Swal.fire({
          icon: "success",
          title: "Lab Results Updated Successfully!",
          html: `
            <div class="text-sm text-gray-600 space-y-2">
              <p><strong>Patient:</strong> ${getCompletePatientName()}</p>
              <p><strong>TB Code:</strong> ${data.tb_code}</p>
              <p><strong>Lab Results:</strong> ${
                data.lab_results.length
              } result${data.lab_results.length > 1 ? "s" : ""} updated</p>
              <p class="text-blue-600">Results have been updated successfully</p>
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
            container: "!z-[99999]",
          },
        });
      }

      // This code path should not be reached since we return early above
      console.warn(
        "Code execution reached unreachable area - this should not happen"
      );
    } catch (error) {
      console.error("Error during lab results submission process:", error);

      // Close the loading dialog first
      Swal.close();

      // Small delay before showing error
      await new Promise((resolve) => setTimeout(resolve, 200));

      await Swal.fire({
        icon: "error",
        title: "Lab Results Submission Failed",
        html: `
          <div class="text-sm text-gray-600 space-y-2">
            <p class="text-red-600">An error occurred while processing the lab results</p>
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
          container: "!z-[99999]",
        },
      });
    }
  };

  if (isPatientDeceased) {
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Patient Deceased</AlertTitle>
          <AlertDescription>
            This patient is marked as deceased. Lab results cannot be added or
            modified.
          </AlertDescription>
        </Alert>
        <div className="mt-4 flex justify-end">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Close
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {/* TB Code Field with improved styling */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 rounded-lg p-6 border border-blue-200 dark:border-blue-800">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-blue-100 dark:bg-blue-800 rounded-lg">
              <User className="h-5 w-5 text-blue-600 dark:text-blue-300" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Patient Information
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                TB case identification details
              </p>
            </div>
          </div>

          <FormField
            control={form.control}
            name="tb_code"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-base font-medium text-gray-700 dark:text-gray-300">
                  TB Code
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder="Enter TB Code"
                    {...field}
                    disabled={true || isPatientDeceased}
                    className="h-11 bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:ring-blue-500"
                  />
                </FormControl>
                <FormDescription className="text-sm text-gray-600 dark:text-gray-400">
                  The unique identifier for the TB case
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {/* Multiple Lab Results Section with improved styling */}
        <div className="space-y-4">
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-950 rounded-lg p-4 border border-green-200 dark:border-green-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 dark:bg-green-800 rounded-lg">
                  <FileText className="h-5 w-5 text-green-600 dark:text-green-300" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                    {isEditing ? "Edit Lab Result" : "Lab Results"}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {isEditing
                      ? "Update test result details and supporting documentation"
                      : "Add test results with supporting documentation"}
                  </p>
                </div>
              </div>
              {!isEditing && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addLabResult}
                  disabled={isSubmitting || isPatientDeceased}
                  className="flex items-center gap-2 bg-green-50 hover:bg-green-100 border-green-300 text-green-700 dark:bg-green-900 dark:hover:bg-green-800 dark:border-green-600 dark:text-green-300"
                >
                  <Plus className="h-4 w-4" />
                  Add Lab Result
                </Button>
              )}
            </div>
          </div>
          {fields.map((field, index) => {
            const uploadState = uploadStates[index] || {
              uploadedFile: null,
              previewUrl: "",
              isUploading: false,
            };
            const isUploading = uploadState.isUploading;

            return (
              <Card
                key={field.id}
                className="p-4 bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow"
              >
                <CardHeader className="pb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-100 dark:bg-blue-800 rounded-lg">
                        <FileText className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                      </div>
                      <div>
                        <CardTitle className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                          Lab Result #{index + 1}
                        </CardTitle>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Test details and file upload
                        </p>
                      </div>
                    </div>
                    {fields.length > 1 && !isEditing && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeLabResult(index)}
                        disabled={isSubmitting || isPatientDeceased}
                        className="text-red-600 hover:text-red-700 border-red-200 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Test Type */}
                    <FormField
                      control={form.control}
                      name={`lab_results.${index}.test_type`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Test Type</FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            disabled={
                              isSubmitting ||
                              isPatientDeceased ||
                              (isTestTypeReadOnly && index === 0)
                            }
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select a test type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Sputum">Sputum</SelectItem>
                              <SelectItem value="Smear">Smear</SelectItem>
                              <SelectItem value="GeneXpert">
                                GeneXpert
                              </SelectItem>
                              <SelectItem value="LFT">LFT</SelectItem>
                              <SelectItem value="CBC">CBC</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Test Date */}
                    <FormField
                      control={form.control}
                      name={`lab_results.${index}.test_date`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Test Date</FormLabel>
                          <FormControl>
                            <Input
                              type="date"
                              {...field}
                              disabled={isSubmitting || isPatientDeceased}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {/* Facility Name */}
                  <FormField
                    control={form.control}
                    name={`lab_results.${index}.facility_name`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Laboratory Facility</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter the name of the laboratory facility where the test was processed"
                            {...field}
                            disabled={isSubmitting || isPatientDeceased}
                            className="w-full"
                          />
                        </FormControl>
                        <FormDescription className="text-sm text-gray-600 dark:text-gray-400">
                          Name of the laboratory or healthcare facility where
                          this test was conducted
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Interpreting Physician */}
                  <FormField
                    control={form.control}
                    name={`lab_results.${index}.interpreting_physician`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Interpreting Physician</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Enter the name of the physician who interpreted the results"
                            {...field}
                            disabled={isSubmitting || isPatientDeceased}
                            className="w-full"
                          />
                        </FormControl>
                        <FormDescription className="text-sm text-gray-600 dark:text-gray-400">
                          Name of the physician responsible for interpreting and
                          providing clinical significance of the test results
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Test Result */}
                  <FormField
                    control={form.control}
                    name={`lab_results.${index}.result`}
                    render={({ field }) => {
                      const testType = form.watch(
                        `lab_results.${index}.test_type`
                      );
                      const predefinedResults =
                        PREDEFINED_RESULTS[
                          testType as keyof typeof PREDEFINED_RESULTS
                        ];

                      return (
                        <FormItem>
                          <FormLabel>Test Result</FormLabel>
                          <FormControl>
                            {predefinedResults ? (
                              <Select
                                onValueChange={field.onChange}
                                value={field.value || undefined}
                                disabled={isSubmitting || isPatientDeceased}
                              >
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select a test result" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {predefinedResults.map((result) => (
                                    <SelectItem key={result} value={result}>
                                      {result}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Textarea
                                placeholder="Enter test result details"
                                className="resize-none min-h-[120px]"
                                {...field}
                                disabled={isSubmitting || isPatientDeceased}
                              />
                            )}
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />

                  {/* Medical Technologist Information */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name={`lab_results.${index}.medical_technologist_name`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Medical Technologist Name</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter full name"
                              {...field}
                              disabled={isSubmitting || isPatientDeceased}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name={`lab_results.${index}.medical_technologist_license`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>License Number</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter license number"
                              {...field}
                              disabled={isSubmitting || isPatientDeceased}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {/* File Upload */}
                  <FormField
                    control={form.control}
                    name={`lab_results.${index}.file_upload`}
                    render={() => (
                      <FormItem>
                        <FormLabel>Upload Test Result File</FormLabel>
                        <FormControl>
                          <div className="space-y-4">
                            <div className="flex items-center gap-4">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                  document
                                    .getElementById(`file-upload-${index}`)
                                    ?.click()
                                }
                                className="w-full"
                                disabled={
                                  isUploading ||
                                  isSubmitting ||
                                  isPatientDeceased
                                }
                              >
                                {isUploading ? (
                                  <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Uploading...
                                  </>
                                ) : (
                                  <>
                                    <Upload className="h-4 w-4 mr-2" />
                                    {uploadState.existingFileUrl
                                      ? "Replace File"
                                      : "Select File"}
                                  </>
                                )}
                              </Button>
                              <Input
                                id={`file-upload-${index}`}
                                type="file"
                                accept="image/*,.pdf,.docx,.doc"
                                onChange={(e) => handleFileChange(index, e)}
                                className="hidden"
                                disabled={
                                  isUploading ||
                                  isSubmitting ||
                                  isPatientDeceased
                                }
                              />
                            </div>

                            {(uploadState.previewUrl ||
                              uploadState.uploadedFile ||
                              uploadState.existingFileUrl) && (
                              <div
                                className={cn(
                                  "relative mt-2 bg-gray-50 dark:bg-gray-800 rounded-lg border p-3",
                                  isUploading && "opacity-60"
                                )}
                              >
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="icon"
                                  className="absolute top-1 right-1 h-5 w-5 rounded-full z-10"
                                  onClick={() => handleRemoveFile(index)}
                                  disabled={
                                    isUploading ||
                                    isSubmitting ||
                                    isPatientDeceased
                                  }
                                >
                                  <X className="h-3 w-3" />
                                </Button>

                                {/* Image Preview - Compact */}
                                {uploadState.previewUrl && (
                                  <div className="flex items-center gap-3">
                                    <img
                                      src={uploadState.previewUrl}
                                      alt="Test result preview"
                                      className="w-16 h-16 object-cover rounded border cursor-pointer hover:opacity-80 transition-opacity"
                                      onClick={() =>
                                        window.open(
                                          uploadState.previewUrl,
                                          "_blank"
                                        )
                                      }
                                    />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                        Image Preview
                                      </p>
                                      <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Click to view full size
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {/* Document Preview - Compact */}
                                {uploadState.uploadedFile &&
                                  !uploadState.previewUrl && (
                                    <div className="flex items-center gap-3">
                                      {uploadState.uploadedFile.type ===
                                      "application/pdf" ? (
                                        <FileText className="h-8 w-8 text-red-500 flex-shrink-0" />
                                      ) : uploadState.uploadedFile.type.includes(
                                          "word"
                                        ) ||
                                        uploadState.uploadedFile.type.includes(
                                          "document"
                                        ) ? (
                                        <FileText className="h-8 w-8 text-blue-500 flex-shrink-0" />
                                      ) : (
                                        <File className="h-8 w-8 text-gray-500 flex-shrink-0" />
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                          {uploadState.uploadedFile.name}
                                        </p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                          {(
                                            uploadState.uploadedFile.size /
                                            1024 /
                                            1024
                                          ).toFixed(2)}{" "}
                                          MB
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                {/* Existing File Preview - For editing mode */}
                                {uploadState.existingFileUrl &&
                                  !uploadState.uploadedFile &&
                                  !uploadState.previewUrl && (
                                    <div className="flex items-center gap-3">
                                      <FileText className="h-8 w-8 text-blue-600 flex-shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                          {uploadState.existingFileName ||
                                            "Existing File"}
                                        </p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                          Current file - click to view or upload
                                          new file to replace
                                        </p>
                                        <Button
                                          type="button"
                                          variant="link"
                                          size="sm"
                                          className="p-0 h-auto text-blue-600 hover:text-blue-800"
                                          onClick={() =>
                                            window.open(
                                              uploadState.existingFileUrl,
                                              "_blank"
                                            )
                                          }
                                        >
                                          View Current File
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                              </div>
                            )}

                            {!uploadState.previewUrl &&
                              !uploadState.uploadedFile &&
                              !uploadState.existingFileUrl && (
                                <div
                                  className="flex items-center justify-center p-3 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer mt-2"
                                  onClick={() =>
                                    document
                                      .getElementById(`file-upload-${index}`)
                                      ?.click()
                                  }
                                >
                                  <div className="flex items-center gap-3">
                                    <FileImage className="h-6 w-6 text-gray-400" />
                                    <div>
                                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                        Upload test result file
                                      </p>
                                      <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Images, PDF, Word docs
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              )}
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Submit Section - Compact */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-800 rounded-lg">
                <Send className="h-4 w-4 text-blue-600 dark:text-blue-300" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  {isEditing ? "Update Lab Results" : "Submit Lab Results"}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {fields.length} test{fields.length > 1 ? "s" : ""} ready
                </p>
              </div>
            </div>

            {/* Action Buttons - Inline */}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting || isPatientDeceased}
                className="px-4 py-2 h-9 text-sm font-medium"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  isPatientDeceased ||
                  Object.values(uploadStates).some((state) => state.isUploading)
                }
                className="px-6 py-2 h-9 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    {isEditing ? "Updating..." : "Submitting..."}
                  </>
                ) : (
                  <>
                    <Send className="mr-1 h-3 w-3" />
                    {isEditing ? "Update" : "Submit"}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}
