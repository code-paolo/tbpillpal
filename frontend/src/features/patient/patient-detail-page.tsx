import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import {
  ArrowLeft,
  User,
  Calendar,
  Phone,
  FileText,
  Pill,
  RotateCw,
  BarChart,
  LineChart,
  ChevronDown,
  Download,
  AlertCircle,
  MessageSquare,
  ArrowDownUp,
  ArrowUpDown,
  ShieldAlert,
  UserRound,
  Printer,
  XCircle,
  Search,
  FileClock,
  Weight,
  Stethoscope,
  BookText,
  ClipboardList,
  Clock,
  AlertTriangle,
  Sparkles,
  Apple,
  Activity,
  Building,
  Users,
  Paperclip,
  Info,
  Eye,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Patient } from "./patient-schema";
import { useAuth } from "@/hooks/use-auth";
import { useAuthorization } from "@/hooks/use-authorization";
import { AccessDenied } from "@/components/auth/with-authorization";
import { patientServiceRBAC } from "./patient-service-rbac";
import { UserRole } from "../auth/role-access-control";
import { PatientRankCard } from "../rank/components/patient-rank-card";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  doc,
  DocumentReference,
  Timestamp,
  getDoc,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";
import { db } from "@/lib/firebase";
import { Link } from "react-router-dom";
import { MarkDeceasedButton } from "./components/mark-deceased-button";
import { DeceasedPatientBanner } from "./components/deceased-patient-banner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  format,
  parseISO,
  isAfter,
  isBefore,
  isEqual,
  isValid as isValidDate,
} from "date-fns";
import { screeningService } from "../screening/screening-service";
import { createGroqChatCompletion } from "@/services/groq-api-service";
import { cn } from "@/lib/utils";

// Add WeightRecord interface
interface WeightRecord {
  id: string;
  weight: number;
  created_at: Timestamp;
  patient_ref: DocumentReference;
  tb_code: string;
}

// Add custom CSS for line clamping and scrollbars
const styles = `
  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  
  /* Custom scrollbar styling */
  .scrollbar-thin {
    scrollbar-width: thin;
  }
  
  .scrollbar-thin::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 10px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb {
    background-color: #d1d5db;
    border-radius: 10px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb:hover {
    background: #9ca3af;
  }
  
  /* Print styles */
  @media print {
    .no-print {
      display: none !important;
    }
    
    .print-container .print-hidden {
      display: none !important;
    }
    
    .print-container .print-selected {
      display: block !important;
    }
    
    .print-show {
      display: block !important;
    }
  }
`;

interface TreatmentPhase {
  id: string;
  phase_name?: string;
  phase_number?: number;
  treatment_status?: string;
  start_date?: any;
  end_date?: any;
  description?: string;
  outcome?: string;
  outcome_definition?: string;
  [key: string]: any;
}

interface TreatmentPlan {
  id: string;
  status?: string;
  start_date?: any;
  end_date?: any;
  notes?: string;
  prescribed_by?: any;
  regimen_ref?: any;
  phases: TreatmentPhase[];
  [key: string]: any;
}

interface PatientNotification {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  notification_type: string;
  notification_msg: string;
  trigger_source: string;
  notification_isRead: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export const PatientDetailPage = () => {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("info");
  const { user } = useAuth();
  const { canAccess, isLoading: authLoading } = useAuthorization(
    "patient",
    "view",
    patientId
  );
  const [labResults, setLabResults] = useState<any[]>([]);
  const [checkups, setCheckups] = useState<any[]>([]);
  const [checkupSortOrder, setCheckupSortOrder] = useState<"asc" | "desc">(
    "asc"
  );
  const [labResultsLoading, setLabResultsLoading] = useState(false);
  const [checkupsLoading, setCheckupsLoading] = useState(false);
  const [treatments, setTreatments] = useState<TreatmentPlan[]>([]);
  const [treatmentsLoading, setTreatmentsLoading] = useState(false);

  const [openCheckups, setOpenCheckups] = useState<Record<string, boolean>>({});

  const [notifications, setNotifications] = useState<PatientNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [checkupSearchQuery, setCheckupSearchQuery] = useState<string>("");
  const [selectedCheckupForPrint, setSelectedCheckupForPrint] = useState<
    string | null
  >(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [screenings, setScreenings] = useState<any[]>([]);
  const [screeningsLoading, setScreeningsLoading] = useState(false);
  const [openScreenings, setOpenScreenings] = useState<Record<string, boolean>>(
    {}
  );
  const [weights, setWeights] = useState<any[]>([]);
  const [weightsLoading, setWeightsLoading] = useState(false);
  const [weightAnalysis, setWeightAnalysis] = useState<string | null>(null);
  const [weightAnalysisLoading, setWeightAnalysisLoading] = useState(false);
  const [showInfoGuide, setShowInfoGuide] = useState(false);

  // Fetch patient data
  const {
    data: patient,
    isLoading,
    isError,
    error,
    refetch: refetchPatient,
  } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => {
      if (!user?.uid || !user?.userType || !patientId) {
        return null;
      }
      // Use the RBAC service instead of direct calls
      return patientServiceRBAC.getPatientById(
        user.uid,
        user.userType as UserRole,
        patientId
      );
    },
    enabled: !!patientId && !!user && canAccess, // Only fetch if authenticated user has permission
  });

  useEffect(() => {
    if (isError) {
      toast({
        title: "Error",
        description: "Failed to load patient details. Please try again.",
        variant: "destructive",
      });
    }
  }, [isError, toast]);

  // Determine if current user has permission to view this patient
  const hasPermission =
    canAccess ||
    (user?.userType === "patient" && patient?.user_ref === user.uid);

  // Format address
  const formatAddress = (patient?: Patient | null) => {
    if (!patient) return "No address information";

    const addressParts = [];
    if (patient.house_no) addressParts.push(patient.house_no);
    if (patient.street) addressParts.push(patient.street);
    if (patient.barangay) addressParts.push(patient.barangay);
    if (patient.city) addressParts.push(patient.city);
    if (patient.province) addressParts.push(patient.province);

    return addressParts.length > 0
      ? addressParts.join(", ")
      : "No address information";
  };

  // Format date
  const formatDate = (dateValue: any) => {
    if (!dateValue) return "Not provided";

    try {
      if (dateValue instanceof Date) {
        return dateValue.toLocaleDateString();
      } else if (dateValue.toDate && typeof dateValue.toDate === "function") {
        return dateValue.toDate().toLocaleDateString();
      } else if (dateValue.seconds) {
        return new Date(dateValue.seconds * 1000).toLocaleDateString();
      } else {
        return new Date(dateValue).toLocaleDateString();
      }
    } catch (e) {
      return "Invalid date";
    }
  };

  useEffect(() => {
    const fetchLabResults = async () => {
      if (activeTab !== "lab" || !patientId || !patient?.tb_code) return;

      try {
        setLabResultsLoading(true);
        const labResultsQuery = query(
          collection(db, COLLECTIONS.LAB_RESULTS),
          where("tb_code", "==", patient.tb_code),
          orderBy("test_date", "desc")
        );

        const snapshot = await getDocs(labResultsQuery);
        // Use Promise.all to handle async fetching of healthcare worker names
        const resultsPromises = snapshot.docs.map(async (doc) => {
          // Make this async
          const data = doc.data();
          let preparedByName = "Not specified";

          // Check if data.prepared_by is a DocumentReference (to healthcare_worker collection)
          if (
            data.prepared_by &&
            data.prepared_by instanceof DocumentReference
          ) {
            try {
              const healthcareWorkerDocSnap = await getDoc(data.prepared_by);
              if (healthcareWorkerDocSnap.exists()) {
                const healthcareWorkerData = healthcareWorkerDocSnap.data();
                // Now, get the user_ref from the healthcare_worker document
                if (
                  healthcareWorkerData.user_ref &&
                  healthcareWorkerData.user_ref instanceof DocumentReference
                ) {
                  const userDocSnap = await getDoc(
                    healthcareWorkerData.user_ref
                  );
                  if (userDocSnap.exists()) {
                    const userData = userDocSnap.data() as {
                      first_name?: string;
                      middle_name?: string;
                      last_name?: string;
                      suffix?: string;
                    };
                    // Construct the full name, handling potential undefined parts
                    const nameParts = [
                      userData.first_name,
                      userData.middle_name,
                      userData.last_name,
                      userData.suffix,
                    ].filter(Boolean);

                    preparedByName =
                      nameParts.join(" ").trim() || "Unknown User";
                  } else {
                    preparedByName = "Unknown User (User record not found)";
                  }
                } else {
                  preparedByName = "Unknown User (User reference missing)";
                }
              } else {
                preparedByName = "Unknown User (HCW record not found)";
              }
            } catch (e) {
              console.error("Error fetching prepared_by details:", e);
              preparedByName = "Error fetching name";
            }
          }
          // Fallback to tested_by field if prepared_by is not available
          else if (
            data.tested_by &&
            data.tested_by instanceof DocumentReference
          ) {
            try {
              const healthcareWorkerDocSnap = await getDoc(data.tested_by);
              if (healthcareWorkerDocSnap.exists()) {
                const healthcareWorkerData = healthcareWorkerDocSnap.data();
                // Now, get the user_ref from the healthcare_worker document
                if (
                  healthcareWorkerData.user_ref &&
                  healthcareWorkerData.user_ref instanceof DocumentReference
                ) {
                  const userDocSnap = await getDoc(
                    healthcareWorkerData.user_ref
                  );
                  if (userDocSnap.exists()) {
                    const userData = userDocSnap.data() as {
                      first_name?: string;
                      middle_name?: string;
                      last_name?: string;
                      suffix?: string;
                    };
                    // Construct the full name, handling potential undefined parts
                    const nameParts = [
                      userData.first_name,
                      userData.middle_name,
                      userData.last_name,
                      userData.suffix,
                    ].filter(Boolean);

                    preparedByName =
                      nameParts.join(" ").trim() || "Unknown User";
                  } else {
                    preparedByName = "Unknown User (User record not found)";
                  }
                } else {
                  preparedByName = "Unknown User (User reference missing)";
                }
              } else {
                preparedByName = "Unknown User (HCW record not found)";
              }
            } catch (e) {
              console.error("Error fetching tested_by details:", e);
              preparedByName = "Error fetching name";
            }
          } else if (typeof data.tested_by === "string") {
            // If it's already a string, use it directly
            preparedByName = data.tested_by || "Not specified";
          } else if (data.tested_by) {
            // Fallback if it's an object but not a DocumentReference (e.g. from an older structure)
            console.warn(
              "tested_by is an object but not a DocumentReference:",
              data.tested_by
            );
            preparedByName = "Invalid 'tested_by' format";
          }

          return {
            id: doc.id,
            test_type: data.test_type || "Unknown Test",
            result: data.result || "No result recorded",
            test_date: data.test_date, // This could be a Timestamp object, handled by formatDate
            tested_by: preparedByName, // Now this will be a string with the healthcare worker's full name
            file_upload: data.file_upload || null,
            interpretation: data.interpretation || "",
            notes: data.notes || "",
            status: determineLabResultStatus(data.result, data.test_type),
            created_at: data.created_at || null, // Add created_at for the record
            updated_at: data.updated_at || null, // Add updated_at for the record
            // New fields from enhanced lab results form
            facility_name: data.facility_name || "",
            interpreting_physician: data.interpreting_physician || "",
            medical_technologist_name: data.medical_technologist_name || "",
            medical_technologist_license:
              data.medical_technologist_license || "",
          };
        });

        const results = await Promise.all(resultsPromises); // Await all promises
        setLabResults(results);
      } catch (error) {
        console.error("Error fetching lab results:", error);
        toast({
          title: "Error",
          description: "Failed to load lab results. Please try again.",
          variant: "destructive",
        });
      } finally {
        setLabResultsLoading(false);
      }
    };

    fetchLabResults();
  }, [activeTab, patientId, patient?.tb_code, toast]);

  // Add helper function to determine status based on result
  const determineLabResultStatus = (
    result: string,
    testType: string
  ): "normal" | "abnormal" | "critical" | "pending" => {
    if (!result) return "pending";

    const resultLower = result.toLowerCase();

    // GeneXpert special case
    if (testType === "GeneXpert") {
      if (resultLower.includes("not detected")) return "normal";
      if (
        resultLower.includes("detected") &&
        resultLower.includes("resistance")
      )
        return "critical";
      if (resultLower.includes("detected")) return "abnormal";
      return "pending";
    }

    // Sputum special case
    if (testType === "Sputum") {
      if (resultLower.includes("negative")) return "normal";
      if (resultLower.includes("positive")) return "abnormal";
      return "pending";
    }

    // General case
    if (resultLower.includes("normal") || resultLower.includes("negative"))
      return "normal";
    if (resultLower.includes("abnormal") || resultLower.includes("positive"))
      return "abnormal";
    if (resultLower.includes("critical")) return "critical";

    return "pending";
  };

