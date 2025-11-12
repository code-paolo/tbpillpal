import { useState, useCallback, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  X,
  Upload,
  Loader2,
  FileText,
  ImageIcon,
  FileIcon,
  ChevronDown,
  Check,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import { useToastCompatibility } from "@/hooks/use-toast-compatibility";
import { patientService } from "../patient-service";
import { Patient } from "../patient-schema";
import { useAuth } from "@/hooks/use-auth";
import Swal from "sweetalert2";

import { addDeceasedRecord } from "@/services/deceased-service";
import {
  createDeathProgressEntry,
  DeathAssessmentData,
} from "@/features/patient-progress/services/patient-progress-service";
import { doc, getFirestore } from "firebase/firestore";
import {
  CustomCombobox,
  CustomComboboxOption,
} from "@/components/ui/custom-combobox";

const CONFIRMATION_PHRASE = "I guarantee that this person is deceased";

const DEATH_CAUSE_STRINGS = [
  "TB Related Complications",
  "TB and HIV Co-infection",
  "Drug-Resistant TB Complications",
  "Treatment Side Effects",
  "Other Medical Condition",
  "Non-Medical Cause",
  "Unknown",
];

const DEATH_PROOF_TYPE_STRINGS = [
  "Death Certificate",
  "Autopsy Report",
  "Medical Examiner Report",
  "Hospital Record",
  "Physician Statement",
];

const DEATH_CAUSE_OPTIONS: CustomComboboxOption[] = DEATH_CAUSE_STRINGS.map(
  (cause) => ({ value: cause, label: cause })
);
const DEATH_PROOF_TYPE_OPTIONS: CustomComboboxOption[] =
  DEATH_PROOF_TYPE_STRINGS.map((type) => ({ value: type, label: type }));

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 10;

const fileSchema = z.object({
  name: z.string(),
  type: z.string().refine((type) => ALLOWED_FILE_TYPES.includes(type), {
    message:
      "File type not supported. Please upload images, PDFs, or Word documents.",
  }),
  size: z
    .number()
    .max(MAX_FILE_SIZE, { message: `File size must be less than 5MB.` }),
});

const markAsDeceasedSchema = z
  .object({
    dateOfDeath: z.coerce
      .date({
        required_error: "Date of death is required",
        invalid_type_error: "Invalid date format. Please use YYYY-MM-DD.",
      })
      .max(new Date(), { message: "Date cannot be in the future" }),
    causeOfDeath: z.string().min(1, "Cause of death selection is required"),
    actualCauseOfDeath: z.string().optional(),
    proofType: z.string().min(1, "Proof type selection is required"),
    actualProofType: z.string().optional(),
    remarks: z.string().optional(),
    files: z
      .array(fileSchema)
      .min(1, "Please upload at least one supporting document.")
      .max(MAX_FILES, `You can upload a maximum of ${MAX_FILES} files.`),
  })
  .superRefine((data, ctx) => {
    if (
      data.causeOfDeath === "other" &&
      (!data.actualCauseOfDeath || data.actualCauseOfDeath.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["actualCauseOfDeath"],
        message: "Please specify the cause of death when 'Other' is selected.",
      });
    }
    if (
      data.proofType === "other" &&
      (!data.actualProofType || data.actualProofType.trim() === "")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["actualProofType"],
        message:
          "Please specify the proof type documentation when 'Other' is selected.",
      });
    }
  });

type MarkAsDeceasedFormValues = z.infer<typeof markAsDeceasedSchema>;

interface FileWithPreview extends File {
  preview?: string;
  id: string;
}

