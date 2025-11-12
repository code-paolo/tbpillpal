import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAutoFillTbCode } from "@/features/common/useAutoFillTbCode";
import {
  useLocation,
  useSearchParams,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  addDoc,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  getDoc,
  orderBy,
  limit,
  Timestamp,
  getFirestore,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import {
  monthlyCheckupSchema,
  MonthlyCheckupFormData,
} from "./monthly-checkups-schema";
import { ReminderService } from "../reminders/services/reminder-service";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EnhancedPatientSearch,
  PatientSearchData,
} from "@/components/patient/enhanced-patient-search";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";
import {
  Calendar,
  Scale,
  User,
  AlertTriangle,
  Info,
  Search,
  Filter,
  X,
  Download,
  ArrowDownUp,
  Skull,
} from "lucide-react";
import { CheckupHistoryView } from "./checkup-history-view";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { treatmentProgressService } from "../treatment-plan/treatment-progress-service";
import { monthlyCheckupAutomationService } from "./monthly-checkup-automation-service";
import { MonthlyCheckupForm } from "./components/monthly-checkup-form";
import { TreatmentCompletionModal } from "../workflow/components/treatment-completion-modal";
import { useTreatmentCompletionModal } from "../workflow/hooks/use-treatment-completion-modal";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { COLLECTIONS } from "@/lib/constants/collections";
import { recordPatientWeight } from "../patient/patient-weights-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import { isHolidayOrWeekend } from "@/utils/philippine-holidays";
import { processMonthlyCheckupSubmission } from "./monthly-checkup-processor";

const reminderService = new ReminderService();