  useEffect(() => {
    const fetchCheckups = async () => {
      if (activeTab !== "checkups" || !patientId || !patient?.tb_code) return;

      try {
        setCheckupsLoading(true);
        const checkupsCollectionRef = collection(
          db,
          COLLECTIONS.MONTHLY_CHECKUP
        );
        const checkupsQuery = query(
          checkupsCollectionRef,
          where("tb_code", "==", patient.tb_code),
          orderBy("checkup_date", checkupSortOrder)
        );
        const snapshot = await getDocs(checkupsQuery);

        // Use Promise.all to fetch healthcare worker details for each checkup
        const checkupsWithDetails = await Promise.all(
          snapshot.docs.map(async (doc) => {
            const checkupData = doc.data();
            let healthcareWorkerName = "Not specified";

            // If healthcare_worker_ref exists, fetch the name
            if (
              checkupData.healthcare_worker_ref &&
              checkupData.healthcare_worker_ref instanceof DocumentReference
            ) {
              try {
                const hwDocSnap = await getDoc(
                  checkupData.healthcare_worker_ref
                );
                if (hwDocSnap.exists()) {
                  const hwData = hwDocSnap.data();
                  if (
                    hwData.user_ref &&
                    hwData.user_ref instanceof DocumentReference
                  ) {
                    const userDocSnap = await getDoc(hwData.user_ref);
                    if (userDocSnap.exists()) {
                      const userData = userDocSnap.data() as {
                        first_name?: string;
                        last_name?: string;
                      };
                      healthcareWorkerName =
                        `${userData.first_name || ""} ${
                          userData.last_name || ""
                        }`.trim() || "Unknown";
                    }
                  } else if (hwData.first_name || hwData.last_name) {
                    // If first_name or last_name are directly in the healthcare worker document
                    const hwDataTyped = hwData as {
                      first_name?: string;
                      last_name?: string;
                    };
                    healthcareWorkerName = `${hwDataTyped.first_name || ""} ${
                      hwDataTyped.last_name || ""
                    }`.trim();
                  }
                }
              } catch (error) {
                console.error(
                  "Error fetching healthcare worker details:",
                  error
                );
              }
            }

            return {
              id: doc.id,
              ...checkupData,
              healthcare_worker_name: healthcareWorkerName,
            };
          })
        );

        setCheckups(checkupsWithDetails);
      } catch (error) {
        console.error("Error fetching checkups:", error);
        toast({
          title: "Error",
          description: "Failed to load monthly checkups.",
          variant: "destructive",
        });
      } finally {
        setCheckupsLoading(false);
      }
    };

    fetchCheckups();
  }, [activeTab, patientId, patient?.tb_code, toast, checkupSortOrder]);