interface MarkDeceasedModalProps {
  patient: Patient;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const commonInputStyles =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const labelStyles =
  "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70";
const buttonBaseStyles =
  "inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed h-10 px-4 py-2";
const destructiveButtonStyles =
  "bg-destructive text-destructive-foreground hover:bg-destructive/90";
const secondaryButtonStyles =
  "bg-secondary text-secondary-foreground hover:bg-secondary/80";

// Create a reusable error banner component
const FormErrorBanner = ({ message }: { message: string }) => (
  <div className="mt-1 p-2 border border-destructive/50 bg-destructive/10 rounded-md flex items-start">
    <AlertCircle className="h-4 w-4 text-destructive mr-1.5 mt-0.5 flex-shrink-0" />
    <span className="text-sm text-destructive">{message}</span>
  </div>
);

export function MarkDeceasedModal({
  patient,
  isOpen,
  onClose,
  onSuccess,
}: MarkDeceasedModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();
  const { toast } = useToastCompatibility();
  const [confirmationText, setConfirmationText] = useState("");
  const [filesData, setFilesData] = useState<FileWithPreview[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const form = useForm<MarkAsDeceasedFormValues>({
    resolver: zodResolver(markAsDeceasedSchema),
    defaultValues: {
      causeOfDeath: "",
      actualCauseOfDeath: "",
      proofType: "",
      actualProofType: "",
      remarks: "",
      files: [],
    },
    mode: "onChange",
  });

  useEffect(() => {
    const currentFiles = filesData.map((f) => ({
      name: f.name,
      type: f.type,
      size: f.size,
    }));
    form.setValue("files", currentFiles, { shouldValidate: true });
  }, [filesData, form]);

  const validateFile = (
    file: File
  ): { valid: boolean; message: string | null } => {
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      if (file.type.startsWith("image/gif"))
        return { valid: false, message: "GIF files are not allowed." };
      return {
        valid: false,
        message: "Invalid file type. Please upload JPG, PNG, PDF, or DOCX.",
      };
    }
    if (file.size > MAX_FILE_SIZE)
      return {
        valid: false,
        message: `File size exceeds 5MB. "${file.name}" is ${(
          file.size /
          (1024 * 1024)
        ).toFixed(2)}MB.`,
      };
    return { valid: true, message: null };
  };

  const handleFiles = (droppedFiles: FileList | File[]) => {
    setFileError(null);
    const newProcessedFiles: FileWithPreview[] = [];
    let anyError = false;
    let currentFileCount = filesData.length;

    Array.from(droppedFiles).forEach((file) => {
      if (currentFileCount >= MAX_FILES) {
        setFileError(`You can upload a maximum of ${MAX_FILES} files.`);
        anyError = true;
        return;
      }
      const validation = validateFile(file);
      if (!validation.valid && validation.message) {
        setFileError(validation.message);
        anyError = true;
        return;
      }
      if (anyError) return;
      const fileWithPreview = file as FileWithPreview;
      fileWithPreview.id = `file-${Date.now()}-${Math.random()
        .toString(36)
        .substring(2, 9)}`;
      fileWithPreview.preview = URL.createObjectURL(file);
      newProcessedFiles.push(fileWithPreview);
      currentFileCount++;
    });

    if (!anyError && newProcessedFiles.length > 0) {
      setFilesData((prev) =>
        [...prev, ...newProcessedFiles].slice(0, MAX_FILES)
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) handleFiles(e.target.files);
  };

  const handleDrag = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    },
    [filesData.length]
  );

  const removeFile = (id: string) => {
    setFilesData((prev) => prev.filter((f) => f.id !== id));
    URL.revokeObjectURL(filesData.find((f) => f.id === id)?.preview || "");
  };

  async function handleSubmitClick() {
    const isValid = await form.trigger();
    if (isValid && confirmationText === CONFIRMATION_PHRASE) {
      await showOathConfirmation();
    }
  }

