import { useForm, UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ReactNode, useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  monthlyCheckupSchema,
  MonthlyCheckupFormData,
} from "../monthly-checkups-schema";
import { usePhaseTransitionProcessor } from "../hooks/use-phase-transition-processor";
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
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  DocumentReference,
  Timestamp,
  doc,
  query,
  collection,
  where,
  orderBy,
  limit,
  getDocs,
  getFirestore,
  writeBatch,
  getDoc,
} from "firebase/firestore";
import {
  CriticalCheckupPanel,
  PhaseTransitionGuidance,
  CriticalField,
} from "./phase-transition-components";
import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
} from "firebase/storage";
import { db } from "@/lib/firebase";
import { format, subDays, addMonths, differenceInDays } from "date-fns";
import { labResultsService } from "../../lab-results/lab-results-service";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import {
  AlertTriangle,
  Upload,
  X,
  Image as ImageIcon,
  AlertCircle,
  Calendar,
  Loader2,
  Plus,
  FileText,
  Trash2,
  FileImage,
  File as FileIcon,
  CheckCircle,
  User,
  Activity,
  TestTube,
  Heart,
  Brain,
  MessageSquare,
  ClipboardCheck,
  Weight,
  Stethoscope,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useAuth } from "@/hooks/use-auth";
import { createMonthlyCheckupProgressEntry } from "../../patient-progress/services/patient-progress-service";
import { treatmentCompletionService } from "../../treatment-plan/treatment-completion/treatment-completion-service";
import { treatmentFailureService } from "../../treatment-plan/treatment-failure/treatment-failure-service";
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import { monthlyCheckupCompletedMessage } from "@/services/sms-fixed-messages/messages";
import Swal from "sweetalert2";

