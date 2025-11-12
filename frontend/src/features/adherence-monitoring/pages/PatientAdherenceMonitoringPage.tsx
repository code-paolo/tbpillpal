import React, { useState, useEffect } from "react";
import { useAdherenceMonitoring } from "../hooks/useAdherenceMonitoring";
import { MedicationIntakeForReview } from "../adherence-types";

import { Button } from "@/components/ui/button";

import { Badge } from "@/components/ui/badge";
import {
  format,
  addDays,
  subDays,
  isSameDay,
  parse,
  isValid,
  addMonths,
} from "date-fns";
import {
  Video,
  CheckCircle,
  XCircle,
  RefreshCw,
  Eye,
  User,
  ListChecks,
  ShieldAlert,
  CalendarDays,
  Phone,
  Clock,
  CheckCheck,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Target,
  CalendarCheck,
  Activity,
  Stethoscope,
  AlertTriangle,
  Loader2,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { sendSms } from "@/services/sms-service";
import {
  intakeReviewedCompletedMessage,
  intakeReviewedInvalidMessage,
} from "@/services/sms-fixed-messages/messages";
import {
  patientNotificationService,
  PatientNotificationData,
} from "@/services/patient-notification-service";
import {
  doc,
  getDoc,
  Timestamp,
  addDoc,
  collection,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  query,
  where,
  getDocs,
  orderBy,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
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
import { IntakeSkeletonCard } from "../components/IntakeSkeletonCard";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  MonthlyCheckupForm,
  createMonthlyCheckupForm,
} from "../../monthly-checkups/components/monthly-checkup-form";
import {
  MonthlyCheckupFormData,
  monthlyCheckupSchema,
} from "../../monthly-checkups/monthly-checkups-schema";
import * as z from "zod";
// Import patient weights service for consistent weight handling
import { recordPatientWeight } from "../../patient/patient-weights-service";
// Import treatment plan service for phase transition logic
import { treatmentPlanService } from "../../treatment-plan/treatment-plan-service";
import { differenceInDays } from "date-fns";
// Import for phase transitions
import { phaseTransitionEngine } from "@/features/treatment-plan/services/phase-transition-engine";
import { intensivePhaseExtensionService } from "@/features/treatment-plan/services/intensive-phase-extension-service";
import { continuationPhaseService } from "@/features/treatment-plan/services/continuation-phase-service";
import { TREATMENT_PHASE_CONFIG } from "@/features/treatment-plan/config/phase-transition-config";
import { useLoadingStore } from "@/features/reminders/stores/loading-store";
import { IntensiveOperationOverlay } from "@/features/reminders/components/intensive-operation-overlay";
import { LoadingSpinner } from "@/features/reminders/components/loading-spinner";

const FALLBACK_VIDEO_URL =
  "https://firebasestorage.googleapis.com/v0/b/pillpal2nd-a1hmj9.firebasestorage.app/o/videos%2Fmedication_proof%2F3%20Second%20Video.mp4?alt=media&token=6e5f9390-70e7-4c8d-a103-738343649b1c";

// Extended types for comprehensive monitoring
interface MonthlyCheckupForReview {
  id: string;
  patient_id: string;
  patient_name: string;
  tb_code: string;
  checkup_date: Timestamp;
  weight?: number;
  status: "Pending" | "Completed" | "Missed" | "Overdue";
  created_at: Timestamp;
  updated_at?: Timestamp;
  healthcare_worker_id?: string;
  facility_id?: string;
  facility_name?: string;
  contact_number?: string;
  patient_ref?: DocumentReference;
}

interface ComprehensiveMonitoringData {
  medicationIntakes: {
    forReview: MedicationIntakeForReview[];
    pending: any[];
    completed: any[];
  };
  monthlyCheckups: {
    pending: MonthlyCheckupForReview[];
    completed: MonthlyCheckupForReview[];
    overdue: MonthlyCheckupForReview[];
  };
}

// Mobile-optimized Summary Card Component
const MobileSummaryCard: React.FC<{
  title: string;
  count: number;
  icon: React.ReactNode;
  color: string;
  isLoading?: boolean;
}> = ({ title, count, icon, color, isLoading = false }) => (
  <Card className="border-0 shadow-sm bg-muted/30 hover:bg-muted/50 transition-colors">
    <CardContent className="p-4">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-xs font-medium text-muted-foreground mb-2">
            {title}
          </p>
          {isLoading ? (
            <Skeleton className="h-6 w-8" />
          ) : (
            <p className="text-xl font-semibold text-foreground">{count}</p>
          )}
        </div>
        <div className="text-muted-foreground/70">{icon}</div>
      </div>
    </CardContent>
  </Card>
);

// Mobile-optimized Patient List Item Component
const MobilePatientListItem: React.FC<{
  patient: {
    patient_name: string;
    tb_code?: string;
    contact_number?: string;
  };
  primary: string;
  secondary?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  onClick?: () => void;
}> = ({ patient, primary, secondary, badge, action, onClick }) => (
  <div
    className={`p-3 border-b border-border/50 last:border-b-0 ${
      onClick ? "cursor-pointer hover:bg-muted/30 active:bg-muted/50" : ""
    }`}
    onClick={onClick}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <h4 className="text-sm font-medium text-foreground truncate">
            {patient.patient_name}
          </h4>
          {badge}
        </div>
        {patient.tb_code && (
          <p className="text-xs text-muted-foreground mb-1">
            {patient.tb_code}
          </p>
        )}
        <p className="text-xs text-foreground">{primary}</p>
        {secondary && (
          <p className="text-xs text-muted-foreground/80 mt-1">{secondary}</p>
        )}
        {patient.contact_number && (
          <div className="flex items-center gap-1 mt-1">
            <Phone className="h-3 w-3 text-muted-foreground/60" />
            <span className="text-xs text-muted-foreground/80">
              {patient.contact_number}
            </span>
          </div>
        )}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  </div>
);

// Mobile-optimized Empty State Component
const MobileEmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
}> = ({ icon, title, description }) => (
  <div className="flex flex-col items-center justify-center text-center p-8 min-h-[200px]">
    <div className="text-muted-foreground mb-4">{icon}</div>
    <h3 className="font-medium text-foreground mb-2">{title}</h3>
    <p className="text-sm text-muted-foreground max-w-[280px]">{description}</p>
  </div>
);

// Animated Counter Badge Component
const AnimatedCounterBadge: React.FC<{
  count: number;
  isOverdue?: boolean;
  isLoading?: boolean;
}> = ({ count, isOverdue = false, isLoading = false }) => {
  if (isLoading) {
    return (
      <div className="ml-1 h-4 w-4 rounded-full bg-muted animate-pulse flex-shrink-0" />
    );
  }

  if (count === 0) return null;

  const bgColor = isOverdue
    ? "bg-red-500 dark:bg-red-600"
    : "bg-orange-500 dark:bg-orange-600";

  return (
    <div
      className={`ml-1 px-1 py-0.5 text-xs font-semibold text-white rounded-full min-w-[16px] h-4 flex items-center justify-center flex-shrink-0 ${bgColor} animate-in slide-in-from-right-2 duration-300`}
      key={count} // Force re-animation when count changes
    >
      <span className="animate-in zoom-in-50 duration-200 leading-none">
        {count > 99 ? "99+" : count}
      </span>
    </div>
  );
};