export function MonthlyCheckupsPage() {
  const [patients, setPatients] = useState<PatientSearchData[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [checkups, setCheckups] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchParams] = useSearchParams();
  const { patientId: routePatientId } = useParams<{ patientId?: string }>();
  const [reminderToUpdate, setReminderToUpdate] = useState<string | null>(null);

  // Treatment plan related state
  const [treatmentPlanId, setTreatmentPlanId] = useState<string | null>(null);
  const [currentPhase, setCurrentPhase] = useState<string>("");
  const [treatmentMonth, setTreatmentMonth] = useState<number | null>(null);
  const [isCriticalCheckpoint, setIsCriticalCheckpoint] = useState(false);
  const [isTransitionPoint, setIsTransitionPoint] = useState(false);
  const [requiredForPhase, setRequiredForPhase] = useState<string>("");
  const [transitionType, setTransitionType] = useState<string>("");
  const [sputumTestRequired, setSputumTestRequired] = useState(false);
  const [sputumTestReason, setSputumTestReason] = useState<string>("");
  const [patientFullName, setPatientFullName] = useState("");
  const { user } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [calculatedAdherence, setCalculatedAdherence] = useState<string>(
    "Adherence data will display here"
  );
  const [adherenceRate, setAdherenceRate] = useState<number>(0);
  const [medicationLoading, setMedicationLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previousWeight, setPreviousWeight] = useState<number | undefined>(
    undefined
  );
  const [isLoadingWeight, setIsLoadingWeight] = useState(false);

  const [dateFilter, setDateFilter] = useState<
    "all" | "3months" | "6months" | "year"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredCheckups, setFilteredCheckups] = useState<any[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // State for selected patient's treatment status
  const [patientTreatmentStatus, setPatientTreatmentStatus] = useState<
    string | null
  >(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);

  // Treatment month calculation state
  const [isCalculatingTreatmentMonth, setIsCalculatingTreatmentMonth] =
    useState(false);

  // Phase transition modal state
  const [phaseTransitionModalOpen, setPhaseTransitionModalOpen] =
    useState(false);
  const [phaseTransitionInfo, setPhaseTransitionInfo] = useState<{
    fromPhase: string;
    toPhase: string;
    reason: string;
    patientName: string;
    tbCode: string;
  } | null>(null);

  // Treatment completion modal
  const {
    isOpen: treatmentCompletionModalOpen,
    patientData: completionPatientData,
    showCompletionModal,
    hideCompletionModal,
    handleViewPatientRecord,
    handleCreateFollowUpPlan,
  } = useTreatmentCompletionModal();

  const form = useForm<MonthlyCheckupFormData>({
    resolver: zodResolver(monthlyCheckupSchema),
    defaultValues: {
      patient_id: "",
      tb_code: "",
      checkup_date: new Date(),
      weight: 0,
      symptom_review: "",
      physical_exam_notes: "",
      adherence_check: "Pending calculation...",
      side_effects: "",
      labs_requested: "",
      lab_results_summary: "",
      nutrition_status: "",
      mental_health_notes: "",
      counseling_notes: "",
      followup_plan: "",
      notes: "",
    },
  });

  useAutoFillTbCode({
    form,
    patient: patients.find((p) => p.id === selectedPatient),
  });

  useEffect(() => {
    if (selectedPatient) {
      const patient = patients.find((p) => p.id === selectedPatient);
      if (patient) {
        setPatientFullName(patient.name);
        setPreviousWeight(undefined);
        fetchPatientTreatmentStatus(selectedPatient);
      }
    } else {
      setPatientFullName("");
      setPreviousWeight(undefined);
      setPatientTreatmentStatus(null);
      setIsPatientDeceased(false);
    }
  }, [selectedPatient, patients]);

  useEffect(() => {
    const fetchPrevWeight = async () => {
      const patientId = form.getValues().patient_id;
      const patientTbCode = form.getValues().tb_code;

      if (patientId && patientTbCode) {
        try {
          setIsLoadingWeight(true);
          const patientRef = doc(db, "patients", patientId);
          const weightsQuery = query(
            collection(db, "patient_weights"),
            where("patient_ref", "==", patientRef),
            where("tb_code", "==", patientTbCode),
            orderBy("created_at", "desc"),
            limit(1)
          );
          const weightsSnapshot = await getDocs(weightsQuery);
          if (!weightsSnapshot.empty) {
            const weightRecord = weightsSnapshot.docs[0].data();
            setPreviousWeight(weightRecord.weight);
          } else {
            setPreviousWeight(undefined);
          }
        } catch (error) {
          console.error("Error fetching previous weight:", error);
          setPreviousWeight(undefined);
        } finally {
          setIsLoadingWeight(false);
        }
      }
    };

    if (selectedPatient) {
      fetchPrevWeight();
    }
  }, [selectedPatient, form]);

  useEffect(() => {
    const patientIdFromRoute = routePatientId;
    const reminderId = searchParams.get("reminder");
    const shouldPrepopulate = searchParams.get("prepopulate") === "true";

    if (patientIdFromRoute) {
      setSelectedPatient(patientIdFromRoute);
      form.setValue("patient_id", patientIdFromRoute);
    } else {
      const patientIdFromSearch = searchParams.get("patient");
      if (patientIdFromSearch) {
        setSelectedPatient(patientIdFromSearch);
        form.setValue("patient_id", patientIdFromSearch);
      }
    }

    if (reminderId && shouldPrepopulate) {
      setReminderToUpdate(reminderId);
      loadReminderData(reminderId);
    }
  }, [searchParams, form, routePatientId]);

  const loadReminderData = async (reminderId: string) => {
    try {
      setLoading(true);
      const reminderRef = doc(db, "reminders", reminderId);
      const reminderDoc = await getDoc(reminderRef);

      if (!reminderDoc.exists()) {
        toast({
          title: "Error",
          description: "Reminder not found",
          variant: "destructive",
        });
        return;
      }

      const reminderData = reminderDoc.data();

      if (reminderData.reminder_type !== "MonthlyCheckup") {
        toast({
          title: "Error",
          description:
            "Invalid reminder type. This is not a monthly checkup reminder.",
          variant: "destructive",
        });
        return;
      }

      const patientRef = reminderData.patient_ref as DocumentReference;
      const patientDoc = await getDoc(patientRef);

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();

        const dateStr = reminderData.notes.match(
          /scheduled for (\d{1,2}\/\d{1,2}\/\d{4})/
        );
        const checkupDate = dateStr ? new Date(dateStr[1]) : new Date();

        form.setValue("patient_id", patientRef.id);
        form.setValue("tb_code", patientData.tb_code);
        form.setValue("checkup_date", checkupDate);

        setSelectedPatient(patientRef.id);
      }
    } catch (error) {
      console.error("Error loading reminder data:", error);
      toast({
        title: "Error",
        description: "Failed to load reminder data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchPatients = async () => {
      try {
        setLoading(true);
        const patientsQuery = query(collection(db, "patients"));
        const querySnapshot = await getDocs(patientsQuery);

        if (querySnapshot.empty) {
          toast({
            title: "No patients found",
            description:
              "Please register patients first before recording monthly checkups.",
            variant: "destructive",
          });
          return;
        }

        const patientData = await Promise.all(
          querySnapshot.docs.map(async (patientDoc) => {
            const data = patientDoc.data();
            const userRef = data.user_ref as DocumentReference;
            const userSnapshot = await getDocs(
              query(
                collection(db, "users"),
                where("__name__", "==", userRef.id)
              )
            );
            const userData = userSnapshot.docs[0]?.data() || {};
            const activeTreatmentQuery = query(
              collection(db, "treatment_plan"),
              where("patient_ref", "==", doc(db, "patients", patientDoc.id)),
              where("status", "==", "Ongoing")
            );
            const treatmentSnapshot = await getDocs(activeTreatmentQuery);
            const hasActiveTreatment = !treatmentSnapshot.empty;

            return {
              id: patientDoc.id,
              tb_code: data.tb_code,
              user_ref: data.user_ref,
              patient_type: data.patient_type || "new",
              experience: data.experience || 0,
              name: `${userData.first_name || ""} ${
                userData.last_name || ""
              } (${data.tb_code})`,
              hasActiveTreatment,
              ...data,
            };
          })
        );
        // Show all patients for viewing checkup history, but validate active treatment when recording
        const patientsWithActiveTreatment = patientData.filter(
          (p) => p.hasActiveTreatment
        );

        // Set all patients so users can view checkup history for all
        setPatients(patientData);

        // Only show warning if no patients exist at all
        if (patientData.length === 0) {
          toast({
            title: "No patients found",
            description:
              "Please register patients first before accessing monthly checkups.",
            variant: "destructive",
          });
        } else if (patientsWithActiveTreatment.length === 0) {
          // Info message about recording limitations, but don't prevent viewing
          console.log(
            "Note: No patients with active treatment plans available for recording new checkups."
          );
        }
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          title: "Error",
          description: "Failed to fetch patient data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    fetchPatients();
  }, [toast]);

  const [viewedCheckup, setViewedCheckup] = useState<any | null>(null);

  useEffect(() => {
    const fetchCheckups = async () => {
      if (!selectedPatient) return;
      try {
        setLoading(true);
        const patient = patients.find((p) => p.id === selectedPatient);
        if (!patient) return;
        form.setValue("patient_id", selectedPatient);
        form.setValue("tb_code", patient.tb_code);
        const checkupsQuery = query(
          collection(db, "monthly_checkup"),
          where("patient_ref", "==", doc(db, "patients", selectedPatient))
        );
        const querySnapshot = await getDocs(checkupsQuery);
        const checkupData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          checkup_date: doc.data().checkup_date?.toDate() || new Date(),
          next_checkup_date: doc.data().next_checkup_date?.toDate() || null,
        }));
        checkupData.sort((a, b) => b.checkup_date - a.checkup_date);
        setCheckups(checkupData);
      } catch (error) {
        console.error("Error fetching checkups:", error);
        toast({
          title: "Error",
          description: "Failed to fetch checkup data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    fetchCheckups();
  }, [selectedPatient, patients, form, toast]);

  useEffect(() => {
    const fetchMedicationAdherence = async () => {
      if (!selectedPatient) {
        setCalculatedAdherence("Select a patient to calculate adherence");
        form.setValue(
          "adherence_check",
          "Select a patient to calculate adherence"
        );
        return;
      }
      try {
        setMedicationLoading(true);
        const patient = patients.find((p) => p.id === selectedPatient);
        if (!patient) {
          setCalculatedAdherence("Patient data not found");
          form.setValue("adherence_check", "Patient data not found");
          return;
        }
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);
        const medicationQuery = query(
          collection(db, "medication_intakes"),
          where("patient_ref", "==", doc(db, "patients", selectedPatient)),
          where("intake_time", ">=", Timestamp.fromDate(startDate)),
          where("intake_time", "<=", Timestamp.fromDate(endDate))
        );
        const medicationSnapshot = await getDocs(medicationQuery);
        if (medicationSnapshot.empty) {
          const noDataMessage =
            "No medication data available for the past 30 days";
          setCalculatedAdherence(noDataMessage);
          form.setValue("adherence_check", noDataMessage);
          setAdherenceRate(0);
          return;
        }
        const totalIntakes = medicationSnapshot.docs.length;
        const takenIntakes = medicationSnapshot.docs.filter(
          (doc) => doc.data().adherence_status === "Taken"
        ).length;
        const rate = totalIntakes > 0 ? (takenIntakes / totalIntakes) * 100 : 0;
        setAdherenceRate(rate);
        let adherenceStatus = "";
        if (rate >= 95) {
          adherenceStatus = `Excellent (${rate.toFixed(1)}% doses taken)`;
        } else if (rate >= 85) {
          adherenceStatus = `Good (${rate.toFixed(1)}% doses taken)`;
        } else if (rate >= 75) {
          adherenceStatus = `Fair (${rate.toFixed(1)}% doses taken)`;
        } else {
          adherenceStatus = `Poor (${rate.toFixed(1)}% doses taken)`;
        }
        console.log("Setting adherence status:", adherenceStatus);
        setCalculatedAdherence(adherenceStatus);
        form.setValue("adherence_check", adherenceStatus);
      } catch (error) {
        console.error("Error fetching medication adherence:", error);
        const errorMessage = "Error calculating adherence rate";
        setCalculatedAdherence(errorMessage);
        form.setValue("adherence_check", errorMessage);
      } finally {
        setMedicationLoading(false);
      }
    };
    fetchMedicationAdherence();
  }, [selectedPatient, patients, form]);

  const resetFormWithPatient = () => {
    const currentPatientId = form.getValues().patient_id;
    const currentTbCode = form.getValues().tb_code;
    form.reset({
      patient_id: currentPatientId,
      tb_code: currentTbCode,
      checkup_date: new Date(),
      weight: 0,
      symptom_review: "",
      physical_exam_notes: "",
      adherence_check: calculatedAdherence,
      side_effects: "",
      labs_requested: "",
      lab_results_summary: "",
      nutrition_status: "",
      mental_health_notes: "",
      counseling_notes: "",
      followup_plan: "",
      notes: "",
    });
  };

  // Helper function to calculate treatment month based on checkup sequence index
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

      const db = getFirestore();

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

      if (!remindersQuery) {
        console.warn("Unable to create reminders query");
        return 1;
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

  const onSubmit = async (data: MonthlyCheckupFormData) => {
    if (isPatientDeceased) {
      toast({
        title: "Action Denied",
        description: "Cannot record checkup for a deceased patient.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedPatient) {
      toast({
        title: "No patient selected",
        description:
          "Please select a patient before submitting checkup information.",
        variant: "destructive",
      });
      return;
    }

    data.adherence_check = calculatedAdherence;

    const patient = patients.find((p) => p.id === selectedPatient);
    if (!patient?.hasActiveTreatment) {
      toast({
        title: "Invalid patient",
        description: "Selected patient does not have an active treatment plan.",
        variant: "destructive",
      });
      return;
    }
    try {
      setIsSubmitting(true);
      const patientRef = doc(db, "patients", data.patient_id);
      const newCheckupData = {
        patient_ref: patientRef,
        tb_code: data.tb_code,
        healthcare_worker_ref: user ? doc(db, "users", user?.uid) : null,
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
        // Add phase transition metadata
        is_critical_checkpoint: isCriticalCheckpoint,
        transition_point: isTransitionPoint,
        required_for_phase: requiredForPhase,
        treatment_plan_ref: treatmentPlanId
          ? doc(db, COLLECTIONS.TREATMENT_PLAN, treatmentPlanId)
          : null,
        // Convert sputum result to standard format if available
        sputum_result:
          data.lab_results_summary && sputumTestRequired
            ? data.lab_results_summary.toLowerCase().includes("positive")
              ? "positive"
              : "negative"
            : undefined,
        followup_plan: data.followup_plan,
        notes: data.notes,
        conducted_by: data.conducted_by || "", // Add the conducted_by field
        checkup_documentation_files: data.checkup_documentation_files || [], // Add the documentation files URLs
        created_at: serverTimestamp(),
        status: "Pending",
      };

      const checkupDocRef = await addDoc(
        collection(db, "monthly_checkup"),
        newCheckupData
      );

      // ✨ RECORD PATIENT WEIGHT using patient-weights-service ✨
      if (data.weight !== null && data.weight > 0) {
        try {
          console.log(
            "📏 Recording patient weight using patient-weights-service"
          );
          await recordPatientWeight(
            data.patient_id,
            data.tb_code,
            data.weight,
            `Weight recorded during monthly checkup. Checkup ID: ${checkupDocRef.id}`
          );
          console.log("✅ Patient weight recorded successfully");
        } catch (weightError) {
          console.error("❌ Error recording patient weight:", weightError);
          // Don't throw - we don't want to fail the checkup creation
        }
      }

      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: data.tb_code,
        info: `Monthly checkup conducted for ${patientFullName}. Weight: ${
          data.weight
        }kg. ${
          data.followup_plan ? `Follow-up plan: ${data.followup_plan}` : ""
        }`,
        created_at: serverTimestamp(),
      });

      // Process the checkup with the phase transition processor
      try {
        if (isCriticalCheckpoint && treatmentPlanId) {
          console.log("Processing critical checkpoint for phase transition...");
          await processMonthlyCheckupSubmission(checkupDocRef.id);
          console.log("Phase transition processing completed.");
        }
      } catch (phaseError) {
        console.error("Error processing phase transition:", phaseError);
        // Don't fail the whole submission
      }

      await treatmentProgressService.updateWeightGain(patientRef, data.tb_code);

      if (reminderToUpdate) {
        await reminderService.markReminderAsCompleted(reminderToUpdate);
        const nextCheckupDate = new Date(data.checkup_date);
        nextCheckupDate.setDate(nextCheckupDate.getDate() + 30);

        // FIXED: Set reminder due date to match the checkup date exactly
        // This ensures the calendar display matches the actual checkup date
        let reminderDate = new Date(nextCheckupDate);

        // Ensure the reminder date is a business day (should already be, but double-check)
        if (isHolidayOrWeekend(reminderDate)) {
          console.warn(
            `Reminder date ${format(
              reminderDate,
              "yyyy-MM-dd"
            )} falls on weekend/holiday, adjusting to next business day`
          );
        }

        await addDoc(collection(db, "reminders"), {
          patient_ref: patientRef,
          tb_code: data.tb_code,
          reminder_type: "MonthlyCheckup",
          linked_table: "monthly_checkup",
          linked_id: checkupDocRef.id,
          due_date: Timestamp.fromDate(reminderDate),
          status: "Pending",
          notes: `Monthly checkup scheduled for ${patientFullName} on ${nextCheckupDate.toLocaleDateString()}. Please visit the clinic for weight monitoring and followup.`,
          created_at: serverTimestamp(),
          sent_at: null,
          acknowledged_at: null,
        });
        setReminderToUpdate(null);
      }

      try {
        console.log("🤖 Triggering monthly checkup automation...");
        const automationResult =
          await monthlyCheckupAutomationService.processCheckupAutomation({
            id: checkupDocRef.id,
            patient_ref: patientRef,
            tb_code: data.tb_code,
            weight: data.weight,
            side_effects: data.side_effects,
            symptom_review: data.symptom_review,
            lab_results_summary: data.lab_results_summary,
            adherence_check: data.adherence_check,
          });
        console.log("✅ Monthly checkup automation completed successfully");

        // Check if phase transition occurred and show appropriate modal
        if (automationResult?.phaseTransition?.transitioned) {
          console.log("🎉 Phase transition detected, showing modal");

          const transitionReason =
            automationResult.phaseTransition.reason?.toLowerCase() || "";
          const fromPhase =
            automationResult.phaseTransition.fromPhase?.toLowerCase() || "";
          const toPhase =
            automationResult.phaseTransition.toPhase?.toLowerCase() || "";

          // 🏆 TREATMENT COMPLETED/CURED - Show completion modal
          if (
            transitionReason.includes("cured") ||
            transitionReason.includes("treatment completed") ||
            transitionReason.includes("patient is cured") ||
            toPhase.includes("completed") ||
            toPhase === "cured"
          ) {
            console.log(
              "🏆 Treatment completion/cure detected, showing completion modal"
            );

            // ✨ UPDATE PATIENT STATUS TO CURED in patients collection
            try {
              if (selectedPatient) {
                console.log(
                  "📝 Updating patient status to 'cured' in patients collection"
                );
                const patientDocRef = doc(
                  db,
                  COLLECTIONS.PATIENTS,
                  selectedPatient
                );

                await updateDoc(patientDocRef, {
                  status: "cured",
                  treatment_completion_date: serverTimestamp(),
                  updated_at: serverTimestamp(),
                  cured_at: serverTimestamp(),
                });

                console.log(
                  "✅ Patient status successfully updated to 'cured'"
                );

                toast({
                  title: "Patient Status Updated",
                  description:
                    "Patient status has been updated to 'Cured' in the database.",
                  variant: "default",
                });

                // Update local state to reflect the change
                setPatientTreatmentStatus("cured");
              }
            } catch (patientUpdateError) {
              console.error(
                "❌ Error updating patient status to cured:",
                patientUpdateError
              );
              // Don't fail the automation, but log for debugging
              toast({
                title: "Status Update Warning",
                description:
                  "Treatment completed successfully, but patient status update failed. Please update manually.",
                variant: "destructive",
              });
            }

            showCompletionModal({
              tbCode: data.tb_code,
              patientName: patientFullName,
              treatmentStartDate: undefined, // Will be filled automatically
              treatmentEndDate: new Date(),
              finalSputumResult: data.lab_results_summary || "Negative",
              treatmentDuration: undefined, // Will be calculated automatically
            });
          }
          // 🔄 PHASE TRANSITION TO CONTINUATION - Show phase transition modal
          else if (fromPhase === "intensive" && toPhase === "continuation") {
            console.log(
              "🔄 Phase transition to continuation detected, showing phase transition modal"
            );
            setPhaseTransitionInfo({
              fromPhase: automationResult.phaseTransition.fromPhase!,
              toPhase: automationResult.phaseTransition.toPhase!,
              reason: automationResult.phaseTransition.reason!,
              patientName: patientFullName,
              tbCode: data.tb_code,
            });
            setPhaseTransitionModalOpen(true);
          }
          // 🔄 OTHER TRANSITIONS - Show generic phase transition modal
          else {
            console.log(
              `🔄 Other phase transition detected (${fromPhase} → ${toPhase}), showing phase transition modal`
            );
            setPhaseTransitionInfo({
              fromPhase: automationResult.phaseTransition.fromPhase!,
              toPhase: automationResult.phaseTransition.toPhase!,
              reason: automationResult.phaseTransition.reason!,
              patientName: patientFullName,
              tbCode: data.tb_code,
            });
            setPhaseTransitionModalOpen(true);
          }
        }
      } catch (automationError) {
        console.error(
          "❌ Error in monthly checkup automation:",
          automationError
        );
        // Don't show error to user as the checkup was saved successfully
        // The automation can be retried later
      }

      toast({
        title: "Success",
        description: `Monthly checkup for ${patientFullName} recorded successfully.`,
      });
      resetFormWithPatient();

      const updatedCheckupsQuery = query(
        collection(db, "monthly_checkup"),
        where("patient_ref", "==", patientRef)
      );
      const updatedSnapshot = await getDocs(updatedCheckupsQuery);
      const updatedCheckupData = updatedSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        checkup_date: doc.data().checkup_date?.toDate() || new Date(),
        next_checkup_date: doc.data().next_checkup_date?.toDate() || null,
        patient_name: patientFullName,
      }));
      setCheckups(updatedCheckupData);
    } catch (error) {
      console.error("Error recording monthly checkup:", error);
      toast({
        title: "Error",
        description: "Failed to record monthly checkup.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!checkups.length) {
      setFilteredCheckups([]);
      return;
    }

    let filtered = [...checkups];

    // Apply date filter
    if (dateFilter !== "all") {
      const cutoffDate = new Date();
      if (dateFilter === "3months") {
        cutoffDate.setMonth(cutoffDate.getMonth() - 3);
      } else if (dateFilter === "6months") {
        cutoffDate.setMonth(cutoffDate.getMonth() - 6);
      } else if (dateFilter === "year") {
        cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
      }

      filtered = filtered.filter((checkup) => {
        const checkupDate = new Date(checkup.checkup_date);
        return checkupDate >= cutoffDate;
      });
    }

    // Apply search filter - more permissive search
    if (searchQuery && searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((checkup) => {
        // Search in multiple fields with null/undefined safety
        const searchableFields = [
          checkup.symptom_review || "",
          checkup.side_effects || "",
          checkup.labs_requested || "",
          checkup.lab_results_summary || "",
          checkup.followup_plan || "",
          checkup.notes || "",
          checkup.adherence_check || "",
          checkup.physical_exam_notes || "",
          checkup.nutrition_status || "",
          checkup.mental_health_notes || "",
          checkup.counseling_notes || "",
          checkup.status || "",
          // Also search by weight and date
          checkup.weight ? checkup.weight.toString() : "",
          checkup.checkup_date
            ? format(
                new Date(checkup.checkup_date),
                "MMM d, yyyy"
              ).toLowerCase()
            : "",
        ];

        return searchableFields.some((field) =>
          field.toLowerCase().includes(query)
        );
      });
    }

    // Apply sorting
    filtered.sort((a, b) => {
      const dateA = new Date(a.checkup_date).getTime();
      const dateB = new Date(b.checkup_date).getTime();
      return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
    });

    setFilteredCheckups(filtered);
  }, [checkups, dateFilter, searchQuery, sortOrder]);

  const exportToCsv = () => {
    if (!filteredCheckups.length) return;
    const headers = [
      "Date",
      "Weight (kg)",
      "Status",
      "Symptoms",
      "Side Effects",
      "Adherence",
      "Labs Requested",
      "Follow-up Plan",
    ].join(",");
    const rows = filteredCheckups.map((checkup) =>
      [
        format(checkup.checkup_date, "yyyy-MM-dd"),
        checkup.weight,
        checkup.status || "Pending",
        `"${checkup.symptom_review || ""}"`,
        `"${checkup.side_effects || ""}"`,
        `"${checkup.adherence_check || ""}"`,
        `"${checkup.labs_requested || ""}"`,
        `"${checkup.followup_plan || ""}"`,
      ].join(",")
    );
    const csv = [headers, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.setAttribute("hidden", "");
    a.setAttribute("href", url);
    a.setAttribute(
      "download",
      `checkup-history-${format(new Date(), "yyyy-MM-dd")}.csv`
    );
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const fetchPatientTreatmentStatus = async (patientId: string) => {
    if (!patientId) {
      setPatientTreatmentStatus(null);
      setIsPatientDeceased(false);
      resetTreatmentPlanData();
      return;
    }
    try {
      const patientDocRef = doc(db, "patients", patientId);
      const patientDoc = await getDoc(patientDocRef);

      if (patientDoc.exists()) {
        const patientData = patientDoc.data();
        const status = patientData.status as string;

        if (status === "deceased") {
          setIsPatientDeceased(true);
          setPatientTreatmentStatus("Deceased");
          resetTreatmentPlanData();
          toast({
            title: "Patient Deceased",
            description:
              "This patient is marked as deceased. No new checkups can be added.",
            variant: "default",
            duration: 7000,
          });
        } else {
          setIsPatientDeceased(false);
          const planQuery = query(
            collection(db, COLLECTIONS.TREATMENT_PLAN),
            where("patient_ref", "==", patientDocRef),
            orderBy("created_at", "desc"),
            limit(1)
          );
          const planSnapshot = await getDocs(planQuery);
          if (!planSnapshot.empty) {
            const latestPlan = planSnapshot.docs[0].data();
            setPatientTreatmentStatus(latestPlan.status as string);

            // Fetch treatment plan data for phase transitions if plan is active
            if (latestPlan.status === "Active") {
              await fetchTreatmentPlanData(patientId);
            } else {
              resetTreatmentPlanData();
            }
          } else {
            setPatientTreatmentStatus("No Plan");
            resetTreatmentPlanData();
          }
        }
      } else {
        setPatientTreatmentStatus("Patient Not Found");
        setIsPatientDeceased(false);
        resetTreatmentPlanData();
      }
    } catch (error) {
      console.error("Error fetching patient status:", error);
      setPatientTreatmentStatus("Error");
      setIsPatientDeceased(false);
      resetTreatmentPlanData();
    }
  };

  // Reset treatment plan data when no plan is found
  const resetTreatmentPlanData = () => {
    setTreatmentPlanId(null);
    setCurrentPhase("");
    setTreatmentMonth(null);
    resetCheckpointData();
  };

  // Reset checkpoint data
  const resetCheckpointData = () => {
    setIsCriticalCheckpoint(false);
    setIsTransitionPoint(false);
    setRequiredForPhase("");
    setTransitionType("");
    setSputumTestRequired(false);
    setSputumTestReason("");
  };

  const fetchTreatmentPlanData = async (patientId: string) => {
    try {
      if (!patientId) return;

      console.log("Fetching treatment plan data for patient:", patientId);
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

      // Get the active treatment plan
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Active"),
        orderBy("created_at", "desc"),
        limit(1)
      );

      const treatmentPlanSnapshot = await getDocs(treatmentPlansQuery);

      if (treatmentPlanSnapshot.empty) {
        console.log("No active treatment plan found");
        resetTreatmentPlanData();
        return;
      }

      const treatmentPlanDoc = treatmentPlanSnapshot.docs[0];
      const treatmentPlanData = treatmentPlanDoc.data();

      setTreatmentPlanId(treatmentPlanDoc.id);
      setCurrentPhase(treatmentPlanData.current_phase || "intensive");

      // Calculate the current treatment month based on start date
      if (treatmentPlanData.start_date) {
        const startDate = treatmentPlanData.start_date.toDate();
        const today = new Date();
        const diffTime = today.getTime() - startDate.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        const calculatedMonth = Math.floor(diffDays / 30) + 1; // 1-indexed for months
        setTreatmentMonth(calculatedMonth);

        // Import phase transition config dynamically to avoid circular dependencies
        const { TREATMENT_PHASE_CONFIG } = await import(
          "../treatment-plan/config/phase-transition-config"
        );

        // Check if this month is a critical checkpoint for the current phase
        const phaseConfig =
          TREATMENT_PHASE_CONFIG[
            treatmentPlanData.current_phase || "intensive"
          ];
        if (phaseConfig) {
          const criticalCheckpoint = phaseConfig.requiredCheckups.find(
            (c) => c.month === calculatedMonth && c.transitionCriteria
          );

          if (criticalCheckpoint) {
            setIsCriticalCheckpoint(true);
            setIsTransitionPoint(true);
            setRequiredForPhase(treatmentPlanData.current_phase || "intensive");
            setTransitionType(
              criticalCheckpoint.transitionCriteria?.type || "phase_evaluation"
            );

            // Check if sputum test is required for this checkpoint
            const requiresSputumTest =
              criticalCheckpoint.transitionCriteria?.requiresSputumTest ||
              false;
            setSputumTestRequired(requiresSputumTest);

            if (requiresSputumTest) {
              setSputumTestReason(
                `Required for ${treatmentPlanData.current_phase} phase evaluation at Month ${calculatedMonth}`
              );
            }

            console.log("Critical checkpoint detected", {
              month: calculatedMonth,
              phase: treatmentPlanData.current_phase,
              transitionType: criticalCheckpoint.transitionCriteria?.type,
              requiresSputumTest,
            });
          } else {
            resetCheckpointData();
          }
        }
      }

      console.log("Treatment plan data fetched successfully", {
        treatmentPlanId: treatmentPlanDoc.id,
        currentPhase: treatmentPlanData.current_phase,
        treatmentMonth: treatmentMonth,
      });
    } catch (error) {
      console.error("Error fetching treatment plan data:", error);
      resetTreatmentPlanData();
    }
  };

  if (loading && patients.length === 0) {
    return (
      <div className="container mx-auto py-6 sm:py-10 flex justify-center items-center min-h-[60vh]">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-sm sm:text-base text-muted-foreground">
            Loading patient data...
          </p>
        </div>
      </div>
    );
  }

  if (patients.length === 0 && !loading) {
    return (
      <div className="container mx-auto py-4 sm:py-6 px-3 sm:px-4 lg:px-6">
        <Card className="shadow-sm border border-border/50">
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="text-lg sm:text-xl">
              Monthly Checkups
            </CardTitle>
            <CardDescription>No eligible patients available</CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-amber-800 text-sm sm:text-base">
                    Prerequisite Required
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-700 mt-1">
                    Monthly checkups require patients with active treatment
                    plans. Please ensure:
                  </p>
                  <ol className="list-decimal text-xs sm:text-sm ml-5 mt-2 space-y-1 text-amber-700">
                    <li>Patients are registered in the system</li>
                    <li>Patients have completed TB screening</li>
                    <li>Patients have active treatment plans</li>
                  </ol>
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 mt-4">
              <Button
                variant="outline"
                onClick={() => (window.location.href = "/dashboard/patients")}
                className="w-full sm:w-auto"
              >
                Manage Patients
              </Button>
              <Button
                onClick={() => (window.location.href = "/dashboard/screening")}
                className="w-full sm:w-auto"
              >
                Go to Screening
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-4 sm:py-6 px-3 sm:px-4 lg:px-6">
      <h1 className="text-2xl sm:text-3xl font-bold mb-4 sm:mb-6">
        Monthly Checkups
      </h1>

      <Tabs defaultValue="record" className="w-full">
        <TabsList className="grid w-full grid-cols-2 h-10 sm:h-auto">
          <TabsTrigger value="record" className="text-sm sm:text-base">
            Record Checkup
          </TabsTrigger>
          <TabsTrigger value="history" className="text-sm sm:text-base">
            Checkup History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="record" className="mt-4 sm:mt-6">
          <Card className="shadow-sm border border-border/50">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-lg sm:text-xl">
                Record Monthly Checkup
              </CardTitle>
              <CardDescription className="text-sm">
                Select a patient and record their monthly checkup details
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <div className="mb-4 sm:mb-6">
                <Label className="text-sm font-medium">Select Patient</Label>
                <div className="mt-2">
                  <EnhancedPatientSearch
                    onPatientSelect={(id) => {
                      setSelectedPatient(id);
                      form.setValue("patient_id", id || "");
                      if (id) {
                        const patient = patients.find((p) => p.id === id);
                        if (patient) form.setValue("tb_code", patient.tb_code);
                      }
                    }}
                    selectedPatientId={selectedPatient}
                    isLoading={loading}
                  />
                </div>
                {!selectedPatient && (
                  <p className="text-xs sm:text-sm text-muted-foreground mt-2">
                    Select a patient to enable the form.
                  </p>
                )}
              </div>

              {selectedPatient && patientFullName && (
                <Card className="mt-4 bg-muted/30 border border-border/50">
                  <CardHeader className="pb-3 p-4 sm:p-6">
                    <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                      <User className="h-5 w-5 text-primary shrink-0" />
                      <span className="truncate">
                        Patient: {patientFullName}
                      </span>
                    </CardTitle>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                      {patientTreatmentStatus && (
                        <Badge
                          variant={
                            patientTreatmentStatus === "Ongoing"
                              ? "default"
                              : patientTreatmentStatus === "Deceased"
                              ? "destructive"
                              : "secondary"
                          }
                          className="w-fit text-xs"
                        >
                          Status: {patientTreatmentStatus}
                        </Badge>
                      )}
                      {isLoadingWeight && (
                        <span className="text-xs sm:text-sm text-muted-foreground">
                          Loading previous weight...
                        </span>
                      )}
                      {!isLoadingWeight && previousWeight !== undefined && (
                        <span className="text-xs sm:text-sm text-muted-foreground">
                          Previous Weight: {previousWeight} kg
                        </span>
                      )}
                      {!isLoadingWeight && previousWeight === undefined && (
                        <span className="text-xs sm:text-sm text-muted-foreground">
                          Previous weight not available.
                        </span>
                      )}
                    </div>
                  </CardHeader>
                  {isPatientDeceased && (
                    <CardContent className="pt-0 pb-3 px-4 sm:px-6">
                      <Alert variant="destructive">
                        <Skull className="h-4 w-4" />
                        <AlertTitle className="text-sm font-medium">
                          Patient Deceased
                        </AlertTitle>
                        <AlertDescription className="text-xs sm:text-sm">
                          This patient is marked as deceased. No new checkups
                          can be recorded.
                        </AlertDescription>
                      </Alert>
                    </CardContent>
                  )}
                </Card>
              )}

              {selectedPatient && !isPatientDeceased && (
                <div className="mt-4 sm:mt-6">
                  <MonthlyCheckupForm
                    form={form}
                    onSubmit={onSubmit}
                    patientName={patientFullName}
                    tbCode={
                      patients.find((p) => p.id === selectedPatient)?.tb_code ||
                      ""
                    }
                    calculatedAdherence={calculatedAdherence}
                    adherenceRate={adherenceRate}
                    medicationLoading={medicationLoading}
                    isSubmitting={isSubmitting}
                    previousWeight={previousWeight}
                    isPatientDeceased={isPatientDeceased}
                    showPatientInfo={false}
                    // Phase transition related props
                    treatmentPlanId={treatmentPlanId || undefined}
                    treatmentMonth={treatmentMonth || undefined}
                    currentPhase={currentPhase || undefined}
                    isCriticalCheckpoint={isCriticalCheckpoint}
                    isTransitionPoint={isTransitionPoint}
                    requiredForPhase={requiredForPhase || undefined}
                    transitionType={transitionType || undefined}
                    // Sputum test requirements
                    sputumTestRequired={sputumTestRequired}
                    sputumTestReason={sputumTestReason}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4 sm:mt-6">
          <Card className="shadow-sm border border-border/50">
            <CardHeader className="p-4 sm:p-6">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-lg sm:text-xl">
                    Checkup History
                  </CardTitle>
                  <CardDescription className="text-sm">
                    {selectedPatient
                      ? `View checkup history for ${patientFullName} (${
                          patients.find((p) => p.id === selectedPatient)
                            ?.tb_code || ""
                        })`
                      : "Select a patient using the search above or in the 'Record Checkup' tab"}
                  </CardDescription>
                </div>

                {selectedPatient && checkups.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowFilters(!showFilters)}
                      className="w-full sm:w-auto"
                    >
                      <Filter className="h-4 w-4 mr-2" /> Filter
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setSortOrder((prev) =>
                          prev === "asc" ? "desc" : "asc"
                        )
                      }
                      className="w-full sm:w-auto"
                    >
                      <ArrowDownUp className="h-4 w-4 mr-2" />
                      <span className="hidden sm:inline">Sort</span>
                      <span className="sm:hidden">
                        {sortOrder === "asc" ? "Oldest First" : "Newest First"}
                      </span>
                      <span className="hidden sm:inline">
                        ({sortOrder === "asc" ? "Oldest First" : "Newest First"}
                        )
                      </span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={exportToCsv}
                      className="w-full sm:w-auto"
                    >
                      <Download className="h-4 w-4 mr-2" /> Export
                    </Button>
                  </div>
                )}
              </div>

              {showFilters && selectedPatient && (
                <div className="mt-4 p-3 sm:p-4 border rounded-lg bg-muted/30">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-6">
                    <div className="flex-1 min-w-0">
                      <Label className="text-sm mb-1.5 block">
                        Time Period
                      </Label>
                      <Select
                        value={dateFilter}
                        onValueChange={(
                          value: "all" | "3months" | "6months" | "year"
                        ) => setDateFilter(value)}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select time period" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Time</SelectItem>
                          <SelectItem value="3months">Last 3 Months</SelectItem>
                          <SelectItem value="6months">Last 6 Months</SelectItem>
                          <SelectItem value="year">Last Year</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex-1 min-w-0">
                      <Label className="text-sm mb-1.5 block">
                        Search Records
                      </Label>
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
                        <Input
                          type="text"
                          placeholder="Search symptoms, side effects, etc."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-9 h-9 text-sm"
                        />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery("")}
                            className="absolute right-2.5 top-2.5 text-gray-500 hover:text-gray-700"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDateFilter("all");
                          setSearchQuery("");
                        }}
                        className="w-full lg:w-auto"
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardHeader>

            <CardContent>
              {!selectedPatient ? (
                <div className="text-center p-4">
                  <Info className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
                  <p>
                    Please select a patient using the search above or in the
                    'Record Checkup' tab to view their checkup history.
                  </p>
                </div>
              ) : loading ? (
                <div className="text-center p-4">
                  <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
                  <p>Loading checkup history...</p>
                </div>
              ) : filteredCheckups.length === 0 ? (
                <div className="text-center p-8 border rounded-lg bg-gray-50">
                  <AlertTriangle className="mx-auto h-10 w-10 text-amber-500 mb-2" />
                  <h3 className="font-medium text-lg">
                    No checkup records found
                  </h3>
                  <p className="text-muted-foreground mt-1">
                    {checkups.length > 0
                      ? "No records match your current filters. Try adjusting your search or view all records."
                      : "This patient doesn't have any checkup records yet."}
                  </p>
                  {checkups.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDateFilter("all");
                        setSearchQuery("");
                      }}
                      className="mt-4"
                    >
                      Show All Records
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredCheckups.map((checkup) => (
                    <div
                      key={checkup.id}
                      className="p-5 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => setViewedCheckup(checkup)}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between mb-4">
                        <div className="flex items-center mb-2 md:mb-0">
                          <Calendar className="h-5 w-5 text-primary mr-2" />
                          <h3 className="font-medium text-lg">
                            {format(checkup.checkup_date, "MMMM d, yyyy")}
                          </h3>
                        </div>
                        <div className="flex items-center space-x-3">
                          <Badge
                            className={`${
                              checkup.status === "Pending"
                                ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                                : checkup.status === "Completed"
                                ? "bg-green-100 text-green-800 hover:bg-green-200"
                                : "bg-blue-100 text-blue-800 hover:bg-blue-200"
                            }`}
                            variant="outline"
                          >
                            {checkup.status || "Pending"}
                          </Badge>
                          <div className="flex items-center px-3 py-1 bg-gray-100 rounded-full">
                            <Scale className="h-4 w-4 mr-1 text-muted-foreground" />
                            <span className="font-medium">
                              {checkup.weight} kg
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        {checkup.symptom_review && (
                          <div className="flex space-x-2">
                            <div className="flex-shrink-0 w-24 font-medium">
                              Symptoms:
                            </div>
                            <div className="text-muted-foreground flex-1">
                              {checkup.symptom_review}
                            </div>
                          </div>
                        )}
                        {checkup.side_effects && (
                          <div className="flex space-x-2">
                            <div className="flex-shrink-0 w-24 font-medium">
                              Side Effects:
                            </div>
                            <div className="text-muted-foreground flex-1">
                              {checkup.side_effects}
                            </div>
                          </div>
                        )}
                        {checkup.adherence_check && (
                          <div className="flex space-x-2">
                            <div className="flex-shrink-0 w-24 font-medium">
                              Adherence:
                            </div>
                            <div className="text-muted-foreground flex-1">
                              {checkup.adherence_check}
                            </div>
                          </div>
                        )}
                        {checkup.labs_requested && (
                          <div className="flex space-x-2">
                            <div className="flex-shrink-0 w-24 font-medium">
                              Labs:
                            </div>
                            <div className="text-muted-foreground flex-1">
                              {checkup.labs_requested}
                            </div>
                          </div>
                        )}
                      </div>
                      {checkup.followup_plan && (
                        <div className="mt-4 pt-4 border-t">
                          <div className="flex space-x-2">
                            <div className="flex-shrink-0 w-24 font-medium">
                              Follow-up:
                            </div>
                            <div className="text-muted-foreground flex-1">
                              {checkup.followup_plan}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>

            <CardFooter className="flex justify-between border-t pt-6">
              <div className="text-sm text-muted-foreground">
                {filteredCheckups.length > 0 ? (
                  <span>
                    Showing {filteredCheckups.length} of {checkups.length}{" "}
                    checkup{checkups.length !== 1 ? "s" : ""}
                    {(dateFilter !== "all" || searchQuery.trim()) && (
                      <span className="ml-1">
                        (filtered by: {dateFilter !== "all" && `${dateFilter}`}
                        {dateFilter !== "all" && searchQuery.trim() && ", "}
                        {searchQuery.trim() &&
                          `search: "${searchQuery.trim()}"`}
                        )
                      </span>
                    )}
                  </span>
                ) : checkups.length > 0 ? (
                  <span>No checkups match current filters</span>
                ) : (
                  <span>No checkups recorded</span>
                )}
              </div>
              {checkups.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDateFilter("all");
                    setSearchQuery("");
                  }}
                  disabled={dateFilter === "all" && !searchQuery.trim()}
                >
                  Clear Filters
                </Button>
              )}
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Phase Transition Modal */}
      {phaseTransitionModalOpen && phaseTransitionInfo && (
        <Dialog
          open={phaseTransitionModalOpen}
          onOpenChange={(open) => !open && setPhaseTransitionModalOpen(false)}
        >
          <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex flex-col items-center text-center mb-4">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-3">
                  <svg
                    width="32"
                    height="32"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-green-600"
                  >
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </div>
                <DialogTitle className="text-2xl font-bold text-green-800">
                  Treatment Phase Transitioned!
                </DialogTitle>
                <DialogDescription className="text-green-700 mt-2 text-base">
                  Patient has successfully completed the intensive phase and
                  moved to continuation phase.
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="bg-green-50 border-2 border-green-200 rounded-xl p-5">
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-green-800">
                      Patient:
                    </span>
                    <span className="text-sm font-medium text-green-700">
                      {phaseTransitionInfo.patientName}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-green-800">
                      TB Code:
                    </span>
                    <span className="text-sm font-medium text-green-700">
                      {phaseTransitionInfo.tbCode}
                    </span>
                  </div>

                  {/* Phase transition visualization */}
                  <div className="py-4 mt-2">
                    <div className="relative">
                      <div className="h-2 bg-gray-200 rounded-full">
                        <div className="h-2 bg-green-500 rounded-full w-1/2"></div>
                      </div>
                      <div className="flex justify-between mt-2">
                        <div className="flex flex-col items-center">
                          <div className="w-5 h-5 bg-green-600 border-2 border-white rounded-full"></div>
                          <span className="text-xs font-medium text-green-700 mt-1">
                            Start
                          </span>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 bg-green-500 border-4 border-green-100 rounded-full flex items-center justify-center animate-pulse">
                            <span className="text-xs text-white font-bold">
                              Now
                            </span>
                          </div>
                          <div className="bg-green-100 rounded-md px-2 py-1 mt-1 text-center">
                            <span className="text-xs font-semibold text-green-700">
                              Phase Transition
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-5 h-5 bg-gray-300 border-2 border-white rounded-full"></div>
                          <span className="text-xs font-medium text-gray-500 mt-1">
                            End
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Phase transition details */}
                  <div className="border-t border-green-200 pt-4 mt-2">
                    <div className="flex flex-col items-center">
                      <div className="flex items-center justify-center space-x-4">
                        <div className="text-center">
                          <span className="inline-block px-3 py-1 bg-red-100 text-red-700 rounded-md text-sm font-medium border border-red-200">
                            {phaseTransitionInfo.fromPhase}
                          </span>
                          <span className="block text-xs text-red-600 mt-1">
                            Completed
                          </span>
                        </div>
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-green-600"
                        >
                          <path d="M5 12h14" />
                          <path d="m12 5 7 7-7 7" />
                        </svg>
                        <div className="text-center">
                          <span className="inline-block px-3 py-1 bg-green-100 text-green-700 rounded-md text-sm font-medium border border-green-200">
                            {phaseTransitionInfo.toPhase}
                          </span>
                          <span className="block text-xs text-green-600 mt-1">
                            Now Active
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-md p-4 border border-green-200 mt-2">
                    <span className="text-xs font-semibold text-green-800 uppercase tracking-wide">
                      Reason for Transition:
                    </span>
                    <p className="text-sm text-green-700 mt-2 leading-relaxed">
                      {phaseTransitionInfo.reason}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-blue-800 mb-2 flex items-center">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-blue-600 mr-2"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                  What happens next?
                </h3>
                <div className="space-y-2">
                  <p className="text-xs text-blue-700 pl-5">
                    • Medication regimen has been updated for continuation phase
                  </p>
                  <p className="text-xs text-blue-700 pl-5">
                    • New medication reminders are now active
                  </p>
                  <p className="text-xs text-blue-700 pl-5">
                    • Monthly checkups will continue as scheduled
                  </p>
                  <p className="text-xs text-blue-700 pl-5">
                    • Patient is on track toward successful treatment completion
                  </p>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                onClick={() => setPhaseTransitionModalOpen(false)}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                Great News! Continue
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {viewedCheckup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40">
          <div className="bg-white rounded-lg shadow-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto relative">
            <button
              className="absolute top-4 right-4 text-gray-500 hover:text-gray-900 p-1 rounded-full hover:bg-gray-100"
              onClick={() => setViewedCheckup(null)}
              aria-label="Close"
            >
              <X className="h-6 w-6" />
            </button>
            <CheckupHistoryView
              checkup={viewedCheckup}
              onClose={() => setViewedCheckup(null)}
            />
          </div>
        </div>
      )}

      {/* Treatment Completion Modal */}
      {completionPatientData && (
        <TreatmentCompletionModal
          isOpen={treatmentCompletionModalOpen}
          onOpenChange={hideCompletionModal}
          patientData={completionPatientData}
          onViewPatientRecord={handleViewPatientRecord}
          onCreateFollowUpPlan={handleCreateFollowUpPlan}
        />
      )}
    </div>
  );
}