// Custom Confirmation Modal Component
function CheckupConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  data,
  patientName,
  tbCode,
  adherenceRate,
  selectedSymptoms,
  selectedSideEffects,
  otherSymptom,
  otherSideEffect,
  conductedBy,
  checkupDocuments,
  labImageFile,
  labResults,
  isSputumRequired,
  form,
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  data: MonthlyCheckupFormData;
  patientName?: string;
  tbCode?: string;
  adherenceRate?: number;
  selectedSymptoms: string[];
  selectedSideEffects: string[];
  otherSymptom: string;
  otherSideEffect: string;
  conductedBy: string;
  checkupDocuments: Array<{
    file: File;
    previewUrl?: string;
    isUploading?: boolean;
    uploadedUrl?: string;
  }>;
  labImageFile: File | null;
  labResults: Array<any>;
  isSputumRequired: boolean;
  form: UseFormReturn<MonthlyCheckupFormData>;
}) {
  if (!isOpen) return null;

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300"
      style={{
        pointerEvents: "auto",
        zIndex: 2147483647, // Maximum z-index value
        isolation: "isolate",
        position: "fixed",
      }}
      onClick={(e) => {
        // Prevent clicks on backdrop from closing modal
        if (e.target === e.currentTarget) {
          // Optionally close on backdrop click: onClose();
        }
      }}
    >
      <div
        className="confirmation-modal bg-background rounded-xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border-4 border-primary/30 animate-in zoom-in-95 slide-in-from-bottom-4 duration-300"
        style={{
          pointerEvents: "auto",
          position: "relative",
          zIndex: 2147483646,
          isolation: "isolate",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <style>{`
          .confirmation-modal {
            position: relative !important;
            z-index: 2147483646 !important;
          }
          .confirmation-modal * {
            pointer-events: auto !important;
          }
          .confirmation-modal button {
            cursor: pointer !important;
          }
          .confirmation-modal .scrollable-content {
            overflow-y: auto !important;
            scroll-behavior: smooth !important;
          }
          /* Hide other modals when confirmation modal is open */
          body:has(.confirmation-modal) .modal:not(.confirmation-modal) {
            pointer-events: none !important;
            z-index: 1 !important;
          }
        `}</style>
        {/* Header */}
        <div className="bg-primary text-primary-foreground p-6 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 bg-primary-foreground/20 rounded-full">
                <CheckCircle className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h2 className="text-2xl font-bold">
                  Confirm Monthly Checkup Submission
                </h2>
                <p className="text-primary-foreground/90 mt-1 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Review all information before submitting to patient's medical
                  record
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-primary-foreground hover:bg-primary-foreground/20 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className="scrollable-content flex-1 overflow-y-auto p-6 space-y-6"
          style={{
            maxHeight: "calc(90vh - 200px)",
            overflowY: "auto",
            position: "relative",
            zIndex: 1,
          }}
        >
          {/* Patient Summary */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-primary mb-3 flex items-center gap-2">
              <User className="h-5 w-5 text-primary" />
              Patient Summary -{" "}
              {new Date(data.checkup_date).toLocaleDateString()}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    Patient:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {patientName || "Not specified"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    TB Code:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {tbCode || "Not specified"}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    Weight:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {data.weight} kg
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    Conducted By:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {conductedBy}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    Adherence:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {adherenceRate ? adherenceRate + "%" : "Not calculated"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-primary/20">
                  <span className="text-sm font-medium text-primary/70">
                    Documents:
                  </span>
                  <span className="text-sm font-bold text-foreground">
                    {checkupDocuments.length} file(s)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Symptoms & Side Effects */}
          <div className="bg-secondary/10 border border-secondary/30 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-secondary-foreground mb-3 flex items-center gap-2">
              <Activity className="h-5 w-5 text-secondary-foreground" />
              Symptoms & Side Effects Review
            </h3>
            <div className="space-y-4">
              <div>
                <span className="text-sm font-medium text-secondary-foreground">
                  Symptoms Reported:
                </span>
                <div className="mt-2 p-3 bg-background rounded border">
                  {selectedSymptoms.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedSymptoms.map((symptom) => (
                        <Badge
                          key={symptom}
                          variant="secondary"
                          className="bg-secondary text-secondary-foreground"
                        >
                          {symptom}
                        </Badge>
                      ))}
                      {otherSymptom && (
                        <Badge
                          variant="secondary"
                          className="bg-secondary text-secondary-foreground"
                        >
                          Other: {otherSymptom}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground italic">
                      No symptoms reported
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium text-secondary-foreground">
                  Side Effects:
                </span>
                <div className="mt-2 p-3 bg-background rounded border">
                  {selectedSideEffects.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedSideEffects.map((effect) => (
                        <Badge
                          key={effect}
                          variant="destructive"
                          className="bg-red-100 text-red-800"
                        >
                          {effect}
                        </Badge>
                      ))}
                      {otherSideEffect && (
                        <Badge
                          variant="destructive"
                          className="bg-red-100 text-red-800"
                        >
                          Other: {otherSideEffect}
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <span className="text-muted-foreground italic">
                      No side effects reported
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Clinical Assessment */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-green-800 mb-3 flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-green-600" />
              Clinical Assessment
            </h3>
            <div className="space-y-3">
              <div>
                <span className="text-sm font-medium text-green-700">
                  Physical Exam Notes:
                </span>
                <div className="mt-1 p-3 bg-background rounded border text-sm">
                  {data.physical_exam_notes || (
                    <span className="text-muted-foreground italic">
                      No physical exam notes recorded
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium text-green-700">
                  Adherence Check:
                </span>
                <div className="mt-1 p-3 bg-background rounded border text-sm">
                  {data.adherence_check || (
                    <span className="text-muted-foreground italic">
                      No adherence check notes
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sputum Test Results (if required) */}
          {isSputumRequired && (
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-purple-800 mb-3 flex items-center gap-2">
                <TestTube className="h-5 w-5 text-purple-600" />
                Sputum Test Results (Required)
              </h3>
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm font-medium text-purple-700">
                      Test Result:
                    </span>
                    <div className="mt-1 p-2 bg-background rounded border text-sm font-bold">
                      {data.lab_results_summary || "Not specified"}
                    </div>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-purple-700">
                      Facility:
                    </span>
                    <div className="mt-1 p-2 bg-background rounded border text-sm">
                      {form.getValues("sputum_facility_name") ||
                        "Not specified"}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm font-medium text-purple-700">
                      Interpreting Physician:
                    </span>
                    <div className="mt-1 p-2 bg-background rounded border text-sm">
                      {form.getValues("sputum_interpreting_physician") ||
                        "Not specified"}
                    </div>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-purple-700">
                      Medical Technologist:
                    </span>
                    <div className="mt-1 p-2 bg-background rounded border text-sm">
                      {form.getValues("sputum_medical_technologist_name") ||
                        "Not specified"}
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-sm font-medium text-purple-700">
                    File Upload:
                  </span>
                  <div className="mt-1 p-2 bg-background rounded border text-sm">
                    {labImageFile ? (
                      <span className="text-green-600 font-medium">
                        ✓ {labImageFile.name} (
                        {formatFileSize(labImageFile.size)})
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic">
                        No file uploaded
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Additional Lab Results */}
          {labResults.length > 0 && (
            <div className="bg-cyan-50 border border-cyan-200 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-cyan-800 mb-3 flex items-center gap-2">
                <div className="w-2 h-2 bg-cyan-600 rounded-full"></div>
                Additional Lab Results ({labResults.length})
              </h3>
              <div className="space-y-3">
                {labResults.map((result, index) => (
                  <div key={index} className="bg-background p-3 rounded border">
                    <h4 className="font-medium text-cyan-800 mb-2">
                      Lab Result #{index + 1}: {result.test_type}
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                      <div>
                        <span className="font-medium text-cyan-700">
                          Result:
                        </span>
                        <div className="text-foreground">{result.result}</div>
                      </div>
                      <div>
                        <span className="font-medium text-cyan-700">
                          Facility:
                        </span>
                        <div className="text-foreground">
                          {result.facility_name}
                        </div>
                      </div>
                      <div>
                        <span className="font-medium text-cyan-700">File:</span>
                        <div className="text-foreground">
                          {result.uploadedFile ? (
                            <span className="text-green-600">
                              ✓ {result.uploadedFile.name}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              No file
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Care Plan & Notes */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <div className="w-2 h-2 bg-gray-600 rounded-full"></div>
              Care Plan & Additional Notes
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <span className="text-sm font-medium text-gray-700">
                  Nutrition Status:
                </span>
                <div className="mt-1 p-2 bg-background rounded border text-sm">
                  {data.nutrition_status || (
                    <span className="text-muted-foreground italic">
                      Not specified
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">
                  Mental Health:
                </span>
                <div className="mt-1 p-2 bg-background rounded border text-sm">
                  {data.mental_health_notes || (
                    <span className="text-muted-foreground italic">
                      Not specified
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">
                  Counseling Notes:
                </span>
                <div className="mt-1 p-2 bg-background rounded border text-sm">
                  {data.counseling_notes || (
                    <span className="text-muted-foreground italic">
                      Not specified
                    </span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-sm font-medium text-gray-700">
                  Follow-up Plan:
                </span>
                <div className="mt-1 p-2 bg-background rounded border text-sm">
                  {data.followup_plan || (
                    <span className="text-muted-foreground italic">
                      Not specified
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-4">
              <span className="text-sm font-medium text-gray-700">
                Additional Notes:
              </span>
              <div className="mt-1 p-2 bg-background rounded border text-sm">
                {data.notes || (
                  <span className="text-muted-foreground italic">
                    No additional notes
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Confirmation Notice */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-base font-semibold text-amber-800 mb-2">
                  Review Before Submitting
                </p>
                <p className="text-sm text-amber-700 mb-3">
                  Please review all information above before submitting. This
                  monthly checkup will be saved to the patient's medical record.
                </p>
                <div className="bg-amber-100 p-3 rounded border border-amber-200">
                  <p className="text-sm text-amber-800">
                    ✓ All data has been reviewed and is accurate
                    <br />
                    ✓ Required lab tests and documents are uploaded
                    <br />✓ Treatment progress will be automatically updated
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex-shrink-0 bg-gray-50 border-t p-6">
          <div className="flex justify-between items-center">
            <div className="text-sm text-gray-600">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span className="font-medium">
                  This action cannot be undone
                </span>
              </div>
              <span>
                Please review all information carefully before submitting
              </span>
            </div>
            <div className="flex gap-4">
              <Button
                variant="outline"
                onClick={onClose}
                className="px-8 py-3 font-semibold border-2 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 mr-2" />
                Review & Edit
              </Button>
              <Button
                onClick={onConfirm}
                className="px-8 py-3 font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg transition-all duration-200 transform hover:scale-105 cursor-pointer"
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Submit Monthly Checkup
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// Predefined data for form fields
const NUTRITION_STATUS_OPTIONS = [
  { label: "Good", value: "Good" },
  { label: "Adequate", value: "Adequate" },
  { label: "Needs improvement", value: "Needs improvement" },
  { label: "Poor", value: "Poor" },
  { label: "Severe malnutrition", value: "Severe malnutrition" },
  { label: "Other", value: "Other" },
];

const COMMON_SYMPTOMS = [
  { label: "Persistent cough", value: "Persistent cough" },
  { label: "Chest pain", value: "Chest pain" },
  { label: "Night sweats", value: "Night sweats" },
  { label: "Fatigue", value: "Fatigue" },
  { label: "Weight loss", value: "Weight loss" },
  { label: "Fever", value: "Fever" },
  { label: "Shortness of breath", value: "Shortness of breath" },
  { label: "Loss of appetite", value: "Loss of appetite" },
  { label: "No symptoms", value: "No symptoms" },
  { label: "Other", value: "Other" },
];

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

const LABS_REQUESTED_OPTIONS = [
  { label: "Sputum", value: "Sputum" },
  { label: "Smear", value: "Smear" },
  { label: "GeneXpert", value: "GeneXpert" },
  { label: "LFT", value: "LFT" },
  { label: "CBC", value: "CBC" },
  { label: "Other", value: "Other" },
];

// Define a type for the lab result templates

// Predefined lab results for each lab test type, matching lab-results-form.tsx exactly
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

const MENTAL_HEALTH_OPTIONS = [
  { label: "Good", value: "Good" },
  { label: "Mild anxiety", value: "Mild anxiety" },
  { label: "Moderate anxiety", value: "Moderate anxiety" },
  { label: "Depression symptoms", value: "Depression symptoms" },
  {
    label: "Needs referral to specialist",
    value: "Needs referral to specialist",
  },
  { label: "Other", value: "Other" },
];

export type MonitoringStatus =
  | "stable"
  | "non_adherent"
  | "adr_monitoring"
  | "follow_up_missed";

export type ReferralStatus = "not_referred" | "referred_to_dr_tb_center";

export type TreatmentPhaseStatus =
  | "not_started"
  | "2HRZE"
  | "4HR"
  | "modified"
  | "paused"
  | "completed";

export type TBDiagnosisStatus =
  | "presumptive"
  | "confirmed"
  | "ruled_out"
  | "dr_tb_detected";

export interface RegimenModification {
  patient_ref: DocumentReference;
  tb_code: string;
  previous_regimen_ref: DocumentReference;
  new_regimen_ref: DocumentReference;
  modification_reason: string;
  adverse_reaction_ref?: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  modification_date: Timestamp;
  notes: string;
}

export type SpecialPopulation =
  | "pediatric"
  | "elderly"
  | "pregnant"
  | "comorbid";

export interface MonthlyCheckupFormProps {
  form: UseFormReturn<MonthlyCheckupFormData>;
  onSubmit: (data: MonthlyCheckupFormData) => void;
  patientName?: string;
  tbCode?: string;
  calculatedAdherence?: string;
  adherenceRate?: number;
  medicationLoading?: boolean;
  isSubmitting?: boolean;
  submitButtonText?: string;
  cancelButtonText?: string;
  onCancel?: () => void;
  showPatientInfo?: boolean;
  showButtons?: boolean;
  children?: ReactNode;
  previousWeight?: number;
  isLoadingPreviousWeight?: boolean;
  isPatientDeceased?: boolean;
  // New props for required lab tests
  requiredLabTests?: string[];
  sputumTestRequired?: boolean;
  sputumTestReason?: string;
  allowSputumOverride?: boolean; // Allow manual override of sputum requirement
  treatmentMonth?: number; // Current treatment month for extension detection
  treatmentPlanId?: string; // Treatment plan ID for extension
  // Phase transition related props
  isCriticalCheckpoint?: boolean;
  isTransitionPoint?: boolean;
  requiredForPhase?: string;
  transitionType?: string;
  currentPhase?: string;
  readOnly?: boolean; // Make form fields read-only
}

// Add interface for medication intake

// Function to calculate adherence rate based on medication intakes
async function calculateMedicationAdherence(
  patientId: string,
  tbCode: string,
  checkupDate: Date
): Promise<{ rate: number; description: string }> {
  try {
    console.log("Calculating adherence for patient:", patientId);
    console.log("TB Code:", tbCode);
    console.log("Checkup date:", checkupDate);

    // Get the date 30 days before the checkup date
    const thirtyDaysBefore = subDays(checkupDate, 30);
    console.log(
      "Looking at records from:",
      thirtyDaysBefore,
      "to",
      checkupDate
    );

    // Create patient reference
    const patientRef = doc(db, "patients", patientId);

    // Query medication_intakes collection with correct fields
    const intakesQuery = query(
      collection(db, "medication_intakes"),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode),
      orderBy("due_date", "desc")
    );

    const querySnapshot = await getDocs(intakesQuery);
    console.log("Found medication intakes:", querySnapshot.size);

    // Filter results by date range in JavaScript since we can't use multiple range conditions in Firestore
    const filteredIntakes = querySnapshot.docs.filter((doc) => {
      const data = doc.data();
      const intakeDate =
        data.intake_date instanceof Timestamp
          ? data.intake_date.toDate()
          : data.due_date instanceof Timestamp
          ? data.due_date.toDate()
          : null;

      if (!intakeDate) return false;

      return intakeDate >= thirtyDaysBefore && intakeDate <= checkupDate;
    });

    console.log("Filtered intakes in date range:", filteredIntakes.length);

    if (filteredIntakes.length === 0) {
      console.log("No medication intake data found in the last 30 days");
      return {
        rate: 0,
        description: "No medication data available for the last 30 days",
      };
    }

    // Count intakes by status
    let taken = 0;
    let missed = 0;
    let pending = 0;
    let completed = 0;
    let total = filteredIntakes.length;

    // Debug the actual data we're processing
    console.log("Processing medication intakes:");

    filteredIntakes.forEach((doc) => {
      const intake = doc.data();
      // Check multiple status fields since data might be inconsistent
      const adherenceStatus =
        intake.adherence_status || intake.status || "unknown";

      // Log each intake for debugging
      console.log("Intake:", {
        id: doc.id,
        adherence_status: adherenceStatus,
        intake_date:
          intake.intake_date instanceof Timestamp
            ? intake.intake_date.toDate()
            : intake.due_date instanceof Timestamp
            ? intake.due_date.toDate()
            : null,
        medication_name: intake.medication_name,
      });

      // Count based on adherence_status (handle various status formats)
      if (adherenceStatus === "Taken" || adherenceStatus === "Completed") {
        taken++;
        completed++;
      } else if (adherenceStatus === "Missed") {
        missed++;
      } else if (adherenceStatus === "Pending") {
        pending++;
      } else {
        console.log("Unrecognized adherence_status:", adherenceStatus);
      }
    });

    console.log("Adherence status counts:", {
      taken,
      completed,
      missed,
      pending,
      total,
    });

    // Calculate adherence rate based on taken + completed intakes
    const successfulIntakes = taken + completed;
    const validIntakes = successfulIntakes + missed; // Don't count pending in denominator
    const adherenceRate =
      validIntakes > 0 ? (successfulIntakes / validIntakes) * 100 : 0;

    console.log("Calculated adherence rate:", adherenceRate);

    // Format adherence description with 30-day period mentioned
    let description = `${adherenceRate.toFixed(
      1
    )}% (${successfulIntakes}/${validIntakes}) for last 30 days`;

    if (pending > 0) {
      description += `, ${pending} pending`;
    }

    return {
      rate: parseFloat(adherenceRate.toFixed(1)),
      description,
    };
  } catch (error) {
    console.error("Error calculating medication adherence:", error);
    return { rate: 0, description: "Error calculating 30-day adherence" };
  }
}

export function MonthlyCheckupForm({
  form,
  onSubmit,
  patientName,
  tbCode,
  calculatedAdherence = "Not calculated",
  adherenceRate = 0,
  medicationLoading = false,
  isSubmitting = false,
  submitButtonText = "Submit Checkup",
  cancelButtonText = "Cancel",
  onCancel,
  showPatientInfo = true,
  showButtons = true,
  children,
  previousWeight: propPreviousWeight,
  isLoadingPreviousWeight = false,
  isPatientDeceased = false,
  // New props for required lab tests
  requiredLabTests = [],
  sputumTestRequired = false,
  sputumTestReason = "",
  allowSputumOverride = true,
  treatmentMonth,
  treatmentPlanId,
  // Phase transition related props
  isCriticalCheckpoint,
  isTransitionPoint,
  requiredForPhase,
  transitionType,
  currentPhase,
  readOnly = false,
}: MonthlyCheckupFormProps) {
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [selectedSideEffects, setSelectedSideEffects] = useState<string[]>([]);
  const [selectedLabTest, setSelectedLabTest] = useState<string>("none");
  const [selectedLabResult, setSelectedLabResult] = useState<string>("pending");
  const [otherSymptom, setOtherSymptom] = useState("");
  const [otherSideEffect, setOtherSideEffect] = useState("");
  const [otherLabTest, setOtherLabTest] = useState("");
  const [otherLabResult, setOtherLabResult] = useState("");
  const [localAdherenceRate, setLocalAdherenceRate] =
    useState<number>(adherenceRate);

  const [previousWeight, setPreviousWeight] = useState<number | undefined>(
    propPreviousWeight
  );

  // Local state for fetching previous weight directly in the form
  const [isLoadingWeight, setIsLoadingWeight] = useState(false);

  // Image upload state for lab tests (generic, not just sputum)
  const [labImageFile, setLabImageFile] = useState<File | null>(null);
  const [labImageUrl, setLabImageUrl] = useState<string>("");
  const [isUploadingLabImage, setIsUploadingLabImage] = useState(false);
  const [labImagePreview, setLabImagePreview] = useState<string | null>(null);
  const [manualSputumRequired, setManualSputumRequired] = useState(false);

  // Computed value: sputum is required if either protocol requires it OR manually overridden
  const isSputumRequired = sputumTestRequired || manualSputumRequired;

  // Computed value: lab image is required when any lab test is requested (except "none")
  const isLabImageRequired =
    selectedLabTest !== "none" && selectedLabTest !== "";

  // True when user is actually dealing with a sputum test entry
  const isSputumTestSelected = selectedLabTest === "Sputum";

  // State for form initialization tracking
  const [isProcessingExtension, setIsProcessingExtension] = useState(false);
  const [detectedTreatmentMonth, setDetectedTreatmentMonth] = useState<
    number | null
  >(null);
  const [isFormInitialized, setIsFormInitialized] = useState(false);

  // State for multiple lab results
  const [labResults, setLabResults] = useState<
    Array<{
      test_type: string;
      result: string;
      test_date: string;
      facility_name: string;
      interpreting_physician: string;
      medical_technologist_name: string;
      medical_technologist_license: string;
      uploadedFile?: File | null;
      previewUrl?: string;
      isUploading?: boolean;
    }>
  >([]);

  // Legacy state for backward compatibility
  const [labTestImageFile, setLabTestImageFile] = useState<File | null>(null);
  const [labTestImageUrl, setLabTestImageUrl] = useState<string | null>(null);
  const [labTestImageUploadProgress, setLabTestImageUploadProgress] =
    useState(0);
  // Add state variables for treatment completion and failure
  const [isProcessingTreatmentCompletion, setIsProcessingTreatmentCompletion] =
    useState(false);
  const [isProcessingTreatmentFailure, setIsProcessingTreatmentFailure] =
    useState(false);

  // State for checkup documents
  const [checkupDocuments, setCheckupDocuments] = useState<
    Array<{
      file: File;
      previewUrl?: string;
      isUploading?: boolean;
      uploadedUrl?: string;
    }>
  >([]);

  // State for conducted by field
  const [conductedBy, setConductedBy] = useState<string>("");

  // State for confirmation modal
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [pendingSubmissionData, setPendingSubmissionData] =
    useState<MonthlyCheckupFormData | null>(null);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Initialize phase transition processor
  const { processPhaseTransition, isProcessing: isProcessingPhaseTransition } =
    usePhaseTransitionProcessor();

  // Combined loading state for the overlay
  const isFormBusy =
    isSubmitting ||
    isUploadingLabImage ||
    isProcessingExtension ||
    isProcessingPhaseTransition ||
    isProcessingTreatmentCompletion ||
    isProcessingTreatmentFailure ||
    labResults.some((result) => result.isUploading) ||
    checkupDocuments.some((doc) => doc.isUploading);

  // Function to fetch previous weight directly in the form
  const fetchPreviousWeight = async (
    patientId: string,
    currentCheckupDate: Date
  ): Promise<number | undefined> => {
    try {
      setIsLoadingWeight(true);

      const db = getFirestore();
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Query patient_weights collection with proper filtering
      const patientWeightsQuery = query(
        collection(db, COLLECTIONS.PATIENT_WEIGHTS),
        where("patient_ref", "==", patientDocRef),
        where("tb_code", "==", tbCode), // Filter by TB code to ensure we get weights for this treatment
        where("created_at", "<", Timestamp.fromDate(currentCheckupDate)),
        orderBy("created_at", "desc"),
        limit(1) // Get the most recent weight record before current checkup
      );

      const weightsSnapshot = await getDocs(patientWeightsQuery);

      if (!weightsSnapshot.empty) {
        const weightRecord = weightsSnapshot.docs[0].data() as {
          weight?: number;
          created_at?: any;
          tb_code?: string;
          [key: string]: any;
        };
        const weight = weightRecord.weight;

        if (weight && weight > 0) {
          console.log(
            "Found previous weight from patient_weights:",
            weight,
            "kg",
            "TB Code:",
            weightRecord.tb_code,
            "from date:",
            weightRecord.created_at?.toDate?.()?.toISOString()
          );
          return weight;
        }
      }

      console.log(
        "No valid previous weight found in patient_weights collection for TB Code:",
        tbCode
      );
      return undefined;
    } catch (error) {
      console.error("Error fetching previous weight:", error);
      return undefined;
    } finally {
      setIsLoadingWeight(false);
    }
  };

  // Helper function to determine positive sputum result
  const isPositiveSputumResult = (result: string): boolean => {
    if (!result) return false;

    const resultLower = result.toLowerCase();

    // First check for explicit negative indicators (most specific first)
    const negativeIndicators = [
      "negative",
      "no afb seen",
      "afb not seen",
      "no acid fast bacilli",
      "smear negative",
      "mtb not detected",
    ];

    // If any negative indicator is found, it's definitely negative
    if (
      negativeIndicators.some((indicator) => resultLower.includes(indicator))
    ) {
      return false;
    }

    // Then check for positive indicators (comprehensive list matching lab-results-service.ts)
    const positiveIndicators = [
      // Sputum/Smear specific grades
      "scanty",
      "1+",
      "2+",
      "3+",
      // General positive indicators
      "positive",
      "detected",
      "mtb detected",
      "acid fast bacilli seen",
      "afb seen", // Only matches when not preceded by "no"
    ];

    return positiveIndicators.some((indicator) =>
      resultLower.includes(indicator)
    );
  };

  // Helper function to check for severe adverse reactions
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

  // Helper function to calculate treatment month based on checkup sequence index
  const calculateTreatmentMonth = async (
    checkupDate: Date, // This is the parameter we want to inspect
    patientRef?: DocumentReference,
    patientId?: string
  ): Promise<number> => {
    // LOG THE INCOMING CHECKUP DATE
    console.log(
      "[Debug] calculateTreatmentMonth called with checkupDate:",
      checkupDate instanceof Date ? checkupDate.toISOString() : checkupDate,
      "(Type:",
      typeof checkupDate,
      ")"
    );

    try {
      if (!patientRef && !patientId) {
        console.warn(
          "No patient reference provided for treatment month calculation"
        );
        return 1;
      }

      const db = getFirestore();

      // Get treatment plan to determine actual treatment start date
      let treatmentPlanQuery;
      if (patientRef) {
        treatmentPlanQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("patient_ref", "==", patientRef),
          where("status", "==", "Ongoing"),
          orderBy("created_at", "desc"),
          limit(1)
        );
      } else if (patientId) {
        const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        treatmentPlanQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("patient_ref", "==", patientDocRef),
          where("status", "==", "Ongoing"),
          orderBy("created_at", "desc"),
          limit(1)
        );
      }

      const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);

      if (treatmentPlanSnapshot.empty) {
        console.warn("No treatment plan found for patient");
        return 1;
      }

      const treatmentPlan = treatmentPlanSnapshot.docs[0].data() as {
        start_date?: Timestamp;
        [key: string]: any;
      };
      const treatmentStartDate =
        treatmentPlan.start_date?.toDate() || new Date();

      // Calculate months between treatment start and checkup date
      const monthsDiff =
        (checkupDate.getFullYear() - treatmentStartDate.getFullYear()) * 12 +
        (checkupDate.getMonth() - treatmentStartDate.getMonth()) +
        1; // +1 because month 1 starts immediately

      const treatmentMonth = Math.max(1, Math.min(12, monthsDiff)); // Cap between 1-12 months

      console.log("Treatment month calculation (date-based):", {
        treatmentStartDate: treatmentStartDate.toISOString(),
        checkupDate: checkupDate.toISOString(),
        monthsDiff,
        treatmentMonth,
      });

      return treatmentMonth;
    } catch (error) {
      console.error("Error calculating treatment month:", error);
      return 1;
    }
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
          tbCode: form.getValues().tb_code || tbCode,
        },
      });
    }, 2000);
  };

  // Conditional rendering if patient is deceased
  if (isPatientDeceased) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-destructive">Action Denied</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-4 border rounded-md bg-destructive/10 text-destructive text-center space-y-2">
            <AlertTriangle className="mx-auto h-10 w-10" />
            <p className="font-semibold">This patient is marked as Deceased.</p>
            <p>No new monthly checkups can be recorded.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  useEffect(() => {
    // Initialize selectedSymptoms and selectedSideEffects from form values if they exist
    const initialSymptoms = form.getValues().symptom_review;
    if (initialSymptoms) {
      setSelectedSymptoms(
        initialSymptoms.split(", ").map((s) => s.replace(/Other: .*/, "Other"))
      );
      if (initialSymptoms.includes("Other: ")) {
        setOtherSymptom(initialSymptoms.split("Other: ")[1] || "");
      }
    }
    const initialSideEffects = form.getValues().side_effects;
    if (initialSideEffects) {
      setSelectedSideEffects(
        initialSideEffects
          .split(", ")
          .map((s) => s.replace(/Other: .*/, "Other"))
      );
      if (initialSideEffects.includes("Other: ")) {
        setOtherSideEffect(initialSideEffects.split("Other: ")[1] || "");
      }
    }
    const initialLabsRequested = form.getValues().labs_requested;
    if (initialLabsRequested) {
      setSelectedLabTest(initialLabsRequested);
    } else if (isSputumRequired) {
      // Pre-select Sputum if it's required and no lab test is already selected
      setSelectedLabTest("Sputum");
      form.setValue("labs_requested", "Sputum");
    }
    const initialLabResults = form.getValues().lab_results_summary;
    if (initialLabResults) {
      // Check if it's a predefined result
      const isPredefined = Object.values(PREDEFINED_RESULTS).some((results) =>
        results.includes(initialLabResults)
      );
      if (isPredefined || initialLabResults === "pending") {
        setSelectedLabResult(initialLabResults);
      }
    }

    // Initialize conducted_by field from form values
    const initialConductedBy = form.getValues().conducted_by;
    if (initialConductedBy) {
      setConductedBy(initialConductedBy);
    }

    // Initialize checkup documents from form values if they exist (for edit mode)
    const initialCheckupDocs = form.getValues().checkup_documentation_files;
    if (initialCheckupDocs && initialCheckupDocs.length > 0) {
      // Convert URLs to document objects for display (read-only mode)
      const docObjects = initialCheckupDocs.map((url, index) => ({
        file: new File([], `Document_${index + 1}`, {
          type: "application/octet-stream",
        }),
        uploadedUrl: url,
        isUploading: false,
      }));
      setCheckupDocuments(docObjects);
    }

    // Mark form as initialized after a brief delay to prevent extension dialog during initialization
    setTimeout(() => {
      setIsFormInitialized(true);
    }, 100);
  }, [form, sputumTestRequired, manualSputumRequired]);

  // Effect to calculate adherence when checkup_date changes or form loads
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      if (name === "checkup_date" || !name) {
        // Calculate adherence when checkup date changes or form loads
        const patientId = value.patient_id;
        const date = value.checkup_date;
        const currentTbCode = value.tb_code || tbCode || "";

        // PRIORITIZE PASSED PROPS: If calculatedAdherence is passed from parent (reminder-scheduler), use that instead
        if (adherenceRate > 0) {
          console.log("Using passed adherence rate from props:", adherenceRate);
          setLocalAdherenceRate(adherenceRate);
          form.setValue(
            "adherence_check",
            calculatedAdherence || `${adherenceRate}% adherence rate`
          );
        } else if (patientId && date && currentTbCode) {
          // Only calculate internally if no props provided or adherenceRate is 0
          console.log("Calculating adherence internally with:", {
            patientId,
            date,
            tbCode: currentTbCode,
          });

          calculateMedicationAdherence(patientId, currentTbCode, date)
            .then((result) => {
              console.log("Calculated adherence internally:", result);
              // Update the adherence_check field with the calculated value
              form.setValue(
                "adherence_check",
                `${result.rate}% - ${result.description}`
              );
              // Also update the component's state with the calculated rate for display in the description
              setLocalAdherenceRate(result.rate);
            })
            .catch((error) => {
              console.error("Failed to calculate adherence:", error);
              form.setValue(
                "adherence_check",
                "Error calculating 30-day adherence"
              );
              setLocalAdherenceRate(0);
            });
        } else {
          console.log(
            "Cannot calculate adherence: missing patient_id, checkup_date, or tb_code",
            { patientId, date, currentTbCode }
          );
        }

        // Also fetch previous weight when checkup date changes (only if not passed as prop)
        if (patientId && date && propPreviousWeight === undefined) {
          console.log("Fetching previous weight for:", { patientId, date });
          fetchPreviousWeight(patientId, date)
            .then((weight) => {
              console.log("Fetched previous weight:", weight);
              setPreviousWeight(weight);
            })
            .catch((error) => {
              console.error("Failed to fetch previous weight:", error);
              setPreviousWeight(undefined);
            });
        } else if (propPreviousWeight !== undefined) {
          console.log(
            "Using passed previous weight from props:",
            propPreviousWeight
          );
          setPreviousWeight(propPreviousWeight);
        }
      }
    });

    return () => subscription.unsubscribe();
  }, [
    form,
    tbCode,
    fetchPreviousWeight,
    calculatedAdherence,
    propPreviousWeight,
    adherenceRate,
  ]);

  // Effect to update adherence when calculatedAdherence prop changes
  useEffect(() => {
    if (calculatedAdherence && calculatedAdherence !== "Not calculated") {
      console.log(
        "Adherence prop changed, updating form:",
        calculatedAdherence
      );
      form.setValue("adherence_check", calculatedAdherence);
    }
  }, [calculatedAdherence, form]);

  // Effect to update form with selections whenever they change
  useEffect(() => {
    // Only update if form is initialized to avoid unnecessary calls during setup
    if (isFormInitialized) {
      updateFormWithSelections();
    }
  }, [
    selectedSymptoms,
    selectedSideEffects,
    otherSymptom,
    otherSideEffect,
    selectedLabTest,
    selectedLabResult,
    isFormInitialized,
  ]);

  // Effect to update localAdherenceRate when adherenceRate prop changes
  useEffect(() => {
    if (adherenceRate > 0) {
      console.log(
        "Adherence rate prop changed, updating state:",
        adherenceRate
      );
      setLocalAdherenceRate(adherenceRate);
    }
  }, [adherenceRate]);

  // Effect to sync conductedBy state with form field
  useEffect(() => {
    if (conductedBy && conductedBy.trim() !== "") {
      form.setValue("conducted_by", conductedBy);
    }
  }, [conductedBy, form]);

  // Reset form initialization when key props change (like patient or TB code)
  useEffect(() => {
    resetFormInitialization();
  }, [patientName, tbCode]);

  // Handle lab image file selection (supports images, PDFs, and Word documents like lab-results-form)
  const handleLabImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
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
      alert("Only image files, PDF, and Word documents are allowed");
      return;
    }

    // Check file size (15MB limit for documents, 10MB for images)
    const maxSize = file.type.startsWith("image/")
      ? 10 * 1024 * 1024
      : 15 * 1024 * 1024;
    if (file.size > maxSize) {
      const sizeLimit = file.type.startsWith("image/") ? "10MB" : "15MB";
      alert(`Please select a file smaller than ${sizeLimit}`);
      return;
    }

    setLabImageFile(file);

    // Only create object URL for images, for documents we'll show file info
    if (file.type.startsWith("image/")) {
      const objectUrl = URL.createObjectURL(file);
      setLabImagePreview(objectUrl);
    } else {
      setLabImagePreview(""); // Clear preview for non-image files
    }
  };

  // Remove selected lab image
  const removeLabImage = () => {
    setLabImageFile(null);
    setLabImageUrl("");
    if (labImagePreview) {
      URL.revokeObjectURL(labImagePreview);
      setLabImagePreview(null);
    }
  };

  // Reset form initialization state (useful when form is reused)
  const resetFormInitialization = () => {
    setIsFormInitialized(false);
    setTimeout(() => {
      setIsFormInitialized(true);
    }, 100);
  };

  // Add new lab result entry
  const addLabResult = () => {
    const today = new Date();
    const dateISO = `${today.getFullYear()}-${String(
      today.getMonth() + 1
    ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    setLabResults((prev) => [
      ...prev,
      {
        test_type: "Smear",
        result: "",
        test_date: dateISO,
        facility_name: "",
        interpreting_physician: "",
        medical_technologist_name: "",
        medical_technologist_license: "",
        uploadedFile: null,
        previewUrl: "",
        isUploading: false,
      },
    ]);
  };

  // Remove lab result entry
  const removeLabResult = (index: number) => {
    setLabResults((prev) => {
      const newResults = [...prev];
      // Clean up preview URL if it's a blob URL
      if (newResults[index].previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(newResults[index].previewUrl!);
      }
      newResults.splice(index, 1);
      return newResults;
    });
  };

  // Helper function to check if a lab result is incomplete
  const isLabResultIncomplete = (
    labResult: (typeof labResults)[0]
  ): boolean => {
    return (
      !labResult.test_type ||
      labResult.test_type.trim() === "" ||
      !labResult.result ||
      labResult.result.trim() === "" ||
      !labResult.uploadedFile
    );
  };

  // Helper function to validate file format and size
  const validateFile = (file: File): { isValid: boolean; error?: string } => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    const maxImageSize = 10 * 1024 * 1024; // 10MB for images
    const maxDocSize = 15 * 1024 * 1024; // 15MB for documents

    if (!allowedTypes.includes(file.type)) {
      return {
        isValid: false,
        error:
          "Invalid file type. Please upload images (JPEG, PNG, GIF, WebP) or documents (PDF, Word).",
      };
    }

    const isImage = file.type.startsWith("image/");
    const maxSize = isImage ? maxImageSize : maxDocSize;

    if (file.size > maxSize) {
      const sizeLimitMB = isImage ? 10 : 15;
      return {
        isValid: false,
        error: `File size too large. Maximum size is ${sizeLimitMB}MB for ${
          isImage ? "images" : "documents"
        }.`,
      };
    }

    return { isValid: true };
  };

  // Update lab result data
  const updateLabResult = (
    index: number,
    updates: Partial<(typeof labResults)[0]>
  ) => {
    setLabResults((prev) => {
      const newResults = [...prev];
      newResults[index] = { ...newResults[index], ...updates };
      return newResults;
    });
  };

  const updateFormWithSelections = () => {
    // Update symptom_review based on selectedSymptoms and otherSymptom
    let symptomString = selectedSymptoms
      .filter((s) => s !== "Other")
      .join(", ");
    if (selectedSymptoms.includes("Other") && otherSymptom) {
      symptomString = symptomString
        ? `${symptomString}, Other: ${otherSymptom}`
        : `Other: ${otherSymptom}`;
    }
    console.log("🎯 Setting symptom_review to:", symptomString);
    form.setValue("symptom_review", symptomString);

    // Update side_effects based on selectedSideEffects and otherSideEffect
    let sideEffectString = selectedSideEffects
      .filter((s) => s !== "Other")
      .join(", ");
    if (selectedSideEffects.includes("Other") && otherSideEffect) {
      sideEffectString = sideEffectString
        ? `${sideEffectString}, Other: ${otherSideEffect}`
        : `Other: ${otherSideEffect}`;
    }
    console.log("🎯 Setting side_effects to:", sideEffectString);
    form.setValue("side_effects", sideEffectString);

    // Update labs_requested
    if (selectedLabTest !== "none") {
      form.setValue("labs_requested", selectedLabTest);
    } else {
      form.setValue("labs_requested", ""); // or "none"
    }

    // Update lab_results_summary
    form.setValue("lab_results_summary", selectedLabResult);
  };

  // Helper function to validate file format and size for checkup documents
  const validateCheckupDocumentFile = (
    file: File
  ): { isValid: boolean; error?: string } => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ];

    const maxSize = 15 * 1024 * 1024; // 15MB for all files

    if (!allowedTypes.includes(file.type)) {
      return {
        isValid: false,
        error:
          "Invalid file type. Please upload images, PDF, Word documents, or text files.",
      };
    }

    if (file.size > maxSize) {
      return {
        isValid: false,
        error: "File size too large. Maximum size is 15MB.",
      };
    }

    return { isValid: true };
  };

  // Handle multiple checkup documents upload
  const handleCheckupDocumentsSelect = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files || []);

    if (files.length === 0) return;

    // Validate each file
    const validFiles: File[] = [];
    const errors: string[] = [];

    files.forEach((file) => {
      const validation = validateCheckupDocumentFile(file);
      if (validation.isValid) {
        validFiles.push(file);
      } else {
        errors.push(`${file.name}: ${validation.error}`);
      }
    });

    if (errors.length > 0) {
      toast({
        variant: "destructive",
        title: "File Validation Errors",
        description: errors.join("\n"),
      });
    }

    if (validFiles.length > 0) {
      const newDocuments = validFiles.map((file) => ({
        file,
        previewUrl: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined,
        isUploading: false,
      }));

      setCheckupDocuments((prev) => [...prev, ...newDocuments]);
    }

    // Clear the input
    event.target.value = "";
  };

  // Remove a specific checkup document
  const removeCheckupDocument = (index: number) => {
    setCheckupDocuments((prev) => {
      const newDocs = [...prev];
      const doc = newDocs[index];

      // Clean up preview URL if it's a blob URL
      if (doc.previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(doc.previewUrl);
      }

      newDocs.splice(index, 1);
      return newDocs;
    });
  };

  // Get file type icon
  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith("image/")) {
      return <FileImage className="h-6 w-6 text-blue-500" />;
    } else if (fileType === "application/pdf") {
      return <FileText className="h-6 w-6 text-red-500" />;
    } else if (fileType.includes("word") || fileType.includes("document")) {
      return <FileText className="h-6 w-6 text-blue-600" />;
    } else {
      return <FileIcon className="h-6 w-6 text-gray-500" />;
    }
  };

  // Format file size for display
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleSubmit = async (data: MonthlyCheckupFormData) => {
    let labResultRefForExtension: DocumentReference | undefined = undefined;

    // Update form with current selections before processing
    updateFormWithSelections();

    // Show custom confirmation modal
    setPendingSubmissionData(data);
    setShowConfirmationModal(true);
    return; // Stop here and wait for modal confirmation
  };

  // Handle confirmation from the custom modal
  const handleConfirmSubmission = async () => {
    if (!pendingSubmissionData) return;

    const data = pendingSubmissionData;
    setShowConfirmationModal(false);
    setPendingSubmissionData(null);

    let labResultRefForExtension: DocumentReference | undefined = undefined;

    // Log the form data being submitted for debugging
    console.log("Monthly checkup form data being submitted:", {
      symptom_review: data.symptom_review,
      side_effects: data.side_effects,
      selectedSymptoms,
      selectedSideEffects,
      otherSymptom,
      otherSideEffect,
      conducted_by: conductedBy,
      checkup_documents_count: checkupDocuments.length,
    });

    // Show unclosable SweetAlert2 loading popup
    Swal.fire({
      title: "Saving Monthly Checkup",
      html: `
        <div class="text-left space-y-3">
          <div class="flex items-center gap-3 p-4 rounded-lg bg-blue-50 border-2 border-blue-200">
            <div class="animate-spin rounded-full h-8 w-8 border-4 border-blue-500 border-t-transparent"></div>
            <div class="flex-1">
              <p class="font-bold text-blue-800 text-base">Processing Monthly Checkup</p>
              <p class="text-sm text-blue-700 font-medium">Please wait while we save your data...</p>
            </div>
          </div>
          
          <div class="bg-gray-50 p-3 rounded-lg border">
            <p class="font-medium text-gray-700 mb-2 text-sm">Saving Components:</p>
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Checkup details & conducted by</span>
              </div>
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Checkup documents (${checkupDocuments.length} files)</span>
              </div>
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Symptoms & side effects review</span>
              </div>
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Lab results & file uploads</span>
              </div>
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Patient progress tracking</span>
              </div>
              <div class="flex items-center gap-2 text-sm">
                <div class="w-4 h-4 rounded-full bg-blue-500"></div>
                <span class="text-gray-700">Treatment phase evaluation</span>
              </div>
            </div>
          </div>
          
          <div class="bg-red-50 p-3 rounded-lg border border-red-200">
            <p class="text-sm font-semibold text-red-700 mb-1">Important</p>
            <p class="text-xs text-red-600">
              Please do not close this window or refresh the page while the checkup is being saved.
            </p>
          </div>
        </div>
        
        <style>
          .animate-spin {
            animation: spin 1s linear infinite;
          }
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        </style>
      `,
      allowOutsideClick: false,
      allowEscapeKey: false,
      allowEnterKey: false,
      showConfirmButton: false,
      backdrop: `
        rgba(0,0,0,0.6)
        center
        no-repeat
      `,
      customClass: {
        popup: "rounded-lg max-w-md !z-[99999]",
        title: "text-lg font-semibold text-blue-700",
        htmlContainer: "text-sm",
      },
    });

    try {
      // ------------------------------------------------------------------
      // Upload checkup documents first
      // ------------------------------------------------------------------
      const uploadedDocumentUrls: string[] = [];

      if (checkupDocuments.length > 0) {
        console.log(
          `Uploading ${checkupDocuments.length} checkup documents...`
        );

        for (let i = 0; i < checkupDocuments.length; i++) {
          const doc = checkupDocuments[i];

          // Set uploading state
          setCheckupDocuments((prev) => {
            const newDocs = [...prev];
            newDocs[i] = { ...newDocs[i], isUploading: true };
            return newDocs;
          });

          try {
            const storage = getStorage();
            const filePath = `monthly_checkups/${
              data.tb_code
            }/${Date.now()}_${i}_${doc.file.name}`;
            const fileRef = storageRef(storage, filePath);
            const uploadTask = uploadBytesResumable(fileRef, doc.file);

            await new Promise<void>((resolve, reject) => {
              uploadTask.on(
                "state_changed",
                (snapshot) => {
                  const progress =
                    (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                  console.log(
                    `Checkup document ${i + 1} upload progress: ${progress}%`
                  );
                },
                (error) => {
                  console.error(
                    `Checkup document ${i + 1} upload error:`,
                    error
                  );
                  reject(error);
                },
                async () => {
                  const downloadURL = await getDownloadURL(
                    uploadTask.snapshot.ref
                  );
                  uploadedDocumentUrls.push(downloadURL);
                  console.log(
                    `Checkup document ${i + 1} uploaded:`,
                    downloadURL
                  );

                  // Update state
                  setCheckupDocuments((prev) => {
                    const newDocs = [...prev];
                    newDocs[i] = {
                      ...newDocs[i],
                      isUploading: false,
                      uploadedUrl: downloadURL,
                    };
                    return newDocs;
                  });

                  resolve();
                }
              );
            });
          } catch (uploadError) {
            console.error(
              `Failed to upload checkup document ${i + 1}:`,
              uploadError
            );
            setCheckupDocuments((prev) => {
              const newDocs = [...prev];
              newDocs[i] = { ...newDocs[i], isUploading: false };
              return newDocs;
            });
            // Continue with other uploads even if one fails
          }
        }
      }

      // ------------------------------------------------------------------
      // Resolve Healthcare Worker reference for 'prepared_by' metadata
      // ------------------------------------------------------------------
      let healthcareWorkerRefForLabResult: DocumentReference | null = null;
      if (user?.uid) {
        try {
          const userDocRef = doc(db, COLLECTIONS.USERS, user.uid);
          const hwSnapshot = await getDocs(
            query(
              collection(db, COLLECTIONS.HEALTHCARE_WORKER),
              where("user_ref", "==", userDocRef)
            )
          );
          if (!hwSnapshot.empty) {
            healthcareWorkerRefForLabResult = doc(
              db,
              COLLECTIONS.HEALTHCARE_WORKER,
              hwSnapshot.docs[0].id
            );
          }
        } catch (hwErr) {
          console.error("Failed to fetch healthcare worker ref:", hwErr);
        }
      }

      // Add conducted_by and checkup_documentation_files to the form data before submission
      data.conducted_by = conductedBy;
      data.checkup_documentation_files = uploadedDocumentUrls;

      console.log("✅ Final data being passed to onSubmit:", {
        conducted_by: data.conducted_by,
        checkup_documentation_files: data.checkup_documentation_files,
        uploadedDocumentUrls,
        conductedBy,
        totalFields: Object.keys(data).length,
      });

      // Validate additional lab results before submission
      if (labResults.length > 0) {
        const validationErrors: string[] = [];

        labResults.forEach((labResult, index) => {
          const resultNumber = index + 1;

          // Check if test_type is selected
          if (!labResult.test_type || labResult.test_type.trim() === "") {
            validationErrors.push(
              `Lab Result #${resultNumber}: Test type is required`
            );
          }

          // Facility name
          if (
            !labResult.facility_name ||
            labResult.facility_name.trim() === ""
          ) {
            validationErrors.push(
              `Lab Result #${resultNumber}: Facility name is required`
            );
          }

          // Interpreting physician
          if (
            !labResult.interpreting_physician ||
            labResult.interpreting_physician.trim() === ""
          ) {
            validationErrors.push(
              `Lab Result #${resultNumber}: Interpreting physician is required`
            );
          }

          // Med tech name & license
          if (
            !labResult.medical_technologist_name ||
            labResult.medical_technologist_name.trim() === ""
          ) {
            validationErrors.push(
              `Lab Result #${resultNumber}: Medical technologist name is required`
            );
          }
          if (
            !labResult.medical_technologist_license ||
            labResult.medical_technologist_license.trim() === ""
          ) {
            validationErrors.push(
              `Lab Result #${resultNumber}: Medical technologist license is required`
            );
          }

          // Check if result is provided
          if (!labResult.result || labResult.result.trim() === "") {
            validationErrors.push(
              `Lab Result #${resultNumber}: Test result is required`
            );
          }

          // Check if file is uploaded
          if (!labResult.uploadedFile) {
            validationErrors.push(
              `Lab Result #${resultNumber}: File upload is required`
            );
          } else {
            // Validate file format and size
            const fileValidation = validateFile(labResult.uploadedFile);
            if (!fileValidation.isValid) {
              validationErrors.push(
                `Lab Result #${resultNumber}: ${fileValidation.error}`
              );
            }
          }
        });

        if (validationErrors.length > 0) {
          const message =
            validationErrors.length === 1
              ? validationErrors[0]
              : `Multiple validation errors:\n• ${validationErrors.join(
                  "\n• "
                )}`;

          toast({
            variant: "destructive",
            title: "Validation Error",
            description: message,
          });
          return; // Prevent submission
        }
      }
      // Check if this is a treatment completion or failure scenario
      const isTreatmentCompletion =
        currentPhase?.toLowerCase() === "continuation" &&
        (treatmentMonth === 6 ||
          (treatmentMonth === 5 &&
            data.lab_results_summary?.toLowerCase().includes("negative")));

      const isTreatmentFailure =
        (treatmentMonth === 5 || treatmentMonth === 6) &&
        data.lab_results_summary?.toLowerCase().includes("positive");

      // Set loading state immediately if treatment completion or failure
      if (isTreatmentCompletion) {
        setIsProcessingTreatmentCompletion(true);
      } else if (isTreatmentFailure) {
        setIsProcessingTreatmentFailure(true);
      }

      // Process multiple lab results if any are provided
      if (labResults.length > 0) {
        console.log(
          `Processing ${labResults.length} additional lab results...`
        );

        // Fetch the active treatment plan for this patient to get proper treatment_plan_ref
        let treatmentPlanRef: DocumentReference | null = null;
        try {
          const { treatmentPlanService } = await import(
            "../../treatment-plan/treatment-plan-service"
          );
          const patientId = data.patient_id;

          if (patientId) {
            const activePlan =
              await treatmentPlanService.getActiveTreatmentPlan(patientId);
            if (activePlan) {
              treatmentPlanRef = doc(
                db,
                COLLECTIONS.TREATMENT_PLAN,
                activePlan.id
              );
              console.log("✅ Found active treatment plan:", activePlan.id);
            } else {
              console.warn(
                "⚠️ No active treatment plan found for patient, will create lab results without treatment_plan_ref"
              );
            }
          }
        } catch (treatmentPlanError) {
          console.error(
            "❌ Error fetching treatment plan:",
            treatmentPlanError
          );
          // Continue without treatment plan ref rather than fail
        }

        // Process each lab result individually
        for (let i = 0; i < labResults.length; i++) {
          const labResult = labResults[i];

          const labTestData: any = {
            patient_ref: doc(db, COLLECTIONS.PATIENTS, data.patient_id),
            tb_code: data.tb_code,
            test_type: labResult.test_type,
            result: labResult.result,
            test_date: labResult.test_date
              ? new Date(labResult.test_date)
              : data.checkup_date,
            is_follow_up: true,
            notes: `Lab test recorded during Month ${treatmentMonth} checkup (Result ${
              i + 1
            }/${labResults.length}).`,
            facility_name: labResult.facility_name,
            interpreting_physician: labResult.interpreting_physician,
            medical_technologist_name: labResult.medical_technologist_name,
            medical_technologist_license:
              labResult.medical_technologist_license,
            ...(healthcareWorkerRefForLabResult && {
              prepared_by: healthcareWorkerRefForLabResult,
            }),
          };

          // Only add treatment_plan_ref if we successfully fetched it
          if (treatmentPlanRef) {
            labTestData.treatment_plan_ref = treatmentPlanRef;
          }

          // Handle file upload for this lab result
          if (labResult.uploadedFile) {
            console.log(`Uploading lab test image for result ${i + 1}...`);
            updateLabResult(i, { isUploading: true });

            const storage = getStorage();
            const filePath = `lab_results/${data.tb_code}/${Date.now()}_${
              i + 1
            }_${labResult.uploadedFile.name}`;
            const fileRef = storageRef(storage, filePath);
            const uploadTask = uploadBytesResumable(
              fileRef,
              labResult.uploadedFile
            );

            await new Promise<void>((resolve, reject) => {
              uploadTask.on(
                "state_changed",
                (snapshot) => {
                  const progress =
                    (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                  console.log(
                    `Upload progress for result ${i + 1}: ${progress}%`
                  );
                },
                (error) => {
                  console.error(
                    `Lab image upload error for result ${i + 1}:`,
                    error
                  );
                  updateLabResult(i, { isUploading: false });
                  reject(error);
                },
                async () => {
                  const downloadURL = await getDownloadURL(
                    uploadTask.snapshot.ref
                  );
                  labTestData.file_upload = downloadURL;
                  updateLabResult(i, { isUploading: false });
                  console.log(`Lab test image ${i + 1} uploaded:`, downloadURL);
                  resolve();
                }
              );
            });
          }

          const createdLabResultId = await labResultsService.createLabResult(
            labTestData
          );

          // Store the first lab result reference for extension logic
          if (i === 0) {
            const createdLabResultRef = doc(
              db,
              COLLECTIONS.LAB_RESULTS,
              createdLabResultId
            );
            labResultRefForExtension = createdLabResultRef;
            data.lab_result_ref = createdLabResultRef;
          }

          console.log(
            `Lab result ${i + 1} created with ID:`,
            createdLabResultId
          );
        }
      }

      // Enhanced sputum path: When sputum is required and lab result summary is available
      if (sputumTestRequired && data.lab_results_summary) {
        console.log("Processing sputum test with enhanced metadata...");
        console.log("📋 Sputum test conditions:", {
          sputumTestRequired,
          hasLabResultsSummary: !!data.lab_results_summary,
          hasFacilityName: !!form.getValues("sputum_facility_name"),
          hasInterpretingPhysician: !!form.getValues(
            "sputum_interpreting_physician"
          ),
          hasMedTechName: !!form.getValues("sputum_medical_technologist_name"),
          hasMedTechLicense: !!form.getValues(
            "sputum_medical_technologist_license"
          ),
        });

        // Fetch the active treatment plan for this patient to get proper treatment_plan_ref
        let treatmentPlanRef: DocumentReference | null = null;
        try {
          const { treatmentPlanService } = await import(
            "../../treatment-plan/treatment-plan-service"
          );
          const patientId = data.patient_id;

          if (patientId) {
            const activePlan =
              await treatmentPlanService.getActiveTreatmentPlan(patientId);
            if (activePlan) {
              treatmentPlanRef = doc(
                db,
                COLLECTIONS.TREATMENT_PLAN,
                activePlan.id
              );
              console.log("✅ Found active treatment plan:", activePlan.id);
            } else {
              console.warn(
                "⚠️ No active treatment plan found for patient, will create lab result without treatment_plan_ref"
              );
            }
          }
        } catch (treatmentPlanError) {
          console.error(
            "❌ Error fetching treatment plan:",
            treatmentPlanError
          );
          // Continue without treatment plan ref rather than fail
        }

        const labTestData: any = {
          patient_ref: doc(db, COLLECTIONS.PATIENTS, data.patient_id),
          tb_code: data.tb_code,
          test_type: "Sputum",
          result: data.lab_results_summary,
          test_date: data.checkup_date,
          is_follow_up: true,
          notes: `Sputum test recorded during Month ${treatmentMonth} checkup with complete metadata.`,
          facility_name: form.getValues("sputum_facility_name") || "",
          interpreting_physician:
            form.getValues("sputum_interpreting_physician") || "",
          medical_technologist_name:
            form.getValues("sputum_medical_technologist_name") || "",
          medical_technologist_license:
            form.getValues("sputum_medical_technologist_license") || "",
          ...(healthcareWorkerRefForLabResult && {
            prepared_by: healthcareWorkerRefForLabResult,
          }),
        };

        // Only add treatment_plan_ref if we successfully fetched it
        if (treatmentPlanRef) {
          labTestData.treatment_plan_ref = treatmentPlanRef;
        }

        // Handle file upload for enhanced sputum test
        if (labImageFile) {
          console.log("Uploading sputum test image...");
          const storage = getStorage();
          const filePath = `lab_results/${data.tb_code}/${Date.now()}_sputum_${
            labImageFile.name
          }`;
          const fileRef = storageRef(storage, filePath);
          const uploadTask = uploadBytesResumable(fileRef, labImageFile);

          await new Promise<void>((resolve, reject) => {
            uploadTask.on(
              "state_changed",
              (snapshot) => {
                const progress =
                  (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                console.log("Sputum upload progress:", progress + "%");
              },
              (uploadError) => {
                console.error("Sputum image upload error:", uploadError);
                reject(uploadError);
              },
              async () => {
                const downloadURL = await getDownloadURL(
                  uploadTask.snapshot.ref
                );
                labTestData.file_upload = downloadURL;
                setLabImageUrl(downloadURL);
                console.log("Sputum test image uploaded:", downloadURL);
                resolve();
              }
            );
          });
        } else if (labImageUrl) {
          // If there's already an uploaded file URL, use it
          labTestData.file_upload = labImageUrl;
        }

        const createdLabResultId = await labResultsService.createLabResult(
          labTestData
        );
        // Convert the returned ID to a DocumentReference
        const createdLabResultRef = doc(
          db,
          COLLECTIONS.LAB_RESULTS,
          createdLabResultId
        );
        labResultRefForExtension = createdLabResultRef;
        data.lab_result_ref = createdLabResultRef;
        console.log(
          "Enhanced sputum lab result created with ID:",
          createdLabResultId
        );
      }

      // Create patient progress entry for treatment completion
      try {
        console.log("📊 Creating patient progress entry for monthly checkup");

        const checkupAssessmentData = {
          weight: data.weight,
          symptom_review: data.symptom_review,
          side_effects: data.side_effects,
          lab_results_summary: data.lab_results_summary,
          checkup_completed: true,
        };

        await createMonthlyCheckupProgressEntry(
          data.patient_id,
          doc(db, COLLECTIONS.PATIENTS, data.patient_id),
          data.tb_code,
          checkupAssessmentData,
          data.checkup_date
        );
        console.log("✅ Patient progress entry created successfully");
      } catch (progressError) {
        console.error(
          "❌ Error creating patient progress entry:",
          progressError
        );
        // Don't throw - we don't want to fail the checkup submission
      }

      // Send SMS notification for monthly checkup completion
      try {
        // Get patient data to find contact information
        const patientRef = doc(db, COLLECTIONS.PATIENTS, data.patient_id);
        const patientDoc = await getDoc(patientRef);

        if (patientDoc.exists()) {
          const patientData = patientDoc.data();

          if (patientData.contact_number && patientData.user_ref) {
            // Get user data for name
            const userDoc = await getDoc(patientData.user_ref);

            if (userDoc.exists()) {
              const userData = userDoc.data();
              const patientName = `${(userData as any).first_name || ""} ${
                (userData as any).last_name || ""
              }`.trim();

              // Calculate next checkup date (1 month later)
              const nextCheckupDate = new Date(data.checkup_date);
              nextCheckupDate.setMonth(nextCheckupDate.getMonth() + 1);

              // Get current month in treatment
              const treatmentMonthInfo = treatmentMonth
                ? `Month ${treatmentMonth}`
                : "Regular monthly checkup";

              // Determine result summary
              let resultSummary = "Completed successfully";
              if (data.lab_results_summary) {
                resultSummary = `${data.lab_results_summary}`;
              }

              // Send SMS notification
              await sendSms({
                recipients: [patientData.contact_number],
                message: monthlyCheckupCompletedMessage(
                  patientName,
                  treatmentMonthInfo,
                  resultSummary,
                  nextCheckupDate
                ),
              });

              console.log("✅ Monthly checkup SMS notification sent");

              // Create in-app notification
              await patientNotificationService.createPatientNotification({
                patient_ref: patientRef,
                tb_code: data.tb_code,
                notification_type: "monthly_checkup_completed",
                notification_msg: `Your monthly checkup has been completed. Next checkup scheduled for ${nextCheckupDate.toLocaleDateString()}.`,
                trigger_source: "monthly_checkup_form",
                notification_isRead: false,
              });

              console.log("✅ Monthly checkup in-app notification created");
            }
          }
        }
      } catch (notificationError) {
        console.error(
          "❌ Error sending monthly checkup notifications:",
          notificationError
        );
        // Don't throw - we don't want to fail the checkup submission
      }

      await onSubmit(data);
      console.log("Monthly checkup data submitted successfully.");

      // Close the loading popup and show success
      Swal.close();

      // Show success message with SweetAlert2
      await Swal.fire({
        icon: "success",
        title: "Monthly Checkup Saved!",
        html: `
          <div class="text-left space-y-3">
            <div class="bg-green-50 p-3 rounded-lg border border-green-200">
              <p class="text-sm text-green-700 mb-2">✅ Successfully saved:</p>
              <ul class="text-xs text-green-600 space-y-1 ml-4">
                <li>• Symptoms review: ${
                  data.symptom_review || "None reported"
                }</li>
                <li>• Side effects: ${data.side_effects || "None reported"}</li>
                <li>• Lab results and file uploads</li>
                <li>• Treatment progress tracking</li>
              </ul>
            </div>
          </div>
        `,
        confirmButtonText: "Continue",
        customClass: {
          popup: "rounded-lg !z-[99999]",
          confirmButton:
            "bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-md",
        },
        timer: 3000,
        timerProgressBar: true,
      });

      // Merge sputum-specific metadata into the object that will be persisted
      if (isSputumTestSelected || isSputumRequired) {
        data.sputum_facility_name =
          form.getValues("sputum_facility_name") || "";
        data.sputum_interpreting_physician =
          form.getValues("sputum_interpreting_physician") || "";
        data.sputum_medical_technologist_name =
          form.getValues("sputum_medical_technologist_name") || "";
        data.sputum_medical_technologist_license =
          form.getValues("sputum_medical_technologist_license") || "";
        data.sputum_test_date = form.getValues("sputum_test_date") || "";
        if (labImageUrl) {
          data.sputum_file_upload = labImageUrl;
        }
      }

      // Process phase transitions if this is a critical checkpoint
      if (isCriticalCheckpoint && treatmentPlanId && currentPhase) {
        const sputumResult = data.lab_results_summary
          ? isPositiveSputumResult(data.lab_results_summary)
            ? "positive"
            : "negative"
          : undefined;

        const phaseTransitionResult = await processPhaseTransition({
          patientId: data.patient_id,
          tbCode: data.tb_code,
          treatmentPlanId,
          currentPhase: currentPhase,
          checkupMonth: treatmentMonth || 1,
          checkupDate: new Date(data.checkup_date),
          sputumResult,
          isCriticalCheckpoint: isCriticalCheckpoint,
        });

        console.log(
          "Phase transition processing result:",
          phaseTransitionResult
        );

        // Phase transition engine handles all transitions including intensive phase extension
        if (
          phaseTransitionResult.processed &&
          phaseTransitionResult.success &&
          "toPhase" in phaseTransitionResult &&
          phaseTransitionResult.toPhase
        ) {
          console.log(
            `✅ Phase transition completed successfully: ${phaseTransitionResult.fromPhase} → ${phaseTransitionResult.toPhase}`
          );
          // Phase transition engine has handled everything (including intensive phase extension if needed)
          return;
        }
      }
    } catch (error) {
      console.error(
        "Error during monthly checkup submission or extension check:",
        error
      );

      // Close the loading popup and show error
      Swal.close();

      // Show error message with SweetAlert2
      await Swal.fire({
        icon: "error",
        title: "Error Saving Checkup",
        html: `
          <div class="text-left space-y-3">
            <div class="bg-red-50 p-3 rounded-lg border border-red-200">
              <p class="text-sm text-red-700 mb-2">❌ Error occurred:</p>
              <p class="text-xs text-red-600 font-mono bg-red-100 p-2 rounded">
                ${
                  error instanceof Error
                    ? error.message
                    : "An unexpected error occurred."
                }
              </p>
            </div>
            <div class="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
              <p class="text-xs text-yellow-700">
                💡 Your form data has been preserved. Please try submitting again or contact support if the issue persists.
              </p>
            </div>
          </div>
        `,
        confirmButtonText: "Try Again",
        customClass: {
          popup: "rounded-lg !z-[99999]",
          confirmButton:
            "bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-md",
        },
      });

      toast({
        variant: "destructive",
        title: "Submission Error",
        description:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred.",
      });
    } finally {
      // Reset loading states
      setIsProcessingTreatmentCompletion(false);
      setIsProcessingTreatmentFailure(false);
    }
  };

  return (
    <>
      {/* Custom Confirmation Modal */}
      <CheckupConfirmationModal
        isOpen={showConfirmationModal}
        onClose={() => {
          setShowConfirmationModal(false);
          setPendingSubmissionData(null);
        }}
        onConfirm={handleConfirmSubmission}
        data={pendingSubmissionData!}
        patientName={patientName}
        tbCode={tbCode}
        adherenceRate={adherenceRate}
        selectedSymptoms={selectedSymptoms}
        selectedSideEffects={selectedSideEffects}
        otherSymptom={otherSymptom}
        otherSideEffect={otherSideEffect}
        conductedBy={conductedBy}
        checkupDocuments={checkupDocuments}
        labImageFile={labImageFile}
        labResults={labResults}
        isSputumRequired={isSputumRequired}
        form={form}
      />

      <Card
        className={`w-full relative ${
          showConfirmationModal ? "pointer-events-none opacity-50 blur-sm" : ""
        }`}
        style={{
          zIndex: showConfirmationModal ? -1 : "auto",
        }}
      >
        {" "}
        {/* Full Page Loading Overlay */}
        {isFormBusy && (
          <div className="fixed h-screen w-screen inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center z-[5000]">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-lg font-medium text-foreground">Processing...</p>
            <p className="text-sm text-muted-foreground">
              Please wait while we handle your request.
            </p>
          </div>
        )}
        {showPatientInfo && patientName && tbCode && (
          <CardHeader>
            <CardTitle>
              Checkup for: {patientName} (TB Code: {tbCode})
            </CardTitle>
            {previousWeight !== undefined && (
              <CardDescription>
                Previous Weight: {previousWeight} kg
              </CardDescription>
            )}
            {isLoadingWeight && (
              <CardDescription>Loading previous weight...</CardDescription>
            )}
          </CardHeader>
        )}
        <CardContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              className="space-y-6"
            >
              {/* Critical Checkpoint Alert - Only shown for critical checkpoints */}
              {isCriticalCheckpoint && (
                <CriticalCheckupPanel
                  severity={
                    transitionType === "treatment_completion"
                      ? "critical"
                      : "warning"
                  }
                  title={`Critical ${
                    requiredForPhase?.charAt(0).toUpperCase() +
                      requiredForPhase?.slice(1) || ""
                  } Phase Checkpoint`}
                >
                  <PhaseTransitionGuidance
                    checkupMonth={treatmentMonth || 0}
                    currentPhase={currentPhase || "intensive"}
                    sputumRequired={sputumTestRequired}
                  />

                  {sputumTestRequired && (
                    <div className="text-sm font-medium text-amber-700 dark:text-amber-400 mt-2 flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-400"
                      >
                        Required
                      </Badge>
                      Sputum test result is required for this checkpoint
                    </div>
                  )}
                </CriticalCheckupPanel>
              )}

              {/* Basic Vitals */}
              <div className="space-y-4 p-4  rounded-md">
                <h3 className="text-lg font-medium">Basic Vitals</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="checkup_date"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Checkup Date</FormLabel>
                        <FormControl>
                          <Input
                            type="date"
                            {...field}
                            value={
                              field.value instanceof Date
                                ? format(field.value, "yyyy-MM-dd")
                                : field.value || ""
                            }
                            onChange={(e) =>
                              field.onChange(new Date(e.target.value))
                            }
                            disabled={isSubmitting || isPatientDeceased || true}
                            readOnly={true}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="weight"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Current Weight (kg)</FormLabel>
                        <FormControl>
                          <Input
                            min={0}
                            type="number"
                            step="0.1"
                            placeholder="Enter current weight"
                            {...field}
                            value={field.value || ""}
                            onChange={(e) => {
                              const inputValue = e.target.value.trim();
                              if (inputValue === "") {
                                field.onChange(undefined); // Clear the field
                              } else {
                                const parsedValue = parseFloat(inputValue);
                                field.onChange(
                                  isNaN(parsedValue) ? undefined : parsedValue
                                );
                              }
                            }}
                            disabled={
                              isSubmitting || isPatientDeceased || readOnly
                            }
                          />
                        </FormControl>
                        {/* Previous weight display and helper text */}
                        {previousWeight !== undefined && !isLoadingWeight && (
                          <div className="mt-2 p-2 bg-muted/50 rounded-md border">
                            <span className="text-sm text-muted-foreground">
                              Previous Weight:{" "}
                              <span className="font-medium text-foreground">
                                {previousWeight} kg
                              </span>
                              {/* Show current weight or use previous weight as default */}
                              {field.value && !isNaN(field.value) ? (
                                <span className="ml-2 text-xs">
                                  (
                                  {field.value > previousWeight ? (
                                    <span className="text-green-600">
                                      +
                                      {(field.value - previousWeight).toFixed(
                                        1
                                      )}{" "}
                                      kg
                                    </span>
                                  ) : field.value < previousWeight ? (
                                    <span className="text-red-600">
                                      {(field.value - previousWeight).toFixed(
                                        1
                                      )}{" "}
                                      kg
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">
                                      No change
                                    </span>
                                  )}
                                  )
                                </span>
                              ) : (
                                <div className="mt-1 text-xs text-blue-600 bg-blue-50 p-2 rounded border">
                                  💡 <strong>Current weight:</strong>{" "}
                                  {previousWeight} kg (using previous weight)
                                  <br />
                                  <span className="text-blue-500">
                                    Enter a new weight above to update and see
                                    the change
                                  </span>
                                </div>
                              )}
                            </span>
                          </div>
                        )}
                        {/* Helper text when no previous weight */}
                        {previousWeight === undefined && !isLoadingWeight && (
                          <div className="mt-2 p-2 bg-blue-50 rounded-md border border-blue-200">
                            <div className="text-xs text-blue-700">
                              💡 This will be recorded as the baseline weight
                              for future comparisons
                            </div>
                          </div>
                        )}
                        {isLoadingWeight && (
                          <div className="mt-2 p-2 bg-muted/30 rounded-md border">
                            <span className="text-sm text-muted-foreground">
                              Loading previous weight...
                            </span>
                          </div>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Checkup Information */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">Checkup Information</h3>

                {/* Conducted By Field */}
                <FormField
                  control={form.control}
                  name="conducted_by"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Conducted By</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter the name of the healthcare worker conducting this checkup"
                          {...field}
                          value={conductedBy}
                          onChange={(e) => {
                            setConductedBy(e.target.value);
                            field.onChange(e.target.value);
                          }}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        Name of the healthcare professional conducting this
                        monthly checkup
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Checkup Documents Section */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <FormLabel className="text-base font-medium">
                        Checkup Documents
                      </FormLabel>
                      <p className="text-sm text-muted-foreground mt-1">
                        Upload supporting documents for this checkup (images,
                        PDFs, Word docs, etc.)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        document
                          .getElementById("checkup-documents-upload")
                          ?.click()
                      }
                      disabled={isSubmitting || isPatientDeceased || readOnly}
                      className="flex items-center gap-2"
                    >
                      <Upload className="h-4 w-4" />
                      Add Documents
                    </Button>
                  </div>

                  <input
                    id="checkup-documents-upload"
                    type="file"
                    multiple
                    accept="image/*,.pdf,.docx,.doc,.txt"
                    onChange={handleCheckupDocumentsSelect}
                    className="hidden"
                    disabled={isSubmitting || isPatientDeceased || readOnly}
                  />

                  {checkupDocuments.length === 0 ? (
                    <div
                      className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors cursor-pointer"
                      onClick={() =>
                        document
                          .getElementById("checkup-documents-upload")
                          ?.click()
                      }
                    >
                      <div className="flex flex-col items-center gap-3">
                        <div className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center">
                          <Upload className="h-6 w-6 text-gray-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-700">
                            Upload checkup documents
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            Images, PDF, Word docs, text files (max 15MB each)
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {checkupDocuments.map((doc, index) => (
                        <div
                          key={index}
                          className="flex items-center gap-4 p-3 bg-gray-50 border rounded-lg relative"
                        >
                          {/* File Icon */}
                          <div className="flex-shrink-0">
                            {getFileIcon(doc.file.type)}
                          </div>

                          {/* File Info */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {doc.file.name}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <span>{formatFileSize(doc.file.size)}</span>
                              <span>•</span>
                              <span className="capitalize">
                                {doc.file.type.split("/")[0] === "image"
                                  ? "Image"
                                  : doc.file.type === "application/pdf"
                                  ? "PDF"
                                  : doc.file.type.includes("word")
                                  ? "Word Document"
                                  : "Document"}
                              </span>
                            </div>
                          </div>

                          {/* Preview for images */}
                          {doc.previewUrl && (
                            <div className="flex-shrink-0">
                              <img
                                src={doc.previewUrl}
                                alt="Preview"
                                className="w-12 h-12 object-cover rounded border cursor-pointer hover:opacity-80 transition-opacity"
                                onClick={() =>
                                  window.open(doc.previewUrl, "_blank")
                                }
                              />
                            </div>
                          )}

                          {/* Upload Status */}
                          {doc.isUploading && (
                            <div className="absolute inset-0 bg-white/80 flex items-center justify-center rounded-lg">
                              <div className="flex items-center gap-2 text-blue-600">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <span className="text-sm">Uploading...</span>
                              </div>
                            </div>
                          )}

                          {/* Upload Success */}
                          {doc.uploadedUrl && !doc.isUploading && (
                            <div className="flex-shrink-0">
                              <div className="h-6 w-6 bg-green-100 rounded-full flex items-center justify-center">
                                <svg
                                  className="h-3 w-3 text-green-600"
                                  fill="currentColor"
                                  viewBox="0 0 20 20"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </div>
                            </div>
                          )}

                          {/* Remove Button */}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeCheckupDocument(index)}
                            disabled={
                              isSubmitting ||
                              isPatientDeceased ||
                              readOnly ||
                              doc.isUploading
                            }
                            className="flex-shrink-0 h-8 w-8 p-0"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}

                      {/* Summary */}
                      <div className="flex items-center justify-between text-xs text-gray-500 bg-blue-50 p-2 rounded border">
                        <span>
                          {checkupDocuments.length} document
                          {checkupDocuments.length !== 1 ? "s" : ""} selected
                        </span>
                        <span>
                          Total size:{" "}
                          {formatFileSize(
                            checkupDocuments.reduce(
                              (total, doc) => total + doc.file.size,
                              0
                            )
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Symptom Review */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">Symptom Review</h3>
                <FormField
                  control={form.control}
                  name="symptom_review"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Select Symptoms Experienced</FormLabel>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-2">
                        {COMMON_SYMPTOMS.map((symptom) => (
                          <Button
                            key={symptom.value}
                            type="button"
                            variant={
                              selectedSymptoms.includes(symptom.value)
                                ? "default"
                                : "outline"
                            }
                            onClick={() => {
                              let newSymptoms: string[];
                              if (symptom.value === "No symptoms") {
                                if (selectedSymptoms.includes("No symptoms")) {
                                  newSymptoms = []; // Deselect "No symptoms"
                                } else {
                                  newSymptoms = ["No symptoms"]; // Select only "No symptoms"
                                }
                              } else {
                                // If other symptom is clicked, deselect "No symptoms"
                                newSymptoms = selectedSymptoms.filter(
                                  (s) => s !== "No symptoms"
                                );
                                if (newSymptoms.includes(symptom.value)) {
                                  newSymptoms = newSymptoms.filter(
                                    (s) => s !== symptom.value
                                  ); // Deselect current
                                } else {
                                  newSymptoms.push(symptom.value); // Select current
                                }
                              }
                              setSelectedSymptoms(newSymptoms);
                            }}
                            className="w-full justify-start text-left h-auto py-2 px-3 text-sm"
                            disabled={
                              isSubmitting ||
                              isPatientDeceased ||
                              (symptom.value !== "No symptoms" &&
                                selectedSymptoms.includes("No symptoms"))
                            }
                          >
                            {symptom.label}
                          </Button>
                        ))}
                      </div>
                      {selectedSymptoms.includes("Other") &&
                        !selectedSymptoms.includes("No symptoms") && (
                          <FormControl>
                            <Textarea
                              placeholder="Describe other symptoms"
                              value={otherSymptom}
                              onChange={(e) => {
                                setOtherSymptom(e.target.value);
                              }}
                              className="mt-2"
                              disabled={
                                isSubmitting ||
                                isPatientDeceased ||
                                selectedSymptoms.includes("No symptoms")
                              }
                            />
                          </FormControl>
                        )}

                      {/* Symptoms Meter */}
                      <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-slate-700">
                            Symptoms Severity Meter
                          </span>
                          <span className="text-xs text-slate-500">
                            {selectedSymptoms.includes("No symptoms")
                              ? "0/8"
                              : `${
                                  selectedSymptoms.filter((s) => s !== "Other")
                                    .length
                                }/${COMMON_SYMPTOMS.length - 2}`}{" "}
                            symptoms
                          </span>
                        </div>
                        <Progress
                          value={
                            selectedSymptoms.includes("No symptoms")
                              ? 0
                              : (selectedSymptoms.filter((s) => s !== "Other")
                                  .length /
                                  (COMMON_SYMPTOMS.length - 2)) *
                                100
                          }
                          className="w-full h-2"
                        />
                        <div className="flex justify-between text-xs text-slate-400 mt-1">
                          <span>Minimal</span>
                          <span>Moderate</span>
                          <span>Severe</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {selectedSymptoms.includes("No symptoms")
                            ? "Patient reports no symptoms - Good progress"
                            : selectedSymptoms.filter((s) => s !== "Other")
                                .length === 0
                            ? "No symptoms selected"
                            : selectedSymptoms.filter((s) => s !== "Other")
                                .length <= 2
                            ? "Mild symptom burden - Monitor closely"
                            : selectedSymptoms.filter((s) => s !== "Other")
                                .length <= 5
                            ? "Moderate symptom burden - Consider adjustments"
                            : "High symptom burden - Immediate attention needed"}
                        </p>
                      </div>

                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Physical Examination */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">Physical Examination</h3>
                <FormField
                  control={form.control}
                  name="physical_exam_notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Physical Exam Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Enter notes from physical examination (e.g., lung sounds, general appearance)"
                          className="min-h-[100px]"
                          {...field}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Medication Adherence & Side Effects */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">
                  Medication Adherence & Side Effects
                </h3>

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
                    changes) require immediate attention and specialist
                    referral. These may indicate serious drug toxicity that
                    could result in permanent damage if not addressed promptly.
                  </p>
                </div>
                <FormField
                  control={form.control}
                  name="adherence_check"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Adherence Rate (Last 30 Days)</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          readOnly
                          className="bg-muted"
                          value={"100%"}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        Automatically calculated based on medication intakes for
                        the 30-day period prior to the checkup date.
                        {localAdherenceRate > 0 &&
                          ` (${localAdherenceRate}% completion rate)`}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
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
                              isPatientDeceased ||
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
                                isPatientDeceased ||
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
                                  selectedSideEffects.filter(
                                    (s) => s !== "Other"
                                  ).length
                                }/${SIDE_EFFECTS_OPTIONS.length - 2}`}{" "}
                            reactions
                          </span>
                        </div>
                        <Progress
                          value={
                            selectedSideEffects.includes("None")
                              ? 0
                              : (selectedSideEffects.filter(
                                  (s) => s !== "Other"
                                ).length /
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
                                disabled={
                                  isSubmitting || isPatientDeceased || readOnly
                                }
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
              </div>

              {/* Laboratory Tests */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">Laboratory Tests</h3>
                {/* Sputum Test Requirement Section */}
                {(isSputumRequired || allowSputumOverride) && (
                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                    {isSputumRequired ? (
                      <>
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5 text-orange-600" />
                          <h4 className="font-semibold text-orange-800">
                            Sputum Test Required
                          </h4>
                        </div>
                        <p className="text-orange-700 mt-1 text-sm">
                          {sputumTestReason ||
                            "A sputum test is required for this checkup as part of the standard treatment monitoring protocol."}
                        </p>
                        {manualSputumRequired && !sputumTestRequired && (
                          <div className="mt-2 flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setManualSputumRequired(false)}
                              className="text-orange-700 border-orange-300 hover:bg-orange-100"
                            >
                              Remove Manual Override
                            </Button>
                            <span className="text-xs text-orange-600">
                              (This was manually required)
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      // Optional banner when not required yet
                      <>
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="font-semibold text-orange-800">
                              Optional Sputum Test
                            </h4>
                            <p className="text-orange-700 mt-1 text-sm">
                              Sputum test is not routinely required for this
                              treatment month, but can be ordered if clinically
                              indicated.
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setManualSputumRequired(true)}
                            className="text-orange-700 border-orange-300 hover:bg-orange-100"
                          >
                            Require Sputum Test
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {isSputumRequired && (
                  <div className="grid md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="labs_requested"
                      render={({ field }) => (
                        <FormItem>
                          {isSputumRequired && isCriticalCheckpoint ? (
                            <CriticalField
                              label="Labs Requested (This Checkup)"
                              helperText={
                                sputumTestReason ||
                                "Sputum testing is required for phase transition evaluation"
                              }
                            >
                              <FormLabel className="sr-only">
                                Labs Requested
                              </FormLabel>
                            </CriticalField>
                          ) : (
                            <FormLabel>
                              Labs Requested (This Checkup)
                              {isSputumRequired && (
                                <span className="text-orange-600 ml-1">
                                  *Sputum Required
                                </span>
                              )}
                            </FormLabel>
                          )}
                          <Select
                            onValueChange={(value) => {
                              field.onChange(value);
                              setSelectedLabTest(value);
                            }}
                            value={
                              field.value || (isSputumRequired ? "Sputum" : "")
                            }
                            disabled={
                              isSubmitting ||
                              isPatientDeceased ||
                              isSputumRequired
                            }
                          >
                            <FormControl>
                              <SelectTrigger
                                className={
                                  isSputumRequired
                                    ? "border-orange-300 bg-orange-50 cursor-not-allowed opacity-75"
                                    : ""
                                }
                              >
                                <SelectValue
                                  placeholder={
                                    isSputumRequired
                                      ? "Sputum (Required - Read Only)"
                                      : "Select lab test or 'None'"
                                  }
                                />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {!isSputumRequired && (
                                <SelectItem value="none">None</SelectItem>
                              )}
                              <SelectItem
                                value="Sputum"
                                className={
                                  isSputumRequired
                                    ? "bg-orange-50 font-medium"
                                    : ""
                                }
                              >
                                Sputum {isSputumRequired ? "(Required)" : ""}
                              </SelectItem>
                              <SelectItem value="Smear">Smear</SelectItem>
                              <SelectItem value="GeneXpert">
                                GeneXpert
                              </SelectItem>
                              <SelectItem value="LFT">LFT</SelectItem>
                              <SelectItem value="CBC">CBC</SelectItem>
                            </SelectContent>
                          </Select>

                          {isSputumRequired && (
                            <FormDescription className="text-orange-700 text-xs">
                              <span className="font-medium">Note:</span> Test
                              type is locked to Sputum as it's required for this
                              monthly checkup.
                            </FormDescription>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="lab_results_summary"
                      render={({ field }) => {
                        const currentSelectedLabTest =
                          selectedLabTest || "none";
                        const predefinedResults =
                          PREDEFINED_RESULTS[
                            currentSelectedLabTest as keyof typeof PREDEFINED_RESULTS
                          ];

                        return (
                          <FormItem>
                            {isSputumRequired && isCriticalCheckpoint ? (
                              <CriticalField
                                label="Sputum Test Result"
                                helperText="This result will determine the next phase of treatment"
                              >
                                <FormLabel className="sr-only">
                                  Lab Results Summary
                                </FormLabel>
                              </CriticalField>
                            ) : (
                              <FormLabel>
                                Lab Results Summary (Received)
                              </FormLabel>
                            )}
                            <FormControl>
                              {predefinedResults ? (
                                <Select
                                  onValueChange={(value) => {
                                    field.onChange(value);
                                    setSelectedLabResult(value);
                                    // Extension checking now happens automatically during form submission
                                  }}
                                  value={field.value}
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    selectedLabTest === "none" ||
                                    readOnly
                                  }
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select lab result" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {predefinedResults.map((result) => (
                                      <SelectItem key={result} value={result}>
                                        {result}
                                      </SelectItem>
                                    ))}
                                    <SelectItem value="pending">
                                      Pending
                                    </SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Textarea
                                  placeholder="Enter lab result details or 'pending' if not yet received"
                                  className="resize-none min-h-[100px]"
                                  value={field.value || ""}
                                  onChange={(e) => {
                                    field.onChange(e.target.value);
                                    setSelectedLabResult(e.target.value);
                                  }}
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    selectedLabTest === "none" ||
                                    readOnly
                                  }
                                />
                              )}
                            </FormControl>

                            <FormDescription>
                              {predefinedResults
                                ? `Select the ${currentSelectedLabTest} test result from the predefined options.`
                                : "Summary of any lab results received since last checkup."}
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                  </div>
                )}

                {/* Enhanced Lab Test (Sputum) Fields with Medical Technologist Info */}
                {isLabImageRequired && (
                  <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-4">
                    <h4 className="font-semibold text-blue-800 mb-3 flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Lab Test Details (Required)
                    </h4>

                    {isSputumTestSelected && (
                      <>
                        {/* Facility Name */}
                        <div>
                          <FormLabel className="text-sm font-medium text-gray-700">
                            Laboratory Facility
                          </FormLabel>
                          <Input
                            placeholder="Enter the name of the laboratory facility where the test was processed"
                            value={form.watch("sputum_facility_name") || ""}
                            onChange={(e) =>
                              form.setValue(
                                "sputum_facility_name",
                                e.target.value
                              )
                            }
                            disabled={
                              isSubmitting || isPatientDeceased || readOnly
                            }
                            className="w-full mt-1"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Name of the laboratory or healthcare facility where
                            this test was conducted
                          </p>
                        </div>

                        {/* Interpreting Physician */}
                        <div>
                          <FormLabel className="text-sm font-medium text-gray-700">
                            Interpreting Physician
                          </FormLabel>
                          <Input
                            placeholder="Enter the name of the physician who interpreted the results"
                            value={
                              form.watch("sputum_interpreting_physician") || ""
                            }
                            onChange={(e) =>
                              form.setValue(
                                "sputum_interpreting_physician",
                                e.target.value
                              )
                            }
                            disabled={
                              isSubmitting || isPatientDeceased || readOnly
                            }
                            className="w-full mt-1"
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Name of the physician responsible for interpreting
                            the test results
                          </p>
                        </div>

                        {/* Medical Technologist Information */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <FormLabel className="text-sm font-medium text-gray-700">
                              Medical Technologist Name
                            </FormLabel>
                            <Input
                              placeholder="Enter full name"
                              value={
                                form.watch(
                                  "sputum_medical_technologist_name"
                                ) || ""
                              }
                              onChange={(e) =>
                                form.setValue(
                                  "sputum_medical_technologist_name",
                                  e.target.value
                                )
                              }
                              disabled={
                                isSubmitting || isPatientDeceased || readOnly
                              }
                              className="w-full mt-1"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Name of the medical technologist who conducted the
                              test
                            </p>
                          </div>

                          <div>
                            <FormLabel className="text-sm font-medium text-gray-700">
                              License Number
                            </FormLabel>
                            <Input
                              placeholder="Enter license number"
                              value={
                                form.watch(
                                  "sputum_medical_technologist_license"
                                ) || ""
                              }
                              onChange={(e) =>
                                form.setValue(
                                  "sputum_medical_technologist_license",
                                  e.target.value
                                )
                              }
                              disabled={
                                isSubmitting || isPatientDeceased || readOnly
                              }
                              className="w-full mt-1"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              License number of the medical technologist
                            </p>
                          </div>
                        </div>
                      </>
                    )}

                    {/* File Upload Section */}
                    <div>
                      <FormLabel className="text-sm font-medium text-gray-700">
                        Upload Test Result File
                      </FormLabel>

                      <div className="space-y-4">
                        <div className="flex items-center gap-4 mt-1">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              document
                                .getElementById("lab-image-upload")
                                ?.click()
                            }
                            className="w-full"
                            disabled={
                              isUploadingLabImage ||
                              isSubmitting ||
                              isPatientDeceased ||
                              readOnly
                            }
                          >
                            {isUploadingLabImage ? (
                              <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Uploading...
                              </>
                            ) : (
                              <>
                                <Upload className="h-4 w-4 mr-2" />
                                {labImageFile ? "Replace File" : "Select File"}
                              </>
                            )}
                          </Button>
                          <input
                            id="lab-image-upload"
                            type="file"
                            accept="image/*,.pdf,.docx,.doc"
                            onChange={handleLabImageSelect}
                            className="hidden"
                            disabled={
                              isUploadingLabImage ||
                              isSubmitting ||
                              isPatientDeceased ||
                              readOnly
                            }
                          />
                        </div>

                        {!labImagePreview && !labImageFile ? (
                          <div
                            className="flex items-center justify-center p-3 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer mt-2"
                            onClick={() =>
                              document
                                .getElementById("lab-image-upload")
                                ?.click()
                            }
                          >
                            <div className="flex items-center gap-3">
                              <FileImage className="h-6 w-6 text-gray-400" />
                              <div>
                                <p className="text-sm font-medium text-gray-700">
                                  Upload test result file
                                </p>
                                <p className="text-xs text-gray-500">
                                  Images, PDF, Word docs
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3 mt-2">
                            {labImagePreview ? (
                              // Image Preview
                              <div className="relative inline-block">
                                <img
                                  src={labImagePreview}
                                  alt="Lab test preview"
                                  className="w-32 h-32 object-cover rounded-lg border cursor-pointer hover:opacity-80 transition-opacity"
                                  onClick={() =>
                                    window.open(labImagePreview, "_blank")
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  onClick={removeLabImage}
                                  className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0"
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              // Document Preview
                              labImageFile && (
                                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border">
                                  {labImageFile.type === "application/pdf" ? (
                                    <FileText className="h-8 w-8 text-red-500 flex-shrink-0" />
                                  ) : labImageFile.type.includes("word") ||
                                    labImageFile.type.includes("document") ? (
                                    <FileText className="h-8 w-8 text-blue-500 flex-shrink-0" />
                                  ) : (
                                    <FileIcon className="h-8 w-8 text-gray-500 flex-shrink-0" />
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-900 truncate">
                                      {labImageFile.name}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                      {(
                                        labImageFile.size /
                                        1024 /
                                        1024
                                      ).toFixed(2)}{" "}
                                      MB
                                    </p>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={removeLabImage}
                                    disabled={
                                      isSubmitting ||
                                      isPatientDeceased ||
                                      readOnly
                                    }
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                              )
                            )}
                          </div>
                        )}

                        {isUploadingLabImage && (
                          <div className="mt-3 text-center">
                            <div className="inline-flex items-center gap-2 text-blue-700">
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-700"></div>
                              <span className="text-sm">Uploading file...</span>
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-blue-600 mt-2">
                          * File upload is required when a lab test is requested
                          and will be saved to the lab results record.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Additional Detailed Lab Results Section */}
                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="font-semibold text-gray-800">
                        Additional Detailed Lab Results
                      </h4>
                      <p className="text-sm text-gray-600 mt-1">
                        Add multiple detailed lab results with individual files
                        <span className="text-red-600 font-medium">
                          {" "}
                          (files required for each result)
                        </span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addLabResult}
                      disabled={isSubmitting || isPatientDeceased || readOnly}
                      className="flex items-center gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add Lab Result
                    </Button>
                  </div>

                  {labResults.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <div className="h-12 w-12 mx-auto mb-3 bg-gray-100 rounded-full flex items-center justify-center">
                        <FileText className="h-6 w-6 text-gray-400" />
                      </div>
                      <p className="text-sm">No additional lab results added</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Click "Add Lab Result" to add detailed lab results with
                        individual files
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {labResults.map((result, index) => {
                        const isIncomplete = isLabResultIncomplete(result);
                        return (
                          <Card
                            key={index}
                            className={`p-4 ${
                              isIncomplete ? "border-red-300 bg-red-50" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between mb-4">
                              <h5
                                className={`font-medium ${
                                  isIncomplete
                                    ? "text-red-800"
                                    : "text-gray-800"
                                }`}
                              >
                                Lab Result #{index + 1}
                                {isIncomplete && (
                                  <span className="ml-2 text-xs bg-red-100 text-red-700 px-2 py-1 rounded">
                                    Incomplete
                                  </span>
                                )}
                              </h5>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => removeLabResult(index)}
                                disabled={
                                  isSubmitting || isPatientDeceased || readOnly
                                }
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {/* Test Type */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Test Type
                                </label>
                                <Select
                                  value={result.test_type}
                                  onValueChange={(value) =>
                                    updateLabResult(index, { test_type: value })
                                  }
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                >
                                  <SelectTrigger
                                    className={
                                      !result.test_type ||
                                      result.test_type.trim() === ""
                                        ? "border-red-300"
                                        : ""
                                    }
                                  >
                                    <SelectValue placeholder="Select test type" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Smear">Smear</SelectItem>
                                    <SelectItem value="GeneXpert">
                                      GeneXpert
                                    </SelectItem>
                                    <SelectItem value="LFT">LFT</SelectItem>
                                    <SelectItem value="CBC">CBC</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              {/* Test Result */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Test Result
                                </label>
                                {PREDEFINED_RESULTS[
                                  result.test_type as keyof typeof PREDEFINED_RESULTS
                                ] ? (
                                  <Select
                                    value={result.result}
                                    onValueChange={(value) =>
                                      updateLabResult(index, { result: value })
                                    }
                                    disabled={
                                      isSubmitting ||
                                      isPatientDeceased ||
                                      readOnly
                                    }
                                  >
                                    <SelectTrigger
                                      className={
                                        !result.result ||
                                        result.result.trim() === ""
                                          ? "border-red-300"
                                          : ""
                                      }
                                    >
                                      <SelectValue placeholder="Select result" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {PREDEFINED_RESULTS[
                                        result.test_type as keyof typeof PREDEFINED_RESULTS
                                      ].map((res) => (
                                        <SelectItem key={res} value={res}>
                                          {res}
                                        </SelectItem>
                                      ))}
                                      <SelectItem value="pending">
                                        Pending
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Textarea
                                    placeholder="Enter test result details or 'pending' if not yet received"
                                    value={result.result}
                                    onChange={(e) =>
                                      updateLabResult(index, {
                                        result: e.target.value,
                                      })
                                    }
                                    disabled={
                                      isSubmitting ||
                                      isPatientDeceased ||
                                      readOnly
                                    }
                                    className={`min-h-[80px] ${
                                      !result.result ||
                                      result.result.trim() === ""
                                        ? "border-red-300"
                                        : ""
                                    }`}
                                  />
                                )}
                              </div>
                            </div>

                            {/* Additional Metadata */}

                            {/* Test Date and Facility */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Test Date
                                </label>
                                <Input
                                  type="date"
                                  value={result.test_date}
                                  onChange={(e) =>
                                    updateLabResult(index, {
                                      test_date: e.target.value,
                                    })
                                  }
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Laboratory Facility
                                </label>
                                <Input
                                  placeholder="Enter facility name"
                                  value={result.facility_name}
                                  onChange={(e) =>
                                    updateLabResult(index, {
                                      facility_name: e.target.value,
                                    })
                                  }
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                />
                              </div>
                            </div>

                            {/* Physician and Med Tech */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Interpreting Physician
                                </label>
                                <Input
                                  placeholder="Enter physician name"
                                  value={result.interpreting_physician}
                                  onChange={(e) =>
                                    updateLabResult(index, {
                                      interpreting_physician: e.target.value,
                                    })
                                  }
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Medical Technologist Name
                                </label>
                                <Input
                                  placeholder="Enter med tech name"
                                  value={result.medical_technologist_name}
                                  onChange={(e) =>
                                    updateLabResult(index, {
                                      medical_technologist_name: e.target.value,
                                    })
                                  }
                                  disabled={
                                    isSubmitting ||
                                    isPatientDeceased ||
                                    readOnly
                                  }
                                />
                              </div>
                            </div>
                            <div className="mt-4">
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                Medical Technologist License
                              </label>
                              <Input
                                placeholder="Enter license number"
                                value={result.medical_technologist_license}
                                onChange={(e) =>
                                  updateLabResult(index, {
                                    medical_technologist_license:
                                      e.target.value,
                                  })
                                }
                                disabled={
                                  isSubmitting || isPatientDeceased || readOnly
                                }
                              />
                            </div>

                            {/* File Upload */}
                            <div className="mt-4">
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                Lab Result File{" "}
                                <span className="text-red-500">*</span>
                                <span className="text-xs text-gray-500 block">
                                  Required - Images (max 10MB), PDF/Word docs
                                  (max 15MB)
                                </span>
                              </label>

                              {!result.previewUrl && !result.uploadedFile ? (
                                <div
                                  className={`border-2 border-dashed rounded-lg p-4 text-center ${
                                    !result.uploadedFile
                                      ? "border-red-300 bg-red-50"
                                      : "border-gray-300"
                                  }`}
                                >
                                  <input
                                    type="file"
                                    accept="image/*,.pdf,.docx,.doc"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        // Validate file immediately
                                        const fileValidation =
                                          validateFile(file);
                                        if (!fileValidation.isValid) {
                                          toast({
                                            variant: "destructive",
                                            title: "Invalid File",
                                            description: fileValidation.error,
                                          });
                                          // Clear the input
                                          e.target.value = "";
                                          return;
                                        }

                                        const previewUrl = file.type.startsWith(
                                          "image/"
                                        )
                                          ? URL.createObjectURL(file)
                                          : "";
                                        updateLabResult(index, {
                                          uploadedFile: file,
                                          previewUrl,
                                        });
                                      }
                                    }}
                                    className="hidden"
                                    id={`lab-result-upload-${index}`}
                                    disabled={
                                      isSubmitting ||
                                      isPatientDeceased ||
                                      readOnly ||
                                      result.isUploading
                                    }
                                  />
                                  <label
                                    htmlFor={`lab-result-upload-${index}`}
                                    className="cursor-pointer flex flex-col items-center gap-2 hover:bg-gray-50 transition-colors rounded-lg p-2"
                                  >
                                    <Upload className="h-6 w-6 text-gray-400" />
                                    <span className="text-sm text-gray-600">
                                      Click to upload file
                                    </span>
                                    <span className="text-xs text-gray-400">
                                      Images, PDF, Word docs
                                    </span>
                                  </label>
                                </div>
                              ) : (
                                <div className="relative">
                                  {result.previewUrl ? (
                                    <div className="relative inline-block">
                                      <img
                                        src={result.previewUrl}
                                        alt="Lab result preview"
                                        className="w-24 h-24 object-cover rounded-lg border"
                                      />
                                      <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        onClick={() => {
                                          if (
                                            result.previewUrl?.startsWith(
                                              "blob:"
                                            )
                                          ) {
                                            URL.revokeObjectURL(
                                              result.previewUrl
                                            );
                                          }
                                          updateLabResult(index, {
                                            uploadedFile: null,
                                            previewUrl: "",
                                          });
                                        }}
                                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full p-0"
                                        disabled={
                                          isSubmitting ||
                                          isPatientDeceased ||
                                          readOnly ||
                                          result.isUploading
                                        }
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ) : (
                                    result.uploadedFile && (
                                      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border">
                                        <FileText className="h-8 w-8 text-gray-500" />
                                        <div className="flex-1">
                                          <p className="text-sm font-medium">
                                            {result.uploadedFile.name}
                                          </p>
                                          <p className="text-xs text-gray-500">
                                            {(
                                              result.uploadedFile.size /
                                              1024 /
                                              1024
                                            ).toFixed(2)}{" "}
                                            MB
                                          </p>
                                        </div>
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            updateLabResult(index, {
                                              uploadedFile: null,
                                              previewUrl: "",
                                            })
                                          }
                                          disabled={
                                            isSubmitting ||
                                            isPatientDeceased ||
                                            readOnly ||
                                            result.isUploading
                                          }
                                        >
                                          <X className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    )
                                  )}

                                  {result.isUploading && (
                                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center rounded-lg">
                                      <div className="flex items-center gap-2 text-blue-600">
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        <span className="text-sm">
                                          Uploading...
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Nutrition & Mental Health */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">
                  Nutrition & Mental Health
                </h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="nutrition_status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nutrition Status</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select nutrition status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {NUTRITION_STATUS_OPTIONS.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {field.value === "Other" && (
                          <FormControl>
                            <Input
                              placeholder="Specify other nutrition status"
                              className="mt-2"
                              disabled={
                                isSubmitting || isPatientDeceased || readOnly
                              }
                            />
                          </FormControl>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="mental_health_notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mental Health Status/Notes</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select mental health status" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {MENTAL_HEALTH_OPTIONS.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {field.value === "Other" && (
                          <FormControl>
                            <Textarea
                              placeholder="Enter detailed mental health notes if 'Other' or for specifics"
                              className="mt-2 min-h-[80px]"
                              disabled={
                                isSubmitting || isPatientDeceased || readOnly
                              }
                            />
                          </FormControl>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Counseling & Follow-up Plan */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">
                  Counseling & Follow-up Plan
                </h3>
                <FormField
                  control={form.control}
                  name="counseling_notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Counseling Provided/Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Details of counseling provided (e.g., adherence, nutrition, psycho-social support)"
                          className="min-h-[100px]"
                          {...field}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="followup_plan"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Follow-up Plan & Next Steps</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Outline the plan for the next month, including any specific instructions or next checkup date if not auto-scheduled"
                          className="min-h-[100px]"
                          {...field}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Additional Notes */}
              <div className="space-y-4 p-4 border rounded-md">
                <h3 className="text-lg font-medium">Additional Notes</h3>
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Overall Notes/Remarks</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Any other relevant information or observations for this checkup"
                          className="min-h-[100px]"
                          {...field}
                          disabled={
                            isSubmitting || isPatientDeceased || readOnly
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {children}

              {/* Intensive Phase Extension Recommendation Section */}
              {(() => {
                // Use the treatmentMonth prop instead of calculating it async in render
                const shouldShowExtensionRecommendation =
                  treatmentMonth === 2 &&
                  selectedLabTest === "Sputum" &&
                  selectedLabResult &&
                  isPositiveSputumResult(selectedLabResult);

                if (!shouldShowExtensionRecommendation) return null;

                return (
                  <div className="space-y-4 p-4 border-2 border-orange-300 rounded-lg bg-orange-50">
                    <div className="flex items-center gap-3">
                      <AlertCircle className="h-6 w-6 text-orange-600" />
                      <div>
                        <h3 className="text-lg font-semibold text-orange-800">
                          Intensive Phase Extension Recommended
                        </h3>
                        <p className="text-sm text-orange-700">
                          Positive sputum result detected at Month 2 treatment
                        </p>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-4 border border-orange-200">
                      <h4 className="font-medium text-orange-800 mb-3">
                        What will happen when you complete this checkup:
                      </h4>
                      <ul className="space-y-2 text-sm text-orange-700">
                        <li className="flex items-start gap-2">
                          <span className="text-orange-500 mt-0.5">•</span>
                          <span>Monthly checkup will be recorded normally</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-orange-500 mt-0.5">•</span>
                          <span>
                            Intensive phase will be automatically extended for 2
                            additional months
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-orange-500 mt-0.5">•</span>
                          <span>
                            New treatment plan will be created for the extension
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-orange-500 mt-0.5">•</span>
                          <span>
                            All future reminders and checkups will be updated
                            automatically
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-orange-500 mt-0.5">•</span>
                          <span>
                            Patient will receive SMS notification about the
                            extension
                          </span>
                        </li>
                      </ul>
                    </div>

                    <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                      <div className="flex items-center gap-2 mb-2">
                        <Calendar className="h-4 w-4 text-blue-600" />
                        <span className="text-sm font-medium text-blue-800">
                          Treatment Timeline
                        </span>
                      </div>
                      <div className="text-sm text-blue-700">
                        <span className="font-medium">Current:</span> Month 2
                        (Intensive Phase)
                        <br />
                        <span className="font-medium">
                          After Extension:
                        </span>{" "}
                        Total 8 months treatment
                        <br />
                        <span className="text-xs text-blue-600 mt-1 block">
                          Months 3-4: Extended Intensive Phase • Months 5-8:
                          Continuation Phase
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <AlertTriangle className="h-4 w-4 text-amber-600 flex-shrink-0" />
                      <p className="text-xs text-amber-700">
                        <span className="font-medium">Clinical Note:</span> This
                        extension follows TB treatment guidelines for positive
                        Month 2 sputum results to ensure proper bacterial
                        clearance before continuation phase.
                      </p>
                    </div>
                  </div>
                );
              })()}

              {showButtons && (
                <div className="flex justify-end space-x-2 pt-6">
                  {onCancel && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onCancel}
                      disabled={isSubmitting || isPatientDeceased || readOnly}
                    >
                      {cancelButtonText}
                    </Button>
                  )}
                  <Button
                    type="submit"
                    disabled={
                      isFormBusy || // Use the combined busy state
                      (isLabImageRequired && !labImageFile)
                    }
                  >
                    {isProcessingPhaseTransition
                      ? "Processing Phase Transition..."
                      : isProcessingExtension
                      ? "Processing Extension..."
                      : isUploadingLabImage
                      ? "Uploading..."
                      : isSubmitting
                      ? "Submitting..."
                      : submitButtonText}
                  </Button>
                  {isLabImageRequired &&
                    !labImageFile &&
                    !isFormBusy && ( // Hide when overlay is active
                      <p className="text-xs text-blue-600 mt-1">
                        * Lab test file is required before submission
                      </p>
                    )}
                </div>
              )}
            </form>
          </Form>
        </CardContent>
      </Card>
    </>
  );
}

export function createMonthlyCheckupForm(
  defaultValues?: Partial<MonthlyCheckupFormData>
) {
  const form = useForm<MonthlyCheckupFormData>({
    resolver: zodResolver(monthlyCheckupSchema),
    defaultValues: {
      checkup_date: new Date(),
      weight: undefined, // Changed from 0 to undefined to avoid validation errors
      symptom_review: "",
      physical_exam_notes: "",
      adherence_check: "",
      side_effects: "",
      labs_requested: "",
      lab_results_summary: "",
      nutrition_status: "",
      mental_health_notes: "",
      counseling_notes: "",
      followup_plan: "",
      notes: "",
      conducted_by: "",
      checkup_documentation_files: [],
      // Sputum test fields
      sputum_test_date: "",
      sputum_facility_name: "",
      sputum_interpreting_physician: "",
      sputum_medical_technologist_name: "",
      sputum_medical_technologist_license: "",
      sputum_file_upload: "",
      // Additional lab results
      additional_lab_results: [],
      ...defaultValues,
    },
  });

  // Initialize the sputum test fields with current date if not provided
  if (!form.getValues().sputum_test_date) {
    form.setValue("sputum_test_date", new Date().toISOString().split("T")[0]);
  }

  return form;
}