const ReviewIntakeDialog: React.FC<{
  intake: MedicationIntakeForReview;
  onConfirm: (
    intakeId: string,
    newStatus: "Completed" | "Invalid",
    notes?: string
  ) => void;
  isSubmitting: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ intake, onConfirm, isSubmitting, isOpen, onOpenChange }) => {
  const [notes, setNotes] = useState("");

  const handleConfirmInvalidClick = () => {
    onConfirm(intake.id, "Invalid", notes);
  };

  const videoUrlToUse = intake.video_url || FALLBACK_VIDEO_URL;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="mx-4 max-w-[calc(100vw-2rem)] sm:mx-auto sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center text-lg">
            <ListChecks className="mr-2 h-5 w-5" /> Review Medication Intake
          </DialogTitle>
          <DialogDescription>
            Verify the details and video proof for this medication intake.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-muted-foreground">
                Patient
              </span>
              <span className="text-sm">
                {intake.patient_name} ({intake.tb_code})
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-muted-foreground">
                Medication
              </span>
              <span className="text-sm">{intake.medication_name}</span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-muted-foreground">
                Submitted At
              </span>
              <span className="text-sm">
                {format(intake.submitted_at.toDate(), "MMM d, yyyy, h:mm a")}
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            asChild
            className="w-full justify-center h-11"
          >
            <a
              href={videoUrlToUse}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center"
            >
              <Video className="h-4 w-4 mr-2" />
              View Video Proof {intake.video_url ? "" : "(Default)"}
            </a>
          </Button>

          <div className="space-y-2">
            <Label
              htmlFor={`review-notes-${intake.id}`}
              className="text-sm font-medium"
            >
              Review Notes{" "}
              <span className="text-destructive text-xs">
                (Required if Invalid)
              </span>
            </Label>
            <Textarea
              id={`review-notes-${intake.id}`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="E.g., Video unclear, wrong medication shown..."
              rows={3}
              className="resize-none"
            />
          </div>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={isSubmitting}
              className="w-full sm:w-auto h-11"
            >
              Cancel
            </Button>
          </DialogClose>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              onClick={() =>
                onConfirm(intake.id, "Completed", notes || undefined)
              }
              disabled={isSubmitting}
              className="flex-1 sm:flex-none bg-green-600 hover:bg-green-700 text-white h-11"
            >
              <CheckCircle className="mr-2 h-4 w-4" />
              {isSubmitting ? "Submitting..." : "Mark Completed"}
            </Button>
            <Button
              onClick={handleConfirmInvalidClick}
              disabled={isSubmitting || !notes}
              variant="destructive"
              className="flex-1 sm:flex-none h-11"
            >
              <XCircle className="mr-2 h-4 w-4" />
              {isSubmitting ? "Submitting..." : "Mark Invalid"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const setDateTo8AM = (date: Date): Date => {
  const newDate = new Date(date);
  newDate.setHours(8, 0, 0, 0);
  console.log(`[setDateTo8AM] Input date: ${date.toISOString()}`);
  console.log(`[setDateTo8AM] Output date (8:00 AM): ${newDate.toISOString()}`);
  console.log(
    `[setDateTo8AM] Output timestamp for Firestore: ${
      Timestamp.fromDate(newDate).seconds
    }`
  );
  return newDate;
};

// Fetches patient details, including name from 'users' collection via 'patients.user_ref'
const getPatientDetails = async (
  patientOnPatientsCollectionRef: DocumentReference, // Ref to the document in 'patients' collection
  sourceRecordData?: {
    // Optional: Data from the original reminder or checkup record if already available
    patient_name?: string; // A pre-fetched/cached name, if one exists on the source record
    tb_code?: string;
    contact_number?: string;
  }
) => {
  console.log(
    `[getPatientDetails] Called for patient ref ID: ${
      patientOnPatientsCollectionRef?.id
    }, with source data: ${JSON.stringify(sourceRecordData)}`
  );

  try {
    // 1. Fetch the document from the 'patients' collection
    if (!patientOnPatientsCollectionRef) {
      console.warn(
        "[getPatientDetails] patientOnPatientsCollectionRef is undefined."
      );
      // Attempt to build from sourceRecordData if patientRef is missing
      if (sourceRecordData) {
        return {
          patient_id: "unknown_ref_missing",
          patient_name: sourceRecordData.patient_name || "Unknown (No Ref)",
          tb_code: sourceRecordData.tb_code || "",
          contact_number: sourceRecordData.contact_number || "",
          facility_ref: null,
        };
      }
      return null;
    }

    const patientDocSnap = await getDoc(patientOnPatientsCollectionRef);
    if (!patientDocSnap.exists()) {
      console.warn(
        `[getPatientDetails] Patient document in 'patients' collection (ID: ${patientOnPatientsCollectionRef.id}) does not exist.`
      );
      // Fallback using sourceRecordData if patient document not found
      return {
        patient_id: patientOnPatientsCollectionRef.id,
        patient_name:
          sourceRecordData?.patient_name ||
          `Missing Patient (${patientOnPatientsCollectionRef.id})`,
        tb_code: sourceRecordData?.tb_code || "",
        contact_number: sourceRecordData?.contact_number || "",
        facility_ref: null,
      };
    }
    const patientDocData = patientDocSnap.data();
    console.log(
      `[getPatientDetails] 'patients' doc (ID: ${patientDocSnap.id}) data:`,
      patientDocData
    );

    let patient_name = "";
    const patient_id_from_snap = patientDocSnap.id;

    // 2. Check for user_ref in 'patients' document and fetch from 'users' collection for name
    const userRef = patientDocData.user_ref;
    if (userRef && userRef instanceof DocumentReference) {
      console.log(
        `[getPatientDetails] Found user_ref (ID: ${userRef.id}) in 'patients' doc. Fetching 'users' doc.`
      );
      const userDocSnap = await getDoc(userRef);
      if (userDocSnap.exists()) {
        const userDocData = userDocSnap.data();
        console.log(
          `[getPatientDetails] 'users' doc (ID: ${userDocSnap.id}) data:`,
          userDocData
        );
        // Construct full name from users collection
        if (userDocData.first_name || userDocData.last_name) {
          patient_name = `${userDocData.first_name || ""} ${
            userDocData.middle_name ? userDocData.middle_name + " " : ""
          }${userDocData.last_name || ""}`.trim();
        }
        if (!patient_name && userDocData.full_name)
          patient_name = userDocData.full_name.trim();
        if (!patient_name && userDocData.name)
          patient_name = userDocData.name.trim();
        console.log(
          `[getPatientDetails] Name from 'users' doc: '${patient_name}'`
        );
      } else {
        console.warn(
          `[getPatientDetails] 'users' document (ID: ${userRef.id}) does not exist.`
        );
      }
    } else {
      console.log(
        "[getPatientDetails] No user_ref found in 'patients' doc, or it's not a DocumentReference. Skipping 'users' fetch for name."
      );
    }

    // 3. Fallback strategies for name if not found in 'users' collection or no user_ref
    if (!patient_name && sourceRecordData?.patient_name) {
      patient_name = sourceRecordData.patient_name;
      console.log(
        `[getPatientDetails] Using name from sourceRecordData: '${patient_name}'`
      );
    }
    if (!patient_name && patientDocData.full_name) {
      patient_name = patientDocData.full_name.trim();
      console.log(
        `[getPatientDetails] Using name from patientDocData.full_name: '${patient_name}'`
      );
    }
    if (!patient_name && patientDocData.name) {
      patient_name = patientDocData.name.trim();
      console.log(
        `[getPatientDetails] Using name from patientDocData.name: '${patient_name}'`
      );
    }
    const tbCodeForNameFallback =
      patientDocData.tb_code || sourceRecordData?.tb_code;
    if (!patient_name && tbCodeForNameFallback) {
      patient_name = `Patient ${tbCodeForNameFallback}`;
      console.log(
        `[getPatientDetails] Using TB code for name: '${patient_name}'`
      );
    }
    if (!patient_name) {
      patient_name = `Unknown Patient (${patient_id_from_snap})`;
      console.log(`[getPatientDetails] Final fallback name: '${patient_name}'`);
    }

    // 4. Determine tb_code and contact_number
    const tb_code =
      sourceRecordData?.tb_code ||
      patientDocData.tb_code ||
      patientDocData.patient_tb_code ||
      "";
    const contact_number =
      sourceRecordData?.contact_number ||
      patientDocData.contact_number ||
      patientDocData.phone_number ||
      patientDocData.mobile_number ||
      "";

    const result = {
      patient_id: patient_id_from_snap,
      patient_name,
      tb_code,
      contact_number,
      facility_ref: patientDocData.facility_ref,
    };

    console.log(
      "[getPatientDetails] Successfully processed patient details:",
      result
    );
    return result;
  } catch (error) {
    console.error(
      `[getPatientDetails] Error fetching details for patient ref ID ${patientOnPatientsCollectionRef?.id}:`,
      error
    );
    return {
      patient_id: patientOnPatientsCollectionRef?.id || "error_id",
      patient_name:
        sourceRecordData?.patient_name ||
        `Error (\${patientOnPatientsCollectionRef?.id || 'unknown'})`,
      tb_code: sourceRecordData?.tb_code || "",
      contact_number: sourceRecordData?.contact_number || "",
      facility_ref: null,
    };
  }
};

// Comprehensive data fetching functions
const fetchMonthlyCheckups = async (
  filterDate: Date
): Promise<{
  pending: MonthlyCheckupForReview[];
  completed: MonthlyCheckupForReview[];
  overdue: MonthlyCheckupForReview[];
}> => {
  try {
    const startOfDay = new Date(filterDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(filterDate);
    endOfDay.setHours(23, 59, 59, 999);

    const pending: MonthlyCheckupForReview[] = [];
    const completed: MonthlyCheckupForReview[] = [];
    const overdue: MonthlyCheckupForReview[] = [];

    // Query 1: Monthly checkups in the monthly_checkup collection
    const checkupsQuery = query(
      collection(db, COLLECTIONS.MONTHLY_CHECKUP),
      where("checkup_date", ">=", Timestamp.fromDate(startOfDay)),
      where("checkup_date", "<=", Timestamp.fromDate(endOfDay)),
      orderBy("checkup_date", "desc"),
      limit(100)
    );

    const checkupsSnapshot = await getDocs(checkupsQuery);

    for (const checkupDoc of checkupsSnapshot.docs) {
      const checkupData = checkupDoc.data();

      console.log("[fetchMonthlyCheckups] Processing checkup:", {
        checkupId: checkupDoc.id,
        hasPatientRef: !!checkupData.patient_ref,
        patientRefId: checkupData.patient_ref?.id,
        // Log source data that will be passed
        sourcePatientName: checkupData.patient_name,
        sourceTbCode: checkupData.tb_code,
        sourceContact: checkupData.contact_number,
        checkupDate: checkupData.checkup_date?.toDate?.()?.toISOString(),
        status: checkupData.status,
      });

      // Pass patient_ref and source data from the checkup record itself
      const patientDetails = await getPatientDetails(
        checkupData.patient_ref, // This is the reference to the 'patients' collection doc
        {
          patient_name: checkupData.patient_name, // Name if already on checkup record
          tb_code: checkupData.tb_code, // TB code if already on checkup record
          contact_number: checkupData.contact_number, // Contact if already on checkup record
        }
      );

      if (!patientDetails) {
        console.warn(
          "[fetchMonthlyCheckups] Skipping checkup due to missing patient details:",
          {
            checkupId: checkupDoc.id,
            hasPatientRef: !!checkupData.patient_ref,
            patientRefId: checkupData.patient_ref?.id,
          }
        );
        continue;
      }

      const checkupItem: MonthlyCheckupForReview = {
        id: checkupDoc.id,
        patient_id: patientDetails.patient_id,
        patient_name: patientDetails.patient_name,
        tb_code: patientDetails.tb_code || checkupData.tb_code,
        checkup_date: checkupData.checkup_date,
        weight: checkupData.weight,
        status: checkupData.status || "Pending",
        created_at: checkupData.created_at,
        updated_at: checkupData.updated_at,
        healthcare_worker_id: checkupData.healthcare_worker_ref?.id,
        contact_number: patientDetails.contact_number,
        patient_ref: checkupData.patient_ref,
      };

      const now = new Date();
      const checkupDate = checkupData.checkup_date.toDate();

      if (checkupData.status === "Completed") {
        completed.push(checkupItem);
      } else if (checkupDate < now && checkupData.status !== "Completed") {
        overdue.push({ ...checkupItem, status: "Overdue" });
      } else {
        pending.push(checkupItem);
      }
    }

    // Query 2: Monthly checkup reminders in the reminders collection
    const remindersQuery = query(
      collection(db, COLLECTIONS.REMINDERS),
      where("reminder_type", "==", "MonthlyCheckup"),
      where("due_date", ">=", Timestamp.fromDate(startOfDay)),
      where("due_date", "<=", Timestamp.fromDate(endOfDay)),
      orderBy("due_date", "desc"),
      limit(100)
    );

    const remindersSnapshot = await getDocs(remindersQuery);

    for (const reminderDoc of remindersSnapshot.docs) {
      const reminderData = reminderDoc.data();

      console.log("[fetchMonthlyCheckups] Processing reminder:", {
        reminderId: reminderDoc.id,
        hasPatientRef: !!reminderData.patient_ref,
        patientRefId: reminderData.patient_ref?.id,
        // Log source data that will be passed
        sourcePatientName: reminderData.patient_name,
        sourceTbCode: reminderData.tb_code,
        sourceContact: reminderData.contact_number,
        dueDate: reminderData.due_date?.toDate?.()?.toISOString(),
        status: reminderData.status,
      });

      // Pass patient_ref and source data from the reminder record itself
      const patientDetailsFromReminder = await getPatientDetails(
        reminderData.patient_ref, // This is the reference to the 'patients' collection doc
        {
          patient_name: reminderData.patient_name, // Name if already on reminder record
          tb_code: reminderData.tb_code, // TB code if already on reminder record
          contact_number: reminderData.contact_number, // Contact if already on reminder record
        }
      );

      // Rename to avoid conflict in the same scope
      if (!patientDetailsFromReminder) {
        console.warn(
          "[fetchMonthlyCheckups] Skipping reminder due to missing patient details:",
          {
            reminderId: reminderDoc.id,
            hasPatientRef: !!reminderData.patient_ref,
            patientRefId: reminderData.patient_ref?.id,
          }
        );
        continue;
      }

      // Check if we already have this checkup from the monthly_checkup collection
      // Use patient_id from patientDetailsFromReminder
      const existingCheckup = [...pending, ...completed, ...overdue].find(
        (checkup) =>
          checkup.patient_id === patientDetailsFromReminder.patient_id &&
          Math.abs(
            checkup.checkup_date.toDate().getTime() -
              reminderData.due_date.toDate().getTime()
          ) <
            24 * 60 * 60 * 1000 // within 24 hours
      );

      if (existingCheckup) {
        console.log(
          `[fetchMonthlyCheckups] Skipping reminder (ID: ${reminderDoc.id}) as equivalent checkup (ID: ${existingCheckup.id}) already processed for patient ${patientDetailsFromReminder.patient_id}`
        );
        continue; // Skip if already exists
      }

      const checkupItem: MonthlyCheckupForReview = {
        id: reminderDoc.id,
        patient_id: patientDetailsFromReminder.patient_id,
        patient_name: patientDetailsFromReminder.patient_name,
        tb_code: patientDetailsFromReminder.tb_code || reminderData.tb_code, // Fallback to reminderData.tb_code if not in patientDetails
        checkup_date: reminderData.due_date,
        weight: undefined, // Reminders don't typically store weight
        status: reminderData.status || "Pending",
        created_at: reminderData.created_at,
        updated_at: reminderData.updated_at,
        healthcare_worker_id: reminderData.healthcare_worker_ref?.id,
        contact_number: patientDetailsFromReminder.contact_number,
        patient_ref: reminderData.patient_ref,
      };

      const now = new Date();
      const checkupDate = reminderData.due_date.toDate();

      if (reminderData.status === "Completed") {
        completed.push(checkupItem);
      } else if (checkupDate < now && reminderData.status !== "Completed") {
        overdue.push({ ...checkupItem, status: "Overdue" });
      } else {
        pending.push(checkupItem);
      }
    }

    console.log(
      `[fetchMonthlyCheckups] Fetched for ${format(filterDate, "yyyy-MM-dd")}:`,
      {
        fromMonthlyCheckupCollection: checkupsSnapshot.docs.length,
        fromRemindersCollection: remindersSnapshot.docs.length,
        finalPending: pending.length,
        finalCompleted: completed.length,
        finalOverdue: overdue.length,
      }
    );

    return { pending, completed, overdue };
  } catch (error) {
    console.error("Error fetching monthly checkups:", error);
    return { pending: [], completed: [], overdue: [] };
  }
};

export const PatientAdherenceMonitoringPage: React.FC = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [filterDate, setFilterDate] = useState<Date>(setDateTo8AM(new Date()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [dateInput, setDateInput] = useState(format(filterDate, "MM-dd-yyyy"));
  const [calendarMonth, setCalendarMonth] = useState<Date>(filterDate);
  const [activeTab, setActiveTab] = useState("all");
  const [isManuallyChangingDate, setIsManuallyChangingDate] = useState(false);

  // Comprehensive monitoring data state
  const [medicationIntakes, setMedicationIntakes] = useState<{
    forReview: MedicationIntakeForReview[];
    pending: any[];
    completed: any[];
  }>({
    forReview: [],
    pending: [],
    completed: [],
  });

  const [monthlyCheckups, setMonthlyCheckups] = useState<{
    pending: MonthlyCheckupForReview[];
    completed: MonthlyCheckupForReview[];
    overdue: MonthlyCheckupForReview[];
  }>({ pending: [], completed: [], overdue: [] });

  const [isLoadingCheckups, setIsLoadingCheckups] = useState(false);
  const [checkupsError, setCheckupsError] = useState<Error | null>(null);

  // Modal states for forms
  const [selectedIntakeForReview, setSelectedIntakeForReview] =
    useState<MedicationIntakeForReview | null>(null);
  const [selectedCheckupForForm, setSelectedCheckupForForm] =
    useState<MonthlyCheckupForReview | null>(null);
  const [monthlyCheckupModalOpen, setMonthlyCheckupModalOpen] = useState(false);
  const [isSubmittingCheckup, setIsSubmittingCheckup] = useState(false);

  // Treatment month calculation state (same as reminder-scheduler)
  const [treatmentMonth, setTreatmentMonth] = useState<number>(-1); // Use -1 to indicate not calculated
  const [isCalculatingTreatmentMonth, setIsCalculatingTreatmentMonth] =
    useState(false);

  // Treatment plan related state for phase transitions
  const [treatmentPlanId, setTreatmentPlanId] = useState<string | null>(null);
  const [currentPhase, setCurrentPhase] = useState<string>("");
  const [isCriticalCheckpoint, setIsCriticalCheckpoint] = useState(false);
  const [isTransitionPoint, setIsTransitionPoint] = useState(false);
  const [requiredForPhase, setRequiredForPhase] = useState<string>("");
  const [transitionType, setTransitionType] = useState<string>("");

  // New state for phase transitions
  const [sputumResult, setSputumResult] = useState<
    "positive" | "negative" | ""
  >("");
  const [isProcessingPhaseTransition, setIsProcessingPhaseTransition] =
    useState(false);
  const [phaseTransitionError, setPhaseTransitionError] = useState<
    string | null
  >(null);
  const [phaseTransitionSuccess, setPhaseTransitionSuccess] = useState<
    string | null
  >(null);

  // Access the Zustand loading store for intensive operations
  const {
    startIntensiveOperation,
    updateIntensiveOperation,
    stopIntensiveOperation,
    intensiveOperation,
    startLoading,
    stopLoading,
    isLoading,
  } = useLoadingStore();

  const {
    intakesForReview: rawIntakesForReview,
    isLoadingIntakes,
    intakesError,
    refetchIntakesForReview,
    pendingIntakes: rawPendingIntakes,
    isLoadingPendingIntakes,
    pendingIntakesError,
    refetchPendingIntakes,
    completedIntakes: rawCompletedIntakes,
    isLoadingCompletedIntakes,
    completedIntakesError,
    refetchCompletedIntakes,
    updateIntakeStatus,
    isUpdatingStatus,
    currentUserId,
  } = useAdherenceMonitoring(filterDate);

  // Ensure arrays are always defined, even if hook returns undefined
  const intakesForReview = rawIntakesForReview || [];
  const pendingIntakes = rawPendingIntakes || [];
  const completedIntakes = rawCompletedIntakes || [];

  // Monthly checkup form - moved before useEffects to avoid initialization error
  const monthlyCheckupForm = useForm<MonthlyCheckupFormData>({
    resolver: zodResolver(monthlyCheckupSchema),
    defaultValues: {
      tb_code: "",
      patient_id: "",
      checkup_date: new Date(),
      weight: 0,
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
      next_checkup_date: addMonths(new Date(), 1),
      notes: "",
    },
  });

  const refreshAllData = async () => {
    console.log(
      `[PatientAdherenceMonitoringPage] Manually refreshing all data for ${format(
        filterDate,
        "yyyy-MM-dd"
      )}...`
    );

    // Refresh medication intakes
    refetchIntakesForReview().then((result: any) => {
      console.log(
        "[PatientAdherenceMonitoringPage] Refreshed intakes for review:",
        {
          success: !result.error,
          count: result.data?.length || 0,
        }
      );
    });

    refetchPendingIntakes().then((result: any) => {
      console.log(
        "[PatientAdherenceMonitoringPage] Refreshed pending intakes:",
        {
          success: !result.error,
          count: result.data?.length || 0,
        }
      );
    });

    refetchCompletedIntakes().then((result: any) => {
      console.log(
        "[PatientAdherenceMonitoringPage] Refreshed completed intakes:",
        {
          success: !result.error,
          count: result.data?.length || 0,
        }
      );
    });

    // Refresh monthly checkups
    await refreshMonthlyCheckups();
  };

  const refreshMonthlyCheckups = async () => {
    try {
      console.log(
        "[refreshMonthlyCheckups] Starting refresh for date:",
        format(filterDate, "yyyy-MM-dd")
      );
      setIsLoadingCheckups(true);
      setCheckupsError(null);

      const checkupsData = await fetchMonthlyCheckups(filterDate);
      setMonthlyCheckups(checkupsData);

      console.log(
        "[refreshMonthlyCheckups] Successfully refreshed monthly checkups:",
        {
          date: format(filterDate, "yyyy-MM-dd"),
          pending: checkupsData.pending.length,
          completed: checkupsData.completed.length,
          overdue: checkupsData.overdue.length,
          totalCheckups:
            checkupsData.pending.length +
            checkupsData.completed.length +
            checkupsData.overdue.length,
          samplePending: checkupsData.pending.slice(0, 2).map((c) => ({
            id: c.id,
            patient_name: c.patient_name,
            tb_code: c.tb_code,
            has_contact: !!c.contact_number,
          })),
        }
      );
    } catch (error) {
      console.error(
        "[refreshMonthlyCheckups] Error refreshing monthly checkups:",
        error
      );
      setCheckupsError(error as Error);
    } finally {
      setIsLoadingCheckups(false);
    }
  };

  useEffect(() => {
    setDateInput(format(filterDate, "MM-dd-yyyy"));
  }, [filterDate]);

  useEffect(() => {
    console.log(
      `[PatientAdherenceMonitoringPage] Date changed to ${format(
        filterDate,
        "yyyy-MM-dd"
      )}, data will refetch via useAdherenceMonitoring.`
    );

    // Fetch comprehensive data when date changes
    refreshMonthlyCheckups();
  }, [filterDate]);

  useEffect(() => {
    if (isManuallyChangingDate) {
      if (
        !isLoadingIntakes &&
        !isLoadingPendingIntakes &&
        !isLoadingCompletedIntakes
      ) {
        console.log(
          "[PatientAdherenceMonitoringPage] Data loaded after manual date change, hiding skeletons."
        );
        setIsManuallyChangingDate(false);
      }
    }
  }, [
    isManuallyChangingDate,
    isLoadingIntakes,
    isLoadingPendingIntakes,
    isLoadingCompletedIntakes,
  ]);

  // Effect to calculate treatment month when monthly checkup is selected (from reminder-scheduler)
  useEffect(() => {
    if (selectedCheckupForForm) {
      console.log("Starting treatment month calculation for checkup:", {
        checkupId: selectedCheckupForForm.id,
        patientName: selectedCheckupForForm.patient_name,
        tbCode: selectedCheckupForForm.tb_code,
        hasPatientRef: !!selectedCheckupForForm.patient_ref,
        patientRefId: selectedCheckupForForm.patient_ref?.id,
      });

      setIsCalculatingTreatmentMonth(true);
      setTreatmentMonth(-1); // Reset to not calculated

      // Use the checkup's due date
      const checkupDate = selectedCheckupForForm.checkup_date
        ? selectedCheckupForForm.checkup_date.toDate()
        : new Date();

      console.log("Using checkup date for calculation:", {
        checkupDate: checkupDate.toISOString(),
      });

      calculateTreatmentMonth(
        checkupDate,
        selectedCheckupForForm.patient_ref,
        selectedCheckupForForm.patient_ref?.id
      )
        .then((month) => {
          console.log("Treatment month calculated:", month);
          setTreatmentMonth(month);
        })
        .catch((error) => {
          console.error("Failed to calculate treatment month:", error);
          setTreatmentMonth(1); // Default fallback
        })
        .finally(() => {
          setIsCalculatingTreatmentMonth(false);
        });
    } else {
      // Reset when no checkup is selected
      setTreatmentMonth(-1);
      setIsCalculatingTreatmentMonth(false);
    }
  }, [selectedCheckupForForm]);

  // Effect to recalculate treatment month when checkup date changes in the form
  useEffect(() => {
    if (selectedCheckupForForm && monthlyCheckupModalOpen) {
      const subscription = monthlyCheckupForm.watch((value, { name }) => {
        if (name === "checkup_date" && value.checkup_date) {
          console.log(
            "Checkup date changed in form, recalculating treatment month:",
            {
              newCheckupDate: value.checkup_date,
              isDate: value.checkup_date instanceof Date,
              iso:
                value.checkup_date instanceof Date
                  ? value.checkup_date.toISOString()
                  : value.checkup_date,
            }
          );

          setIsCalculatingTreatmentMonth(true);
          setTreatmentMonth(-1);

          calculateTreatmentMonth(
            value.checkup_date instanceof Date
              ? value.checkup_date
              : new Date(value.checkup_date),
            selectedCheckupForForm.patient_ref,
            selectedCheckupForForm.patient_ref?.id
          )
            .then((month) => {
              console.log(
                "Treatment month recalculated based on form date:",
                month
              );
              setTreatmentMonth(month);
            })
            .catch((error) => {
              console.error("Failed to recalculate treatment month:", error);
              setTreatmentMonth(1);
            })
            .finally(() => {
              setIsCalculatingTreatmentMonth(false);
            });
        }
      });

      return () => subscription.unsubscribe();
    }
  }, [selectedCheckupForForm, monthlyCheckupModalOpen, monthlyCheckupForm]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isManuallyChangingDate) {
      console.log(
        "[PatientAdherenceMonitoringPage] isManuallyChangingDate is true, setting safety timeout for skeletons."
      );
      timer = setTimeout(() => {
        console.log(
          "[PatientAdherenceMonitoringPage] Skeleton safety timeout triggered."
        );
        setIsManuallyChangingDate(false);
      }, 5000);
    }
    return () => clearTimeout(timer);
  }, [isManuallyChangingDate]);

  const commonDateChangeActions = (newDate: Date) => {
    console.log(
      `[PatientAdherenceMonitoringPage] Common date change for ${format(
        newDate,
        "yyyy-MM-dd"
      )}. Setting isManuallyChangingDate to true.`
    );
    setIsManuallyChangingDate(true);
    setFilterDate(newDate);
    setCalendarMonth(newDate);
  };

  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      const newDateAt8AM = setDateTo8AM(date);
      commonDateChangeActions(newDateAt8AM);
    }
  };

  const handleDateInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      try {
        const parsedDate = parse(dateInput, "MM-dd-yyyy", new Date());
        if (isValid(parsedDate)) {
          const newDateAt8AM = setDateTo8AM(parsedDate);
          commonDateChangeActions(newDateAt8AM);
          setCalendarOpen(false);
        } else {
          throw new Error("Invalid date format");
        }
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Invalid Date",
          description: "Please enter a valid date in MM-dd-yyyy format.",
        });
      }
    }
  };

  const handleGoButtonClick = () => {
    try {
      const parsedDate = parse(dateInput, "MM-dd-yyyy", new Date());
      if (isValid(parsedDate)) {
        const newDateAt8AM = setDateTo8AM(parsedDate);
        commonDateChangeActions(newDateAt8AM);
        setCalendarOpen(false);
      } else {
        throw new Error("Invalid date");
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Invalid Date",
        description: "Please enter a valid date in MM-dd-yyyy format.",
      });
    }
  };

  const goToToday = () => {
    const today = setDateTo8AM(new Date());
    commonDateChangeActions(today);
    setCalendarOpen(false);
  };

  const goToYesterday = () => {
    const yesterday = setDateTo8AM(subDays(new Date(), 1));
    commonDateChangeActions(yesterday);
    setCalendarOpen(false);
  };

  const goToTomorrow = () => {
    const tomorrow = setDateTo8AM(addDays(new Date(), 1));
    commonDateChangeActions(tomorrow);
    setCalendarOpen(false);
  };

  const navigateDate = (days: number) => {
    const newDate = setDateTo8AM(addDays(filterDate, days));
    commonDateChangeActions(newDate);
  };

  const handleManualDateInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDateInput(e.target.value);
  };

  useEffect(() => {
    if (!isLoadingCompletedIntakes && completedIntakes) {
      console.log(
        `[PatientAdherenceMonitoringPage] Completed intakes for ${format(
          filterDate,
          "yyyy-MM-dd"
        )}:`,
        {
          count: completedIntakes.length,
          intakes: completedIntakes.slice(0, 3).map((intake) => ({
            id: intake.id,
            patient: intake.patient_name,
            medication: intake.medication_name,
            completed_at: intake.completed_at
              ? format(intake.completed_at.toDate(), "MMM d, yyyy, h:mm a")
              : "N/A",
          })),
        }
      );
    }
  }, [filterDate, completedIntakes, isLoadingCompletedIntakes]);

  useEffect(() => {
    console.group(
      `[PatientAdherenceMonitoringPage] Diagnostics for ${format(
        filterDate,
        "yyyy-MM-dd"
      )}`
    );

    console.log("Loading States:", {
      intakesForReview: isLoadingIntakes,
      pendingIntakes: isLoadingPendingIntakes,
      completedIntakes: isLoadingCompletedIntakes,
      isManuallyChangingDate: isManuallyChangingDate,
      anyLoading:
        isLoadingIntakes ||
        isLoadingPendingIntakes ||
        isLoadingCompletedIntakes ||
        isManuallyChangingDate,
    });

    console.log("Error States:", {
      intakesForReview: intakesError?.message || "None",
      pendingIntakes: pendingIntakesError?.message || "None",
      completedIntakes: completedIntakesError?.message || "None",
    });

    if (
      !isLoadingIntakes &&
      !isLoadingPendingIntakes &&
      !isLoadingCompletedIntakes
    ) {
      console.log("Data Counts:", {
        intakesForReview: intakesForReview.length,
        pendingIntakes: pendingIntakes.length,
        completedIntakes: completedIntakes.length,
        totalFromCurrentView:
          intakesForReview.length +
          pendingIntakes.length +
          completedIntakes.length,
      });
      if (completedIntakes.length > 0) {
        console.log("Sample completed intake (first):", completedIntakes[0]);
      }
      if (pendingIntakes.length > 0) {
        console.log("Sample pending intake (first):", pendingIntakes[0]);
      }
      if (intakesForReview.length > 0) {
        console.log("Sample intake for review (first):", intakesForReview[0]);
      }
    }
    console.groupEnd();
  }, [
    filterDate,
    isLoadingIntakes,
    isLoadingPendingIntakes,
    isLoadingCompletedIntakes,
    isManuallyChangingDate,
    intakesForReview,
    pendingIntakes,
    completedIntakes,
    intakesError,
    pendingIntakesError,
    completedIntakesError,
  ]);

  // Treatment plan data fetching and phase transition logic
  const resetTreatmentPlanData = () => {
    setTreatmentPlanId(null);
    setCurrentPhase("");
    resetCheckpointData();
  };

  const resetCheckpointData = () => {
    setIsCriticalCheckpoint(false);
    setIsTransitionPoint(false);
    setRequiredForPhase("");
    setTransitionType("");
  };

  const fetchTreatmentPlanData = async (
    patientId: string,
    checkupDate: Date
  ) => {
    try {
      console.log(
        "[fetchTreatmentPlanData] Fetching treatment plan for patient:",
        patientId
      );

      // Reset previous data
      resetTreatmentPlanData();

      // Get the active treatment plan for the patient
      const treatmentPlan = await treatmentPlanService.getActiveTreatmentPlan(
        patientId
      );

      if (!treatmentPlan) {
        console.log(
          "[fetchTreatmentPlanData] No active treatment plan found for patient:",
          patientId
        );
        return;
      }

      console.log("[fetchTreatmentPlanData] Found treatment plan:", {
        id: treatmentPlan.id,
        status: treatmentPlan.status,
        startDate: treatmentPlan.start_date,
      });

      // Calculate treatment month based on start date
      const startDate = treatmentPlan.start_date.toDate();
      const daysDiff = differenceInDays(checkupDate, startDate);
      const currentMonth = Math.floor(daysDiff / 30) + 1; // Approximate month calculation

      console.log("[fetchTreatmentPlanData] Treatment month calculation:", {
        startDate: startDate.toISOString(),
        checkupDate: checkupDate.toISOString(),
        daysDiff,
        currentMonth,
      });

      // Set treatment plan data
      setTreatmentPlanId(treatmentPlan.id || "");

      // Determine current phase based on treatment month (standard TB protocol)
      const currentPhaseValue =
        currentMonth <= 2 ? "intensive" : "continuation";
      setCurrentPhase(currentPhaseValue);

      // Determine if this is a critical checkpoint (Month 2, 5, 6)
      const criticalMonths = [2, 5, 6];
      const isCritical = criticalMonths.includes(currentMonth);

      setIsCriticalCheckpoint(isCritical);
      setIsTransitionPoint(isCritical);

      if (isCritical) {
        if (currentMonth === 2) {
          setRequiredForPhase("intensive");
          setTransitionType("intensive-extension");
        } else if (currentMonth === 5) {
          setRequiredForPhase("maintenance");
          setTransitionType("maintenance-extension");
        } else if (currentMonth === 6) {
          setRequiredForPhase("maintenance");
          setTransitionType("completion-check");
        }
      }

      console.log("[fetchTreatmentPlanData] Phase transition data set:", {
        treatmentPlanId: treatmentPlan.id,
        currentPhase: currentPhaseValue,
        isCriticalCheckpoint: isCritical,
        currentMonth,
        isTransitionPoint: isCritical,
      });
    } catch (error) {
      console.error(
        "[fetchTreatmentPlanData] Error fetching treatment plan data:",
        error
      );
      resetTreatmentPlanData();
    }
  };

  const handleInitiateReview = (intake: MedicationIntakeForReview) => {
    setSelectedIntakeForReview(intake);
  };

  // Monthly checkup handlers
  const handleInitiateCheckup = async (checkup: MonthlyCheckupForReview) => {
    setSelectedCheckupForForm(checkup);

    // Fetch treatment plan data for phase transition logic
    await fetchTreatmentPlanData(
      checkup.patient_id,
      checkup.checkup_date.toDate()
    );

    // Populate form with existing data if available
    monthlyCheckupForm.reset({
      tb_code: checkup.tb_code || "",
      patient_id: checkup.patient_id || "",
      checkup_date: checkup.checkup_date
        ? checkup.checkup_date.toDate()
        : new Date(),
      weight: checkup.weight || 0,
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
      next_checkup_date: addMonths(new Date(), 1),
      notes: "",
    });

    setMonthlyCheckupModalOpen(true);
  };

  const handleMonthlyCheckupSubmit = async (data: MonthlyCheckupFormData) => {
    if (!selectedCheckupForForm) return;

    try {
      setIsSubmittingCheckup(true);

      // Update or create monthly checkup document
      const checkupData = {
        patient_ref: selectedCheckupForForm.patient_ref,
        tb_code: data.tb_code,
        checkup_date: Timestamp.fromDate(data.checkup_date),
        weight: data.weight,
        symptom_review: data.symptom_review,
        physical_exam_notes: data.physical_exam_notes,
        adherence_check: data.adherence_check,
        side_effects: data.side_effects,
        labs_requested: data.labs_requested,
        lab_results_summary: data.lab_results_summary,
        nutrition_status: data.nutrition_status,
        mental_health_notes: data.mental_health_notes,
        counseling_notes: data.counseling_notes,
        followup_plan: data.followup_plan,
        notes: data.notes,
        conducted_by: data.conducted_by || "", // Add the conducted_by field
        checkup_documentation_files: data.checkup_documentation_files || [], // Add the documentation files URLs
        status: "Completed",
        updated_at: serverTimestamp(),
        completed_at: serverTimestamp(),
        // Save sputum result if provided
        sputum_result: data.sputum_result || null,
        sputum_test_done: data.sputum_test_done || false,

        // Add enhanced sputum test fields
        sputum_test_date: data.sputum_test_date || "",
        sputum_facility_name: data.sputum_facility_name || "",
        sputum_interpreting_physician: data.sputum_interpreting_physician || "",
        sputum_medical_technologist_name:
          data.sputum_medical_technologist_name || "",
        sputum_medical_technologist_license:
          data.sputum_medical_technologist_license || "",
        sputum_file_upload: data.sputum_file_upload || "",

        // Add additional lab results only if the array is not empty
        ...(data.additional_lab_results &&
          data.additional_lab_results.length > 0 && {
            additional_lab_results: data.additional_lab_results,
          }),
      };

      let checkupId = selectedCheckupForForm.id;

      if (selectedCheckupForForm.id) {
        // Update existing checkup
        await updateDoc(
          doc(db, COLLECTIONS.MONTHLY_CHECKUP, selectedCheckupForForm.id),
          checkupData
        );
      } else {
        // Create new checkup
        const newCheckupRef = await addDoc(
          collection(db, COLLECTIONS.MONTHLY_CHECKUP),
          {
            ...checkupData,
            created_at: serverTimestamp(),
          }
        );
        checkupId = newCheckupRef.id;
      }

      // ✨ RECORD PATIENT WEIGHT using patient-weights-service ✨
      if (data.weight !== null && data.weight > 0) {
        try {
          console.log(
            "📏 Recording patient weight using patient-weights-service"
          );
          // Extract patient ID from the document reference
          const patientId = selectedCheckupForForm.patient_ref.id;
          await recordPatientWeight(
            patientId,
            data.tb_code,
            data.weight,
            `Weight recorded during monthly checkup from adherence monitoring. Checkup ID: ${
              checkupId || "new"
            }`
          );
          console.log("✅ Patient weight recorded successfully");
        } catch (weightError) {
          console.error("❌ Error recording patient weight:", weightError);
          // Don't throw - we don't want to fail the checkup submission
        }
      }

      toast({
        title: "Monthly checkup completed",
        description: "The monthly checkup has been recorded successfully.",
      });

      // Determine if we need to handle phase transitions based on sputum results
      if (
        isCriticalCheckpoint &&
        data.sputum_test_done &&
        data.sputum_result &&
        treatmentPlanId
      ) {
        console.log(
          "Critical checkpoint with sputum test - evaluating phase transition"
        );

        // Close the checkup form first to show loading overlay
        setMonthlyCheckupModalOpen(false);
        setSelectedCheckupForForm(null);
        await refreshMonthlyCheckups();

        // Then handle the phase transition
        await handlePhaseTransition(
          data.sputum_result as "positive" | "negative",
          treatmentPlanId,
          selectedCheckupForForm.patient_ref,
          data.tb_code,
          data.checkup_date,
          currentPhase,
          treatmentMonth
        );
      } else {
        setMonthlyCheckupModalOpen(false);
        setSelectedCheckupForForm(null);
        await refreshMonthlyCheckups();
      }
    } catch (error) {
      console.error("Error submitting monthly checkup:", error);
      toast({
        variant: "destructive",
        title: "Failed to record checkup",
        description: "Please try again or contact support.",
      });
    } finally {
      setIsSubmittingCheckup(false);
    }
  };

  // Helper function to calculate treatment month based on checkup sequence index (from reminder-scheduler)
  const calculateTreatmentMonth = async (
    checkupDate: Date,
    patientRef?: DocumentReference,
    patientId?: string
  ): Promise<number> => {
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

      // Get all monthly checkup reminders for this patient, sorted by due_date ascending
      let remindersQuery;
      if (patientRef) {
        remindersQuery = query(
          collection(db, COLLECTIONS.REMINDERS),
          where("patient_ref", "==", patientRef),
          where("reminder_type", "==", "MonthlyCheckup"),
          orderBy("due_date", "asc")
        );
      } else if (patientId) {
        const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        remindersQuery = query(
          collection(db, COLLECTIONS.REMINDERS),
          where("patient_ref", "==", patientDocRef),
          where("reminder_type", "==", "MonthlyCheckup"),
          orderBy("due_date", "asc")
        );
      }

      const remindersSnapshot = await getDocs(remindersQuery);

      if (remindersSnapshot.empty) {
        console.warn("No monthly checkup reminders found for patient");
        return 1;
      }

      // Convert to array and sort by due_date to ensure correct order
      const sortedReminders = remindersSnapshot.docs
        .map((doc) => {
          const data = doc.data() as {
            due_date?: Timestamp | Date;
            [key: string]: any;
          };
          return {
            id: doc.id,
            ...data,
            due_date:
              data.due_date instanceof Timestamp
                ? data.due_date.toDate()
                : new Date(data.due_date || new Date()),
          };
        })
        .sort((a, b) => a.due_date.getTime() - b.due_date.getTime());

      // Find the index of the checkup that matches the current checkup date
      let checkupIndex = sortedReminders.findIndex((reminder) => {
        const reminderDate = reminder.due_date;
        // Compare dates (ignoring time)
        const isMatch =
          reminderDate.getFullYear() === checkupDate.getFullYear() &&
          reminderDate.getMonth() === checkupDate.getMonth() &&
          reminderDate.getDate() === checkupDate.getDate();

        return isMatch;
      });

      let treatmentMonth;
      if (checkupIndex === -1) {
        // If exact date not found, find the closest one
        console.warn("Exact checkup date not found, finding closest match");
        let closestIndex = 0;
        let closestDiff = Math.abs(
          checkupDate.getTime() - sortedReminders[0].due_date.getTime()
        );

        for (let i = 1; i < sortedReminders.length; i++) {
          const diff = Math.abs(
            checkupDate.getTime() - sortedReminders[i].due_date.getTime()
          );
          if (diff < closestDiff) {
            closestDiff = diff;
            closestIndex = i;
          }
        }
        treatmentMonth = closestIndex;
      } else {
        treatmentMonth = checkupIndex;
      }

      console.log("Treatment month calculation:", {
        checkupDate: checkupDate.toISOString(),
        totalReminders: sortedReminders.length,
        foundIndex: checkupIndex,
        finalResult: Math.max(1, Math.min(6, treatmentMonth + 1)),
      });

      // Return the index + 1 as the treatment month (index 0 = month 1, etc.)
      const finalTreatmentMonth = Math.max(1, Math.min(6, treatmentMonth + 1));
      return finalTreatmentMonth;
    } catch (error) {
      console.error("Error calculating treatment month:", error);
      return 1;
    }
  };

  /**
   * Handles phase transitions based on sputum test results
   * This function will use the phaseTransitionEngine to evaluate and execute the appropriate phase transitions
   */
  const handlePhaseTransition = async (
    sputumResult: "positive" | "negative",
    treatmentPlanId: string,
    patientRef: DocumentReference,
    tbCode: string,
    checkupDate: Date,
    currentPhase: string,
    checkupMonth: number
  ) => {
    if (!isCriticalCheckpoint || !isTransitionPoint) {
      console.log(
        "Not a transition point or critical checkpoint - no phase transition needed"
      );
      return;
    }

    try {
      setIsProcessingPhaseTransition(true);
      setPhaseTransitionError(null);
      setPhaseTransitionSuccess(null);

      console.log("Starting phase transition evaluation:", {
        treatmentPlanId,
        currentPhase,
        checkupMonth,
        sputumResult,
        checkupDate: checkupDate.toISOString(),
      });

      // Start intensive operation display
      startIntensiveOperation(`processing_${currentPhase}_phase`, 5);

      // Step 1: Evaluate if a transition is required using the phase transition engine
      updateIntensiveOperation(
        1,
        `Evaluating ${currentPhase} phase transition`
      );
      const transitionEvaluation =
        await phaseTransitionEngine.evaluatePhaseTransition(
          treatmentPlanId,
          currentPhase,
          checkupMonth,
          sputumResult
        );

      // If no transition is required, exit early
      if (!transitionEvaluation.transitionRequired) {
        console.log(
          "No phase transition required:",
          transitionEvaluation.message
        );

        updateIntensiveOperation(5, "No phase transition required");
        setTimeout(() => {
          stopIntensiveOperation();
          setIsProcessingPhaseTransition(false);

          // Show a notification to the user
          toast({
            title: "No Phase Change",
            description:
              transitionEvaluation.message ||
              "No treatment phase changes needed at this time.",
          });
        }, 1000);

        return;
      }

      // Step 2: Execute the transition
      updateIntensiveOperation(
        2,
        `Executing phase transition to ${transitionEvaluation.nextPhase}`
      );

      console.log("Executing transition:", {
        action: transitionEvaluation.action,
        nextPhase: transitionEvaluation.nextPhase,
      });

      const transitionResult = await phaseTransitionEngine.executeTransition(
        transitionEvaluation,
        treatmentPlanId,
        patientRef,
        tbCode,
        checkupDate,
        currentPhase
      );

      // Update progress
      updateIntensiveOperation(
        3,
        `Transition ${transitionResult.success ? "complete" : "failed"}`
      );

      // Step 3: Record the transition in the patient timeline
      updateIntensiveOperation(4, "Recording transition in timeline");
      if (transitionResult.success && transitionEvaluation.nextPhase) {
        await phaseTransitionEngine.recordPhaseTransition(
          patientRef,
          tbCode,
          currentPhase,
          transitionEvaluation.nextPhase,
          selectedCheckupForForm?.id || "unknown_checkup",
          `Based on ${sputumResult} sputum result at Month ${checkupMonth}`
        );
      }

      // Step 4: Finalize
      updateIntensiveOperation(5, "Finalizing phase transition");
      setTimeout(() => {
        stopIntensiveOperation();
        setIsProcessingPhaseTransition(false);
        if (transitionResult.success) {
          setPhaseTransitionSuccess(
            `Treatment phase transition successful: ${currentPhase} → ${transitionEvaluation.nextPhase}`
          );
          toast({
            title: "Phase Transition Complete",
            description:
              transitionResult.message ||
              "Treatment phase has been updated successfully.",
          });
        } else {
          setPhaseTransitionError(
            transitionResult.message || "Phase transition failed"
          );
          toast({
            variant: "destructive",
            title: "Phase Transition Failed",
            description:
              transitionResult.message ||
              "Failed to transition treatment phase.",
          });
        }
      }, 1000);
    } catch (error) {
      console.error("Error during phase transition:", error);
      stopIntensiveOperation();
      setIsProcessingPhaseTransition(false);
      setPhaseTransitionError(
        `Error during phase transition: ${error.message}`
      );
      toast({
        variant: "destructive",
        title: "Phase Transition Error",
        description: `An unexpected error occurred: ${error.message}`,
      });
    }
  };

  const handleReviewAction = async (
    intakeId: string,
    newStatus: "Completed" | "Invalid",
    notes?: string
  ) => {
    if (!currentUserId || !selectedIntakeForReview) {
      toast({
        title: "Error",
        description: "Required information missing to process review action.",
        variant: "destructive",
      });
      return;
    }

    const originalIntakeData = selectedIntakeForReview;

    try {
      await updateIntakeStatus({
        intakeId,
        newStatus,
        reviewerId: currentUserId,
        reviewNotes: notes,
      });

      toast({
        title: `Intake ${newStatus}`,
        description: `Medication intake marked as ${newStatus.toLowerCase()}.`,
      });

      const patientDocRef = doc(
        db,
        COLLECTIONS.PATIENTS,
        originalIntakeData.patient_id
      );
      const patientSnap = await getDoc(patientDocRef);

      if (!patientSnap.exists()) {
        toast({
          title: "Warning",
          description: "Patient record not found. Cannot send notifications.",
          variant: "destructive",
        });
      } else {
        const patientData = patientSnap.data();
        const patientFirstName = patientData.first_name || "Patient";
        const contactNumber = patientData.contact_number;

        let smsMessage = "";
        let notificationType = "";

        if (newStatus === "Completed") {
          smsMessage = intakeReviewedCompletedMessage(
            patientFirstName,
            originalIntakeData.medication_name,
            originalIntakeData.submitted_at.toDate()
          );
          notificationType = "INTAKE_REVIEW_COMPLETED";
        } else {
          smsMessage = intakeReviewedInvalidMessage(
            patientFirstName,
            originalIntakeData.medication_name,
            originalIntakeData.submitted_at.toDate(),
            notes
          );
          notificationType = "INTAKE_REVIEW_INVALID";
        }

        if (contactNumber) {
          try {
            await sendSms({
              recipients: [contactNumber],
              message: smsMessage,
            });
          } catch (smsError: any) {
            console.error("Failed to send SMS:", smsError);
            toast({
              title: "SMS Error",
              description: `Failed to send SMS: ${smsError.message}`,
              variant: "destructive",
            });
          }
        }

        try {
          const notificationData: PatientNotificationData = {
            patient_ref: patientDocRef,
            tb_code: originalIntakeData.tb_code,
            notification_type: notificationType,
            notification_msg: smsMessage,
            trigger_source: "adherence-monitoring",
            notification_isRead: false,
          };
          await patientNotificationService.createPatientNotification(
            notificationData
          );

          if (newStatus === "Invalid") {
            try {
              const originalIntakeDocRef = doc(
                db,
                COLLECTIONS.MEDICATION_INTAKES,
                intakeId
              );
              const originalIntakeSnap = await getDoc(originalIntakeDocRef);

              if (!originalIntakeSnap.exists()) {
                toast({
                  title: "Re-submission Error",
                  description:
                    "Could not find the original intake record to create a re-submission task.",
                  variant: "destructive",
                });
                throw new Error("Original intake not found for re-submission.");
              }

              const originalIntakeFullData = originalIntakeSnap.data();

              const newIntakeData = {
                patient_ref: originalIntakeFullData.patient_ref,
                tb_code: originalIntakeFullData.tb_code,
                treatment_phase_ref: originalIntakeFullData.treatment_phase_ref,
                medication_name: originalIntakeFullData.medication_name,
                dosage: originalIntakeFullData.dosage,
                intake_time: originalIntakeFullData.intake_time,
                adherence_status: "Pending",
                video_url: null,
                recorded_by: null,
                created_at: Timestamp.now(),
                updated_at: Timestamp.now(),
                intake_time_end: null,
                last_reviewed_by: null,
                review_notes: null,
              };

              await addDoc(
                collection(db, COLLECTIONS.MEDICATION_INTAKES),
                newIntakeData
              );
              toast({
                title: "Re-submission Task Created",
                description:
                  "A new task has been created for the patient to re-submit their intake.",
                variant: "default",
              });
            } catch (recreateError: any) {
              console.error(
                "Failed to create re-submission intake:",
                recreateError
              );
              toast({
                title: "Re-submission Creation Error",
                description: `Failed to create a new intake task: ${recreateError.message}`,
                variant: "destructive",
              });
            }
          }
        } catch (notificationError: any) {
          console.error(
            "Failed to create patient notification:",
            notificationError
          );
        }
      }
      setSelectedIntakeForReview(null);
    } catch (updateError: any) {
      toast({
        title: "Update Error",
        description: `Failed to update intake status: ${updateError.message}`,
        variant: "destructive",
      });
    }
  };

  if (
    intakesError ||
    pendingIntakesError ||
    completedIntakesError ||
    checkupsError
  ) {
    const error =
      intakesError ||
      pendingIntakesError ||
      completedIntakesError ||
      checkupsError;
    return (
      <div className="container mx-auto p-4 max-w-full">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center text-lg">
              <ShieldAlert className="mr-2 h-5 w-5" /> Error Loading Data
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm mb-4">
              {error?.message || "An unknown error occurred."}
            </p>
            <Button
              onClick={() => {
                refreshAllData();
              }}
              className="w-full sm:w-auto h-11"
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (
    !user ||
    (user.userType !== "admin" && user.userType !== "healthcare_worker")
  ) {
    return (
      <div className="container mx-auto p-4 max-w-full">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center text-lg">
              <ShieldAlert className="mr-2 h-5 w-5" /> Access Denied
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              You do not have permission to view this page.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pendingCount = pendingIntakes.length;
  const completedCount = completedIntakes.length;
  const forReviewCount = intakesForReview.length;

  // Comprehensive counts
  const checkupsPendingCount = monthlyCheckups.pending.length;
  const checkupsCompletedCount = monthlyCheckups.completed.length;
  const checkupsOverdueCount = monthlyCheckups.overdue.length;

  const totalScheduledTasks =
    pendingCount +
    forReviewCount +
    completedCount +
    checkupsPendingCount +
    checkupsCompletedCount +
    checkupsOverdueCount;

  const totalCompletedTasks = completedCount + checkupsCompletedCount;

  // Calculate totals for tab counters
  const totalPendingItems =
    pendingCount + forReviewCount + checkupsPendingCount + checkupsOverdueCount;
  const totalMedicationActions = pendingCount + forReviewCount;
  const totalCheckupActions = checkupsPendingCount + checkupsOverdueCount;
  const hasOverdueItems = checkupsOverdueCount > 0;

  const progressCardLabel = "Daily Progress";

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-3 sm:p-4 lg:p-6 max-w-full space-y-4 sm:space-y-6">
        {/* Header Section - Mobile Optimized */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-4">
            <div className="flex flex-col space-y-4">
              {/* Title and Description */}
              <div className="space-y-2">
                <CardTitle className="text-xl sm:text-2xl flex items-center">
                  <User className="mr-2 h-5 w-5 sm:h-6 sm:w-6 text-primary flex-shrink-0" />
                  <span className="truncate">Patient Adherence Monitoring</span>
                </CardTitle>
                <CardDescription className="text-sm">
                  Track, review, and manage medication intakes for the selected
                  date.
                </CardDescription>
              </div>

              {/* Mobile-First Navigation */}
              <div className="flex flex-col space-y-3">
                {/* Date Navigation */}
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 w-10 p-0 flex-shrink-0"
                    onClick={() => navigateDate(-1)}
                    disabled={isLoadingIntakes || isUpdatingStatus}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>

                  <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={`justify-center text-center font-normal flex-1 h-10 ${
                          isLoadingIntakes || isUpdatingStatus
                            ? "opacity-50 cursor-not-allowed"
                            : ""
                        }`}
                        disabled={isLoadingIntakes || isUpdatingStatus}
                      >
                        <CalendarDays className="mr-2 h-4 w-4 flex-shrink-0" />
                        <span className="truncate">
                          {format(filterDate, "MMM d, yyyy")}
                        </span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="center">
                      <div className="flex flex-col">
                        {/* Calendar Component */}
                        <div className="flex justify-center">
                          <Calendar
                            mode="single"
                            selected={filterDate}
                            onSelect={handleDateChange}
                            initialFocus
                            className="border-b"
                          />
                        </div>

                        {/* Manual Date Input */}
                        <div className="p-3 border-b space-y-3">
                          <Label
                            htmlFor="date-input"
                            className="text-sm font-medium"
                          >
                            Enter Date (MM-dd-yyyy)
                          </Label>
                          <div className="flex gap-2">
                            <Input
                              id="date-input"
                              placeholder="MM-dd-yyyy"
                              value={dateInput}
                              onChange={handleManualDateInput}
                              onKeyDown={handleDateInputKeyDown}
                              className="h-9"
                            />
                            <Button
                              size="sm"
                              className="h-9 px-3"
                              onClick={handleGoButtonClick}
                            >
                              Go
                            </Button>
                          </div>
                        </div>

                        {/* Quick Date Buttons */}
                        <div className="grid grid-cols-3 gap-2 p-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={goToYesterday}
                            className="h-9"
                          >
                            Yesterday
                          </Button>
                          <Button
                            variant={
                              isSameDay(filterDate, new Date())
                                ? "default"
                                : "outline"
                            }
                            size="sm"
                            onClick={goToToday}
                            className="h-9"
                          >
                            Today
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={goToTomorrow}
                            className="h-9"
                          >
                            Tomorrow
                          </Button>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 w-10 p-0 flex-shrink-0"
                    onClick={() => navigateDate(1)}
                    disabled={isLoadingIntakes || isUpdatingStatus}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                {/* Refresh Button */}
                <Button
                  onClick={refreshAllData}
                  variant="outline"
                  size="sm"
                  disabled={isLoadingIntakes || isUpdatingStatus}
                  className="w-full h-10"
                >
                  <RefreshCw
                    className={`mr-2 h-4 w-4 ${
                      isLoadingIntakes || isUpdatingStatus ? "animate-spin" : ""
                    }`}
                  />
                  Refresh Data
                </Button>
              </div>
            </div>
          </CardHeader>

          {/* Summary Cards - Clean Design */}
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <MobileSummaryCard
                title="Pending Medications"
                count={pendingCount}
                icon={<Clock className="h-4 w-4" />}
                color=""
                isLoading={isLoadingIntakes || isUpdatingStatus}
              />
              <MobileSummaryCard
                title="For Review"
                count={forReviewCount}
                icon={<Eye className="h-4 w-4" />}
                color=""
                isLoading={isLoadingIntakes || isUpdatingStatus}
              />
              <MobileSummaryCard
                title="Checkups Due"
                count={checkupsPendingCount + checkupsOverdueCount}
                icon={<Stethoscope className="h-4 w-4" />}
                color=""
                isLoading={isLoadingIntakes || isUpdatingStatus}
              />
              <MobileSummaryCard
                title="Completed"
                count={totalCompletedTasks}
                icon={<CheckCheck className="h-4 w-4" />}
                color=""
                isLoading={isLoadingIntakes || isUpdatingStatus}
              />
              <div className="col-span-2 lg:col-span-1">
                <MobileSummaryCard
                  title="Progress"
                  count={
                    totalScheduledTasks > 0
                      ? Math.round(
                          (totalCompletedTasks / totalScheduledTasks) * 100
                        )
                      : 0
                  }
                  icon={<Target className="h-4 w-4" />}
                  color=""
                  isLoading={isLoadingIntakes || isUpdatingStatus}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Clean Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="border-b border-border/50 bg-background/80 backdrop-blur-sm sticky top-0 z-10">
            <TabsList className="bg-transparent h-auto p-0 w-full grid grid-cols-3">
              <TabsTrigger
                value="all"
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none border-0 h-11 text-xs sm:text-sm"
              >
                <div className="flex items-center justify-center min-w-0 gap-1">
                  <Activity className="h-4 w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Overview</span>
                  <span className="sm:hidden">All</span>
                  <AnimatedCounterBadge
                    count={totalPendingItems}
                    isOverdue={hasOverdueItems}
                    isLoading={isLoadingIntakes || isUpdatingStatus}
                  />
                </div>
              </TabsTrigger>
              <TabsTrigger
                value="medications"
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none border-0 h-11 text-xs sm:text-sm"
              >
                <div className="flex items-center justify-center min-w-0 gap-1">
                  <Clock className="h-4 w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Medications</span>
                  <span className="sm:hidden">Meds</span>
                  <AnimatedCounterBadge
                    count={totalMedicationActions}
                    isOverdue={false}
                    isLoading={isLoadingIntakes || isUpdatingStatus}
                  />
                </div>
              </TabsTrigger>
              <TabsTrigger
                value="checkups"
                className="data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none border-0 h-11 text-xs sm:text-sm"
              >
                <div className="flex items-center justify-center min-w-0 gap-1">
                  <Stethoscope className="h-4 w-4 flex-shrink-0" />
                  <span className="hidden sm:inline">Checkups</span>
                  <span className="sm:hidden">Check</span>
                  <AnimatedCounterBadge
                    count={totalCheckupActions}
                    isOverdue={checkupsOverdueCount > 0}
                    isLoading={isLoadingIntakes || isUpdatingStatus}
                  />
                </div>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Overview Tab - Mobile Optimized */}
          <TabsContent value="all" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Medication Intakes Overview */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Medication Intakes"
                  titleIcon={<Clock className="mr-2 h-5 w-5 text-orange-500" />}
                />
              ) : (
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base flex items-center text-muted-foreground">
                      <Clock className="mr-2 h-4 w-4" />
                      Medication Intakes
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Pending: {pendingCount} | For Review: {forReviewCount} |
                      Completed: {completedCount}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Pending Tasks
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-orange-50 text-orange-700 border-orange-200"
                        >
                          {pendingCount}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Awaiting Review
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-blue-50 text-blue-700 border-blue-200"
                        >
                          {forReviewCount}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Completed Today
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-green-50 text-green-700 border-green-200"
                        >
                          {completedCount}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Monthly Checkups Overview */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Monthly Checkups"
                  titleIcon={
                    <Stethoscope className="mr-2 h-5 w-5 text-purple-500" />
                  }
                />
              ) : (
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base flex items-center text-muted-foreground">
                      <Stethoscope className="mr-2 h-4 w-4" />
                      Monthly Checkups
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Pending: {checkupsPendingCount} | Overdue:{" "}
                      {checkupsOverdueCount} | Completed:{" "}
                      {checkupsCompletedCount}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Scheduled Today
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-purple-50 text-purple-700 border-purple-200"
                        >
                          {checkupsPendingCount}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Overdue
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-red-50 text-red-700 border-red-200"
                        >
                          {checkupsOverdueCount}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-muted-foreground">
                          Completed Today
                        </span>
                        <Badge
                          variant="outline"
                          className="bg-green-50 text-green-700 border-green-200"
                        >
                          {checkupsCompletedCount}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Medications Tab - Mobile Optimized */}
          <TabsContent value="medications" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pending Medications */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Pending Intakes"
                  titleIcon={<Clock3 className="mr-2 h-4 w-4" />}
                />
              ) : (
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base flex items-center text-muted-foreground">
                      <Clock3 className="mr-2 h-4 w-4" />
                      Pending Intakes
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {pendingIntakes.length === 0 ? (
                      <MobileEmptyState
                        icon={<Clock className="h-8 w-8" />}
                        title="No Pending Intakes"
                        description={`No pending intakes for ${format(
                          filterDate,
                          "MMM d, yyyy"
                        )}.`}
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {pendingIntakes.map((intake) => (
                          <MobilePatientListItem
                            key={intake.id}
                            patient={{
                              patient_name: intake.patient_name,
                              tb_code: intake.tb_code,
                              contact_number: intake.contact_number,
                            }}
                            primary={`${intake.medication_name}`}
                            secondary={`Expected: ${format(
                              intake.expected_intake_time.toDate(),
                              "h:mm a"
                            )}`}
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* For Review */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="For Review"
                  titleIcon={<Eye className="mr-2 h-4 w-4" />}
                  showActionColumn={true}
                />
              ) : (
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base flex items-center text-muted-foreground">
                      <Eye className="mr-2 h-4 w-4" />
                      For Review
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {intakesForReview.length === 0 ? (
                      <MobileEmptyState
                        icon={<ListChecks className="h-8 w-8" />}
                        title="No Intakes for Review"
                        description={`No intakes to review for ${format(
                          filterDate,
                          "MMM d, yyyy"
                        )}.`}
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {intakesForReview.map((intake) => (
                          <MobilePatientListItem
                            key={intake.id}
                            patient={{
                              patient_name: intake.patient_name,
                              tb_code: intake.tb_code,
                            }}
                            primary={`${intake.medication_name}`}
                            secondary={`Submitted: ${format(
                              intake.submitted_at.toDate(),
                              "h:mm a"
                            )}`}
                            action={
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-10 w-10 p-0"
                                onClick={() => handleInitiateReview(intake)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            }
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Completed Medications */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Completed"
                  titleIcon={<CheckCheck className="mr-2 h-4 w-4" />}
                />
              ) : (
                <Card className="border-0 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base flex items-center text-muted-foreground">
                      <CheckCheck className="mr-2 h-4 w-4" />
                      Completed
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {completedIntakes.length === 0 ? (
                      <MobileEmptyState
                        icon={<CheckCircle className="h-8 w-8" />}
                        title="No Completed Intakes"
                        description={`No completed intakes for ${format(
                          filterDate,
                          "MMM d, yyyy"
                        )}.`}
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {completedIntakes.map((intake) => (
                          <MobilePatientListItem
                            key={intake.id}
                            patient={{
                              patient_name: intake.patient_name,
                              tb_code: intake.tb_code,
                            }}
                            primary={`${intake.medication_name}`}
                            secondary={`Completed: ${format(
                              intake.completed_at.toDate(),
                              "MMM d, yyyy, h:mm a"
                            )}`}
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Checkups Tab - Mobile Optimized */}
          <TabsContent value="checkups" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pending Checkups */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Pending Checkups"
                  titleIcon={
                    <Stethoscope className="mr-2 h-5 w-5 text-purple-500" />
                  }
                  showActionColumn={true}
                />
              ) : (
                <Card className="overflow-hidden border-l-4 border-l-purple-500">
                  <CardHeader className="pb-3 bg-muted/30">
                    <CardTitle className="text-lg flex items-center">
                      <Stethoscope className="mr-2 h-5 w-5 text-purple-500" />
                      Pending Checkups
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {monthlyCheckups.pending.length === 0 ? (
                      <MobileEmptyState
                        icon={<CalendarDays className="h-8 w-8" />}
                        title="No Pending Checkups"
                        description={`No checkups scheduled for ${format(
                          filterDate,
                          "MMM d, yyyy"
                        )}.`}
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {monthlyCheckups.pending.map((checkup) => (
                          <MobilePatientListItem
                            key={checkup.id}
                            patient={{
                              patient_name: checkup.patient_name,
                              tb_code: checkup.tb_code,
                            }}
                            primary={`Checkup scheduled`}
                            secondary={`Due: ${format(
                              checkup.checkup_date.toDate(),
                              "MMM d"
                            )}`}
                            action={
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-10 w-10 p-0"
                                onClick={() => handleInitiateCheckup(checkup)}
                              >
                                <Stethoscope className="h-4 w-4" />
                              </Button>
                            }
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Overdue Checkups */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Overdue Checkups"
                  titleIcon={
                    <AlertTriangle className="mr-2 h-5 w-5 text-red-500" />
                  }
                  showActionColumn={true}
                />
              ) : (
                <Card className="overflow-hidden border-l-4 border-l-red-500">
                  <CardHeader className="pb-3 bg-muted/30">
                    <CardTitle className="text-lg flex items-center">
                      <AlertTriangle className="mr-2 h-5 w-5 text-red-500" />
                      Overdue Checkups
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {monthlyCheckups.overdue.length === 0 ? (
                      <MobileEmptyState
                        icon={<CheckCircle className="h-8 w-8" />}
                        title="No Overdue Checkups"
                        description="All checkups are up to date."
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {monthlyCheckups.overdue.map((checkup) => (
                          <MobilePatientListItem
                            key={checkup.id}
                            patient={{
                              patient_name: checkup.patient_name,
                              tb_code: checkup.tb_code,
                            }}
                            primary={`Overdue checkup`}
                            secondary={`Due: ${format(
                              checkup.checkup_date.toDate(),
                              "MMM d"
                            )}`}
                            badge={
                              <Badge variant="destructive" className="text-xs">
                                Overdue
                              </Badge>
                            }
                            action={
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-10 w-10 p-0"
                                onClick={() => handleInitiateCheckup(checkup)}
                              >
                                <Stethoscope className="h-4 w-4" />
                              </Button>
                            }
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Completed Checkups */}
              {isLoadingIntakes || isUpdatingStatus ? (
                <IntakeSkeletonCard
                  title="Completed Checkups"
                  titleIcon={
                    <CheckCheck className="mr-2 h-5 w-5 text-green-500" />
                  }
                />
              ) : (
                <Card className="overflow-hidden border-l-4 border-l-green-500">
                  <CardHeader className="pb-3 bg-muted/30">
                    <CardTitle className="text-lg flex items-center">
                      <CheckCheck className="mr-2 h-5 w-5 text-green-500" />
                      Completed Checkups
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {monthlyCheckups.completed.length === 0 ? (
                      <MobileEmptyState
                        icon={<CalendarDays className="h-8 w-8" />}
                        title="No Completed Checkups"
                        description={`No checkups completed for ${format(
                          filterDate,
                          "MMM d, yyyy"
                        )}.`}
                      />
                    ) : (
                      <div className="max-h-[400px] overflow-auto">
                        {monthlyCheckups.completed.map((checkup) => (
                          <MobilePatientListItem
                            key={checkup.id}
                            patient={{
                              patient_name: checkup.patient_name,
                              tb_code: checkup.tb_code,
                            }}
                            primary={`Checkup completed`}
                            secondary={`Completed: ${format(
                              checkup.checkup_date.toDate(),
                              "MMM d"
                            )} | Weight: ${
                              checkup.weight ? `${checkup.weight} kg` : "N/A"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {/* Review Intake Dialog */}
        {selectedIntakeForReview && (
          <ReviewIntakeDialog
            isOpen={!!selectedIntakeForReview}
            onOpenChange={(open) => {
              if (!open) setSelectedIntakeForReview(null);
            }}
            intake={selectedIntakeForReview}
            onConfirm={handleReviewAction}
            isSubmitting={isUpdatingStatus}
          />
        )}

        {/* Monthly Checkup Modal - Mobile Optimized */}
        <Dialog
          open={monthlyCheckupModalOpen}
          onOpenChange={() => {}} // Prevent closing when clicking outside
        >
          <DialogContent className="mx-2 max-w-[calc(100vw-1rem)] sm:mx-4 sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
            {/* Custom close button */}
            <button
              onClick={() => setMonthlyCheckupModalOpen(false)}
              className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none z-10"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </button>
            <DialogHeader>
              <DialogTitle className="text-lg sm:text-xl flex items-center gap-2">
                <CalendarCheck className="h-5 w-5" />
                Monthly Checkup
              </DialogTitle>
              <DialogDescription className="text-sm">
                Record checkup details for patient{" "}
                {selectedCheckupForForm?.patient_name || ""}
                {selectedCheckupForForm?.tb_code
                  ? ` (TB Code: ${selectedCheckupForForm.tb_code})`
                  : ""}
              </DialogDescription>
            </DialogHeader>

            {isCalculatingTreatmentMonth ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <div className="flex justify-center items-center">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
                <div className="text-center">
                  <p className="text-base font-medium text-foreground">
                    Calculating treatment month...
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Determining sputum test requirements based on treatment plan
                  </p>
                </div>
              </div>
            ) : (
              <MonthlyCheckupForm
                form={monthlyCheckupForm}
                onSubmit={handleMonthlyCheckupSubmit}
                patientName={selectedCheckupForForm?.patient_name}
                tbCode={selectedCheckupForForm?.tb_code}
                onCancel={() => setMonthlyCheckupModalOpen(false)}
                submitButtonText="Complete Monthly Checkup"
                cancelButtonText="Cancel"
                isSubmitting={isSubmittingCheckup}
                sputumTestRequired={
                  // Determine if sputum is required based on treatment month
                  (() => {
                    if (treatmentMonth === -1) return false; // Not calculated yet
                    const sputumRequiredMonths = [2, 5, 6]; // Based on TB protocol
                    return sputumRequiredMonths.includes(treatmentMonth);
                  })()
                }
                sputumTestReason={(() => {
                  switch (treatmentMonth) {
                    case 2:
                      return "Month 2 sputum test required at end of intensive phase (2HRZE) to evaluate treatment response and detect bacterial presence.";
                    case 5:
                      return "Month 5 sputum test required at end of continuation phase to confirm treatment completion and cure.";
                    case 6:
                      return "Month 6 sputum test required at end of treatment to confirm cure and successful treatment completion.";
                    default:
                      return `Sputum test is not routinely required for treatment month ${treatmentMonth} per standard TB protocol. Routine sputum tests are done at months 2, 5, and 6.`;
                  }
                })()}
                allowSputumOverride={true}
                treatmentMonth={treatmentMonth}
                treatmentPlanId={treatmentPlanId} // Use actual treatment plan ID
                currentPhase={currentPhase}
                isCriticalCheckpoint={isCriticalCheckpoint}
                isTransitionPoint={isTransitionPoint}
                requiredForPhase={requiredForPhase}
                transitionType={transitionType}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>

      {/* Intensive Operation Overlay for phase transitions */}
      <IntensiveOperationOverlay />
    </div>
  );
};

export default PatientAdherenceMonitoringPage;