  const showOathConfirmation = async () => {
    const result = await Swal.fire({
      title: "🛡️ Solemn Declaration",
      html: `
        <div style="text-align: center; max-width: 600px; margin: 0 auto;">
          <div style="background: #fef2f2; padding: 20px; border-radius: 12px; margin-bottom: 20px; border: 2px solid #dc2626;">
            <div style="font-size: 48px; margin-bottom: 16px;">🛡️</div>
            <h3 style="color: #dc2626; margin: 0 0 16px 0; font-weight: bold;">Official Death Record Declaration</h3>
            <p style="margin: 0; font-size: 14px; color: #7f1d1d;">
              You are about to officially record the death of:
            </p>
            <p style="margin: 8px 0 0 0; font-size: 18px; font-weight: bold; color: #dc2626;">
              ${patient.first_name} ${patient.last_name}
            </p>
          </div>
          
          <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #d1d5db; text-align: left;">
            <h4 style="color: #374151; margin: 0 0 12px 0; font-weight: bold;">By proceeding, I solemnly declare that:</h4>
            <ul style="margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.6;">
              <li>All information provided is true, accurate, and complete to the best of my knowledge.</li>
              <li>I have verified the death of this patient through proper documentation.</li>
              <li>I understand this action is permanent and will update the patient's status records.</li>
              <li>I am authorized to make this declaration in my professional capacity.</li>
              <li>I accept full responsibility for the accuracy of this declaration.</li>
            </ul>
          </div>
          
          <div style="background: #fef2f2; padding: 12px; border-radius: 8px; border: 1px solid #fecaca;">
            <p style="margin: 0; font-size: 14px; font-weight: 500; color: #dc2626;">
              ⚠️ This action cannot be undone. Do you wish to proceed?
            </p>
          </div>
        </div>
      `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "✅ I Solemnly Confirm",
      cancelButtonText: "❌ Cancel",
      allowOutsideClick: false,
      allowEscapeKey: false,
      width: "700px",
      customClass: {
        popup: "swal2-show-important",
      },
    });

    if (result.isConfirmed) {
      await onSubmit(form.getValues());
    }
  };

