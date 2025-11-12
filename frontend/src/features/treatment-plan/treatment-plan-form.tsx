import { useEffect, useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { weightManagementService } from "./services/weight-management-service";
import { getWeightBandForWeight } from "./utils/dosing-calculations";
import { workflowOrchestrator } from "../workflow/workflow-orchestrator";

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
import {
  TreatmentPlan,
  treatmentPlanService,
  Regimen,
} from "./treatment-plan-service";
import {
  doc,
  collection,
  getDocs,
  getDoc,
  query,
  DocumentData,
  DocumentReference,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import {
  Loader2,
  Skull,
  AlertCircle,
  Upload,
  X,
  FileText,
  Image,
  User,
  Calendar,
  Weight,
  Pill,
  Stethoscope,
  FileCheck,
  Info,
  CheckCircle,
  Clock,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  treatmentPlanSchema,
  treatmentPlanFormSchema,
  TreatmentPlanFormData,
} from "./treatment-plan-schema";
import {
  WithAuthorization,
  AccessDenied,
} from "@/components/auth/with-authorization";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useNavigate, useParams } from "react-router-dom";
import { AuthUser } from "@/types/auth-user";
import { cn } from "@/lib/utils";
import { addDays, formatISO, isValid as isValidDate } from "date-fns";
import { toJsDate, validateDateForFirestore } from "./utils/date-utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Swal from "sweetalert2";

interface HealthcareWorker {
  id: string;
  name: string;
  documentRef: DocumentReference;
  user_ref?: DocumentReference;
}

interface FormPatientData {
  id: string;
  tb_code: string;
  user_ref?: DocumentReference;
}

interface TreatmentPlanFormProps {
  isSubmitting: boolean;
  patientId?: string;
  tbCode?: string;
  existingPlan?: TreatmentPlan;
  onSave: (treatmentPlanData: TreatmentPlanFormData) => Promise<void>;
  isEditMode?: boolean;
  patientData?: FormPatientData | any;
  currentUser?: AuthUser | null;
}

// Custom Dialog Components
interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  isEditMode: boolean;
  patientName: string;
  tbCode: string;
  patientAge: number | null;
  regimenName: string;
  currentWeight: string;
  startDate: string;
  endDate: string;
  status: string;
  healthcareWorkerName: string;
  prescribedByName: string;
  hasFileAttachment: boolean;
  notes?: string;
}

// Removed ErrorDialogProps and SuccessDialogProps - using SweetAlert2 instead

// Removed LoadingDialogProps - using SweetAlert2 instead

// Removed ErrorDialog component - using SweetAlert2 instead
// Removed SuccessDialog component - using SweetAlert2 instead

// Removed LoadingDialog component - using SweetAlert2 instead