  // Filter checkups based on search query AND status filter
  const filteredCheckups = useMemo(() => {
    let filtered = checkups;

    // Apply text search filter
    if (checkupSearchQuery.trim()) {
      const query = checkupSearchQuery.toLowerCase();
      filtered = filtered.filter((checkup) => {
        return (
          (checkup.symptom_review &&
            checkup.symptom_review.toLowerCase().includes(query)) ||
          (checkup.physical_exam_notes &&
            checkup.physical_exam_notes.toLowerCase().includes(query)) ||
          (checkup.healthcare_worker_name &&
            checkup.healthcare_worker_name.toLowerCase().includes(query)) ||
          (checkup.notes && checkup.notes.toLowerCase().includes(query)) ||
          formatDate(checkup.checkup_date).toLowerCase().includes(query)
        );
      });
    }

    // Apply status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter((checkup) => checkup.status === statusFilter);
    }

    return filtered;
  }, [checkups, checkupSearchQuery, statusFilter]);

  // Print checkup function
  const handlePrintCheckup = (checkupId: string) => {
    setSelectedCheckupForPrint(checkupId);

    // Add a class to body to help with print styles
    document.body.classList.add("print-checkup-active");

    // Timeout to allow state to update and classes to apply before print dialog
    setTimeout(() => {
      window.print();
      // Reset after print
      setTimeout(() => {
        document.body.classList.remove("print-checkup-active");
        setSelectedCheckupForPrint(null);
      }, 500);
    }, 100);
  };

  useEffect(() => {
    const fetchTreatmentPlans = async () => {
      if (activeTab !== "treatment" || !patientId || !patient?.tb_code) return;

      try {
        setTreatmentsLoading(true);
        const treatmentQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("tb_code", "==", patient.tb_code),
          orderBy("start_date", "desc")
        );

        const snapshot = await getDocs(treatmentQuery);
        const treatmentPlans = snapshot.docs.map((docSnap): TreatmentPlan => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            ...data, // Spread all other data from the document
            phases: [] as TreatmentPhase[], // Initialize phases
          } as TreatmentPlan; // Explicitly cast to TreatmentPlan
        });

        // For each treatment plan, fetch its treatment phases and healthcare worker info
        for (const plan of treatmentPlans) {
          const phasesQuery = query(
            collection(db, COLLECTIONS.TREATMENT_PHASES),
            where(
              "treatment_plan_ref",
              "==",
              doc(db, COLLECTIONS.TREATMENT_PLAN, plan.id)
            ),
            orderBy("phase_number", "asc")
          );

          const phasesSnapshot = await getDocs(phasesQuery);
          plan.phases = phasesSnapshot.docs.map((phaseDoc) => ({
            // Renamed doc to phaseDoc to avoid conflict
            id: phaseDoc.id,
            ...phaseDoc.data(),
          }));

          // Fetch healthcare worker name if reference exists
          if (
            plan.healthcare_worker_ref &&
            plan.healthcare_worker_ref instanceof DocumentReference
          ) {
            try {
              const hcwDoc = await getDoc(plan.healthcare_worker_ref);
              if (hcwDoc.exists()) {
                const hcwData = hcwDoc.data();
                // Ensure user_ref exists and is a DocumentReference
                const userRefFromHcw = hcwData?.user_ref; // Use optional chaining for safety
                if (
                  userRefFromHcw &&
                  userRefFromHcw instanceof DocumentReference
                ) {
                  // Check its type
                  const userDoc = await getDoc(userRefFromHcw); // Now use it
                  if (userDoc.exists()) {
                    const userData = userDoc.data() as {
                      first_name?: string;
                      middle_name?: string;
                      last_name?: string;
                      suffix?: string;
                    };
                    // Construct the full name, handling potential undefined parts and extra spaces
                    const nameParts = [
                      userData.first_name,
                      userData.middle_name,
                      userData.last_name,
                      userData.suffix,
                    ].filter(Boolean);

                    plan.prescribed_by =
                      nameParts.join(" ").trim() || "Unnamed User";
                  } else {
                    plan.prescribed_by = "Prescriber user record not found";
                  }
                } else {
                  plan.prescribed_by =
                    "Prescriber user reference missing/invalid in HCW record";
                }
              } else {
                plan.prescribed_by =
                  "Prescribing healthcare worker record not found";
              }
            } catch (error) {
              console.error(
                "Error fetching healthcare worker details for plan:",
                plan.id,
                error
              );
              plan.prescribed_by = "Error fetching prescriber details";
            }
          } else if (plan.healthcare_worker_ref) {
            plan.prescribed_by = "Invalid HCW reference format";
            console.warn(
              "Invalid healthcare_worker_ref format for plan:",
              plan.id,
              plan.healthcare_worker_ref
            );
          } else {
            plan.prescribed_by = "Prescriber not assigned";
          }
        }

        setTreatments(treatmentPlans);
      } catch (error) {
        console.error("Error fetching treatment plans:", error);
        toast({
          title: "Error",
          description: "Failed to load treatment plans. Please try again.",
          variant: "destructive",
        });
      } finally {
        setTreatmentsLoading(false);
      }
    };

    fetchTreatmentPlans();
  }, [activeTab, patientId, patient?.tb_code, toast]);

  // Fetch screening data when tab is active
  useEffect(() => {
    const fetchScreenings = async () => {
      if (activeTab !== "screening" || !patientId) return;

      try {
        setScreeningsLoading(true);
        const fetchedScreenings = await screeningService.getScreeningByPatient(
          patientId
        );

        // Process screening data to include healthcare worker names
        const screeningsWithDetails = await Promise.all(
          fetchedScreenings.map(async (screening: any) => {
            let healthcareWorkerName = "Not specified";

            // If healthcare_worker_ref exists, fetch the name
            if (
              screening.healthcare_worker_ref &&
              screening.healthcare_worker_ref instanceof DocumentReference
            ) {
              try {
                const hwDocSnap = await getDoc(screening.healthcare_worker_ref);
                if (hwDocSnap.exists()) {
                  const hwData = hwDocSnap.data() as {
                    user_ref?: DocumentReference;
                    first_name?: string;
                    last_name?: string;
                  };
                  if (
                    hwData.user_ref &&
                    hwData.user_ref instanceof DocumentReference
                  ) {
                    const userDocSnap = await getDoc(hwData.user_ref);
                    if (userDocSnap.exists()) {
                      const userData = userDocSnap.data() as {
                        first_name?: string;
                        last_name?: string;
                      };
                      healthcareWorkerName =
                        `${userData.first_name || ""} ${
                          userData.last_name || ""
                        }`.trim() || "Unknown";
                    }
                  }
                }
              } catch (error) {
                console.error(
                  "Error fetching healthcare worker details:",
                  error
                );
              }
            }

            return {
              ...screening,
              healthcare_worker_name: healthcareWorkerName,
            };
          })
        );

        setScreenings(screeningsWithDetails);
      } catch (error) {
        console.error("Error fetching screenings:", error);
        toast({
          title: "Error",
          description: "Failed to load screening records. Please try again.",
          variant: "destructive",
        });
      } finally {
        setScreeningsLoading(false);
      }
    };

    fetchScreenings();
  }, [activeTab, patientId, toast]);

  // Fetch notifications when tab is active
  useEffect(() => {
    const fetchNotifications = async () => {
      if (activeTab !== "notifications" || !patientId) return;

      try {
        setNotificationsLoading(true);
        const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        const notificationsQuery = query(
          collection(db, COLLECTIONS.PATIENT_NOTIFICATIONS),
          where("patient_ref", "==", patientDocRef),
          orderBy("created_at", "desc")
        );

        const snapshot = await getDocs(notificationsQuery);
        const fetchedNotifications = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<PatientNotification, "id">),
        }));

        setNotifications(fetchedNotifications);
      } catch (error) {
        console.error("Error fetching patient notifications:", error);
        toast({
          title: "Error",
          description:
            "Failed to load patient notifications. Please try again.",
          variant: "destructive",
        });
      } finally {
        setNotificationsLoading(false);
      }
    };

    fetchNotifications();
  }, [activeTab, patientId, toast]);

  // Add toggle functions to handle item expansion

  const toggleCheckup = (id: string) => {
    setOpenCheckups((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleScreening = (id: string) => {
    setOpenScreenings((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleCheckupSortOrder = () => {
    setCheckupSortOrder((prevOrder) => (prevOrder === "asc" ? "desc" : "asc"));
  };

  // Format timestamp for display
  const formatTimestamp = (timestamp: Timestamp) => {
    if (!timestamp || typeof timestamp.toDate !== "function") {
      return "Invalid date";
    }
    return timestamp.toDate().toLocaleString(); // Adjust format as needed
  };

  // Helper function to check if URL is an image
  const isImageUrl = (url: string): boolean => {
    return /\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?.*)?$/i.test(url);
  };

  // Fetch weights when tab is active
  useEffect(() => {
    const fetchWeights = async () => {
      if (activeTab !== "weights" || !patientId) return;

      try {
        setWeightsLoading(true);
        const weightsQuery = query(
          collection(db, COLLECTIONS.PATIENT_WEIGHTS),
          where("patient_ref", "==", doc(db, COLLECTIONS.PATIENTS, patientId)),
          orderBy("created_at", "asc")
        );

        const snapshot = await getDocs(weightsQuery);
        const fetchedWeights = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        setWeights(fetchedWeights);
      } catch (error) {
        console.error("Error fetching patient weights:", error);
        toast({
          title: "Error",
          description: "Failed to load patient weights. Please try again.",
          variant: "destructive",
        });
      } finally {
        setWeightsLoading(false);
      }
    };

    fetchWeights();
  }, [activeTab, patientId, toast]);

  // Generate AI analysis of weight changes
  const generateWeightAnalysis = async (
    weights: WeightRecord[],
    patientData: Patient
  ) => {
    if (weights.length < 2) {
      console.log(
        "Insufficient weight records for AI analysis. Need at least 2 records."
      );
      return;
    }

    try {
      setWeightAnalysisLoading(true);

      // Sort weights chronologically for analysis
      const sortedWeights = [...weights].sort(
        (a, b) => a.created_at.seconds - b.created_at.seconds
      );

      // Prepare weight data for analysis
      const weightSummary = sortedWeights.map((record) => {
        return {
          weight: record.weight,
          date: format(record.created_at.toDate(), "MMM d, yyyy"),
          daysSinceStart: Math.floor(
            (record.created_at.seconds - sortedWeights[0].created_at.seconds) /
              (24 * 60 * 60)
          ),
        };
      });

      const initialWeight = sortedWeights[0]?.weight;
      const currentWeight = sortedWeights[sortedWeights.length - 1]?.weight;
      const weightChange = currentWeight - initialWeight;
      const treatmentDuration = Math.floor(
        (sortedWeights[sortedWeights.length - 1]?.created_at.seconds -
          sortedWeights[0]?.created_at.seconds) /
          (24 * 60 * 60)
      );

      // Improved prompt for better formatting and structure
      const prompt = `Analyze this TB patient's weight progression and provide a concisely formatted clinical assessment. Follow these STRICT OUTPUT FORMAT RULES:

Patient Information:
- Name: ${patientData.first_name} ${patientData.last_name}
- TB Code: ${patientData.tb_code}
- Gender: ${patientData.sex}
- Patient Type: ${patientData.patient_type}
- Treatment Duration: ${treatmentDuration} days

Weight Records (chronological order):
${weightSummary
  .map((w) => `- ${w.date}: ${w.weight}kg (Day ${w.daysSinceStart})`)
  .join("\n")}

Key Metrics:
- Initial Weight: ${initialWeight}kg
- Current Weight: ${currentWeight}kg
- Total Weight Change: ${weightChange > 0 ? "+" : ""}${weightChange.toFixed(
        1
      )}kg
- Treatment Duration: ${treatmentDuration} days

OUTPUT FORMAT REQUIREMENTS:
1. Structure your analysis using these EXACT section headers:
   • WEIGHT TREND SUMMARY
   • CLINICAL SIGNIFICANCE
   • NUTRITIONAL ASSESSMENT
   • TREATMENT RESPONSE
   • RECOMMENDATIONS

2. For each section:
   • Use clear bullet points (not paragraphs)
   • Keep each bullet point concise (15 words or less when possible)
   • Highlight critical insights in **bold**
   • Use clinical terminology appropriate for healthcare professionals
   • Include specific numeric values where relevant

3. For the RECOMMENDATIONS section:
   • List specific, actionable recommendations
   • Prioritize them in order of clinical importance
   • Include timeframes where appropriate

4. DO NOT include:
   • Any additional section titles beyond those specified
   • Long paragraphs of text
   • Introductory or concluding statements
   • Repeated patient information already provided

Remember: A healthcare provider needs to quickly scan this information, so clarity and brevity are essential.`;

      const response = await createGroqChatCompletion({
        model: "llama3-8b-8192",
        messages: [
          {
            role: "system",
            content:
              "You are an experienced tuberculosis specialist and nutritionist with expertise in TB treatment monitoring. Provide precise, evidence-based analysis focusing on weight changes as a clinical indicator. Format your response with clear sections, bullet points, and highlighted critical insights.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      });

      setWeightAnalysis(
        response.choices[0]?.message?.content || "Analysis unavailable"
      );
    } catch (error) {
      console.error("Error generating weight analysis:", error);
      setWeightAnalysis(
        "Unable to generate weight analysis at this time. Please try again later."
      );
    } finally {
      setWeightAnalysisLoading(false);
    }
  };

  // First, let's fix the formatAnalysisText function to properly handle objects and JSX elements
  const formatAnalysisText = (text: string) => {
    if (!text) return "";

    // Split by major sections (these should match the headers requested in the prompt)
    const sections = [
      "WEIGHT TREND SUMMARY",
      "CLINICAL SIGNIFICANCE",
      "NUTRITIONAL ASSESSMENT",
      "TREATMENT RESPONSE",
      "RECOMMENDATIONS",
    ];

    // Add a color mapping for section headers to improve visual hierarchy
    const sectionColors: Record<string, string> = {
      "WEIGHT TREND SUMMARY": "text-blue-700",
      "CLINICAL SIGNIFICANCE": "text-emerald-700",
      "NUTRITIONAL ASSESSMENT": "text-amber-700",
      "TREATMENT RESPONSE": "text-purple-700",
      RECOMMENDATIONS: "text-red-700",
    };

    // Process text line by line
    const lines = text.split("\n");
    const formattedSections: JSX.Element[] = [];

    let currentSection = "";
    let currentSectionLines: string[] = [];

    // Group lines by section
    lines.forEach((line) => {
      const trimmedLine = line.trim();
      if (!trimmedLine) return;

      // Check if this is a section header
      const matchedSection = sections.find((section) =>
        trimmedLine.toUpperCase().includes(section)
      );

      if (matchedSection) {
        // If we have content from a previous section, add it
        if (currentSection && currentSectionLines.length > 0) {
          formattedSections.push(
            createSectionElement(
              currentSection,
              currentSectionLines,
              sectionColors
            )
          );
          currentSectionLines = [];
        }
        currentSection = matchedSection;
      } else if (currentSection) {
        // Add content to current section
        currentSectionLines.push(trimmedLine);
      }
    });

    // Add the last section if it exists
    if (currentSection && currentSectionLines.length > 0) {
      formattedSections.push(
        createSectionElement(currentSection, currentSectionLines, sectionColors)
      );
    }

    return formattedSections.length > 0 ? (
      <div className="space-y-4">{formattedSections}</div>
    ) : (
      <p className="text-sm text-muted-foreground">{text}</p>
    );
  };

  // Helper function to create a section element
  const createSectionElement = (
    sectionTitle: string,
    lines: string[],
    sectionColors: Record<string, string>
  ): JSX.Element => {
    // Get the appropriate icon for the section
    const sectionIcon = () => {
      switch (sectionTitle) {
        case "WEIGHT TREND SUMMARY":
          return <LineChart className="h-4 w-4" />;
        case "CLINICAL SIGNIFICANCE":
          return <Stethoscope className="h-4 w-4" />;
        case "NUTRITIONAL ASSESSMENT":
          return <Apple className="h-4 w-4" />;
        case "TREATMENT RESPONSE":
          return <Activity className="h-4 w-4" />;
        case "RECOMMENDATIONS":
          return <ClipboardList className="h-4 w-4" />;
        default:
          return null;
      }
    };

    // Process bullet points and format content
    const bulletItems = lines.map((line, index) => {
      // Check if line is a bullet point
      if (
        line.startsWith("•") ||
        line.startsWith("-") ||
        line.startsWith("*")
      ) {
        const bulletContent = line.substring(1).trim();

        // Process bold highlights (text between ** **)
        const parts = bulletContent.split(/(\*\*.*?\*\*)/g);
        const processedContent = parts.map((part, i) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={i} className="font-semibold text-foreground">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return part;
        });

        return (
          <div
            key={`bullet-${index}`}
            className="flex items-baseline gap-2 mb-1.5"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5 ${
                sectionColors[sectionTitle] || "bg-primary"
              }`}
            ></span>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {processedContent}
            </p>
          </div>
        );
      } else {
        // Regular text that's not a bullet point
        return (
          <p
            key={`text-${index}`}
            className="text-sm text-muted-foreground ml-3.5 mb-1.5"
          >
            {line}
          </p>
        );
      }
    });

    return (
      <div key={`section-${sectionTitle}`} className="mb-5">
        <h4
          className={`text-base font-semibold ${
            sectionColors[sectionTitle] || "text-foreground"
          } mb-2 flex items-center gap-2`}
        >
          {sectionIcon()}
          {sectionTitle}
        </h4>
        <div className="space-y-1 ml-1">{bulletItems}</div>
      </div>
    );
  };

  // Fetch weight analysis when weights are available
  useEffect(() => {
    const fetchWeightAnalysis = async () => {
      if (weights.length === 0 || !patient) return;

      try {
        // Generate AI analysis only if we have sufficient weight data (at least 2 records for meaningful analysis)
        if (weights.length >= 2) {
          await generateWeightAnalysis(weights, patient);
        } else if (weights.length === 1) {
          setWeightAnalysis(
            "Insufficient data for comprehensive analysis. At least 2 weight measurements are required to generate meaningful insights about weight trends and treatment progress. Please record additional weight measurements during monthly checkups."
          );
        } else {
          setWeightAnalysis("");
        }
      } catch (error) {
        console.error("Error analyzing weight changes:", error);
        toast({
          title: "Error",
          description: "Failed to analyze weight changes. Please try again.",
          variant: "destructive",
        });
      }
    };

    fetchWeightAnalysis();
  }, [weights, patient, toast]);

  // Loading skeleton component
  const LoadingSkeleton = () => (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-[250px]" />
          <Skeleton className="h-4 w-[200px]" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-[140px]" />
            </CardHeader>
            <CardContent className="space-y-4">
              {[1, 2, 3, 4].map((j) => (
                <Skeleton key={j} className="h-4 w-full" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );

  // Error state component
  const ErrorState = ({ message }: { message: string }) => (
    <Alert variant="destructive" className="my-6">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Error</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
      <Button
        variant="outline"
        size="sm"
        onClick={() => refetchPatient()}
        className="mt-2"
      >
        Try Again
      </Button>
    </Alert>
  );

  if (authLoading) {
    return (
      <div className="container mx-auto py-6">
        <LoadingSkeleton />
      </div>
    );
  }

  if (!canAccess) {
    return (
      <AccessDenied
        message="You don't have permission to view this patient's details."
        showBackButton={true}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto py-6">
        <LoadingSkeleton />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="container mx-auto py-6">
        <ErrorState
          message={
            error?.message ||
            "Failed to load patient details. Please try again."
          }
        />
      </div>
    );
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <div className="container mx-auto py-3 sm:py-4 lg:py-6 px-3 sm:px-4 lg:px-6">
        {/* Display banner if patient is deceased */}
        {patient && <DeceasedPatientBanner patient={patient} />}

        {/* Display banner if patient has DR TB (Assuming DrTbStatusBanner component exists from previous suggestions) */}
        {/* {patient && <DrTbStatusBanner patient={patient} />} */}

        {/* Header with back button - Enhanced mobile responsiveness */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-4 sm:mb-6 gap-3 lg:gap-0">
          <div className="flex items-start sm:items-center w-full lg:w-auto">
            <Button
              variant="outline"
              size="icon"
              className="mr-3 sm:mr-4 flex-shrink-0 mt-1 sm:mt-0"
              onClick={() => navigate(-1)}
              aria-label="Go back"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold flex flex-col sm:flex-row sm:items-center gap-2">
                <span>Patient Details</span>
                {patient?.tb_code && (
                  <Badge variant="outline" className="w-fit">
                    {patient.tb_code}
                  </Badge>
                )}
              </h1>
              {patient && (
                <>
                  <p className="text-muted-foreground text-sm sm:text-base mt-1">
                    {[
                      patient.first_name,
                      patient.middle_name,
                      patient.last_name,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  </p>

                  {/* Prominent Patient Status Display - Enhanced mobile layout */}
                  <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="font-medium text-sm">Status:</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          patient.status === "deceased"
                            ? "destructive"
                            : patient.status === "transferred" ||
                              patient.status === "lost_to_followup"
                            ? "outline"
                            : "default"
                        }
                        className={
                          patient.status === "active"
                            ? "bg-green-100 text-green-800 hover:bg-green-200"
                            : patient.status === "deceased"
                            ? "bg-red-100 text-red-800 hover:bg-red-200"
                            : patient.status === "transferred"
                            ? "bg-blue-100 text-blue-800 hover:bg-blue-200"
                            : patient.status === "lost_to_followup"
                            ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                            : patient.status === "cured"
                            ? "bg-green-800 text-green-50 hover:bg-green-500/90"
                            : ""
                        }
                      >
                        {patient.status
                          ? patient.status.replace(/_/g, " ").toUpperCase()
                          : "ACTIVE"}
                      </Badge>

                      {patient.ds_tb_status === "dr_tb_detected" && (
                        <Badge
                          variant="outline"
                          className="bg-amber-100 text-amber-800 border-amber-300"
                        >
                          <ShieldAlert className="h-3 w-3 mr-1" />
                          DR-TB DETECTED
                        </Badge>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Action buttons with enhanced mobile responsiveness */}
          {patientId && (
            <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto mt-3 lg:mt-0">
              <Button
                variant="outline"
                onClick={() =>
                  navigate(`/dashboard/patient-progress/${patientId}`)
                }
                className="flex items-center justify-center w-full sm:w-auto"
                aria-label="View Patient Progress"
              >
                <LineChart className="h-4 w-4 mr-2" />
                Patient Progress
              </Button>

              {patient &&
                !patient.date_of_death &&
                patient.status !== "deceased" && (
                  <div className="w-full sm:w-auto">
                    <MarkDeceasedButton
                      patient={patient as Patient}
                      onSuccess={refetchPatient}
                    />
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Content tabs with enhanced mobile responsiveness */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          {/* Mobile-first tab navigation */}
          <div className="w-full mb-4">
            <TabsList className="hidden sm:grid w-full grid-cols-8">
              <TabsTrigger value="info" className="text-xs lg:text-sm">
                Information
              </TabsTrigger>
              <TabsTrigger value="treatment" className="text-xs lg:text-sm">
                Treatment
              </TabsTrigger>
              <TabsTrigger value="screening" className="text-xs lg:text-sm">
                Screening
              </TabsTrigger>
              <TabsTrigger value="lab" className="text-xs lg:text-sm">
                Lab Results
              </TabsTrigger>
              <TabsTrigger value="checkups" className="text-xs lg:text-sm">
                Checkups
              </TabsTrigger>
              <TabsTrigger value="weights" className="text-xs lg:text-sm">
                Weight
              </TabsTrigger>
              <TabsTrigger value="rewards" className="text-xs lg:text-sm">
                Rank
              </TabsTrigger>
              <TabsTrigger value="notifications" className="text-xs lg:text-sm">
                Notifications
              </TabsTrigger>
            </TabsList>

            {/* Mobile scrollable tabs */}
            <div className="sm:hidden overflow-x-auto">
              <TabsList className="flex w-max min-w-full space-x-1 p-1">
                <TabsTrigger value="info" className="text-xs whitespace-nowrap">
                  Info
                </TabsTrigger>
                <TabsTrigger
                  value="treatment"
                  className="text-xs whitespace-nowrap"
                >
                  Treatment
                </TabsTrigger>
                <TabsTrigger
                  value="screening"
                  className="text-xs whitespace-nowrap"
                >
                  Screening
                </TabsTrigger>
                <TabsTrigger value="lab" className="text-xs whitespace-nowrap">
                  Lab
                </TabsTrigger>
                <TabsTrigger
                  value="checkups"
                  className="text-xs whitespace-nowrap"
                >
                  Checkups
                </TabsTrigger>
                <TabsTrigger
                  value="weights"
                  className="text-xs whitespace-nowrap"
                >
                  Weight
                </TabsTrigger>
                <TabsTrigger
                  value="rewards"
                  className="text-xs whitespace-nowrap"
                >
                  Rank
                </TabsTrigger>
                <TabsTrigger
                  value="notifications"
                  className="text-xs whitespace-nowrap"
                >
                  Alerts
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

          {/* Patient Information Tab */}
          <TabsContent value="info">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 lg:gap-8">
              {/* Personal Information */}
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md p-4 sm:p-6">
                  <CardTitle className="flex items-center text-base sm:text-lg gap-2">
                    <User className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    <span>Personal Information</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 sm:space-y-5 p-4 sm:p-6">
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Full Name
                    </p>
                    <p className="text-sm sm:text-base font-medium break-words">
                      {patient?.first_name || "N/A"}{" "}
                      {patient?.middle_name || ""} {patient?.last_name || "N/A"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Patient Type
                    </p>
                    <p className="capitalize text-sm sm:text-base">
                      {patient?.patient_type || "Not specified"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Gender
                    </p>
                    <p className="capitalize text-sm sm:text-base">
                      {patient?.sex || "Not specified"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Birth Date
                    </p>
                    <p className="text-sm sm:text-base">
                      {patient?.birth_date
                        ? formatDate(patient.birth_date)
                        : "Not provided"}
                    </p>
                  </div>
                </CardContent>
              </Card>
              {/* Contact Information */}
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md p-4 sm:p-6">
                  <CardTitle className="flex items-center text-base sm:text-lg gap-2">
                    <Phone className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    <span>Contact Information</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 sm:space-y-5 p-4 sm:p-6">
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Phone Number
                    </p>
                    <p className="text-sm sm:text-base break-words">
                      {patient?.contact_number || "Not provided"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Email Address
                    </p>
                    <p className="text-sm sm:text-base break-words">
                      {patient?.email_address || "Not provided"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Address
                    </p>
                    <p className="text-sm sm:text-base break-words">
                      {formatAddress(patient)}
                    </p>
                  </div>
                </CardContent>
              </Card>
              {/* Patient TB Information */}
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md p-4 sm:p-6">
                  <CardTitle className="flex items-center text-base sm:text-lg gap-2">
                    <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    <span>TB Information</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 sm:space-y-5 p-4 sm:p-6">
                  {patient?.ds_tb_status === "dr_tb_detected" && (
                    <Alert variant="destructive" className="mb-4">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Drug-Resistant TB Detected</AlertTitle>
                      <AlertDescription className="space-y-2">
                        <div>
                          <strong>Status:</strong>{" "}
                          {patient.ds_tb_status
                            .replace(/_/g, " ")
                            .toUpperCase()}
                        </div>
                        {patient.referral_status && (
                          <div>
                            <strong>Referral:</strong>{" "}
                            {patient.referral_status.replace(/_/g, " ")}
                          </div>
                        )}
                        <div className="mt-2">
                          This patient requires specialized DR-TB treatment
                          protocol.
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      TB Code
                    </p>
                    <p className="text-base">
                      {patient?.tb_code || "Not assigned"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Experience Points
                    </p>
                    <p className="text-base">{patient?.experience || 0}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      Registration Date
                    </p>
                    <p className="text-base">
                      {patient?.created_at
                        ? formatDate(patient.created_at)
                        : "Not recorded"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Treatment History Tab */}
          <TabsContent value="treatment">
            <Card className="shadow-md border-2 border-primary/10">
              <CardHeader className="bg-primary/5 rounded-t-md">
                <CardTitle className="flex items-center text-lg gap-2">
                  <Pill className="h-5 w-5 text-primary" />
                  <span>Treatment History</span>
                </CardTitle>
                <CardDescription>
                  TB treatment plans and regimens
                </CardDescription>
              </CardHeader>
              <CardContent className="py-6">
                {treatments.some((t) =>
                  t.regimen_ref?.id.includes("dr_tb")
                ) && (
                  <Alert variant="warning" className="mb-4">
                    <Pill className="h-4 w-4" />
                    <AlertTitle>DR-TB Treatment Regimen</AlertTitle>
                    <AlertDescription>
                      This treatment plan follows drug-resistant TB protocols
                      with specialized medications.
                    </AlertDescription>
                  </Alert>
                )}
                {treatmentsLoading ? (
                  <div className="space-y-4">
                    {[1, 2].map((i) => (
                      <Skeleton key={i} className="h-32 w-full rounded-md" />
                    ))}
                  </div>
                ) : treatments.length > 0 ? (
                  <div className="space-y-6">
                    {treatments.map((treatment) => {
                      const isOpen = true; // Always expanded

                      const getStatusColor = (
                        status: string | undefined
                      ): string => {
                        switch (status?.toLowerCase()) {
                          case "ongoing":
                            return "bg-blue-50 border-blue-100";
                          case "completed":
                            return "bg-green-50 border-green-100";
                          case "abandoned":
                            return "bg-red-50 border-red-100";
                          case "failed":
                            return "bg-amber-50 border-amber-100";
                          default:
                            return "bg-gray-50 border-gray-100";
                        }
                      };

                      const getStatusBadge = (
                        status: string | undefined
                      ):
                        | "default"
                        | "destructive"
                        | "outline"
                        | "secondary"
                        | "success" => {
                        switch (status?.toLowerCase()) {
                          case "ongoing":
                            return "default";
                          case "completed":
                            return "success";
                          case "abandoned":
                          case "failed":
                            return "destructive";
                          default:
                            return "outline";
                        }
                      };

                      return (
                        <div
                          key={treatment.id}
                          className={`border rounded-md overflow-hidden shadow-sm transition-all duration-200 ${
                            isOpen ? "ring-2 ring-primary/30" : ""
                          }`}
                        >
                          <div
                            className={`p-4 flex justify-between items-center gap-4 ${getStatusColor(
                              treatment.status
                            )}`}
                          >
                            <div className="flex flex-col gap-1 flex-1">
                              <h3 className="font-medium flex items-center gap-2">
                                Treatment Plan
                                {treatment.status && (
                                  <Badge
                                    className="ml-2"
                                    variant={getStatusBadge(treatment.status)}
                                  >
                                    {treatment.status.charAt(0).toUpperCase() +
                                      treatment.status.slice(1)}
                                  </Badge>
                                )}
                              </h3>
                              <div className="flex flex-wrap gap-4 mt-1 text-sm text-muted-foreground">
                                {treatment.start_date && (
                                  <span>
                                    Started: {formatDate(treatment.start_date)}
                                  </span>
                                )}
                                {treatment.end_date && (
                                  <span>
                                    Expected end:{" "}
                                    {formatDate(treatment.end_date)}
                                  </span>
                                )}
                                {treatment.regimen_ref && (
                                  <span className="font-medium">
                                    Regimen:{" "}
                                    {typeof treatment.regimen_ref ===
                                      "object" && treatment.regimen_ref.id
                                      ? treatment.regimen_ref.id
                                          .split("/")
                                          .pop()
                                          ?.replace(/_/g, " ")
                                          .toUpperCase() || "Standard"
                                      : "Standard"}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button size="sm" variant="outline" asChild>
                                <Link
                                  to={`/dashboard/treatment-plans/view/${treatment.id}`}
                                >
                                  View Details
                                </Link>
                              </Button>
                            </div>
                          </div>
                          {isOpen && (
                            <div className="bg-white p-4 border-t">
                              {/* Treatment phases section */}
                              {treatment.phases &&
                              treatment.phases.length > 0 ? (
                                <div className="mt-2">
                                  <h4 className="text-sm font-semibold mb-3 text-primary">
                                    Treatment Phases
                                  </h4>
                                  <div className="space-y-3">
                                    {/* Sort phases to ensure Continuation is always at the bottom */}
                                    {[...treatment.phases]
                                      .sort((a, b) => {
                                        // Always put Continuation phase at the bottom
                                        if (a.phase_name === "Continuation")
                                          return 1;
                                        if (b.phase_name === "Continuation")
                                          return -1;
                                        // Otherwise maintain the original order or sort by phase_number
                                        return (
                                          (a.phase_number || 0) -
                                          (b.phase_number || 0)
                                        );
                                      })
                                      .map((phase, index) => (
                                        <div
                                          key={phase.id}
                                          className={`p-3 rounded-md border flex flex-col gap-1 ${
                                            phase.treatment_status ===
                                            "Completed"
                                              ? "border-green-100 bg-green-50"
                                              : phase.treatment_status ===
                                                "Ongoing"
                                              ? "border-blue-100 bg-blue-50"
                                              : "border-gray-100 bg-gray-50"
                                          }`}
                                        >
                                          <div className="flex justify-between items-center">
                                            <div className="font-medium flex items-center gap-2">
                                              {phase.phase_name
                                                ? phase.phase_name
                                                    .split("_")
                                                    .map(
                                                      (word) =>
                                                        word
                                                          .charAt(0)
                                                          .toUpperCase() +
                                                        word
                                                          .slice(1)
                                                          .toLowerCase()
                                                    )
                                                    .join(" ")
                                                : `Phase ${
                                                    phase.phase_number ||
                                                    index + 1
                                                  }`}
                                              {phase.treatment_status && (
                                                <Badge
                                                  className="ml-2"
                                                  variant={
                                                    phase.treatment_status ===
                                                    "Completed"
                                                      ? "outline"
                                                      : phase.treatment_status ===
                                                        "Ongoing"
                                                      ? "default"
                                                      : "secondary"
                                                  }
                                                >
                                                  {phase.treatment_status}
                                                </Badge>
                                              )}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              {phase.start_date &&
                                                phase.end_date && (
                                                  <span>
                                                    {formatDate(
                                                      phase.start_date
                                                    )}{" "}
                                                    -{" "}
                                                    {formatDate(phase.end_date)}
                                                  </span>
                                                )}
                                            </div>
                                          </div>
                                          {phase.description && (
                                            <p className="text-sm mt-1 text-muted-foreground">
                                              {phase.description}
                                            </p>
                                          )}
                                          {phase.outcome && (
                                            <div className="mt-1 text-sm">
                                              <span className="font-medium">
                                                Outcome:
                                              </span>{" "}
                                              {phase.outcome
                                                .replace(/_/g, " ")
                                                .replace(/\b\w/g, (c) =>
                                                  c.toUpperCase()
                                                )}
                                              {phase.outcome_definition && (
                                                <p className="text-xs text-muted-foreground mt-1">
                                                  {phase.outcome_definition}
                                                </p>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              ) : (
                                <p className="text-sm text-muted-foreground italic">
                                  No treatment phases recorded yet
                                </p>
                              )}
                              {/* Notes section */}
                              {treatment.notes && (
                                <div className="mt-4 pt-4 border-t">
                                  <h4 className="text-sm font-semibold mb-2 text-primary">
                                    Notes
                                  </h4>
                                  <p className="text-sm bg-muted/30 p-3 rounded-md break-words whitespace-pre-wrap">
                                    {treatment.notes}
                                  </p>
                                </div>
                              )}
                              {/* Prepared by and Prescribed by section */}
                              <div className="mt-4 pt-3 border-t border-dashed space-y-3">
                                <div className="flex items-center justify-between">
                                  <h5 className="text-xs font-medium text-primary uppercase tracking-wide">
                                    Treatment Authorization
                                  </h5>
                                  <Dialog
                                    open={showInfoGuide}
                                    onOpenChange={setShowInfoGuide}
                                  >
                                    <DialogTrigger asChild>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-6 text-xs px-2 text-primary border-primary/20 hover:bg-primary/10"
                                      >
                                        <Info className="h-3 w-3 mr-1" />
                                        Guide
                                      </Button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-lg">
                                      <DialogHeader>
                                        <DialogTitle className="flex items-center gap-2 text-lg">
                                          <Info className="h-5 w-5 text-primary" />
                                          Treatment Authorization Guide
                                        </DialogTitle>
                                        <div className="text-sm text-muted-foreground mt-2">
                                          Understanding the different roles in
                                          TB treatment authorization and
                                          documentation
                                        </div>
                                      </DialogHeader>
                                      <div className="space-y-4 text-sm">
                                        <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                                          <div className="flex items-center gap-2 mb-3">
                                            <UserCheck className="h-5 w-5 text-blue-600" />
                                            <span className="font-semibold text-blue-900 text-base">
                                              Prepared By
                                            </span>
                                          </div>
                                          <p className="text-blue-800 text-sm leading-relaxed">
                                            The healthcare worker who created,
                                            documented, and entered this
                                            treatment plan into the system. This
                                            person is responsible for the
                                            administrative setup and data entry
                                            of the treatment protocol.
                                          </p>
                                        </div>
                                        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                                          <div className="flex items-center gap-2 mb-3">
                                            <UserPlus className="h-5 w-5 text-green-600" />
                                            <span className="font-semibold text-green-900 text-base">
                                              Prescribed By
                                            </span>
                                          </div>
                                          <p className="text-green-800 text-sm leading-relaxed">
                                            The licensed physician, medical
                                            doctor, or authorized healthcare
                                            provider who has the medical
                                            authority to prescribe and authorize
                                            this specific TB treatment regimen
                                            for the patient.
                                          </p>
                                        </div>
                                        <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                                          <div className="flex items-center gap-2 mb-3">
                                            <FileText className="h-5 w-5 text-amber-600" />
                                            <span className="font-semibold text-amber-900 text-base">
                                              Prescription Proof
                                            </span>
                                          </div>
                                          <p className="text-amber-800 text-sm leading-relaxed">
                                            Official prescription document,
                                            medical order, or written proof of
                                            treatment authorization from the
                                            prescribing physician. This serves
                                            as legal documentation of the
                                            treatment approval.
                                          </p>
                                        </div>
                                      </div>
                                    </DialogContent>
                                  </Dialog>
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                                    <span>
                                      Prepared by:{" "}
                                      <span className="font-medium text-foreground">
                                        {treatment?.prescribed_by
                                          ? typeof treatment.prescribed_by ===
                                            "string"
                                            ? treatment.prescribed_by
                                            : Array.isArray(
                                                treatment.prescribed_by
                                              )
                                            ? treatment.prescribed_by.join(" ")
                                            : treatment.prescribed_by
                                          : "Not specified"}
                                      </span>
                                    </span>
                                  </div>

                                  {treatment?.prescribed_by_name && (
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                      <UserPlus className="h-3.5 w-3.5 text-green-600" />
                                      <span>
                                        Prescribed by:{" "}
                                        <span className="font-medium text-foreground">
                                          {treatment.prescribed_by_name}
                                        </span>
                                      </span>
                                    </div>
                                  )}

                                  {treatment?.prescription_proof_url && (
                                    <div className="flex items-start gap-2">
                                      <FileText className="h-3.5 w-3.5 text-amber-600 mt-0.5 flex-shrink-0" />
                                      <div className="flex items-start gap-3">
                                        {isImageUrl(
                                          treatment.prescription_proof_url
                                        ) ? (
                                          <div className="flex items-start gap-2">
                                            <div className="relative group">
                                              <img
                                                src={
                                                  treatment.prescription_proof_url
                                                }
                                                alt="Prescription proof thumbnail"
                                                className="w-12 h-12 object-cover rounded border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow"
                                                onClick={() =>
                                                  window.open(
                                                    treatment.prescription_proof_url,
                                                    "_blank"
                                                  )
                                                }
                                                onError={(e) => {
                                                  const target =
                                                    e.target as HTMLImageElement;
                                                  target.style.display = "none";
                                                  const fallback =
                                                    document.createElement(
                                                      "div"
                                                    );
                                                  fallback.className =
                                                    "w-12 h-12 bg-muted rounded border border-gray-200 flex items-center justify-center";
                                                  fallback.innerHTML =
                                                    '<svg class="h-6 w-6 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.996-.833-2.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"></path></svg>';
                                                  target.parentNode?.appendChild(
                                                    fallback
                                                  );
                                                }}
                                              />
                                              <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-10 rounded transition-all duration-200 flex items-center justify-center">
                                                <Eye className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                              </div>
                                            </div>
                                            <div className="flex flex-col gap-1">
                                              <span className="text-xs text-muted-foreground">
                                                Prescription Image
                                              </span>
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-6 text-xs px-2"
                                                onClick={() =>
                                                  window.open(
                                                    treatment.prescription_proof_url,
                                                    "_blank"
                                                  )
                                                }
                                              >
                                                <Eye className="h-3 w-3 mr-1" />
                                                View
                                              </Button>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="flex items-center gap-2">
                                            <span className="text-xs text-muted-foreground">
                                              Prescription Document
                                            </span>
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              className="h-6 text-xs px-2"
                                              asChild
                                            >
                                              <a
                                                href={
                                                  treatment.prescription_proof_url
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                              >
                                                <FileText className="h-3 w-3 mr-1" />
                                                View Document
                                              </a>
                                            </Button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-10 px-4">
                    <div className="bg-muted/50 rounded-lg p-6 max-w-md mx-auto">
                      <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto mb-4" />
                      <h3 className="text-lg font-medium mb-2">
                        No Treatment Plans
                      </h3>
                      <p className="text-muted-foreground mb-6">
                        This patient hasn't been assigned any treatment plans
                        yet. Create one to start tracking their treatment
                        progress.
                      </p>
                      <Button
                        onClick={() =>
                          navigate(
                            `/dashboard/treatment-plans/create?patient=${patientId}`
                          )
                        }
                      >
                        Create Treatment Plan
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Screening Tab Content */}
          <TabsContent value="screening">
            <Card className="shadow-md border-2 border-primary/10">
              <CardHeader className="bg-primary/5 rounded-t-md">
                <CardTitle className="flex items-center text-lg gap-2">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  <span>TB Screening History</span>
                </CardTitle>
                <CardDescription>
                  History of TB screening assessments and outcomes for this
                  patient
                </CardDescription>
              </CardHeader>
              <CardContent className="py-6">
                {screeningsLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="flex flex-col items-center gap-2">
                      <RotateCw className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Loading screening records...
                      </p>
                    </div>
                  </div>
                ) : screenings.length > 0 ? (
                  <div className="space-y-4">
                    {screenings.map((screening) => {
                      const isOpen = openScreenings[screening.id] || false;
                      const symptoms = [
                        screening.has_cough ? "Cough" : null,
                        screening.has_unexplained_fever ? "Fever" : null,
                        screening.has_unexplained_weightloss
                          ? "Weight Loss"
                          : null,
                        screening.has_nightsweats ? "Night Sweats" : null,
                      ].filter(Boolean);

                      return (
                        <div
                          key={screening.id}
                          className={`border rounded-md overflow-hidden shadow-sm transition-all duration-200 ${
                            isOpen ? "ring-2 ring-primary/30" : ""
                          } ${
                            screening.is_presumptive_tb
                              ? "border-amber-300 bg-amber-50/30"
                              : "border-gray-200"
                          }`}
                        >
                          <div
                            onClick={() => toggleScreening(screening.id)}
                            className={`p-4 cursor-pointer flex justify-between items-center gap-4 hover:bg-muted/50 transition-colors ${
                              screening.is_presumptive_tb
                                ? "bg-amber-50/50"
                                : "bg-muted/30"
                            }`}
                            tabIndex={0}
                            role="button"
                            aria-expanded={isOpen}
                          >
                            <div className="flex flex-col gap-1 flex-1">
                              <h3 className="font-medium flex items-center gap-2">
                                TB Screening Assessment
                                {screening.is_presumptive_tb && (
                                  <Badge
                                    variant="outline"
                                    className="bg-amber-100 text-amber-800 border-amber-300"
                                  >
                                    <AlertCircle className="h-3 w-3 mr-1" />
                                    Presumptive TB
                                  </Badge>
                                )}
                                {screening.tb_classification && (
                                  <Badge variant="secondary">
                                    {screening.tb_classification}
                                  </Badge>
                                )}
                              </h3>
                              <div className="flex flex-wrap gap-4 mt-1 text-sm text-muted-foreground">
                                <span>
                                  Date: {formatDate(screening.created_at)}
                                </span>
                                <span>
                                  By: {screening.healthcare_worker_name}
                                </span>
                                {symptoms.length > 0 && (
                                  <span>Symptoms: {symptoms.join(", ")}</span>
                                )}
                              </div>
                            </div>
                            <ChevronDown
                              className={`h-5 w-5 text-muted-foreground shrink-0 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </div>
                          {isOpen && (
                            <div className="bg-white p-5 border-t">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Symptoms Assessment */}
                                <div className="border rounded-md p-4 bg-muted/20">
                                  <h4 className="font-medium text-primary mb-3 flex items-center gap-2">
                                    <Stethoscope className="h-4 w-4" />
                                    Symptoms Assessment
                                  </h4>
                                  <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm">
                                        Persistent Cough
                                      </span>
                                      <Badge
                                        variant={
                                          screening.has_cough
                                            ? "default"
                                            : "outline"
                                        }
                                        className={
                                          screening.has_cough
                                            ? "bg-red-100 text-red-800"
                                            : "bg-green-100 text-green-800"
                                        }
                                      >
                                        {screening.has_cough ? "Yes" : "No"}
                                      </Badge>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm">
                                        Unexplained Fever
                                      </span>
                                      <Badge
                                        variant={
                                          screening.has_unexplained_fever
                                            ? "default"
                                            : "outline"
                                        }
                                        className={
                                          screening.has_unexplained_fever
                                            ? "bg-red-100 text-red-800"
                                            : "bg-green-100 text-green-800"
                                        }
                                      >
                                        {screening.has_unexplained_fever
                                          ? "Yes"
                                          : "No"}
                                      </Badge>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm">
                                        Unexplained Weight Loss
                                      </span>
                                      <Badge
                                        variant={
                                          screening.has_unexplained_weightloss
                                            ? "default"
                                            : "outline"
                                        }
                                        className={
                                          screening.has_unexplained_weightloss
                                            ? "bg-red-100 text-red-800"
                                            : "bg-green-100 text-green-800"
                                        }
                                      >
                                        {screening.has_unexplained_weightloss
                                          ? "Yes"
                                          : "No"}
                                      </Badge>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm">
                                        Night Sweats
                                      </span>
                                      <Badge
                                        variant={
                                          screening.has_nightsweats
                                            ? "default"
                                            : "outline"
                                        }
                                        className={
                                          screening.has_nightsweats
                                            ? "bg-red-100 text-red-800"
                                            : "bg-green-100 text-green-800"
                                        }
                                      >
                                        {screening.has_nightsweats
                                          ? "Yes"
                                          : "No"}
                                      </Badge>
                                    </div>
                                  </div>
                                </div>

                                {/* Assessment Outcome */}
                                <div className="border rounded-md p-4 bg-muted/20">
                                  <h4 className="font-medium text-primary mb-3 flex items-center gap-2">
                                    <FileText className="h-4 w-4" />
                                    Assessment Outcome
                                  </h4>
                                  <div className="space-y-3">
                                    <div>
                                      <p className="text-sm font-medium">
                                        TB Classification
                                      </p>
                                      <p>
                                        {screening.tb_classification ||
                                          "Not specified"}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-sm font-medium">
                                        Presumptive TB Status
                                      </p>
                                      <Badge
                                        variant={
                                          screening.is_presumptive_tb
                                            ? "default"
                                            : "outline"
                                        }
                                        className={
                                          screening.is_presumptive_tb
                                            ? "bg-amber-100 text-amber-800 border-amber-300"
                                            : "bg-green-100 text-green-800 border-green-300"
                                        }
                                      >
                                        {screening.is_presumptive_tb
                                          ? "Presumptive TB Detected"
                                          : "Not Presumptive TB"}
                                      </Badge>
                                    </div>
                                    {screening.additional_info && (
                                      <div>
                                        <p className="text-sm font-medium">
                                          Additional Information
                                        </p>
                                        <p className="whitespace-pre-wrap text-sm bg-muted/50 p-3 rounded-md mt-1">
                                          {screening.additional_info}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Healthcare Worker & Record Info */}
                              <div className="mt-5 pt-4 border-t border-dashed">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-sm text-muted-foreground">
                                  <div className="mb-3 sm:mb-0">
                                    <p className="flex items-center gap-1">
                                      <UserRound className="h-3.5 w-3.5" />
                                      <span>
                                        Conducted by:{" "}
                                        <span className="font-medium">
                                          {screening.healthcare_worker_name}
                                        </span>
                                      </span>
                                    </p>
                                    <p className="text-xs mt-1">
                                      Recorded on:{" "}
                                      {formatDate(screening.created_at)}
                                      {screening.updated_at &&
                                        screening.created_at !==
                                          screening.updated_at &&
                                        ` (Updated: ${formatDate(
                                          screening.updated_at
                                        )})`}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-10 px-4 border-2 border-dashed rounded-lg">
                    <ClipboardList className="mx-auto h-12 w-12 text-muted-foreground" />
                    <h3 className="mt-4 text-lg font-medium">
                      No Screening Records
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      This patient has not had any TB screening assessments
                      recorded yet.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() =>
                        navigate(
                          `/dashboard/screening/create?patient=${patientId}`
                        )
                      }
                    >
                      Create Screening Record
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Lab Results Tab Content */}
          <TabsContent value="lab" className="mt-6">
            {labResultsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : labResults.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center py-6">
                    <FileText className="h-12 w-12 mx-auto text-gray-400" />
                    <h3 className="mt-2 text-lg font-medium">No Lab Results</h3>
                    <p className="text-sm text-gray-500 mt-1">
                      No lab results have been recorded for this patient yet.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {labResults.map((result) => (
                  <Card
                    key={result.id}
                    className={
                      result.test_type.toLowerCase().includes("genexpert") &&
                      result.result.toLowerCase().includes("mtb detected") &&
                      result.result
                        .toLowerCase()
                        .includes("rifampicin resistance detected")
                        ? "border-amber-500 shadow-amber-100"
                        : ""
                    }
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center space-x-2">
                        <CardTitle className="text-lg">
                          {result.test_type}
                        </CardTitle>
                        {result.status === "normal" && (
                          <Badge
                            variant="outline"
                            className="bg-green-100 text-green-800 border-green-300"
                          >
                            Normal
                          </Badge>
                        )}
                        {result.status === "abnormal" && (
                          <Badge
                            variant="outline"
                            className="bg-orange-100 text-orange-800 border-orange-300"
                          >
                            Abnormal
                          </Badge>
                        )}
                        {result.status === "critical" && (
                          <Badge
                            variant="outline"
                            className="bg-red-100 text-red-800 border-red-300"
                          >
                            Critical
                          </Badge>
                        )}
                        {result.status === "pending" && (
                          <Badge
                            variant="outline"
                            className="bg-blue-100 text-blue-800 border-blue-300"
                          >
                            Pending
                          </Badge>
                        )}
                        {result.test_type.toLowerCase().includes("genexpert") &&
                          result.result
                            .toLowerCase()
                            .includes("mtb detected") && (
                            <Badge
                              variant="outline"
                              className={
                                result.result
                                  .toLowerCase()
                                  .includes("rifampicin resistance detected")
                                  ? "bg-amber-100 text-amber-800 border-amber-300 ml-2"
                                  : "bg-blue-100 text-blue-800 border-blue-300 ml-2"
                              }
                            >
                              <ShieldAlert className="h-3 w-3 mr-1" />
                              {result.result
                                .toLowerCase()
                                .includes("rifampicin resistance detected")
                                ? "DR-TB DETECTED"
                                : "DS-TB DETECTED"}
                            </Badge>
                          )}
                      </div>
                      <CardDescription>
                        Date: {formatDate(result.test_date)} | Prepared by:{" "}
                        {result.tested_by}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pb-4">
                      <div className="font-medium mb-4">
                        Result: {result.result}
                      </div>

                      <div className="space-y-4">
                        {/* Laboratory Information Section */}
                        {(result.facility_name ||
                          result.interpreting_physician) && (
                          <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-100">
                            <h4 className="text-sm font-semibold text-blue-900 mb-2 flex items-center">
                              <Building className="h-4 w-4 mr-1" />
                              Laboratory Information
                            </h4>
                            <div className="space-y-2">
                              {result.facility_name && (
                                <div>
                                  <p className="text-xs font-medium text-blue-700">
                                    Laboratory Facility
                                  </p>
                                  <p className="text-sm text-blue-800">
                                    {result.facility_name}
                                  </p>
                                </div>
                              )}
                              {result.interpreting_physician && (
                                <div>
                                  <p className="text-xs font-medium text-blue-700">
                                    Interpreting Physician
                                  </p>
                                  <p className="text-sm text-blue-800">
                                    {result.interpreting_physician}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Medical Technologist Section */}
                        {(result.medical_technologist_name ||
                          result.medical_technologist_license) && (
                          <div className="p-3 bg-green-50/50 rounded-lg border border-green-100">
                            <h4 className="text-sm font-semibold text-green-900 mb-2 flex items-center">
                              <Users className="h-4 w-4 mr-1" />
                              Medical Technologist
                            </h4>
                            <div className="space-y-2">
                              {result.medical_technologist_name && (
                                <div>
                                  <p className="text-xs font-medium text-green-700">
                                    Name
                                  </p>
                                  <p className="text-sm text-green-800">
                                    {result.medical_technologist_name}
                                  </p>
                                </div>
                              )}
                              {result.medical_technologist_license && (
                                <div>
                                  <p className="text-xs font-medium text-green-700">
                                    License Number
                                  </p>
                                  <p className="text-sm text-green-800 font-mono">
                                    {result.medical_technologist_license}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Additional Information Section */}
                        {(result.interpretation || result.notes) && (
                          <div className="space-y-3">
                            {result.interpretation && (
                              <div>
                                <p className="text-sm font-medium text-gray-500">
                                  Interpretation
                                </p>
                                <p className="mt-1">{result.interpretation}</p>
                              </div>
                            )}
                            {result.notes && (
                              <div>
                                <p className="text-sm font-medium text-gray-500">
                                  Notes
                                </p>
                                <p className="mt-1">{result.notes}</p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Record Information Section */}
                        {(result.created_at || result.updated_at) && (
                          <div className="p-3 bg-gray-50/50 rounded-lg border border-gray-100">
                            <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center">
                              <Clock className="h-4 w-4 mr-1" />
                              Record Information
                            </h4>
                            <div className="space-y-2">
                              {result.created_at && (
                                <div>
                                  <p className="text-xs font-medium text-gray-600">
                                    Record Created At
                                  </p>
                                  <p className="text-xs text-gray-700">
                                    {formatTimestamp(result.created_at)}
                                  </p>
                                </div>
                              )}
                              {result.updated_at && (
                                <div>
                                  <p className="text-xs font-medium text-gray-600">
                                    Record Last Updated At
                                  </p>
                                  <p className="text-xs text-gray-700">
                                    {formatTimestamp(result.updated_at)}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* File Download Section */}
                        {result.file_upload && (
                          <div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex items-center"
                              asChild
                            >
                              <a
                                href={result.file_upload}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <Download className="h-4 w-4 mr-2" />
                                Download Report
                              </a>
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Checkups Tab */}
          <TabsContent value="checkups">
            <Card className="shadow-md border-2 border-primary/10">
              <CardHeader className="bg-primary/5 rounded-t-md p-4 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 lg:gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <FileClock className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                      <span className="text-base sm:text-lg">
                        Monthly Checkups
                      </span>
                    </CardTitle>
                    <CardDescription className="text-sm">
                      History of monthly checkups and health assessments for
                      this patient.
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleCheckupSortOrder}
                    className="w-fit"
                  >
                    <ArrowDownUp className="mr-2 h-4 w-4" />
                    <span className="text-xs sm:text-sm">
                      {checkupSortOrder === "asc"
                        ? "Oldest First"
                        : "Newest First"}
                    </span>
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-3 sm:p-4 lg:p-6 space-y-4">
                {/* Search and Filter Controls - Enhanced mobile layout */}
                <div className="space-y-3 lg:space-y-0 lg:flex lg:gap-4 lg:items-center mb-2">
                  <div className="relative flex-grow">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search checkups..."
                      value={checkupSearchQuery}
                      onChange={(e) => setCheckupSearchQuery(e.target.value)}
                      className="pl-9 text-sm"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 lg:gap-3">
                    <select
                      className="px-3 py-2 rounded-md border border-input bg-white text-sm min-w-0 flex-1 sm:flex-none sm:min-w-[140px]"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter by status"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Completed">Completed</option>
                      <option value="Pending">Pending</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                    {(checkupSearchQuery || statusFilter !== "all") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCheckupSearchQuery("");
                          setStatusFilter("all");
                        }}
                        className="whitespace-nowrap"
                      >
                        <XCircle className="mr-2 h-4 w-4" />
                        Clear
                      </Button>
                    )}
                  </div>
                </div>

                {/* Checkup list content */}
                {checkupsLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="flex flex-col items-center gap-2">
                      <RotateCw className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Loading checkups...
                      </p>
                    </div>
                  </div>
                ) : filteredCheckups.length > 0 ? (
                  <div className="space-y-4 print-container">
                    {filteredCheckups.map((checkup) => (
                      <div
                        key={checkup.id}
                        className={`border rounded-md overflow-hidden shadow-sm transition-all duration-200 checkup-item ${
                          selectedCheckupForPrint === checkup.id
                            ? "print-selected"
                            : "print-hidden"
                        }`}
                      >
                        {/* Checkup Header - Enhanced mobile layout */}
                        <div
                          className="bg-muted/30 p-3 sm:p-4 cursor-pointer hover:bg-muted/50 transition-colors border-b"
                          onClick={() => toggleCheckup(checkup.id)}
                        >
                          <div className="space-y-3">
                            {/* Top row: Date, status, and chevron */}
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-base sm:text-lg font-medium flex items-center gap-2 min-w-0">
                                <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                                <span className="truncate">
                                  {formatDate(checkup.checkup_date)}
                                </span>
                                {checkup.status && (
                                  <Badge
                                    variant={
                                      checkup.status === "Completed"
                                        ? "default"
                                        : checkup.status === "Pending"
                                        ? "outline"
                                        : checkup.status === "Cancelled"
                                        ? "destructive"
                                        : "secondary"
                                    }
                                    className={`flex-shrink-0 text-xs ${
                                      checkup.status === "Completed"
                                        ? "bg-green-100 text-green-800 border-green-200"
                                        : checkup.status === "Pending"
                                        ? "bg-blue-100 text-blue-800 border-blue-200"
                                        : checkup.status === "Cancelled"
                                        ? "bg-red-100 text-red-800 border-red-200"
                                        : ""
                                    }`}
                                  >
                                    {checkup.status}
                                  </Badge>
                                )}
                              </h3>
                              <ChevronDown
                                className={`h-5 w-5 transition-transform no-print flex-shrink-0 ${
                                  openCheckups[checkup.id] ? "rotate-180" : ""
                                }`}
                              />
                            </div>

                            {/* Bottom row: Details */}
                            <div className="flex flex-col space-y-2 text-xs sm:text-sm text-muted-foreground">
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                <div className="flex items-center gap-1 min-w-0">
                                  <UserRound className="h-3 w-3 sm:h-3.5 sm:w-3.5 flex-shrink-0" />
                                  <span className="truncate">
                                    Conducted By:{" "}
                                    {checkup.conducted_by || "Not specified"}
                                    {checkup.healthcare_worker_name &&
                                      ` | Prepared By: ${checkup.healthcare_worker_name}`}
                                  </span>
                                </div>
                                {checkup.weight && (
                                  <div className="flex items-center gap-1">
                                    <Weight className="h-3 w-3 sm:h-3.5 sm:w-3.5 flex-shrink-0" />
                                    <span>{checkup.weight} kg</span>
                                  </div>
                                )}
                              </div>

                              {checkup.symptom_review && (
                                <div className="flex items-start gap-1">
                                  <ClipboardList className="h-3 w-3 sm:h-3.5 sm:w-3.5 flex-shrink-0 mt-0.5" />
                                  <span className="line-clamp-2 min-w-0">
                                    {checkup.symptom_review}
                                  </span>
                                </div>
                              )}

                              <div className="flex justify-between items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className="text-xs whitespace-nowrap"
                                >
                                  {checkup.next_checkup_date
                                    ? `Next: ${formatDate(
                                        checkup.next_checkup_date
                                      )}`
                                    : "No follow-up set"}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Checkup Details - Expandable */}
                        {(openCheckups[checkup.id] ||
                          selectedCheckupForPrint === checkup.id) && (
                          <div className="p-5 bg-white print-show">
                            {/* Checkup Header for Print Only */}
                            <div className="hidden print:block mb-6">
                              <div className="text-center">
                                <h1 className="text-xl font-bold">
                                  Monthly Checkup Report
                                </h1>
                                <p className="text-muted-foreground">
                                  Patient:{" "}
                                  {`${patient?.first_name || ""} ${
                                    patient?.middle_name || ""
                                  } ${patient?.last_name || ""}`}
                                  {patient?.tb_code
                                    ? ` (TB Code: ${patient?.tb_code})`
                                    : ""}
                                </p>
                                <p className="text-muted-foreground">
                                  Checkup Date:{" "}
                                  {formatDate(checkup.checkup_date)}
                                </p>
                              </div>
                            </div>

                            {/* Main content - Enhanced mobile responsiveness */}
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
                              {/* Physical Assessment Section */}
                              <div className="border rounded-md p-3 sm:p-4 bg-muted/20">
                                <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                  <Stethoscope className="h-4 w-4" />
                                  Physical Assessment
                                </h4>
                                <div className="space-y-3">
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Weight
                                    </p>
                                    <p className="text-sm">
                                      {checkup.weight
                                        ? `${checkup.weight} kg`
                                        : "Not recorded"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Symptom Review
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.symptom_review ||
                                        "None documented"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Physical Exam Notes
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.physical_exam_notes ||
                                        "None documented"}
                                    </p>
                                  </div>
                                  {checkup.conducted_by && (
                                    <div>
                                      <p className="text-xs sm:text-sm font-medium">
                                        Conducted By
                                      </p>
                                      <p className="whitespace-pre-wrap text-sm break-words">
                                        {checkup.conducted_by}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Treatment Section */}
                              <div className="border rounded-md p-3 sm:p-4 bg-muted/20">
                                <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                  <Pill className="h-4 w-4" />
                                  Treatment & Adherence
                                </h4>
                                <div className="space-y-3">
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Adherence Check
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.adherence_check ||
                                        "Not assessed"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Side Effects
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.side_effects || "None reported"}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Labs & Diagnostics Section */}
                              <div className="border rounded-md p-3 sm:p-4 bg-muted/20">
                                <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                  <FileText className="h-4 w-4" />
                                  Labs & Diagnostics
                                </h4>
                                <div className="space-y-3">
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Labs Requested
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.labs_requested ||
                                        "None requested"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Lab Results Summary
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.lab_results_summary ||
                                        "No results recorded"}
                                    </p>
                                  </div>
                                  {/* Sputum Test Information */}
                                  {checkup.sputum_test_required && (
                                    <div className="pt-3 border-t border-muted">
                                      <h5 className="text-xs font-semibold text-primary mb-2">
                                        Sputum Test Details
                                      </h5>
                                      <div className="space-y-2">
                                        <div>
                                          <p className="text-xs font-medium">
                                            Status
                                          </p>
                                          <p className="text-sm">
                                            {checkup.sputum_test_done
                                              ? "Completed"
                                              : "Required"}
                                          </p>
                                        </div>
                                        {checkup.sputum_test_reason && (
                                          <div>
                                            <p className="text-xs font-medium">
                                              Test Reason
                                            </p>
                                            <p className="text-sm">
                                              {checkup.sputum_test_reason}
                                            </p>
                                          </div>
                                        )}
                                        {checkup.sputum_test_done &&
                                          checkup.sputum_result && (
                                            <div>
                                              <p className="text-xs font-medium">
                                                Result
                                              </p>
                                              <p className="text-sm">
                                                {checkup.sputum_result
                                                  .charAt(0)
                                                  .toUpperCase() +
                                                  checkup.sputum_result.slice(
                                                    1
                                                  )}
                                              </p>
                                            </div>
                                          )}
                                        {checkup.sputum_test_date && (
                                          <div>
                                            <p className="text-xs font-medium">
                                              Test Date
                                            </p>
                                            <p className="text-sm">
                                              {checkup.sputum_test_date}
                                            </p>
                                          </div>
                                        )}
                                        {checkup.sputum_facility_name && (
                                          <div>
                                            <p className="text-xs font-medium">
                                              Laboratory Facility
                                            </p>
                                            <p className="text-sm">
                                              {checkup.sputum_facility_name}
                                            </p>
                                          </div>
                                        )}
                                        {checkup.sputum_interpreting_physician && (
                                          <div>
                                            <p className="text-xs font-medium">
                                              Interpreting Physician
                                            </p>
                                            <p className="text-sm">
                                              {
                                                checkup.sputum_interpreting_physician
                                              }
                                            </p>
                                          </div>
                                        )}
                                        {checkup.sputum_medical_technologist_name && (
                                          <div>
                                            <p className="text-xs font-medium">
                                              Medical Technologist
                                            </p>
                                            <p className="text-sm">
                                              {
                                                checkup.sputum_medical_technologist_name
                                              }
                                              {checkup.sputum_medical_technologist_license &&
                                                ` (License: ${checkup.sputum_medical_technologist_license})`}
                                            </p>
                                          </div>
                                        )}
                                        {checkup.sputum_file_upload && (
                                          <div>
                                            <p className="text-xs font-medium mb-1">
                                              Sputum Test Report
                                            </p>
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              className="text-xs h-7"
                                              asChild
                                            >
                                              <a
                                                href={
                                                  checkup.sputum_file_upload
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                              >
                                                <Download className="h-3 w-3 mr-1" />
                                                View Report
                                              </a>
                                            </Button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Wellness Section */}
                              <div className="border rounded-md p-3 sm:p-4 bg-muted/20">
                                <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                  <User className="h-4 w-4" />
                                  Wellness Assessment
                                </h4>
                                <div className="space-y-3">
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Nutrition Status
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.nutrition_status ||
                                        "Not assessed"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Mental Health Notes
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.mental_health_notes ||
                                        "None documented"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Counseling Notes
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.counseling_notes ||
                                        "None documented"}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Notes & Follow-up Section */}
                              <div className="border rounded-md p-3 sm:p-4 bg-muted/20 xl:col-span-2">
                                <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                  <BookText className="h-4 w-4" />
                                  Notes & Follow-up
                                </h4>
                                <div className="space-y-4">
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Follow-up Plan
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.followup_plan ||
                                        "No follow-up plan documented"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Next Checkup Date
                                    </p>
                                    <p className="text-sm">
                                      {checkup.next_checkup_date
                                        ? formatDate(checkup.next_checkup_date)
                                        : "Not scheduled"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-xs sm:text-sm font-medium">
                                      Additional Notes
                                    </p>
                                    <p className="whitespace-pre-wrap text-sm break-words">
                                      {checkup.notes || "No additional notes"}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Monthly Checkup Documentation Section */}
                              {checkup.checkup_documentation_files &&
                                checkup.checkup_documentation_files.length >
                                  0 && (
                                  <div className="border rounded-md p-3 sm:p-4 bg-muted/20 xl:col-span-2">
                                    <h4 className="font-medium text-primary mb-3 flex items-center gap-2 text-sm sm:text-base">
                                      <Paperclip className="h-4 w-4" />
                                      Monthly Checkup Documentation
                                    </h4>
                                    <div className="space-y-3">
                                      <p className="text-xs sm:text-sm text-muted-foreground">
                                        Supporting documentation uploaded during
                                        this monthly checkup
                                      </p>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {checkup.checkup_documentation_files.map(
                                          (fileUrl: string, index: number) => {
                                            const fileName =
                                              fileUrl
                                                .split("/")
                                                .pop()
                                                ?.split("?")[0] ||
                                              `Document ${index + 1}`;
                                            const isImage = fileName
                                              .toLowerCase()
                                              .match(/\.(jpg|jpeg|png|webp)$/);

                                            return (
                                              <div
                                                key={index}
                                                className="border rounded-lg p-3 bg-white hover:bg-gray-50 transition-colors"
                                              >
                                                <div className="flex items-center gap-3">
                                                  <div className="flex-shrink-0">
                                                    {isImage ? (
                                                      <div className="h-10 w-10 bg-blue-100 rounded flex items-center justify-center">
                                                        <span className="text-blue-600 font-bold text-xs">
                                                          IMG
                                                        </span>
                                                      </div>
                                                    ) : fileName
                                                        .toLowerCase()
                                                        .includes(".pdf") ? (
                                                      <div className="h-10 w-10 bg-red-100 rounded flex items-center justify-center">
                                                        <span className="text-red-600 font-bold text-xs">
                                                          PDF
                                                        </span>
                                                      </div>
                                                    ) : (
                                                      <div className="h-10 w-10 bg-gray-100 rounded flex items-center justify-center">
                                                        <span className="text-gray-600 font-bold text-xs">
                                                          DOC
                                                        </span>
                                                      </div>
                                                    )}
                                                  </div>
                                                  <div className="flex-1 min-w-0">
                                                    <p className="text-xs font-medium text-gray-900 truncate">
                                                      {fileName}
                                                    </p>
                                                    <p className="text-xs text-gray-500">
                                                      {isImage
                                                        ? "Image"
                                                        : fileName
                                                            .toLowerCase()
                                                            .includes(".pdf")
                                                        ? "PDF Document"
                                                        : "Document"}
                                                    </p>
                                                  </div>
                                                  <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                      window.open(
                                                        fileUrl,
                                                        "_blank"
                                                      )
                                                    }
                                                    className="h-8 w-8 p-0 no-print"
                                                  >
                                                    <Download className="h-3 w-3" />
                                                  </Button>
                                                </div>
                                              </div>
                                            );
                                          }
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )}
                            </div>

                            {/* Healthcare Worker & Record Info */}
                            <div className="mt-5 pt-4 border-t border-dashed">
                              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs sm:text-sm text-muted-foreground">
                                <div className="flex-1">
                                  <p className="flex items-center gap-1">
                                    <UserRound className="h-3.5 w-3.5 flex-shrink-0" />
                                    <span className="break-words">
                                      Conducted by:{" "}
                                      <span className="font-medium">
                                        {checkup.conducted_by ||
                                          "Not specified"}
                                      </span>
                                      {checkup.healthcare_worker_name && (
                                        <>
                                          {" | Prepared by: "}
                                          <span className="font-medium">
                                            {checkup.healthcare_worker_name}
                                          </span>
                                        </>
                                      )}
                                    </span>
                                  </p>
                                  <p className="text-xs mt-1 break-words">
                                    Recorded on:{" "}
                                    {formatDate(checkup.created_at)}
                                    {checkup.updated_at &&
                                      checkup.created_at !==
                                        checkup.updated_at &&
                                      ` (Updated: ${formatDate(
                                        checkup.updated_at
                                      )})`}
                                  </p>
                                </div>

                                <div className="no-print w-full sm:w-auto">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handlePrintCheckup(checkup.id)
                                    }
                                    className="w-full sm:w-auto"
                                  >
                                    <Printer className="mr-2 h-4 w-4" />
                                    <span className="text-xs sm:text-sm">
                                      Print Checkup
                                    </span>
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 px-4 border-2 border-dashed rounded-lg">
                    {checkupSearchQuery || statusFilter !== "all" ? (
                      <>
                        <Search className="mx-auto h-12 w-12 text-muted-foreground" />
                        <h3 className="mt-4 text-lg font-medium">
                          No Matching Checkups
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {statusFilter !== "all"
                            ? `No ${statusFilter.toLowerCase()} checkups match your criteria.`
                            : "No checkups match your search query."}
                          Try different keywords or adjust your filters.
                        </p>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setCheckupSearchQuery("");
                            setStatusFilter("all");
                          }}
                          className="mt-4"
                        >
                          <XCircle className="mr-2 h-4 w-4" />
                          Clear All Filters
                        </Button>
                      </>
                    ) : (
                      <>
                        <Calendar className="mx-auto h-12 w-12 text-muted-foreground" />
                        <h3 className="mt-4 text-lg font-medium">
                          No Checkups Recorded
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          This patient has not had any monthly checkups recorded
                          yet.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Rewards Tab */}
          <TabsContent value="rewards">
            <div className="grid grid-cols-1 gap-6">
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md">
                  <CardTitle className="flex items-center text-lg gap-2">
                    <BarChart className="h-5 w-5 text-primary" />
                    <span>Patient Rank & Progress</span>
                  </CardTitle>
                  <CardDescription>
                    Track the patient's progress through the TB treatment
                    gamification system
                  </CardDescription>
                </CardHeader>
                <CardContent className="py-6">
                  {patientId && patient && (
                    <PatientRankCard
                      patientId={patientId}
                      experience={patient.experience}
                    />
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications">
            <Card className="shadow-md border-2 border-primary/10">
              <CardHeader className="bg-primary/5 rounded-t-md">
                <CardTitle className="flex items-center text-lg gap-2">
                  <MessageSquare className="h-5 w-5 text-primary" />
                  <span>Patient Notifications Log</span>
                </CardTitle>
                <CardDescription>
                  A log of SMS messages sent to the patient from the system.
                </CardDescription>
              </CardHeader>
              <CardContent className="py-6">
                {notificationsLoading ? (
                  <div className="flex justify-center items-center p-8">
                    <div className="flex flex-col items-center">
                      <RotateCw className="h-8 w-8 animate-spin text-primary mb-2" />
                      <p className="text-muted-foreground">
                        Loading notifications...
                      </p>
                    </div>
                  </div>
                ) : notifications.length > 0 ? (
                  <div className="space-y-4">
                    {notifications.map((notification) => (
                      <Card
                        key={notification.id}
                        className="shadow-sm border border-primary/10"
                      >
                        <CardHeader className="p-4 border-b bg-muted/30 rounded-t-md">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              {!notification.notification_isRead && (
                                <span
                                  className="h-2 w-2 rounded-full bg-blue-500"
                                  title="Unread"
                                ></span>
                              )}
                              <Badge variant="outline">
                                {notification.notification_type
                                  .replace(/_/g, " ")
                                  .toUpperCase()}
                              </Badge>
                              <Badge variant="secondary">
                                Source: {notification.trigger_source}
                              </Badge>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {formatTimestamp(notification.created_at)}
                            </span>
                          </div>
                        </CardHeader>
                        <CardContent className="p-4">
                          <pre className="whitespace-pre-wrap break-words text-sm font-sans bg-muted/50 p-3 rounded-md">
                            {notification.notification_msg}
                          </pre>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 px-4">
                    <div className="bg-muted/50 rounded-lg p-6 max-w-md mx-auto">
                      <MessageSquare className="h-10 w-10 text-muted-foreground mx-auto mb-4" />
                      <h3 className="text-lg font-medium mb-2">
                        No Notifications
                      </h3>
                      <p className="text-muted-foreground">
                        No system notifications have been logged for this
                        patient yet.
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Weight Tracking Tab */}
          <TabsContent value="weights">
            <div className="grid grid-cols-1 gap-6">
              {/* Weight Summary Card */}
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md p-4">
                  <CardTitle className="flex items-center text-base sm:text-lg gap-2">
                    <Weight className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    <span>Weight Summary</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  {weightsLoading ? (
                    <div className="flex justify-center items-center p-6">
                      <RotateCw className="h-8 w-8 animate-spin text-primary" />
                    </div>
                  ) : weights.length > 0 ? (
                    <div className="space-y-4">
                      {/* Summary Stats with Visual Indicators */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col p-3 rounded-md bg-muted/30 border">
                          <span className="text-xs text-muted-foreground mb-1">
                            Initial
                          </span>
                          <div className="flex items-baseline">
                            <span className="text-xl font-semibold">
                              {weights[0].weight}
                            </span>
                            <span className="text-xs ml-1">kg</span>
                          </div>
                          <span className="text-xs text-muted-foreground mt-1">
                            {formatDate(weights[0].created_at)}
                          </span>
                        </div>

                        <div className="flex flex-col p-3 rounded-md bg-muted/30 border">
                          <span className="text-xs text-muted-foreground mb-1">
                            Current
                          </span>
                          <div className="flex items-baseline">
                            <span className="text-xl font-semibold">
                              {weights[weights.length - 1].weight}
                            </span>
                            <span className="text-xs ml-1">kg</span>
                          </div>
                          <span className="text-xs text-muted-foreground mt-1">
                            {formatDate(weights[weights.length - 1].created_at)}
                          </span>
                        </div>
                      </div>

                      {/* Change Visualization */}
                      {weights.length > 1 && (
                        <div className="p-3 rounded-md bg-muted/30 border">
                          <span className="text-xs text-muted-foreground">
                            Net Change
                          </span>
                          <div className="flex items-center gap-2">
                            {weights[weights.length - 1].weight -
                              weights[0].weight >
                            0 ? (
                              <ArrowUpDown className="h-4 w-4 text-emerald-500 rotate-180" />
                            ) : weights[weights.length - 1].weight -
                                weights[0].weight <
                              0 ? (
                              <ArrowUpDown className="h-4 w-4 text-amber-500 rotate-0" />
                            ) : (
                              <ArrowUpDown className="h-4 w-4 text-muted-foreground rotate-90" />
                            )}
                            <div className="flex items-baseline">
                              <span
                                className={cn(
                                  "text-lg font-semibold",
                                  weights[weights.length - 1].weight -
                                    weights[0].weight >
                                    0
                                    ? "text-emerald-500"
                                    : weights[weights.length - 1].weight -
                                        weights[0].weight <
                                      0
                                    ? "text-amber-500"
                                    : ""
                                )}
                              >
                                {weights[weights.length - 1].weight -
                                  weights[0].weight >
                                  0 && "+"}
                                {(
                                  weights[weights.length - 1].weight -
                                  weights[0].weight
                                ).toFixed(1)}
                              </span>
                              <span className="text-xs ml-1">kg</span>
                            </div>
                            <span className="text-xs ml-auto py-0.5 px-2 bg-primary/10 rounded-full">
                              Over{" "}
                              {Math.ceil(
                                (weights[weights.length - 1].created_at
                                  .toDate()
                                  .getTime() -
                                  weights[0].created_at.toDate().getTime()) /
                                  (1000 * 60 * 60 * 24)
                              )}{" "}
                              days
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Last Two Recordings */}
                      {weights.length > 1 && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>Last recording</span>
                            <span>Previous</span>
                          </div>
                          <div className="p-3 rounded-md bg-muted/30 border">
                            <div className="flex items-center">
                              <div className="flex flex-col">
                                <div className="flex items-baseline">
                                  <span className="text-base font-medium">
                                    {weights[weights.length - 1].weight}
                                  </span>
                                  <span className="text-xs ml-1">kg</span>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {formatDate(
                                    weights[weights.length - 1].created_at
                                  )}
                                </span>
                              </div>

                              <div className="mx-auto flex items-center">
                                <span
                                  className={cn(
                                    "text-sm font-medium px-2",
                                    weights[weights.length - 1].weight -
                                      weights[weights.length - 2].weight >
                                      0
                                      ? "text-emerald-500"
                                      : weights[weights.length - 1].weight -
                                          weights[weights.length - 2].weight <
                                        0
                                      ? "text-amber-500"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  {weights[weights.length - 1].weight -
                                    weights[weights.length - 2].weight >
                                    0 && "+"}
                                  {(
                                    weights[weights.length - 1].weight -
                                    weights[weights.length - 2].weight
                                  ).toFixed(1)}{" "}
                                  kg
                                </span>
                                {weights[weights.length - 1].weight -
                                  weights[weights.length - 2].weight !==
                                  0 && (
                                  <span className="sr-only">
                                    {weights[weights.length - 1].weight -
                                      weights[weights.length - 2].weight >
                                    0
                                      ? "weight increased"
                                      : "weight decreased"}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-col items-end">
                                <div className="flex items-baseline">
                                  <span className="text-base font-medium">
                                    {weights[weights.length - 2].weight}
                                  </span>
                                  <span className="text-xs ml-1">kg</span>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {formatDate(
                                    weights[weights.length - 2].created_at
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Recordings Count */}
                      <div className="p-3 rounded-md bg-primary/5 border-primary/20 border text-center">
                        <span className="text-xs text-muted-foreground">
                          Total Recordings
                        </span>
                        <p className="text-lg font-semibold">
                          {weights.length}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8 px-4">
                      <div className="inline-flex items-center justify-center w-12 h-12 bg-muted rounded-full mb-3">
                        <Weight className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <h3 className="text-base font-medium mb-1">
                        No Weight Records
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Weight records are automatically created during monthly
                        checkups.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Weight Trend Analysis Card */}
              <Card className="shadow-md border-2 border-primary/10">
                <CardHeader className="bg-primary/5 rounded-t-md p-4">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <BarChart className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                      <CardTitle className="text-base sm:text-lg">
                        Weight Trend Analysis
                      </CardTitle>
                    </div>
                    {weightAnalysis &&
                      !weightAnalysis.includes("Insufficient data") && (
                        <Badge
                          variant="outline"
                          className="bg-primary/10 hover:bg-primary/20 flex items-center gap-1"
                        >
                          <Sparkles className="h-3 w-3" />
                          AI Analysis
                        </Badge>
                      )}
                  </div>
                  <CardDescription className="text-xs mt-1">
                    Clinical assessment of weight change patterns
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4">
                  {weightAnalysisLoading ? (
                    <div className="flex flex-col items-center justify-center py-8 gap-3">
                      <RotateCw className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Analyzing weight trends...
                      </p>
                    </div>
                  ) : weightAnalysis ? (
                    <div className="prose prose-sm max-w-none">
                      {weightAnalysis.includes("Insufficient data") ? (
                        <div className="flex flex-col items-center text-center py-6 px-4">
                          <div className="inline-flex items-center justify-center w-12 h-12 bg-amber-100 rounded-full mb-3">
                            <AlertCircle className="h-6 w-6 text-amber-600" />
                          </div>
                          <h4 className="font-medium text-amber-800 mb-2">
                            Insufficient Data
                          </h4>
                          <p className="text-sm text-amber-700 mb-4 max-w-md mx-auto">
                            {weightAnalysis}
                          </p>
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-left max-w-lg w-full">
                            <p className="text-xs text-amber-700 font-medium mb-2 flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Why multiple measurements matter
                            </p>
                            <ul className="text-xs text-amber-700 space-y-1.5 list-none pl-0">
                              <li className="flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5 flex-shrink-0" />
                                <span>
                                  Trend analysis requires data points over time
                                </span>
                              </li>
                              <li className="flex items-center gap-2">
                                <Stethoscope className="h-3.5 w-3.5 flex-shrink-0" />
                                <span>
                                  Clinical significance needs comparative data
                                </span>
                              </li>
                              <li className="flex items-center gap-2">
                                <BarChart className="h-3.5 w-3.5 flex-shrink-0" />
                                <span>
                                  Treatment response evaluation needs patterns
                                </span>
                              </li>
                            </ul>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border overflow-hidden">
                          <div className="bg-muted/30 p-3 border-b">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-sm font-medium">
                                <Sparkles className="h-4 w-4 text-primary" />
                                <span>AI-Generated Clinical Analysis</span>
                              </div>
                              <Badge
                                variant="outline"
                                className="text-xs bg-primary/5"
                              >
                                Based on {weights.length} recordings
                              </Badge>
                            </div>
                          </div>
                          <div className="bg-white p-4 overflow-auto max-h-[500px] scrollbar-thin">
                            {formatAnalysisText(weightAnalysis)}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-8 px-4">
                      <div className="inline-flex items-center justify-center w-12 h-12 bg-muted rounded-full mb-3">
                        <BarChart className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <h3 className="text-base font-medium mb-1">
                        Analysis Unavailable
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Weight analysis will be available once weight data is
                        recorded.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Weight Timeline Card */}
              {weights.length > 0 && (
                <Card className="shadow-md border-2 border-primary/10">
                  <CardHeader className="bg-primary/5 rounded-t-md p-4">
                    <CardTitle className="flex items-center text-base sm:text-lg gap-2">
                      <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                      <span>Weight Timeline</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Chronological history of recorded weight measurements
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4">
                    {weightsLoading ? (
                      <div className="flex justify-center items-center p-6">
                        <RotateCw className="h-8 w-8 animate-spin text-primary" />
                      </div>
                    ) : weights.length > 0 ? (
                      <div className="space-y-3">
                        {/* Visual timeline with connecting lines */}
                        <div className="relative">
                          {weights.map((weight, index) => {
                            // Calculate if this is a weight gain/loss/same compared to previous
                            const previousWeight =
                              index > 0
                                ? weights[index - 1].weight
                                : weight.weight;
                            const weightDiff = weight.weight - previousWeight;
                            const weightStatus =
                              weightDiff > 0
                                ? "gain"
                                : weightDiff < 0
                                ? "loss"
                                : "same";

                            // Determine color based on status
                            const statusColorClasses = {
                              dot:
                                weightStatus === "gain"
                                  ? "bg-emerald-500"
                                  : weightStatus === "loss"
                                  ? "bg-amber-500"
                                  : "bg-blue-500",
                              text:
                                weightStatus === "gain"
                                  ? "text-emerald-500"
                                  : weightStatus === "loss"
                                  ? "text-amber-500"
                                  : "text-blue-500",
                              border:
                                weightStatus === "gain"
                                  ? "border-emerald-200"
                                  : weightStatus === "loss"
                                  ? "border-amber-200"
                                  : "border-blue-200",
                              bg:
                                weightStatus === "gain"
                                  ? "bg-emerald-50"
                                  : weightStatus === "loss"
                                  ? "bg-amber-50"
                                  : "bg-blue-50",
                            };

                            return (
                              <div
                                key={weight.id}
                                className={cn(
                                  "flex items-start gap-4 pb-6",
                                  index < weights.length - 1 && "relative"
                                )}
                              >
                                {/* Timeline connector line */}
                                {index < weights.length - 1 && (
                                  <div
                                    className="absolute left-[13px] top-6 w-[2px] h-[calc(100%-24px)]"
                                    style={{
                                      background: `linear-gradient(to bottom, ${
                                        statusColorClasses.dot.includes(
                                          "emerald"
                                        )
                                          ? "#34d399"
                                          : statusColorClasses.dot.includes(
                                              "amber"
                                            )
                                          ? "#fbbf24"
                                          : "#3b82f6"
                                      }, ${
                                        index < weights.length - 2
                                          ? weights[index + 1].weight >
                                            weight.weight
                                            ? "#34d399"
                                            : weights[index + 1].weight <
                                              weight.weight
                                            ? "#fbbf24"
                                            : "#3b82f6"
                                          : "#d1d5db"
                                      })`,
                                    }}
                                    aria-hidden="true"
                                  />
                                )}

                                {/* Timeline dot indicator */}
                                <div className="relative flex-shrink-0">
                                  <div
                                    className={cn(
                                      "w-6 h-6 rounded-full border-2 border-white flex items-center justify-center z-10 relative",
                                      statusColorClasses.dot
                                    )}
                                    aria-hidden="true"
                                  >
                                    {weightStatus === "gain" ? (
                                      <ArrowUpDown className="h-3 w-3 text-white rotate-180" />
                                    ) : weightStatus === "loss" ? (
                                      <ArrowUpDown className="h-3 w-3 text-white rotate-0" />
                                    ) : (
                                      <ArrowUpDown className="h-3 w-3 text-white rotate-90" />
                                    )}
                                  </div>
                                </div>

                                {/* Weight entry card */}
                                <div
                                  className={cn(
                                    "flex-grow rounded-lg border p-3",
                                    statusColorClasses.border,
                                    statusColorClasses.bg,
                                    "transition-all duration-200 hover:shadow-md"
                                  )}
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <div className="font-medium text-base">
                                        {weight.weight} kg
                                      </div>
                                      {index > 0 && (
                                        <div
                                          className={cn(
                                            "text-xs px-2 py-0.5 rounded-full",
                                            statusColorClasses.text,
                                            "bg-white"
                                          )}
                                        >
                                          {weightDiff > 0 ? "+" : ""}
                                          {weightDiff.toFixed(1)} kg
                                          <span className="sr-only">
                                            {weightStatus === "gain"
                                              ? "weight gained"
                                              : weightStatus === "loss"
                                              ? "weight lost"
                                              : "weight unchanged"}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      <span>
                                        {formatDate(weight.created_at)}
                                      </span>
                                      {index === 0 && (
                                        <Badge
                                          variant="outline"
                                          className="ml-1 text-[10px] py-0 h-4"
                                        >
                                          Initial
                                        </Badge>
                                      )}
                                      {index === weights.length - 1 && (
                                        <Badge
                                          variant="outline"
                                          className="ml-1 text-[10px] py-0 h-4 bg-primary/5"
                                        >
                                          Latest
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                  {index > 0 && (
                                    <div className="mt-1 text-xs text-muted-foreground">
                                      {Math.ceil(
                                        (weight.created_at.toDate().getTime() -
                                          weights[index - 1].created_at
                                            .toDate()
                                            .getTime()) /
                                          (1000 * 60 * 60 * 24)
                                      )}{" "}
                                      days since previous measurement
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};