  async function onSubmit(data: MarkAsDeceasedFormValues) {
    if (!user?.uid) {
      await Swal.fire({
        title: "Authentication Error",
        text: "You must be logged in to perform this action.",
        icon: "error",
        confirmButtonColor: "#dc2626",
        allowOutsideClick: false,
        allowEscapeKey: false,
      });
      return;
    }
    if (filesData.length === 0) {
      form.setError("files", {
        type: "manual",
        message: "Please upload at least one supporting document.",
      });
      return;
    }
    if (filesData.length > MAX_FILES) {
      form.setError("files", {
        type: "manual",
        message: `You can upload a maximum of ${MAX_FILES} files.`,
      });
      return;
    }

    // Show processing dialog
    Swal.fire({
      title: "Processing Death Record...",
      html: `
        <div style="text-align: center; padding: 20px;">
          <div style="margin-bottom: 16px;">
            <div style="display: inline-block; width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #dc2626; border-radius: 50%; animation: spin 1s linear infinite;"></div>
          </div>
          <p style="margin: 0; color: #666;">Recording death of <strong>${patient.first_name} ${patient.last_name}</strong></p>
          <p id="progress-text" style="margin: 8px 0 0 0; font-size: 14px; color: #999;">Initializing...</p>
        </div>
        <style>
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        </style>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    setIsLoading(true);
    setUploadProgress(0);
    try {
      // Update progress
      const progressText = document.getElementById("progress-text");
      if (progressText) progressText.textContent = "Creating record...";

      // Ensure dateOfDeath is a proper Date object
      const dateOfDeath =
        data.dateOfDeath instanceof Date
          ? data.dateOfDeath
          : new Date(data.dateOfDeath);

      const finalCauseOfDeath =
        data.causeOfDeath === "other" && data.actualCauseOfDeath
          ? data.actualCauseOfDeath
          : data.causeOfDeath;
      const finalProofType =
        data.proofType === "other" && data.actualProofType
          ? data.actualProofType
          : data.proofType;

      if (progressText) progressText.textContent = "Saving record...";

      // Use the deceased service to create the record with proper document references
      const deceasedRecordId = await addDeceasedRecord({
        patientId: patient.id,
        patientName: `${patient.first_name} ${patient.last_name}`,
        dateOfDeath: dateOfDeath,
        causeOfDeath: finalCauseOfDeath,
        proofType: finalProofType,
        notes: data.remarks || "",
        files: filesData,
      });

      if (progressText) progressText.textContent = "Updating patient status...";
      await patientService.markPatientAsDeceased(
        patient.id,
        dateOfDeath,
        user.uid,
        data.remarks || "",
        deceasedRecordId
      );

      if (progressText) progressText.textContent = "Creating progress entry...";
      // Create comprehensive patient progress entry for death
      const db = getFirestore();
      const patientRef = doc(db, "patients", patient.id);

      // Prepare comprehensive death assessment data
      const deathProgressData: DeathAssessmentData = {
        dateOfDeath: dateOfDeath,
        causeOfDeath: finalCauseOfDeath,
        proofType: finalProofType,
        notes: data.remarks || "",
        deceasedRecordId: deceasedRecordId,
        // Additional metadata for comprehensive progress tracking
        patientName: `${patient.first_name} ${patient.last_name}`,
        tbCode: patient.tb_code || "UNKNOWN",
        documentsCount: filesData.length,
        recordedBy: user.displayName || user.email || "Unknown User",
        recordedAt: new Date(),
      };

      // Add detailed logging for progress entry creation
      console.log("💀 Creating comprehensive death progress entry:", {
        patientId: patient.id,
        patientName: `${patient.first_name} ${patient.last_name}`,
        tbCode: patient.tb_code,
        dateOfDeath: dateOfDeath.toISOString(),
        causeOfDeath: finalCauseOfDeath,
        proofType: finalProofType,
        hasNotes: !!(data.remarks && data.remarks.trim()),
        notesLength: data.remarks?.length || 0,
        deceasedRecordId: deceasedRecordId,
        documentsUploaded: filesData.length,
      });

      await createDeathProgressEntry(
        patient.id,
        patientRef,
        patient.tb_code || "UNKNOWN",
        deathProgressData
      );

      // Show success dialog
      await Swal.fire({
        title: "✅ Death Record Created Successfully",
        html: `
          <div style="text-align: center; padding: 20px;">
            <div style="font-size: 64px; margin-bottom: 20px;">✅</div>
            <h3 style="color: #059669; margin: 0 0 20px 0; font-weight: bold;">Patient Successfully Marked as Deceased</h3>
            
            <div style="background: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 2px solid #059669;">
              <h4 style="color: #059669; margin: 0 0 16px 0; font-weight: bold;">📋 Record Details</h4>
              <div style="text-align: left; background: white; padding: 16px; border-radius: 8px;">
                <div style="margin-bottom: 8px;"><strong>👤 Patient:</strong> ${
                  patient.first_name
                } ${patient.last_name}</div>
                <div style="margin-bottom: 8px;"><strong>🆔 Patient ID:</strong> ${
                  patient.id
                }</div>
                ${
                  patient.tb_code
                    ? `<div style="margin-bottom: 8px;"><strong>🏥 TB Code:</strong> ${patient.tb_code}</div>`
                    : ""
                }
                <div style="margin-bottom: 8px;"><strong>📅 Date of Death:</strong> ${format(
                  dateOfDeath,
                  "MMMM d, yyyy"
                )}</div>
                <div style="margin-bottom: 8px;"><strong>🩺 Cause:</strong> ${finalCauseOfDeath}</div>
                <div style="margin-bottom: 8px;"><strong>📄 Proof Type:</strong> ${finalProofType}</div>
                <div><strong>📎 Documents:</strong> ${
                  filesData.length
                } file(s) uploaded</div>
              </div>
            </div>
            
            <div style="background: #eff6ff; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #3b82f6;">
              <h5 style="color: #1e40af; margin: 0 0 8px 0; font-size: 14px;">📊 System Updates</h5>
              <p style="margin: 0; font-size: 13px; color: #1e40af;">
                ✅ Death record saved to database<br>
                ✅ Patient status updated to deceased<br>
                ✅ Documents uploaded successfully<br>
                ✅ Timeline entry created<br>
                ✅ Progress entry added to patient timeline
              </p>
            </div>
            
            <div style="background: #f3f4f6; padding: 12px; border-radius: 8px; margin: 16px 0;">
              <p style="margin: 0; font-size: 12px; color: #6b7280;">
                <strong>Record ID:</strong> ${deceasedRecordId}<br>
                <strong>Timestamp:</strong> ${new Date().toLocaleString()}
              </p>
            </div>
          </div>
        `,
        icon: "success",
        confirmButtonText: "✅ Continue",
        confirmButtonColor: "#059669",
        allowOutsideClick: false,
        allowEscapeKey: false,
        customClass: {
          popup: "swal2-show-important",
        },
      });

      toast({
        title: "Patient Marked as Deceased",
        description: `${patient.first_name} ${patient.last_name} has been marked as deceased.`,
      });
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } catch (error) {
      console.error("Error marking patient as deceased:", error);
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to mark patient as deceased.";

      await Swal.fire({
        title: "❌ Error Recording Death",
        html: `
          <div style="text-align: center; padding: 20px;">
            <div style="font-size: 48px; margin-bottom: 16px;">❌</div>
            
            <div style="background: #fef2f2; padding: 16px; border-radius: 8px; margin: 16px 0; border: 2px solid #dc2626;">
              <h4 style="color: #dc2626; margin: 0 0 12px 0; font-weight: bold;">Error Details</h4>
              <p style="margin: 0; font-size: 14px; color: #7f1d1d; text-align: left;">${errorMessage}</p>
            </div>
            
            <div style="background: #f3f4f6; padding: 12px; border-radius: 8px; margin: 16px 0;">
              <p style="margin: 0; font-size: 12px; color: #6b7280;">
                <strong>Error Location:</strong> mark-deceased-modal.tsx → onSubmit()<br>
                <strong>Timestamp:</strong> ${new Date().toLocaleString()}
              </p>
            </div>
            
            <p style="margin: 16px 0 0 0; font-size: 14px; color: #666;">
              Please try again or contact support if the problem persists.
            </p>
          </div>
        `,
        icon: "error",
        confirmButtonText: "🔄 Try Again",
        confirmButtonColor: "#dc2626",
        allowOutsideClick: false,
        allowEscapeKey: false,
        customClass: {
          popup: "swal2-show-important",
        },
      });

      toast({
        title: "Error Marking Patient as Deceased",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }

  const formatDateForInput = (date: Date | undefined) =>
    date ? format(date, "yyyy-MM-dd") : "";
  const getFileIcon = (file: FileWithPreview) => {
    if (file.type.startsWith("image/") && file.preview)
      return (
        <img
          src={file.preview}
          alt={file.name}
          className="h-12 w-12 object-cover rounded-sm"
        />
      );
    if (file.type === "application/pdf")
      return <FileText className="h-12 w-12 text-red-500" />;
    if (
      file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
      return <FileIcon className="h-12 w-12 text-blue-500" />;
    return <FileText className="h-12 w-12 text-muted-foreground" />;
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center px-2 py-4 sm:p-4 md:p-6"
      aria-labelledby="dialog-title"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          "bg-background rounded-lg shadow-xl w-full sm:max-w-lg md:max-w-2xl lg:max-w-4xl max-h-[90vh] flex flex-col",
          isLoading && "opacity-75"
        )}
      >
        <div className="p-4 sm:p-6 border-b border-border flex justify-between items-center">
          <h2
            id="dialog-title"
            className="text-base sm:text-lg font-semibold text-destructive flex items-center"
          >
            <AlertTriangle className="mr-2 h-4 w-4 sm:h-5 sm:w-5" /> Mark
            Patient as Deceased
          </h2>
          <button
            type="button"
            onClick={() => !isLoading && onClose()}
            disabled={isLoading}
            className={cn(
              "p-1 rounded-md hover:bg-muted disabled:opacity-50",
              isLoading && "cursor-not-allowed"
            )}
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={cn(
            "flex-grow overflow-y-auto",
            isLoading && "pointer-events-none"
          )}
        >
          <p className="px-4 sm:px-6 pt-4 text-sm text-muted-foreground">
            <strong>Warning:</strong> This action is permanent. Please ensure
            all information is accurate. <br />
            <span className="text-xs">
              Fields marked with <span className="text-destructive">*</span> are
              required.
            </span>
          </p>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="p-4 sm:p-6 space-y-5"
          >
            <div className="p-3 sm:p-4 border rounded-md bg-muted/20">
              <h3 className="text-sm font-semibold mb-3 text-primary">
                Step 1: Provide Death Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                <div className="space-y-1">
                  <label htmlFor="dateOfDeath" className={labelStyles}>
                    Date of Death <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="dateOfDeath"
                    type="date"
                    {...form.register("dateOfDeath")}
                    max={formatDateForInput(new Date())}
                    className={cn(
                      commonInputStyles,
                      form.formState.errors.dateOfDeath &&
                        "border-destructive focus-visible:ring-destructive"
                    )}
                    disabled={isLoading}
                  />
                  <p className="text-xs text-muted-foreground">
                    As per official records.
                  </p>
                  {form.formState.errors.dateOfDeath && (
                    <FormErrorBanner
                      message={
                        form.formState.errors.dateOfDeath.message as string
                      }
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <label htmlFor="causeOfDeath" className={labelStyles}>
                    Cause of Death <span className="text-destructive">*</span>
                  </label>
                  <CustomCombobox
                    options={DEATH_CAUSE_OPTIONS}
                    value={form.watch("causeOfDeath")}
                    onChange={(value) =>
                      form.setValue("causeOfDeath", value, {
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select cause or type other..."
                    disabled={isLoading}
                    error={
                      !!form.formState.errors.causeOfDeath ||
                      !!form.formState.errors.actualCauseOfDeath
                    }
                    allowOther={true}
                    otherValue={form.watch("actualCauseOfDeath")}
                    onOtherValueChange={(text) =>
                      form.setValue("actualCauseOfDeath", text, {
                        shouldValidate: true,
                      })
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Choose the primary cause, or specify if 'Other'.
                  </p>
                  {form.formState.errors.causeOfDeath &&
                    !form.formState.errors.actualCauseOfDeath && (
                      <FormErrorBanner
                        message={
                          form.formState.errors.causeOfDeath.message as string
                        }
                      />
                    )}
                  {form.formState.errors.actualCauseOfDeath && (
                    <FormErrorBanner
                      message={
                        form.formState.errors.actualCauseOfDeath
                          .message as string
                      }
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 sm:p-4 border rounded-md bg-muted/20">
              <h3 className="text-sm font-semibold mb-3 text-primary">
                Step 2: Attach Proof of Death
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 mb-4">
                <div className="space-y-1">
                  <label htmlFor="proofType" className={labelStyles}>
                    Proof Type <span className="text-destructive">*</span>
                  </label>
                  <CustomCombobox
                    options={DEATH_PROOF_TYPE_OPTIONS}
                    value={form.watch("proofType")}
                    onChange={(value) =>
                      form.setValue("proofType", value, {
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select proof type or type other..."
                    disabled={isLoading}
                    error={
                      !!form.formState.errors.proofType ||
                      !!form.formState.errors.actualProofType
                    }
                    allowOther={true}
                    otherValue={form.watch("actualProofType")}
                    onOtherValueChange={(text) =>
                      form.setValue("actualProofType", text, {
                        shouldValidate: true,
                      })
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    Official document type. Specify if 'Other'.
                  </p>
                  {form.formState.errors.proofType &&
                    !form.formState.errors.actualProofType && (
                      <FormErrorBanner
                        message={
                          form.formState.errors.proofType.message as string
                        }
                      />
                    )}
                  {form.formState.errors.actualProofType && (
                    <FormErrorBanner
                      message={
                        form.formState.errors.actualProofType.message as string
                      }
                    />
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="documentUploadInput" className={labelStyles}>
                  Upload Documents <span className="text-destructive">*</span>
                </label>
                <div
                  id="dropzone"
                  className={cn(
                    "mt-1 border-2 border-dashed rounded-lg p-4 sm:p-6 text-center cursor-pointer transition-colors",
                    dragActive
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/25 hover:border-primary/50",
                    (isLoading || filesData.length >= MAX_FILES) &&
                      "opacity-50 cursor-not-allowed"
                  )}
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  onClick={() =>
                    !isLoading &&
                    filesData.length < MAX_FILES &&
                    document.getElementById("documentUploadInput")?.click()
                  }
                >
                  <div className="flex flex-col items-center gap-1">
                    <Upload className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground" />
                    <p className="text-sm font-medium">
                      Drag & drop files or{" "}
                      <span className="text-primary">browse</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      JPG, PNG, PDF, DOCX (Max 5MB each, up to {MAX_FILES}{" "}
                      files)
                    </p>
                  </div>
                  <input
                    id="documentUploadInput"
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                    accept={ALLOWED_FILE_TYPES.join(",")}
                    disabled={isLoading || filesData.length >= MAX_FILES}
                  />
                </div>
                {form.formState.errors.files && (
                  <FormErrorBanner
                    message={form.formState.errors.files.message as string}
                  />
                )}
                {fileError && <FormErrorBanner message={fileError} />}

                {uploadProgress > 0 && uploadProgress < 100 && (
                  <div className="mt-2">
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 text-right">
                      Uploading: {uploadProgress}%
                    </p>
                  </div>
                )}

                {filesData.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-medium mb-2">
                      Selected files ({filesData.length}/{MAX_FILES}):
                    </p>
                    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
                      {filesData.map((f) => (
                        <div
                          key={f.id}
                          className="relative flex flex-col items-center p-2 border rounded-md group bg-muted/30 text-xs"
                        >
                          <div className="flex-shrink-0 mb-1">
                            {getFileIcon(f)}
                          </div>
                          <span
                            className="truncate w-full text-center leading-tight"
                            title={f.name}
                          >
                            {f.name}
                          </span>
                          <span className="text-muted-foreground">
                            ({(f.size / 1024).toFixed(0)} KB)
                          </span>
                          {!isLoading && (
                            <button
                              type="button"
                              onClick={() => removeFile(f.id)}
                              className="absolute top-1 right-1 bg-background/80 rounded-full p-0.5 hover:bg-destructive/20 text-destructive opacity-75 group-hover:opacity-100"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 sm:p-4 border rounded-md bg-muted/20">
              <h3 className="text-sm font-semibold mb-3 text-primary">
                Step 3: Additional Remarks (Optional)
              </h3>
              <div className="space-y-1">
                <label htmlFor="remarks" className={labelStyles}>
                  Remarks
                </label>
                <textarea
                  id="remarks"
                  placeholder="Add any other relevant information..."
                  {...form.register("remarks")}
                  disabled={isLoading}
                  rows={3}
                  className={cn(
                    commonInputStyles,
                    "min-h-[80px]",
                    form.formState.errors.remarks &&
                      "border-destructive focus-visible:ring-destructive"
                  )}
                />
                <p className="text-xs text-muted-foreground">
                  E.g., circumstances of death, other people involved, etc.
                </p>
                {form.formState.errors.remarks && (
                  <FormErrorBanner
                    message={form.formState.errors.remarks.message as string}
                  />
                )}
              </div>
            </div>

            <div className="p-3 sm:p-4 border border-destructive/50 rounded-md bg-destructive/5">
              <h3 className="text-sm font-semibold mb-2 text-black">
                Step 4: Confirm Action
              </h3>
              <label
                htmlFor="confirmationText"
                className={cn(labelStyles, "text-black")}
              >
                Type to Confirm{" "}
                <span className="text-black font-semibold">*</span>
              </label>
              <p className="text-xs text-muted-foreground py-5 mb-1">
                To confirm that{" "}
                <strong>
                  {patient.first_name} {patient.last_name}
                </strong>{" "}
                is deceased, type:
                <br />
                <code className="bg-destructive/20  px-1 py-0.5 rounded text-red-500 font-semibold tracking-wider">
                  {CONFIRMATION_PHRASE}
                </code>
              </p>
              <input
                id="confirmationText"
                type="text"
                value={confirmationText}
                onChange={(e) => setConfirmationText(e.target.value)}
                placeholder="Type the phrase here"
                disabled={isLoading}
                className={cn(
                  commonInputStyles,
                  confirmationText !== "" &&
                    confirmationText !== CONFIRMATION_PHRASE &&
                    "border-destructive bg-red-100 focus-visible:ring-destructive"
                )}
              />
              {confirmationText !== "" &&
                confirmationText !== CONFIRMATION_PHRASE && (
                  <FormErrorBanner message="The typed phrase does not match." />
                )}
            </div>
          </form>
        </div>

        <div className="p-4 sm:p-6 border-t border-border mt-auto flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => !isLoading && onClose()}
            disabled={isLoading}
            className={cn(
              buttonBaseStyles,
              secondaryButtonStyles,
              isLoading && "cursor-not-allowed"
            )}
          >
            Cancel
          </button>
          <button
            type="button"
            className={cn(
              buttonBaseStyles,
              destructiveButtonStyles,
              "flex-grow",
              (isLoading ||
                confirmationText !== CONFIRMATION_PHRASE ||
                !form.formState.isValid) &&
                "opacity-50 cursor-not-allowed"
            )}
            disabled={
              isLoading ||
              confirmationText !== CONFIRMATION_PHRASE ||
              !form.formState.isValid
            }
            onClick={handleSubmitClick}
          >
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                {uploadProgress > 0 && uploadProgress < 100
                  ? `Uploading (${uploadProgress}%)...`
                  : "Processing..."}
              </div>
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