function TreatmentPlanConfirmationDialog({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  title,
  isEditMode,
  patientName,
  tbCode,
  patientAge,
  regimenName,
  currentWeight,
  startDate,
  endDate,
  status,
  healthcareWorkerName,
  prescribedByName,
  hasFileAttachment,
  notes,
}: ConfirmationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Confirm treatment plan {isEditMode ? "update" : "creation"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Warning Section */}
          <div className="bg-red-50 p-4 rounded-lg border-2 border-red-200 animate-pulse">
            <div className="flex items-center gap-3 mb-2">
              <AlertCircle className="h-6 w-6 text-red-600 animate-bounce" />
              <div className="flex-1">
                <p className="font-bold text-red-800 text-base">
                  IMPORTANT NOTICE
                </p>
                <p className="text-sm text-red-700 font-semibold">
                  Page Protection Will Be Active
                </p>
              </div>
            </div>
            <div className="bg-red-100 p-3 rounded border border-red-300">
              <p className="text-sm text-red-800 font-medium mb-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                After clicking "{isEditMode ? "Update" : "Create"} Treatment
                Plan":
              </p>
              <ul className="text-xs text-red-700 space-y-1 ml-4">
                <li className="flex items-center gap-1">
                  <X className="h-3 w-3" /> DO NOT refresh your browser
                </li>
                <li className="flex items-center gap-1">
                  <X className="h-3 w-3" /> DO NOT close this tab or window
                </li>
                <li className="flex items-center gap-1">
                  <X className="h-3 w-3" /> DO NOT navigate away from this page
                </li>
                <li className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> Wait for the success
                  confirmation
                </li>
              </ul>
              <p className="text-xs text-red-600 mt-2 font-medium">
                Ignoring this warning may result in data loss or corruption!
              </p>
            </div>
          </div>

          {/* Patient Information */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <p className="font-semibold text-gray-800 mb-2">
              Patient Information:
            </p>
            <p className="text-sm">
              <strong>Name:</strong> {patientName}
            </p>
            <p className="text-sm">
              <strong>TB Code:</strong> {tbCode}
            </p>
            <p className="text-sm">
              <strong>Age:</strong>{" "}
              {patientAge ? `${patientAge} years` : "Not available"}
            </p>
          </div>

          {/* Treatment Plan Details */}
          <div className="bg-blue-50 p-3 rounded-lg">
            <p className="font-semibold text-blue-800 mb-2">
              Treatment Plan Details:
            </p>
            <p className="text-sm">
              <strong>Regimen:</strong> {regimenName}
            </p>
            <p className="text-sm">
              <strong>Current Weight:</strong> {currentWeight} kg
            </p>
            <p className="text-sm">
              <strong>Start Date:</strong> {startDate}
            </p>
            <p className="text-sm">
              <strong>End Date:</strong> {endDate}
            </p>
            <p className="text-sm">
              <strong>Status:</strong> {status}
            </p>
            <p className="text-sm">
              <strong>Prepared By:</strong> {healthcareWorkerName}
            </p>
            <p className="text-sm">
              <strong>Prescribed By:</strong> {prescribedByName}
            </p>
            <p className="text-sm flex items-center gap-1">
              <strong>Prescription Proof:</strong>{" "}
              {hasFileAttachment ? (
                <>
                  <CheckCircle className="h-3 w-3 text-green-600" />
                  File attached
                </>
              ) : (
                <>
                  <X className="h-3 w-3 text-red-600" />
                  No file attached
                </>
              )}
            </p>
          </div>

          {/* Actions */}
          {!isEditMode ? (
            <div className="bg-green-50 p-3 rounded-lg">
              <p className="font-semibold text-green-800 mb-2">Actions:</p>
              <p className="text-sm flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-green-600" /> Create new
                treatment plan
              </p>
              <p className="text-sm flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-green-600" /> Calculate
                medication dosage
              </p>
              <p className="text-sm flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-green-600" /> Set up
                monitoring schedule
              </p>
              <p className="text-sm flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-green-600" /> Create
                patient progress tracking
              </p>
            </div>
          ) : (
            <div className="bg-amber-50 p-3 rounded-lg">
              <p className="font-semibold text-amber-800 mb-2">Update:</p>
              <p className="text-sm">
                Treatment plan will be updated with new information
              </p>
            </div>
          )}

          {/* Notes */}
          {notes && (
            <div className="bg-purple-50 p-3 rounded-lg">
              <p className="font-semibold text-purple-800 mb-2">Notes:</p>
              <p className="text-sm">{notes}</p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel} className="font-medium">
            <X className="h-4 w-4 mr-2" />
            Cancel & Review Again
          </Button>
          <Button
            onClick={onConfirm}
            className="bg-green-600 hover:bg-green-700 font-medium"
          >
            <AlertCircle className="h-4 w-4 mr-2" />
            {isEditMode ? "Update" : "Create"} Treatment Plan (Page Will Lock)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TreatmentPlanForm({
  isSubmitting: propIsSubmitting,
  patientId,
  tbCode,
  existingPlan,
  onSave,
  isEditMode,
  patientData: initialPatientData,
  currentUser,
}: TreatmentPlanFormProps) {
  // CRITICAL: ALL HOOKS MUST BE CALLED UNCONDITIONALLY IN THE SAME ORDER
  // Always call useParams unconditionally to follow Rules of Hooks
  const params = useParams<{
    patientId?: string;
  }>();
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Use patientId from URL params if not provided as prop
  const effectivePatientId = patientId || params.patientId;

  // Check if patientId is missing for a new plan
  const hasPatientIdError = !isEditMode && !existingPlan && !effectivePatientId;

  // ALL useState hooks MUST be called before any conditional logic
  const [regimens, setRegimens] = useState<Regimen[]>([]);
  const [healthcareWorkers, setHealthcareWorkers] = useState<
    HealthcareWorker[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentHealthcareWorker, setCurrentHealthcareWorker] =
    useState<HealthcareWorker | null>(null);
  const [patientAge, setPatientAge] = useState<number | null>(null);
  const [patientBirthDate, setPatientBirthDate] = useState<Date | null>(null);
  const [currentWeight, setCurrentWeight] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add state for custom dialogs
  const [showConfirmationDialog, setShowConfirmationDialog] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<FormInputData | null>(
    null
  );

  // Removed loading dialog state - using SweetAlert2 instead

  const [formSpecificPatientData, setFormSpecificPatientData] =
    useState(initialPatientData);

  // Validation states
  const [hasValidGeneXpert, setHasValidGeneXpert] = useState(false);
  const [isRifampicinResistant, setIsRifampicinResistant] = useState(false);
  const [validationLoading, setValidationLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Patient status states (moved from props to internal state)
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);
  const [hasExistingActivePlan, setHasExistingActivePlan] = useState(false);
  const [hasScreening, setHasScreening] = useState(false);

  // New fields state
  const [prescribedByName, setPrescribedByName] = useState<string>("");
  const [prescriptionProofFile, setPrescriptionProofFile] =
    useState<File | null>(null);
  const [prescriptionProofPreview, setPrescriptionProofPreview] = useState<
    string | null
  >(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  // Helper functions for dates - moved before form initialization
  function formatDateForInput(date: any): string {
    try {
      // If it's already a string in the right format, return it
      if (typeof date === "string" && date.match(/^\d{4}-\d{2}-\d{2}/)) {
        return date.substring(0, 10);
      }

      // If it's a timestamp
      if (date && typeof date.toDate === "function") {
        date = date.toDate();
      }

      // If it's a Date object or can be converted to one
      date = new Date(date);
      return date.toISOString().substring(0, 10);
    } catch (e) {
      console.error("Error formatting date for input:", e);
      return "";
    }
  }

  function _getTomorrowDate(): string {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().substring(0, 10);
  }

  function _getDefaultEndDate(): string {
    const date = new Date();
    date.setMonth(date.getMonth() + 6); // Default to 6 months from now
    return date.toISOString().substring(0, 10);
  }

  // Simplified dosing initialization helper
  const getInitialAdultDosing = (
    existingPlan: any,
    currentWeight: number | null
  ): boolean => {
    const weight = existingPlan?.current_weight || currentWeight;
    if (!weight || weight <= 0) return false;

    try {
      const { isAdult } = weightManagementService.calculateDosingInfo(weight);
      return isAdult;
    } catch {
      return false;
    }
  };

  // Define form input type (matches form schema, excludes separately handled fields)
  type FormInputData = {
    patient_ref: DocumentReference | undefined;
    tb_code: string;
    regimen_ref: DocumentReference | undefined;
    healthcare_worker_ref: DocumentReference | undefined;
    start_date: string;
    end_date: string;
    status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
    notes?: string;
    relapse_reference_ref?: DocumentReference | null;
    current_weight: string; // Form input is string, schema transforms to number
    is_adult_dosing?: boolean;
  };

  // Initialize form with proper defaults - THIS MUST BE CALLED UNCONDITIONALLY
  const form = useForm<FormInputData>({
    resolver: zodResolver(treatmentPlanFormSchema),
    defaultValues: {
      patient_ref: patientId ? doc(db, "patients", patientId) : undefined,
      tb_code: tbCode || initialPatientData?.tb_code || "",
      regimen_ref: existingPlan?.regimen_ref || undefined,
      healthcare_worker_ref:
        (existingPlan as any)?.healthcare_worker_ref || undefined,
      start_date: existingPlan?.start_date
        ? formatDateForInput(existingPlan.start_date)
        : _getTomorrowDate(),
      end_date: existingPlan?.end_date
        ? formatDateForInput(existingPlan.end_date)
        : _getDefaultEndDate(),
      status: existingPlan?.status || "Ongoing",
      notes: existingPlan?.notes || "",
      current_weight: existingPlan?.current_weight?.toString() || "", // Initialize as string for form input
      is_adult_dosing: getInitialAdultDosing(existingPlan, currentWeight),
      relapse_reference_ref:
        existingPlan?.relapse_reference_ref instanceof DocumentReference
          ? existingPlan.relapse_reference_ref
          : undefined,
    },
    mode: "onBlur",
    shouldUnregister: false,
  });

  // CRITICAL: ALL form.watch() calls MUST be called unconditionally in the same order
  const startDate = form.watch("start_date");
  const endDate = form.watch("end_date");
  const selectedRegimenRef = form.watch("regimen_ref");
  const selectedHwRef = form.watch("healthcare_worker_ref");

  // Find the selected regimen for display (use selectedRegimenRef instead of currentRegimenRef)
  const selectedRegimen = selectedRegimenRef
    ? regimens.find((r) => r.documentRef.id === selectedRegimenRef.id)
    : undefined;

  // Find the selected healthcare worker for display
  const selectedHealthcareWorker = selectedHwRef
    ? healthcareWorkers.find((hw) => hw.documentRef.id === selectedHwRef.id)
    : undefined;

  // Determine if form should be disabled (patient deceased, has existing active plan, or editing ongoing plan)
  const isOngoingPlan = existingPlan?.status === "Ongoing";
  const isFormDisabled =
    isPatientDeceased ||
    (!isEditMode && hasExistingActivePlan) ||
    (isEditMode && isOngoingPlan);

  // Add warning for ongoing form operations
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      // Check if form operations are ongoing
      const hasOngoingOperations =
        propIsSubmitting || isSubmitting || validationLoading || isLoading;

      if (hasOngoingOperations) {
        const message =
          "Treatment plan form has unsaved changes or ongoing operations. Are you sure you want to leave?";
        event.preventDefault();
        event.returnValue = message; // For older browsers
        return message;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [propIsSubmitting, isSubmitting, validationLoading, isLoading]);

  // Helper functions for dates - moved before form initialization
  useEffect(() => {
    if (!patientId || !tbCode) {
      setPatientAge(null);
      setPatientBirthDate(null);
      setCurrentWeight(null);
      setFormSpecificPatientData(initialPatientData);
      return;
    }

    const fetchPatientDetailsForForm = async () => {
      try {
        const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        const patientDocSnap = await getDoc(patientDocRef);

        if (patientDocSnap.exists()) {
          const fetchedPatientRecord = patientDocSnap.data();

          // Set basic patient data immediately
          const basicPatientData = {
            id: patientDocSnap.id,
            tb_code: fetchedPatientRecord.tb_code || tbCode,
            user_ref: fetchedPatientRecord.user_ref,
            ...(initialPatientData || {}),
            ...fetchedPatientRecord,
          };
          setFormSpecificPatientData(basicPatientData);

          // Fetch user data asynchronously without blocking the form
          if (fetchedPatientRecord.user_ref) {
            getDoc(fetchedPatientRecord.user_ref)
              .then((userDocSnap) => {
                if (userDocSnap.exists()) {
                  const userData = userDocSnap.data() as any;

                  // Handle birth date - better handling of various formats
                  if (userData.birth_date) {
                    let birthDateObj;

                    if (typeof userData.birth_date.toDate === "function") {
                      // Firestore timestamp
                      birthDateObj = userData.birth_date.toDate();
                    } else if (
                      userData.birth_date.seconds &&
                      userData.birth_date.nanoseconds
                    ) {
                      // Timestamp-like object
                      birthDateObj = new Date(
                        userData.birth_date.seconds * 1000
                      );
                    } else if (userData.birth_date instanceof Date) {
                      // JavaScript Date object
                      birthDateObj = userData.birth_date;
                    } else if (typeof userData.birth_date === "string") {
                      // String date
                      birthDateObj = new Date(userData.birth_date);
                    }

                    if (birthDateObj && isValidDate(birthDateObj)) {
                      setPatientBirthDate(birthDateObj);
                      const today = new Date();
                      let age =
                        today.getFullYear() - birthDateObj.getFullYear();
                      const m = today.getMonth() - birthDateObj.getMonth();
                      if (
                        m < 0 ||
                        (m === 0 && today.getDate() < birthDateObj.getDate())
                      ) {
                        age--;
                      }
                      setPatientAge(age);
                    } else {
                      setPatientBirthDate(null);
                      setPatientAge(null);
                      console.warn(
                        "Fetched birth_date is not a valid date:",
                        userData.birth_date
                      );
                    }
                  } else {
                    setPatientBirthDate(null);
                    setPatientAge(null);
                  }

                  setFormSpecificPatientData((prev) => ({
                    ...prev,
                    user_data: userData,
                  }));
                }
              })
              .catch((error) => {
                console.error("Error fetching user details:", error);
                setPatientAge(null);
                setPatientBirthDate(null);
              });
          }
        }
      } catch (error) {
        console.error("Error fetching patient details for form:", error);
        setPatientAge(null);
        setPatientBirthDate(null);
        toast({
          title: "Error",
          description: "Failed to load patient details",
          variant: "destructive",
        });
      }
    };

    fetchPatientDetailsForForm();
  }, [patientId, tbCode, existingPlan, initialPatientData]);

  // Comprehensive patient validation function
  const validatePatientAndDependencies = async (patientId: string) => {
    if (!patientId) {
      console.warn(
        "validatePatientAndDependencies called with invalid patientId"
      );
      return;
    }

    console.log(
      "🟢 Form validatePatientAndDependencies CALLED for patient:",
      patientId
    );
    setValidationLoading(true);
    setValidationError(null);

    try {
      // Get comprehensive patient checklist
      const patientChecklist = await workflowOrchestrator.getPatientChecklist(
        patientId
      );

      console.log("🎯 Form comprehensive validation result:", patientChecklist);

      // Update all validation states
      setHasValidGeneXpert(patientChecklist.hasValidGeneXpert || false);
      setIsRifampicinResistant(patientChecklist.isRifampicinResistant || false);
      setIsPatientDeceased(patientChecklist.isDeceased || false);
      setHasScreening(patientChecklist.hasScreening || false);

      // Check for existing active treatment plans
      if (!isEditMode) {
        try {
          const patientDocRef = doc(db, "patients", patientId);
          const existingPlansQuery = query(
            collection(db, "treatment_plans"),
            where("patient_ref", "==", patientDocRef),
            where("status", "in", ["Ongoing", "Pending Start"])
          );
          const existingPlansSnapshot = await getDocs(existingPlansQuery);
          setHasExistingActivePlan(!existingPlansSnapshot.empty);
        } catch (error) {
          console.error("Error checking existing plans:", error);
          setHasExistingActivePlan(false);
        }
      }

      // Set validation error based on comprehensive check
      if (patientChecklist.isDeceased) {
        setValidationError(
          "Patient is deceased. Cannot create treatment plan."
        );
      } else if (!patientChecklist.canCreateTreatmentPlan) {
        setValidationError(patientChecklist.message);
      } else if (!patientChecklist.hasValidGeneXpert) {
        setValidationError(
          "GeneXpert test results are required before starting TB treatment."
        );
      } else if (patientChecklist.isRifampicinResistant) {
        setValidationError(
          "Patient has Rifampicin resistance. Refer to DR-TB center instead of creating standard treatment plan."
        );
      } else {
        setValidationError(null);
      }

      console.log("🔧 Form comprehensive validation states updated:", {
        hasValidGeneXpert: patientChecklist.hasValidGeneXpert,
        isRifampicinResistant: patientChecklist.isRifampicinResistant,
        isPatientDeceased: patientChecklist.isDeceased,
        hasScreening: patientChecklist.hasScreening,
        canCreateTreatmentPlan: patientChecklist.canCreateTreatmentPlan,
        validationError: patientChecklist.isDeceased
          ? "Patient deceased"
          : !patientChecklist.canCreateTreatmentPlan
          ? patientChecklist.message
          : !patientChecklist.hasValidGeneXpert
          ? "GeneXpert required"
          : patientChecklist.isRifampicinResistant
          ? "Rifampicin resistant"
          : null,
      });
    } catch (error) {
      console.error("Error validating patient dependencies in form:", error);
      setValidationError(
        "Failed to validate patient requirements. Please try again."
      );
    } finally {
      setValidationLoading(false);
    }
  };

  // Validate dependencies when patient ID is available
  useEffect(() => {
    console.log(
      "🔵 Form useEffect triggered with effectivePatientId:",
      effectivePatientId,
      "isEditMode:",
      isEditMode
    );
    if (effectivePatientId && !isEditMode) {
      console.log("🔵 Form calling validatePatientAndDependencies...");
      validatePatientAndDependencies(effectivePatientId);
    } else {
      console.log(
        "🔵 Form NOT calling validatePatientAndDependencies - conditions not met"
      );
    }
  }, [effectivePatientId, isEditMode]);

  // Watch values moved to top level - removed duplicate declarations

  // useEffect to dynamically update end_date based on regimen and start_date
  useEffect(() => {
    if (isPatientDeceased) {
      // Don't auto-update end_date if patient is deceased
      return;
    }

    const selectedRegimenId = selectedRegimenRef?.id;

    if (selectedRegimenId && startDate && regimens.length > 0) {
      try {
        const parsedStartDate = new Date(startDate);
        if (!isValidDate(parsedStartDate)) {
          console.warn("Invalid start date:", startDate);
          return;
        }

        const selectedRegimen = regimens.find(
          (reg) => reg.id === selectedRegimenId
        );

        if (
          selectedRegimen &&
          typeof selectedRegimen.recommended_duration_days === "number" &&
          selectedRegimen.recommended_duration_days > 0
        ) {
          const newEndDate = addDays(
            parsedStartDate,
            selectedRegimen.recommended_duration_days
          );

          if (!isValidDate(newEndDate)) {
            console.warn("Invalid calculated end date:", newEndDate);
            return;
          }

          const formattedNewEndDate = formatISO(newEndDate, {
            representation: "date",
          });

          if (form.getValues("end_date") !== formattedNewEndDate) {
            form.setValue("end_date", formattedNewEndDate, {
              shouldValidate: true,
              shouldDirty: true,
            });
          }
        }
      } catch (error) {
        console.error("Error calculating end date:", error);
      }
    }
  }, [selectedRegimenRef, startDate, regimens, isPatientDeceased]);

  // Add effect to validate end date is after start date
  useEffect(() => {
    if (startDate && endDate && !isPatientDeceased) {
      const start = new Date(startDate);
      const end = new Date(endDate);

      if (end <= start) {
        form.setError("end_date", {
          type: "manual",
          message: "End date must be after start date",
        });
      } else {
        form.clearErrors("end_date");
      }
    }
  }, [startDate, endDate, isPatientDeceased]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const regimensData = await treatmentPlanService.getAvailableRegimens();
        console.log(
          "[Form] fetchData: Received regimensData from service:",
          JSON.stringify(regimensData, null, 2)
        );

        const wellFormedRegimensData = regimensData.filter((item) => {
          if (!item || !item.id || !item.documentRef) {
            console.warn(
              "[Form] fetchData: Filtering out malformed regimen data. Item:",
              JSON.stringify(item, null, 2)
            );
            return false;
          }
          // Also check if documentRef has a path property, as that's what's used in the SelectItem
          if (
            typeof item.documentRef.path !== "string" ||
            item.documentRef.path === ""
          ) {
            console.warn(
              "[Form] fetchData: Filtering out regimen with invalid documentRef.path. Item:",
              JSON.stringify(item, null, 2)
            );
            return false;
          }
          return true;
        });
        console.log(
          "[Form] fetchData: wellFormedRegimensData (after filtering):",
          JSON.stringify(wellFormedRegimensData, null, 2)
        );

        const processedRegimens = wellFormedRegimensData.map(
          (regimenItem: any) => ({
            id: regimenItem.id,
            name: regimenItem.name || "Unnamed Regimen",
            description: regimenItem.description || "No description",
            documentRef: regimenItem.documentRef,
            recommended_duration_days: regimenItem.recommended_duration_days,
          })
        );

        // Filter out 9H regimen - only keep Category I (2HRZE/4HR) regimens
        const filteredRegimens = processedRegimens.filter((regimen) => {
          const name = regimen.name.toLowerCase();
          const description = regimen.description.toLowerCase();
          // Exclude any regimen that contains "9h" in name or description
          return !name.includes("9h") && !description.includes("9h");
        });

        console.log(
          "[Form] fetchData: processedRegimens (before filtering):",
          JSON.stringify(processedRegimens, null, 2)
        );
        console.log(
          "[Form] fetchData: filteredRegimens (after removing 9H):",
          JSON.stringify(filteredRegimens, null, 2)
        );

        setRegimens(filteredRegimens);

        // Find the current user's healthcare worker ID
        if (user?.uid) {
          console.log(
            `Current user ID: ${user.uid}, user type: ${user.userType}`
          );

          // Only try to find healthcare workers if the current user is actually a healthcare worker or admin
          if (
            user.userType === "healthcare_worker" ||
            user.userType === "admin"
          ) {
            // First, query healthcare_workers collection
            const healthcareWorkersQuery = query(
              collection(db, COLLECTIONS.HEALTHCARE_WORKER)
            );
            const healthcareWorkersSnapshot = await getDocs(
              healthcareWorkersQuery
            );

            console.log(
              `Found ${healthcareWorkersSnapshot.docs.length} healthcare workers`
            );

            let currentUserHw: HealthcareWorker | null = null;

            // If no healthcare workers in collection, create one for the current user
            if (
              healthcareWorkersSnapshot.empty &&
              (user.userType === "healthcare_worker" ||
                user.userType === "admin")
            ) {
              console.log(
                "No healthcare workers found, creating a dummy entry for the current user"
              );

              // Create a simple healthcare worker entry for the current user
              const userDocRef = doc(db, COLLECTIONS.USERS, user.uid);

              const hw: HealthcareWorker = {
                id: user.uid,
                name: user.displayName || "Current User",
                documentRef: doc(db, COLLECTIONS.HEALTHCARE_WORKER, user.uid),
              };

              setHealthcareWorkers([hw]);
              currentUserHw = hw;
              setCurrentHealthcareWorker(hw);
            } else {
              // Batch fetch user data for healthcare workers to optimize performance
              const userRefsMap = new Map<string, string>(); // user_ref.id -> hw_id
              const uniqueUserIds = new Set<string>();

              // Collect all unique user references
              healthcareWorkersSnapshot.docs.forEach((docSnapshot) => {
                const data = docSnapshot.data();
                if (data.user_ref?.id) {
                  userRefsMap.set(data.user_ref.id, docSnapshot.id);
                  uniqueUserIds.add(data.user_ref.id);
                }
              });

              // Batch fetch all user data
              const userDataMap = new Map<string, any>();
              if (uniqueUserIds.size > 0) {
                const userPromises = Array.from(uniqueUserIds).map(
                  async (userId) => {
                    try {
                      const userDoc = await getDoc(
                        doc(db, COLLECTIONS.USERS, userId)
                      );
                      if (userDoc.exists()) {
                        userDataMap.set(userId, userDoc.data());
                      }
                    } catch (err) {
                      console.error(
                        `Error fetching user data for ${userId}:`,
                        err
                      );
                    }
                  }
                );
                await Promise.all(userPromises);
              }

              // Process healthcare workers with cached user data
              const hwList: HealthcareWorker[] = [];
              healthcareWorkersSnapshot.docs.forEach((docSnapshot) => {
                const data = docSnapshot.data();
                let hwName = "Unknown";
                const hwRef = doc(
                  db,
                  COLLECTIONS.HEALTHCARE_WORKER,
                  docSnapshot.id
                );

                if (data.user_ref?.id) {
                  const userData = userDataMap.get(data.user_ref.id);
                  if (userData) {
                    const firstName = userData.first_name || "";
                    const lastName = userData.last_name || "";
                    hwName = `${firstName} ${lastName}`.trim() || "Unknown";

                    // Check if this hw is the current user
                    if (data.user_ref.id === user.uid) {
                      console.log(
                        `Found current user as healthcare worker: ${hwName}`
                      );
                      currentUserHw = {
                        id: docSnapshot.id,
                        name: hwName,
                        documentRef: hwRef,
                      };
                    }
                  }
                }

                hwList.push({
                  id: docSnapshot.id,
                  name: hwName,
                  documentRef: hwRef,
                });
              });

              console.log(`Processed ${hwList.length} healthcare workers`);
              setHealthcareWorkers(hwList);
            }

            if (currentUserHw) {
              setCurrentHealthcareWorker(currentUserHw);

              // Auto-select the current user as healthcare worker for both new and edit modes
              const hw = currentUserHw as HealthcareWorker;
              form.setValue("healthcare_worker_ref", hw.documentRef);
              console.log(
                `Auto-selected healthcare worker: ${hw.name} for user type: ${user.userType}`
              );
            } else {
              console.log("Current user is not a healthcare worker");
            }
          } else {
            console.log(
              `User type ${user.userType} is not a healthcare worker or admin`
            );
          }
        }

        // Handle the single regimen case - auto-select for both new and edit modes
        if (filteredRegimens.length === 1) {
          form.setValue("regimen_ref", filteredRegimens[0].documentRef);
          console.log(
            `Auto-selected single available regimen: ${filteredRegimens[0].name}`
          );
        }

        // If we're in edit mode, pre-populate the form
        if (isEditMode && existingPlan) {
          // We've already set most defaults in the form initialization,
          // but we might need to do additional processing for refs
          console.log("Edit mode enabled, preloading form data:", existingPlan);
        }
      } catch (error) {
        console.error(
          "[Form] fetchData: Error fetching form dependencies:",
          error
        );
        toast({
          title: "Error",
          description: "Failed to load form data. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [user, toast, isEditMode, existingPlan, form]);

  // File upload handlers
  const handleFileUpload = async (file: File): Promise<string> => {
    if (!effectivePatientId) {
      throw new Error("Patient ID is required for file upload");
    }

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
      "application/msword", // .doc
    ];

    if (!allowedTypes.includes(file.type)) {
      throw new Error(
        "Please upload an image (JPEG, PNG, GIF, WebP), PDF, or Word document"
      );
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("File size must be less than 10MB");
    }

    const timestamp = Date.now();
    const fileName = `prescription_proof_${effectivePatientId}_${timestamp}_${file.name}`;
    const storageRef = ref(
      storage,
      `treatment-plans/prescription-proofs/${fileName}`
    );

    try {
      setIsUploadingFile(true);
      const snapshot = await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(snapshot.ref);
      return downloadURL;
    } catch (error) {
      console.error("Error uploading file:", error);
      throw new Error("Failed to upload file. Please try again.");
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setPrescriptionProofFile(file);

      // Create preview for images
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = (e) => {
          setPrescriptionProofPreview(e.target?.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        // For non-image files, just show file name
        setPrescriptionProofPreview(file.name);
      }

      toast({
        title: "File Selected",
        description: `${file.name} is ready to upload`,
      });
    } catch (error) {
      console.error("Error selecting file:", error);
      toast({
        title: "Error",
        description: "Failed to select file",
        variant: "destructive",
      });
    }
  };

  const removeFile = () => {
    setPrescriptionProofFile(null);
    setPrescriptionProofPreview(null);
    // Reset the file input
    const fileInput = document.getElementById(
      "prescription-proof-upload"
    ) as HTMLInputElement;
    if (fileInput) {
      fileInput.value = "";
    }
  };

  const getFileIcon = (fileName: string) => {
    const extension = fileName.toLowerCase().split(".").pop();
    switch (extension) {
      case "pdf":
        return <FileText className="h-4 w-4 text-red-500" />;
      case "doc":
      case "docx":
        return <FileText className="h-4 w-4 text-blue-500" />;
      default:
        return <Image className="h-4 w-4 text-green-500" />;
    }
  };

  // Helper functions for form processing
  const getCompletePatientName = (): string => {
    const userData = formSpecificPatientData?.user_data;
    if (userData) {
      const firstName = userData.first_name || "";
      const middleName = userData.middle_name || "";
      const lastName = userData.last_name || "";
      const suffix = userData.suffix || "";

      let fullName = `${firstName} ${middleName} ${lastName}`
        .trim()
        .replace(/\s+/g, " ");
      if (suffix) {
        fullName += ` ${suffix}`;
      }
      return fullName || formSpecificPatientData?.tb_code || "Unknown Patient";
    }
    return formSpecificPatientData?.tb_code || "Unknown Patient";
  };

  const getFormattedDates = () => {
    const startDate = form.getValues("start_date");
    const endDate = form.getValues("end_date");

    return {
      start: startDate ? new Date(startDate).toLocaleDateString() : "Not set",
      end: endDate ? new Date(endDate).toLocaleDateString() : "Not set",
    };
  };

  const handleSubmit = async (formData: FormInputData) => {
    console.log("=== TREATMENT PLAN FORM SUBMISSION STARTED ===");
    console.log("Data being submitted:", formData);
    console.log("User:", user);
    console.log("Patient:", formSpecificPatientData);
    console.log("Form errors:", form.formState.errors);
    console.log("Form isValid:", form.formState.isValid);
    console.log("Prescribed by name:", prescribedByName);
    console.log("Prescription proof file:", prescriptionProofFile);
    console.log("Is edit mode:", isEditMode);
    console.log("Is form disabled:", isFormDisabled);

    try {
      // Set submitting state before any async operations
      setIsSubmitting(true);

      // Prevent submission if form is disabled
      if (isFormDisabled) {
        let errorTitle = "";
        let errorMessage = "";

        if (isPatientDeceased) {
          errorTitle = "Patient Deceased";
          errorMessage = "Cannot create treatment plans for deceased patients.";
        } else if (isOngoingPlan) {
          errorTitle = "Cannot Edit Ongoing Plan";
          errorMessage =
            "Cannot edit ongoing treatment plans. Please contact your supervisor if changes are needed.";
        } else if (!isEditMode && hasExistingActivePlan) {
          errorTitle = "Active Plan Exists";
          errorMessage =
            "Cannot create a new treatment plan when an active one already exists.";
        }

        // Show SweetAlert2 error dialog for form validation errors
        await Swal.fire({
          icon: "error",
          title: errorTitle,
          text: errorMessage,
          confirmButtonText: "OK",
          confirmButtonColor: "#dc2626",
        });
        console.log("Submission blocked: form is disabled");
        return;
      }

      // Validate required fields that aren't in the form
      if (!prescribedByName.trim()) {
        await Swal.fire({
          icon: "error",
          title: "Missing Required Field",
          text: "Please enter the name of the prescribing physician.",
          confirmButtonText: "OK",
          confirmButtonColor: "#dc2626",
        });
        setIsSubmitting(false);
        return;
      }

      // Validate prescription proof file is required for new plans only
      if (!isEditMode && !prescriptionProofFile) {
        await Swal.fire({
          icon: "error",
          title: "Missing Required Document",
          text: "Please upload a prescription proof document (prescription form, doctor's order, or treatment authorization).",
          confirmButtonText: "OK",
          confirmButtonColor: "#dc2626",
        });
        setIsSubmitting(false);
        return;
      }

      // Combine form data with additional fields for validation
      const completeFormData = {
        ...formData,
        prescribed_by_name: prescribedByName,
        prescription_proof_url: undefined, // Will be set after file upload
      } as FormInputData;

      // Store form data and show custom confirmation dialog
      setPendingFormData(completeFormData);
      setShowConfirmationDialog(true);
    } catch (error: any) {
      console.error("Error during treatment plan submission process:", error);
      setIsSubmitting(false);
    }
  };

  // Handle confirmation dialog confirm
  const handleConfirmSubmission = async () => {
    if (!pendingFormData) return;

    const formData = pendingFormData;

    try {
      setShowConfirmationDialog(false);
      setPendingFormData(null);

      // Get regimen and healthcare worker names for display
      const selectedRegimen = regimens.find(
        (r) => r.documentRef.id === formData.regimen_ref?.id
      );
      const selectedHealthcareWorker = healthcareWorkers.find(
        (hw) => hw.documentRef.id === formData.healthcare_worker_ref?.id
      );
      const formattedDates = getFormattedDates();

      // Show SweetAlert2 loading with progress
      const swalLoading = Swal.fire({
        title: "Processing Treatment Plan",
        html: `
          <div style="text-align: left;">
            <div style="background: #fee2e2; border: 2px solid #fca5a5; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
              <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 8px;">
                <svg style="width: 24px; height: 24px; color: #dc2626;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.962-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>
                <div>
                  <p style="font-weight: bold; color: #dc2626; font-size: 14px; margin: 0;">CRITICAL: DO NOT REFRESH OR CLOSE THIS PAGE!</p>
                  <p style="font-size: 12px; color: #b91c1c; margin: 4px 0 0 0;">Closing this page may cause data loss or corruption.</p>
                </div>
              </div>
            </div>
            <div id="progress-steps" style="background: #f9fafb; padding: 12px; border-radius: 8px; border: 1px solid #e5e7eb;">
              <p style="font-weight: 600; color: #374151; margin-bottom: 8px; font-size: 14px;">Progress Steps:</p>
              <div id="step-validation" style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 13px;">
                <div id="icon-validation" style="width: 16px; height: 16px; border-radius: 50%; border: 2px solid #d1d5db; background: #f3f4f6;"></div>
                <span id="text-validation" style="color: #6b7280;">Validating treatment plan data</span>
              </div>
              <div id="step-dates" style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 13px;">
                <div id="icon-dates" style="width: 16px; height: 16px; border-radius: 50%; border: 2px solid #d1d5db; background: #f3f4f6;"></div>
                <span id="text-dates" style="color: #6b7280;">Processing dates and calculations</span>
              </div>
              <div id="step-submission" style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 13px;">
                <div id="icon-submission" style="width: 16px; height: 16px; border-radius: 50%; border: 2px solid #d1d5db; background: #f3f4f6;"></div>
                <span id="text-submission" style="color: #6b7280;">Saving treatment plan</span>
              </div>
              ${
                !isEditMode
                  ? `
              <div id="step-progress" style="display: flex; align-items: center; gap: 8px; font-size: 13px;">
                <div id="icon-progress" style="width: 16px; height: 16px; border-radius: 50%; border: 2px solid #d1d5db; background: #f3f4f6;"></div>
                <span id="text-progress" style="color: #6b7280;">Creating progress tracking</span>
              </div>
              `
                  : ""
              }
            </div>
          </div>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      // Helper function to update progress steps
      const updateStep = (
        stepId: string,
        status: "current" | "completed" | "error"
      ) => {
        const icon = document.getElementById(`icon-${stepId}`);
        const text = document.getElementById(`text-${stepId}`);

        if (icon && text) {
          switch (status) {
            case "current":
              icon.style.border = "2px solid #3b82f6";
              icon.style.background = "#dbeafe";
              icon.style.animation = "pulse 1s infinite";
              text.style.color = "#1d4ed8";
              text.style.fontWeight = "600";
              break;
            case "completed":
              icon.style.border = "none";
              icon.style.background = "#10b981";
              icon.style.animation = "none";
              icon.innerHTML =
                '<svg style="width: 10px; height: 10px; color: white;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>';
              icon.style.display = "flex";
              icon.style.alignItems = "center";
              icon.style.justifyContent = "center";
              text.style.color = "#059669";
              text.style.fontWeight = "600";
              break;
            case "error":
              icon.style.border = "none";
              icon.style.background = "#ef4444";
              icon.style.animation = "none";
              icon.innerHTML =
                '<svg style="width: 10px; height: 10px; color: white;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M6 18L18 6M6 6l12 12"></path></svg>';
              icon.style.display = "flex";
              icon.style.alignItems = "center";
              icon.style.justifyContent = "center";
              text.style.color = "#dc2626";
              text.style.fontWeight = "600";
              break;
          }
        }
      };

      // Step 1: Validate treatment plan data
      updateStep("validation", "current");
      await new Promise((resolve) => setTimeout(resolve, 500)); // Small delay for UX

      // Validate weight value
      const weightValue = parseFloat(formData.current_weight);
      if (isNaN(weightValue) || weightValue <= 0) {
        updateStep("validation", "error");
        throw new Error("Please provide a valid weight value.");
      }

      updateStep("validation", "completed");

      // Step 2: Process dates and calculations
      updateStep("dates", "current");

      const convertedStartDate = toJsDate(formData.start_date);
      const convertedEndDate = toJsDate(formData.end_date);

      if (!convertedStartDate || !convertedEndDate) {
        updateStep("dates", "error");
        throw new Error("Please provide valid start and end dates.");
      }

      // Validate dates using the utility
      const startDateValidation = validateDateForFirestore(convertedStartDate);
      const endDateValidation = validateDateForFirestore(convertedEndDate);

      if (!startDateValidation.isValid) {
        updateStep("dates", "error");
        throw new Error(
          startDateValidation.errorMessage || "Invalid start date"
        );
      }

      if (!endDateValidation.isValid) {
        updateStep("dates", "error");
        throw new Error(endDateValidation.errorMessage || "Invalid end date");
      }

      // Compare dates
      if (convertedEndDate <= convertedStartDate) {
        updateStep("dates", "error");
        throw new Error("End date must be after start date.");
      }

      // Step 2.5: Upload prescription proof if file is selected
      let prescriptionProofUrl = null;
      if (prescriptionProofFile) {
        try {
          prescriptionProofUrl = await handleFileUpload(prescriptionProofFile);
          console.log("✅ File uploaded successfully:", prescriptionProofUrl);
        } catch (uploadError) {
          console.error("❌ Error uploading file:", uploadError);
          updateStep("dates", "error");
          throw new Error(
            `File upload failed: ${
              uploadError instanceof Error
                ? uploadError.message
                : "Unknown error"
            }`
          );
        }
      }

      // Create final submission data with all fields
      const submissionData = {
        ...formData,
        current_weight: weightValue, // Convert to number
        start_date: startDateValidation.timestamp!,
        end_date: endDateValidation.timestamp!,
        prescribed_by_name: prescribedByName,
        prescription_proof_url: prescriptionProofUrl,
      } as any;

      updateStep("dates", "completed");

      // Step 3: Save treatment plan
      updateStep("submission", "current");

      try {
        console.log("🚀 About to call onSave with data:", submissionData);
        await onSave(submissionData);
        console.log("✅ onSave completed successfully");
      } catch (saveError) {
        console.error("❌ Error in onSave:", saveError);
        updateStep("submission", "error");
        throw saveError; // Re-throw to be caught by outer try-catch
      }

      updateStep("submission", "completed");

      // Step 4: Create progress tracking (only for new plans)
      if (!isEditMode) {
        updateStep("progress", "current");
        await new Promise((resolve) => setTimeout(resolve, 800)); // Simulate progress setup
        updateStep("progress", "completed");
      }

      // Close the SweetAlert2 loading
      Swal.close();

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Show SweetAlert2 success dialog and navigate after user clicks OK
      await Swal.fire({
        icon: "success",
        title: isEditMode
          ? "Treatment Plan Updated Successfully!"
          : "Treatment Plan Created Successfully!",
        html: `
          <div class="text-left space-y-2">
            <p><strong>Patient:</strong> ${getCompletePatientName()}</p>
            <p><strong>TB Code:</strong> ${formData.tb_code}</p>
            <p><strong>Regimen:</strong> ${
              selectedRegimen?.name || "Selected regimen"
            }</p>
            <p><strong>Start Date:</strong> ${formattedDates.start}</p>
            <p><strong>End Date:</strong> ${formattedDates.end}</p>
          </div>
        `,
        confirmButtonText: "Continue to Treatment Plans",
        confirmButtonColor: "#059669",
        allowOutsideClick: false,
        allowEscapeKey: false,
      });

      // Navigate to treatment plans page after user clicks OK
      navigate("/dashboard/treatment-plans");
    } catch (error: any) {
      console.error("Error during treatment plan submission process:", error);

      // Close the SweetAlert2 loading first
      Swal.close();

      // Small delay before showing error
      await new Promise((resolve) => setTimeout(resolve, 200));

      // Show SweetAlert2 error dialog instead of custom dialog
      await Swal.fire({
        icon: "error",
        title: "Treatment Plan Submission Failed",
        text: `An error occurred while processing the treatment plan: ${
          error instanceof Error ? error.message : "An unknown error occurred."
        }. Please try again or contact support if the problem persists.`,
        confirmButtonText: "OK",
        confirmButtonColor: "#dc2626",
      });
    } finally {
      // Always reset the submitting state
      setIsSubmitting(false);
    }
  };

  // Handle confirmation dialog cancel
  const handleCancelSubmission = () => {
    setShowConfirmationDialog(false);
    setPendingFormData(null);
    setIsSubmitting(false);
  };

  // CRITICAL: NO CONDITIONAL RENDERING AT TOP LEVEL - ALL COMPONENTS MUST RENDER CONSISTENTLY
  return (
    <>
      {/* Always render dialogs to maintain consistent component tree */}
      <TreatmentPlanConfirmationDialog
        open={showConfirmationDialog}
        onOpenChange={setShowConfirmationDialog}
        onConfirm={handleConfirmSubmission}
        onCancel={handleCancelSubmission}
        title={`Confirm Treatment Plan ${isEditMode ? "Update" : "Creation"}`}
        isEditMode={isEditMode}
        patientName={getCompletePatientName()}
        tbCode={pendingFormData?.tb_code || ""}
        patientAge={patientAge}
        regimenName={
          pendingFormData
            ? regimens.find(
                (r) => r.documentRef.id === pendingFormData.regimen_ref?.id
              )?.name || "Not selected"
            : "Not selected"
        }
        currentWeight={pendingFormData?.current_weight || ""}
        startDate={
          pendingFormData?.start_date
            ? new Date(pendingFormData.start_date).toLocaleDateString()
            : "Not set"
        }
        endDate={
          pendingFormData?.end_date
            ? new Date(pendingFormData.end_date).toLocaleDateString()
            : "Not set"
        }
        status={pendingFormData?.status || ""}
        healthcareWorkerName={
          pendingFormData
            ? healthcareWorkers.find(
                (hw) =>
                  hw.documentRef.id ===
                  pendingFormData.healthcare_worker_ref?.id
              )?.name || "Not selected"
            : "Not selected"
        }
        prescribedByName={prescribedByName}
        hasFileAttachment={prescriptionProofFile !== null}
        notes={pendingFormData?.notes}
      />

      {/* LoadingDialog removed - using SweetAlert2 instead */}

      {/* Conditional alerts and content - always showing something */}
      <div className="space-y-4">
        {/* Show loading spinner if loading */}
        {isLoading && (
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        )}

        {/* Show patient ID error if missing */}
        {hasPatientIdError && (
          <Alert variant="destructive" className="mt-4">
            <Skull className="h-5 w-5 mr-2" />
            <AlertTitle>Patient ID Missing</AlertTitle>
            <AlertDescription>
              A patient ID is required to create a new treatment plan. Please
              ensure you have selected a patient or navigated correctly.
            </AlertDescription>
          </Alert>
        )}

        {/* Show deceased patient alert */}
        {isPatientDeceased && (
          <Alert variant="destructive" className="mb-4">
            <Skull className="h-5 w-5 mr-2" />
            <AlertTitle>Patient Deceased</AlertTitle>
            <AlertDescription>
              This patient is marked as deceased. No new treatment plans can be
              created or existing plans modified.
            </AlertDescription>
          </Alert>
        )}

        {/* Warning banner for ongoing form operations */}
        {(propIsSubmitting || isSubmitting || validationLoading) && (
          <Alert className="mb-4 border-blue-400 bg-blue-50 dark:bg-blue-900/30">
            <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <AlertTitle className="font-semibold text-blue-700 dark:text-blue-300">
              Form Operation in Progress
            </AlertTitle>
            <AlertDescription className="text-blue-600 dark:text-blue-400">
              {(propIsSubmitting || isSubmitting) &&
                "Submitting treatment plan..."}
              {validationLoading && "Validating patient requirements..."}
              Please wait and do not refresh the page.
            </AlertDescription>
          </Alert>
        )}

        {/* Show existing active plan alert */}
        {!isEditMode && hasExistingActivePlan && (
          <Alert variant="destructive" className="mb-4">
            <AlertCircle className="h-5 w-5 mr-2" />
            <AlertTitle>Active Treatment Plan Exists</AlertTitle>
            <AlertDescription>
              This patient already has an ongoing treatment plan. Only one
              active treatment plan is allowed per patient. Please complete or
              update the existing plan before creating a new one.
              {hasExistingActivePlan && (
                <Button
                  variant="link"
                  className="h-auto p-0 mt-2 text-primary underline"
                  onClick={() => navigate(`/dashboard/treatment-plans`)}
                >
                  View Existing Plans
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Show ongoing plan warning for edit mode */}
        {isEditMode && isOngoingPlan && (
          <Alert variant="warning" className="mb-4">
            <AlertCircle className="h-5 w-5 mr-2" />
            <AlertTitle>Ongoing Treatment Plan - View Only</AlertTitle>
            <AlertDescription>
              This treatment plan is currently ongoing and cannot be edited to
              prevent disruption to the patient's treatment. You can view all
              details but modifications are not allowed. To make changes, please
              contact your supervisor or complete the current treatment first.
            </AlertDescription>
          </Alert>
        )}

        {/* Validation Error Display */}
        {validationError && !isEditMode && (
          <Alert
            variant="warning"
            className="mb-4 border-amber-400 bg-amber-50"
          >
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <AlertTitle className="font-semibold text-amber-700">
              Prerequisites Not Met
            </AlertTitle>
            <AlertDescription className="text-amber-600">
              {validationError}
              {validationError.includes("GeneXpert") && (
                <div className="mt-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/dashboard/lab-results?patientId=${effectivePatientId}&testType=GeneXpert`
                      )
                    }
                    className="mr-2"
                  >
                    Add GeneXpert Result
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      validatePatientAndDependencies(effectivePatientId!)
                    }
                    disabled={validationLoading}
                  >
                    {validationLoading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Recheck
                  </Button>
                </div>
              )}
              {validationError.includes("Rifampicin") && (
                <div className="mt-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(`/dashboard/refer-patient/${effectivePatientId}`)
                    }
                  >
                    Refer to DR-TB Center
                  </Button>
                </div>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Main form - always render but conditionally disable */}
        <WithAuthorization
          resource="treatment_plan"
          action={isEditMode ? "update" : "create"}
          fallback={<AccessDenied />}
        >
          <div className="bg-card rounded-lg border shadow-sm">
            {/* Form Header */}
            <div className="border-b px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Stethoscope className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-card-foreground">
                    {isEditMode
                      ? "Edit Treatment Plan"
                      : "Create Treatment Plan"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {isEditMode
                      ? "Update the treatment plan details below"
                      : "Fill in the details to create a new TB treatment plan"}
                  </p>
                </div>
                {!isLoading && (
                  <div className="ml-auto flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">
                      {new Date().toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(
                  (data) => {
                    console.log(
                      "🎯 Form handleSubmit called with valid data:",
                      data
                    );
                    handleSubmit(data);
                  },
                  (errors) => {
                    console.error("❌ Form validation errors:", errors);
                    toast({
                      title: "Form Validation Error",
                      description:
                        "Please check all required fields and try again.",
                      variant: "destructive",
                    });
                  }
                )}
                className={cn(
                  "p-6 space-y-8",
                  isEditMode &&
                    isOngoingPlan &&
                    "opacity-75 pointer-events-none select-none"
                )}
              >
                {/* Patient Information Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <User className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Patient Information
                    </h3>
                    {formSpecificPatientData && (
                      <div className="ml-auto flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-1 rounded-md">
                        <CheckCircle className="h-3 w-3" />
                        Verified
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <FormField
                      control={form.control}
                      name="patient_ref"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="flex items-center gap-2 min-h-[24px]">
                            <User className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1">Patient Name</span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              value={
                                formSpecificPatientData?.user_data
                                  ? `${
                                      formSpecificPatientData.user_data
                                        .first_name || ""
                                    } ${
                                      formSpecificPatientData.user_data
                                        .last_name || ""
                                    }`.trim() ||
                                    formSpecificPatientData?.tb_code ||
                                    "N/A"
                                  : formSpecificPatientData?.tb_code || "N/A"
                              }
                              disabled
                              className="bg-muted/30 text-foreground"
                            />
                          </FormControl>
                          <FormDescription className="text-xs">
                            {patientAge !== null && (
                              <span className="inline-flex items-center gap-1">
                                <Info className="h-3 w-3" />
                                Age: {patientAge} years
                              </span>
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="tb_code"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="flex items-center gap-2 min-h-[24px]">
                            <FileCheck className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1">TB Code</span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="TB Code"
                              disabled
                              className="bg-muted/30 text-foreground"
                            />
                          </FormControl>
                          <FormDescription className="text-xs">
                            Unique TB identifier for the patient
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* Clinical Measurements Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <Weight className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Clinical Measurements
                    </h3>
                  </div>

                  <FormField
                    control={form.control}
                    name="current_weight"
                    render={({ field }) => {
                      const handleWeightChange = (
                        e: React.ChangeEvent<HTMLInputElement>
                      ) => {
                        const value = e.target.value;
                        field.onChange(value);
                      };

                      const weightValue = parseFloat(field.value);
                      const getWeightBand = () => {
                        if (!weightValue || weightValue <= 0) return null;
                        if (weightValue < 30) return "Pediatric (< 30kg)";
                        if (weightValue >= 30 && weightValue < 60)
                          return "Adult Light (30-59kg)";
                        return "Adult Standard (≥ 60kg)";
                      };

                      return (
                        <FormItem className="space-y-2">
                          <FormLabel className="flex items-center gap-2 min-h-[24px]">
                            <Weight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1">Current Weight (kg)</span>
                            <span className="text-red-500 flex-shrink-0">
                              *
                            </span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type="number"
                                min="4"
                                max="200"
                                value={field.value}
                                onChange={handleWeightChange}
                                onBlur={field.onBlur}
                                ref={field.ref}
                                name={field.name}
                                disabled={isLoading || isFormDisabled}
                                className={cn(
                                  "pr-12",
                                  form.formState.errors.current_weight &&
                                    "border-red-500 focus-visible:ring-red-500"
                                )}
                                placeholder="Enter weight"
                                required
                              />
                              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-muted-foreground">
                                kg
                              </span>
                            </div>
                          </FormControl>
                          <FormDescription className="text-xs space-y-1">
                            <div>
                              Required for accurate medication dosing
                              calculation
                            </div>
                            {getWeightBand() && (
                              <div className="inline-flex items-center gap-1 bg-primary/10 text-primary px-2 py-1 rounded text-xs">
                                <Info className="h-3 w-3" />
                                Category: {getWeightBand()}
                              </div>
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                </div>

                {/* Treatment Protocol Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <Pill className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Treatment Protocol
                    </h3>
                  </div>

                  <FormField
                    control={form.control}
                    name="regimen_ref"
                    render={({ field }) => {
                      const isSingleRegimenAvailable = regimens.length === 1;
                      const selectedRegimen = regimens.find(
                        (r) => r.documentRef.id === field.value?.id
                      );

                      return (
                        <FormItem className="space-y-2">
                          <FormLabel className="flex items-center gap-2 min-h-[24px]">
                            <Pill className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1">Treatment Regimen</span>
                            {isSingleRegimenAvailable && (
                              <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-md flex-shrink-0">
                                Auto-selected
                              </span>
                            )}
                          </FormLabel>
                          <FormControl>
                            <Input
                              value={
                                selectedRegimen?.name || "No regimen selected"
                              }
                              disabled
                              className="bg-muted/30 text-foreground"
                            />
                          </FormControl>

                          {selectedRegimen && (
                            <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                              <div className="flex items-start gap-2">
                                <Info className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                                <div className="text-xs space-y-1">
                                  <div className="font-medium text-blue-900">
                                    Selected: {selectedRegimen.name}
                                  </div>
                                  <div className="text-blue-700">
                                    {selectedRegimen.description}
                                  </div>
                                  {selectedRegimen.recommended_duration_days && (
                                    <div className="text-blue-600">
                                      Duration:{" "}
                                      {
                                        selectedRegimen.recommended_duration_days
                                      }{" "}
                                      days (~
                                      {Math.round(
                                        selectedRegimen.recommended_duration_days /
                                          30
                                      )}{" "}
                                      months)
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          <FormDescription className="text-xs">
                            {isSingleRegimenAvailable
                              ? "This regimen has been automatically selected as the standard protocol for your facility"
                              : "The appropriate treatment protocol based on patient condition"}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                </div>

                {/* Treatment Schedule Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <Calendar className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Treatment Schedule
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <FormField
                      control={form.control}
                      name="start_date"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="flex items-center gap-2 min-h-[24px]">
                            <Calendar className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <span className="flex-1">Start Date</span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="date"
                              {...field}
                              disabled={isFormDisabled}
                              className={cn(
                                form.formState.errors.start_date &&
                                  "border-red-500 focus-visible:ring-red-500"
                              )}
                            />
                          </FormControl>
                          <FormDescription className="text-xs">
                            When the patient will begin treatment
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="end_date"
                      render={({ field }) => {
                        const startDate = form.watch("start_date");
                        const endDate = field.value;

                        const calculateDuration = () => {
                          if (startDate && endDate) {
                            const start = new Date(startDate);
                            const end = new Date(endDate);
                            const diffTime = Math.abs(
                              end.getTime() - start.getTime()
                            );
                            const diffDays = Math.ceil(
                              diffTime / (1000 * 60 * 60 * 24)
                            );
                            const months = Math.round(diffDays / 30);
                            return { days: diffDays, months };
                          }
                          return null;
                        };

                        const duration = calculateDuration();

                        return (
                          <FormItem className="space-y-2">
                            <FormLabel className="flex items-center gap-2 min-h-[24px]">
                              <Calendar className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="flex-1">End Date</span>
                              <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-md flex-shrink-0">
                                Auto-calculated
                              </span>
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="date"
                                {...field}
                                readOnly={true}
                                className={cn(
                                  "cursor-default pointer-events-none text-black opacity-100 bg-gray-50",
                                  form.formState.errors.end_date &&
                                    "border-red-500 focus-visible:ring-red-500"
                                )}
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              {duration ? (
                                <span className="inline-flex items-center gap-1">
                                  <Info className="h-3 w-3" />
                                  Treatment duration: {duration.days} days (~
                                  {duration.months} months)
                                </span>
                              ) : (
                                "Automatically calculated based on regimen and start date"
                              )}
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                  </div>
                </div>

                {/* Plan Management Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <Stethoscope className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Plan Management
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <FormField
                      control={form.control}
                      name="status"
                      render={({ field }) => {
                        const getStatusColor = (status: string) => {
                          switch (status) {
                            case "Ongoing":
                              return "text-green-700 bg-green-50 border-green-200";
                            case "Completed":
                              return "text-blue-700 bg-blue-50 border-blue-200";
                            case "Abandoned":
                              return "text-yellow-700 bg-yellow-50 border-yellow-200";
                            case "Failed":
                              return "text-red-700 bg-red-50 border-red-200";
                            default:
                              return "text-gray-700 bg-gray-50 border-gray-200";
                          }
                        };

                        return (
                          <FormItem className="space-y-2">
                            <FormLabel className="flex items-center gap-2 min-h-[24px]">
                              <CheckCircle className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="flex-1">Plan Status</span>
                              {!isEditMode && (
                                <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-md flex-shrink-0">
                                  Auto-assigned
                                </span>
                              )}
                            </FormLabel>
                            <Select
                              onValueChange={(value) => {
                                if (!isEditMode) {
                                  return;
                                }
                                field.onChange(value);
                              }}
                              defaultValue={field.value}
                              disabled={false}
                            >
                              <FormControl>
                                <SelectTrigger
                                  className={cn(
                                    !isEditMode &&
                                      "cursor-default pointer-events-none",
                                    "text-black opacity-100",
                                    form.formState.errors.status &&
                                      "border-red-500 focus-visible:ring-red-500"
                                  )}
                                >
                                  <SelectValue placeholder="Select plan status" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="Ongoing">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                    Ongoing
                                  </div>
                                </SelectItem>
                                <SelectItem value="Completed">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                                    Completed
                                  </div>
                                </SelectItem>
                                <SelectItem value="Abandoned">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                                    Abandoned
                                  </div>
                                </SelectItem>
                                <SelectItem value="Failed">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full bg-red-500"></div>
                                    Failed
                                  </div>
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            {field.value && (
                              <div
                                className={cn(
                                  "text-xs p-2 rounded-md border",
                                  getStatusColor(field.value)
                                )}
                              >
                                Current status: {field.value}
                              </div>
                            )}
                            <FormDescription className="text-xs">
                              {isEditMode
                                ? "Update the treatment plan status"
                                : "New plans start as 'Ongoing'"}
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />

                    <FormField
                      control={form.control}
                      name="healthcare_worker_ref"
                      render={({ field }) => {
                        const isCurrentUserHealthcareWorker =
                          user?.userType === "healthcare_worker";
                        const selectedWorker = healthcareWorkers.find(
                          (w) => w.documentRef.id === field.value?.id
                        );

                        return (
                          <FormItem className="space-y-2">
                            <FormLabel className="flex items-center gap-2 min-h-[24px]">
                              <User className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              <span className="flex-1">Prepared By</span>
                              {isCurrentUserHealthcareWorker && (
                                <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-md flex-shrink-0">
                                  Auto-assigned
                                </span>
                              )}
                            </FormLabel>
                            <FormControl>
                              <Input
                                value={selectedWorker?.name || "Not assigned"}
                                disabled
                                className="bg-muted/30 text-foreground"
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              {isCurrentUserHealthcareWorker
                                ? "You are automatically assigned as the healthcare worker for this treatment plan"
                                : "The healthcare worker who prepared this treatment plan"}
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        );
                      }}
                    />
                  </div>
                </div>

                {/* Prescription Details Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <FileCheck className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Prescription Details
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {/* Prescribed By Name Field */}
                    <div className="space-y-2">
                      <label
                        htmlFor="prescribed-by-name"
                        className="flex items-center gap-2 text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                      >
                        <User className="h-3 w-3 text-muted-foreground" />
                        Prescribed By
                        <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="prescribed-by-name"
                        type="text"
                        placeholder="Enter full name of prescribing physician"
                        value={prescribedByName}
                        onChange={(e) => setPrescribedByName(e.target.value)}
                        disabled={isFormDisabled}
                        className={cn(
                          !prescribedByName.trim() &&
                            "border-red-500 focus-visible:ring-red-500"
                        )}
                        required
                      />
                      <p className="text-xs text-muted-foreground">
                        Full name of the physician who prescribed this treatment
                        plan
                      </p>
                    </div>

                    {/* Prescription Proof Upload Field */}
                    <div className="space-y-2">
                      <label
                        htmlFor="prescription-proof-upload"
                        className="flex items-center gap-2 text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                      >
                        <Upload className="h-3 w-3 text-muted-foreground" />
                        Prescription Proof
                        {!isEditMode && (
                          <span className="text-destructive">*</span>
                        )}
                        {isEditMode && (
                          <span className="text-xs text-muted-foreground ml-auto">
                            (Optional)
                          </span>
                        )}
                      </label>

                      {/* File Upload Area */}
                      <div
                        className={cn(
                          "border-2 border-dashed rounded-lg p-6 text-center transition-colors",
                          !prescriptionProofFile && !isEditMode
                            ? "border-red-300 bg-red-50 hover:border-red-400"
                            : !prescriptionProofFile && isEditMode
                            ? "border-gray-300 bg-gray-50 hover:border-gray-400"
                            : "border-green-300 bg-green-50 hover:border-green-400"
                        )}
                      >
                        {!prescriptionProofPreview ? (
                          <div className="space-y-3">
                            <Upload className="mx-auto h-10 w-10 text-muted-foreground" />
                            <div className="text-sm text-muted-foreground">
                              <label
                                htmlFor="prescription-proof-upload"
                                className="cursor-pointer text-blue-600 hover:text-blue-500 font-medium"
                              >
                                Click to upload
                              </label>
                              {" or drag and drop"}
                            </div>
                            <div className="text-xs space-y-1">
                              {!isEditMode && (
                                <div className="text-red-600 font-medium flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3" />
                                  Required Document
                                </div>
                              )}
                              {isEditMode && (
                                <div className="text-blue-600 font-medium flex items-center gap-1">
                                  <Upload className="h-3 w-3" />
                                  Optional Document Upload
                                </div>
                              )}
                              <div className="text-gray-600">
                                <strong>Supported formats:</strong> JPEG, PNG,
                                GIF, WebP (images), PDF, DOC, DOCX
                              </div>
                              <div className="text-gray-600">
                                <strong>Maximum file size:</strong> 10MB
                              </div>
                              <div className="text-blue-600 font-medium flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                Upload prescription forms, doctor's orders, or
                                treatment authorizations
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {/* File Preview */}
                            <div className="flex items-center justify-center space-x-2">
                              {prescriptionProofFile?.type.startsWith(
                                "image/"
                              ) ? (
                                <div className="relative">
                                  <img
                                    src={prescriptionProofPreview}
                                    alt="Prescription proof preview"
                                    className="max-h-32 max-w-full rounded border shadow-sm"
                                  />
                                </div>
                              ) : (
                                <div className="flex items-center space-x-3 p-4 bg-gray-50 rounded-lg border">
                                  {getFileIcon(
                                    prescriptionProofFile?.name || ""
                                  )}
                                  <div className="text-left">
                                    <div className="text-sm font-medium text-gray-900">
                                      {prescriptionProofFile?.name}
                                    </div>
                                    <div className="text-xs text-gray-500">
                                      {prescriptionProofFile &&
                                        (
                                          prescriptionProofFile.size /
                                          (1024 * 1024)
                                        ).toFixed(2)}{" "}
                                      MB
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* File Actions */}
                            <div className="flex justify-center space-x-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={removeFile}
                                disabled={isFormDisabled || isUploadingFile}
                              >
                                <X className="h-4 w-4 mr-1" />
                                Remove
                              </Button>
                              <label
                                htmlFor="prescription-proof-upload"
                                className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-3 cursor-pointer"
                              >
                                <Upload className="h-4 w-4 mr-1" />
                                Change File
                              </label>
                            </div>

                            <div className="text-xs text-green-600 bg-green-50 p-2 rounded-md border border-green-200 flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" />
                              Required file selected and ready for upload
                            </div>
                          </div>
                        )}

                        <input
                          id="prescription-proof-upload"
                          type="file"
                          accept="image/*,.pdf,.doc,.docx"
                          onChange={handleFileSelect}
                          disabled={isFormDisabled || isUploadingFile}
                          className="hidden"
                        />
                      </div>

                      {isUploadingFile && (
                        <div className="flex items-center justify-center space-x-2 text-sm text-blue-600 bg-blue-50 p-3 rounded-md">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Uploading file...</span>
                        </div>
                      )}

                      <div className="space-y-2">
                        {!isEditMode && (
                          <p className="text-xs text-red-600 font-medium flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" />
                            This field is required for treatment plan creation
                          </p>
                        )}
                        {isEditMode && (
                          <p className="text-xs text-blue-600 font-medium flex items-center gap-1">
                            <Upload className="h-3 w-3" />
                            Optional: Update or add prescription documentation
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Upload supporting documentation such as prescription
                          forms, doctor's orders, or treatment authorizations
                        </p>
                        {!isEditMode && !prescriptionProofFile && (
                          <div className="text-xs text-red-500 bg-red-50 p-2 rounded border border-red-200 flex items-center gap-1">
                            <X className="h-3 w-3" />
                            Missing required prescription proof document
                          </div>
                        )}
                        {isEditMode && (
                          <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded border border-blue-200 flex items-center gap-1">
                            <Info className="h-3 w-3" />
                            File upload is optional when editing existing
                            treatment plans
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Information Section */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b">
                    <FileText className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-medium text-foreground">
                      Additional Information
                    </h3>
                  </div>

                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-2">
                          <FileText className="h-3 w-3 text-muted-foreground" />
                          Clinical Notes
                          <span className="text-xs text-muted-foreground ml-auto">
                            (Optional)
                          </span>
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Add any relevant clinical notes, patient history, special considerations, or treatment observations..."
                            className="resize-none min-h-[80px]"
                            {...field}
                            disabled={isFormDisabled}
                          />
                        </FormControl>
                        <FormDescription className="text-xs">
                          Include any important information about the patient's
                          condition, treatment response, or special care
                          requirements
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {isEditMode && (
                    <FormField
                      control={form.control}
                      name="relapse_reference_ref"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="flex items-center gap-2">
                            <AlertCircle className="h-3 w-3 text-muted-foreground" />
                            Relapse Reference
                            <span className="text-xs text-muted-foreground ml-auto">
                              (If applicable)
                            </span>
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Previous treatment plan reference (if this is a relapse case)"
                              value={field.value ? field.value.id : ""}
                              disabled
                              className="bg-muted/30"
                            />
                          </FormControl>
                          <FormDescription className="text-xs">
                            If this plan is for a relapse case, this field will
                            reference the original treatment plan
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                {/* Form Actions */}
                <div className="border-t pt-6 mt-8">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="text-xs space-y-2">
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Info className="h-3 w-3" />
                        All required fields must be completed before submission
                      </div>

                      {/* Show missing requirements */}
                      <div className="space-y-1">
                        {!prescribedByName.trim() && (
                          <div className="flex items-center gap-1 text-red-600">
                            <X className="h-3 w-3" />
                            <span>Missing: Prescribing physician name</span>
                          </div>
                        )}
                        {!isEditMode && !prescriptionProofFile && (
                          <div className="flex items-center gap-1 text-red-600">
                            <X className="h-3 w-3" />
                            <span>Missing: Prescription proof document</span>
                          </div>
                        )}
                        {prescribedByName.trim() &&
                          (isEditMode || prescriptionProofFile) && (
                            <div className="flex items-center gap-1 text-green-600">
                              <CheckCircle className="h-3 w-3" />
                              <span>All required fields completed</span>
                            </div>
                          )}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => navigate(-1)}
                        disabled={propIsSubmitting || isFormDisabled}
                        className="min-w-[100px]"
                      >
                        Cancel
                      </Button>
                      <div className="relative">
                        <Button
                          type="submit"
                          disabled={
                            propIsSubmitting ||
                            isLoading ||
                            isFormDisabled ||
                            !prescribedByName.trim() ||
                            (!isEditMode && !prescriptionProofFile) ||
                            (validationError && !isEditMode)
                          }
                          className={cn(
                            "min-w-[160px] transition-all duration-200",
                            (propIsSubmitting || isLoading) &&
                              "cursor-not-allowed opacity-70",
                            !isFormDisabled &&
                              !validationError &&
                              "bg-primary hover:bg-primary/90"
                          )}
                        >
                          {propIsSubmitting ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Processing...
                            </>
                          ) : isEditMode && isOngoingPlan ? (
                            <>
                              <AlertCircle className="mr-2 h-4 w-4" />
                              View Only - Cannot Edit
                            </>
                          ) : isEditMode ? (
                            <>
                              <CheckCircle className="mr-2 h-4 w-4" />
                              Save Changes
                            </>
                          ) : validationError ? (
                            <>
                              <AlertCircle className="mr-2 h-4 w-4" />
                              Prerequisites Required
                            </>
                          ) : isLoading ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Loading...
                            </>
                          ) : !prescribedByName.trim() ? (
                            <>
                              <User className="mr-2 h-4 w-4" />
                              Enter Prescribing Physician
                            </>
                          ) : !isEditMode && !prescriptionProofFile ? (
                            <>
                              <Upload className="mr-2 h-4 w-4" />
                              Upload Prescription Proof
                            </>
                          ) : (
                            <>
                              <CheckCircle className="mr-2 h-4 w-4" />
                              Create Treatment Plan
                            </>
                          )}
                        </Button>
                        {(propIsSubmitting ||
                          isLoading ||
                          validationLoading) && (
                          <div className="absolute -bottom-6 right-0 text-xs text-amber-600 font-medium whitespace-nowrap">
                            {propIsSubmitting &&
                              "Don't refresh - Submitting..."}
                            {isLoading && "Don't refresh - Loading..."}
                            {validationLoading &&
                              "Don't refresh - Validating..."}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </form>
            </Form>
          </div>
        </WithAuthorization>
      </div>
    </>
  );
}
