import React, {
  useState,
  useEffect,
  Suspense,
  useRef,
  useCallback,
  Component,
  ErrorInfo,
  ReactNode,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { TreatmentPlanForm } from "./treatment-plan-form";
import { treatmentPlanService, TreatmentPlan } from "./treatment-plan-service";
import { useToast } from "@/components/ui/use-toast";
import {
  doc,
  getDocs,
  query,
  collection,
  where,
  getDoc,
  orderBy,
  limit,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { workflowOrchestrator } from "../workflow/workflow-orchestrator";
import { db } from "@/lib/firebase";
import {
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Search,
  User,
  Users,
  RefreshCw,
  Trash2,
  Calendar,
  Clock,
  ListChecks,
  XCircle,
  CheckCircle2,
  FileWarning,
  Plus,
  ChevronRight,
  ClipboardList,
  AlertTriangle,
  Skull,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { workflowOrchestrator as globalWorkflowOrchestrator } from "../workflow/workflow-orchestrator";
import { format } from "date-fns";
import { PatientChecklist } from "./patient-checklist";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { AuthUser } from "@/types/auth-user";
import {
  WithAuthorization,
  AccessDenied,
} from "@/components/auth/with-authorization";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { COLLECTIONS } from "@/lib/constants/collections";
import { validateDateForFirestore } from "./utils/date-utils";
import {
  treatmentPlanSchema,
  TreatmentPlanFormData,
} from "./treatment-plan-schema";

// Error Boundary Component
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

class TreatmentPlanErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("TreatmentPlanPage Error Boundary caught an error:", error);
    console.error("Error Info:", errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container mx-auto py-6 px-4">
          <Card className="max-w-2xl mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Something went wrong
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Application Error</AlertTitle>
                <AlertDescription>
                  An unexpected error occurred while loading the treatment plan
                  page. This might be due to a temporary issue with the
                  application.
                </AlertDescription>
              </Alert>

              <div className="bg-muted p-4 rounded-lg">
                <h4 className="font-medium mb-2">Error Details:</h4>
                <p className="text-sm text-muted-foreground font-mono">
                  {this.state.error?.message || "Unknown error"}
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    this.setState({
                      hasError: false,
                      error: undefined,
                      errorInfo: undefined,
                    });
                    window.location.reload();
                  }}
                >
                  Reload Page
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    window.history.back();
                  }}
                >
                  Go Back
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

const LoadingSkeletonForm = () => (
  <div className="space-y-4 sm:space-y-6 animate-pulse p-4 sm:p-6">
    <div className="space-y-2">
      <Skeleton className="h-4 w-24 sm:w-32" />
      <Skeleton className="h-9 sm:h-10 w-full" />
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-24 sm:w-32" />
      <Skeleton className="h-9 sm:h-10 w-full" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24 sm:w-32" />
        <Skeleton className="h-9 sm:h-10 w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-24 sm:w-32" />
        <Skeleton className="h-9 sm:h-10 w-full" />
      </div>
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-24 sm:w-32" />
      <Skeleton className="h-9 sm:h-10 w-full" />
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-24 sm:w-32" />
      <Skeleton className="h-20 sm:h-24 w-full" />
    </div>
    <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3 pt-4">
      <Skeleton className="h-9 sm:h-10 w-full sm:w-24" />
      <Skeleton className="h-9 sm:h-10 w-full sm:w-32" />
    </div>
  </div>
);

const PatientSelectionSkeleton = () => (
  <div className="space-y-3 sm:space-y-4 animate-pulse p-4 sm:p-6">
    <div className="relative">
      <Skeleton className="h-9 sm:h-10 w-full" />
    </div>
    <div className="border rounded-lg overflow-hidden">
      <div className="p-3 sm:p-4 space-y-3 sm:space-y-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// Enhanced submitting indicator with better mobile design
const SubmittingIndicator = () => (
  <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center z-50 p-4">
    <div className="bg-background p-6 sm:p-8 rounded-xl border shadow-lg max-w-sm w-full text-center">
      <Loader2 className="h-12 w-12 sm:h-16 sm:w-16 animate-spin text-primary mx-auto" />
      <p className="mt-4 text-lg sm:text-xl font-semibold">
        Submitting Treatment Plan...
      </p>
      <p className="text-sm sm:text-base text-muted-foreground mt-2">
        Please wait a moment.
      </p>
    </div>
  </div>
);

// Define a more specific type for patient data used in this page
export interface PatientPageData {
  id: string;
  tb_code: string;
  patient_type?: string;
  current_weight?: number;
  user_ref?: DocumentReference; // Make user_ref optional as it might not always be there initially
  user_data?: {
    // Define expected structure of user_data
    first_name?: string;
    last_name?: string;
    birth_date?: { seconds: number; nanoseconds: number }; // Example for Firestore Timestamp
    // ... other user fields
  };
  // Include other fields from your patient document as needed
  [key: string]: any; // Allow other properties
}

interface TreatmentPlanFormProps {
  onSave?: (data: TreatmentPlanFormData) => Promise<void>;
  isSubmitting?: boolean;
  patientId?: string;
  tbCode?: string;
  existingPlan?: TreatmentPlan | null;
  isRifampicinResistant?: boolean;
  currentUser?: AuthUser | null;
  isEditMode?: boolean;
  patientData?: PatientPageData | null;
  hasScreening?: boolean;
  hasExistingActivePlan?: boolean;
  existingPlanId?: string | null;
  hasValidGeneXpert?: boolean;
  isPatientDeceased?: boolean;
}

// Helper function to determine badge variant based on patient status
function getPatientStatusVariant(
  status: string
): "default" | "destructive" | "outline" | "secondary" | "warning" {
  switch (status?.toLowerCase()) {
    case "active":
      return "default"; // Or a success-like variant if you have one e.g., green
    case "inactive":
      return "secondary";
    case "completed_treatment":
      return "outline"; // Consider a distinct color like blue
    case "lost_to_follow_up":
      return "warning"; // Amber/yellow
    case "transferred_out":
      return "secondary";
    case "deceased":
      return "destructive"; // Red
    default:
      return "secondary";
  }
}

// Add a new interface for comprehensive prerequisite tracking
interface PatientPrerequisiteStatus {
  isRegistered: boolean;
  hasScreening: boolean;
  hasNotificationForm: boolean;
  hasWeightRecord: boolean;
  hasValidGeneXpert?: boolean;
  isRifampicinResistant?: boolean;
  canCreateTreatmentPlan: boolean;
  patientData: any | null;
  latestWeight: number | null;
  message: string;
  isDeceased?: boolean;
}

export function TreatmentPlanPage() {
  // FORCE CACHE BUST 2024-01-15-14:30:15
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isPatientListLoading, setIsPatientListLoading] = useState(false);
  const [isPlanDetailsLoading, setIsPlanDetailsLoading] = useState(false);
  const [hasAttemptedPatientFetch, setHasAttemptedPatientFetch] =
    useState(false);
  const [hasScreening, setHasScreening] = useState(false);
  const [patientData, setPatientData] = useState<PatientPageData | null>(null);
  const [hasExistingPlan, setHasExistingPlan] = useState(false);
  const [existingPlanData, setExistingPlanData] =
    useState<TreatmentPlan | null>(null);
  const [allPatients, setAllPatients] = useState<PatientPageData[]>([]);
  const [filteredPatients, setFilteredPatients] = useState<PatientPageData[]>(
    []
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedPatientId, setSelectedPatientId] = useState<
    string | undefined
  >(undefined);
  const [planId, setPlanId] = useState<string | null>(null);
  const [hasValidGeneXpert, setHasValidGeneXpert] = useState(false);
  const [isRifampicinResistant, setIsRifampicinResistant] = useState(false);
  const [hasExistingDrTbReferral, setHasExistingDrTbReferral] = useState(false);
  const [drTbReferralLoading, setDrTbReferralLoading] = useState(false);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);

  // Add new state for comprehensive prerequisite tracking
  const [patientPrerequisites, setPatientPrerequisites] =
    useState<PatientPrerequisiteStatus | null>(null);
  const [isLoadingPrerequisites, setIsLoadingPrerequisites] = useState(false);

  // Add this ref to track active requests and prevent race conditions
  const activeRequestRef = useRef(0);
  const isHandlingPatientSelectRef = useRef(false);

  const navigate = useNavigate();
  const { patientId: patientIdFromParams, planId: planIdFromParams } =
    useParams<{
      patientId?: string;
      planId?: string;
    }>();
  const { toast } = useToast();
  const { user } = useAuth();

  const isEditMode = !!planIdFromParams;

  // Define fetchAllPatientsAdapted function before useEffects that use it
  const fetchAllPatientsAdapted = async () => {
    if (!db) {
      console.error("Database not initialized");
      return;
    }

    const requestId = ++activeRequestRef.current;
    setIsPatientListLoading(true);

    try {
      // Use simple query without orderBy to avoid index issues
      const patientsQuery = query(
        collection(db, "patients"),
        limit(100) // Only load 100 patients initially
      );
      const querySnapshot = await getDocs(patientsQuery);

      // Check if this request is still active
      if (requestId !== activeRequestRef.current) return;

      // Batch user data fetches to reduce Firebase read operations
      const patientDataList: PatientPageData[] = [];
      const userRefs = new Set<string>();
      const userDataMap = new Map<string, any>();

      // First, collect all unique user references
      querySnapshot.docs.forEach((patientDoc) => {
        const data = patientDoc.data();
        if (data.user_ref?.id) {
          userRefs.add(data.user_ref.id);
        }
      });

      // Batch fetch user data (limit to 10 concurrent requests to avoid overwhelming Firebase)
      const userRefArray = Array.from(userRefs);
      const batchSize = 10;
      for (let i = 0; i < userRefArray.length; i += batchSize) {
        const batch = userRefArray.slice(i, i + batchSize);
        const userPromises = batch.map(async (userId) => {
          try {
            const userDoc = await getDoc(doc(db, "users", userId));
            if (userDoc.exists()) {
              userDataMap.set(userId, userDoc.data());
            }
          } catch (err) {
            console.error(`Error fetching user ${userId}:`, err);
          }
        });
        await Promise.all(userPromises);

        // Check if request is still active between batches
        if (requestId !== activeRequestRef.current) return;
      }

      // Process patient data with cached user data
      querySnapshot.docs.forEach((patientDoc) => {
        const data = patientDoc.data();
        const userId = data.user_ref?.id;
        const userData = userId ? userDataMap.get(userId) : undefined;

        const patient: PatientPageData = {
          id: patientDoc.id,
          tb_code: data.tb_code,
          name: userData
            ? `${userData.first_name || ""} ${userData.last_name || ""}`.trim()
            : data.tb_code || "Unknown",
          status: data.status || "active",
          user_data: userData,
          ...data,
        };

        patientDataList.push(patient);
      });

      // Sort once at the end
      patientDataList.sort((a, b) => {
        const nameA = (a.name || "").toLowerCase();
        const nameB = (b.name || "").toLowerCase();
        return nameA.localeCompare(nameB);
      });

      // Check if this request is still active before updating state
      if (requestId !== activeRequestRef.current) return;

      console.log(
        "TreatmentPlanPage: Successfully loaded patients:",
        patientDataList.length
      );
      setAllPatients(patientDataList);
      setFilteredPatients(patientDataList);

      if (
        querySnapshot.empty &&
        !isEditMode &&
        !patientIdFromParams &&
        patientDataList.length === 0
      ) {
        toast({
          title: "No patients found",
          description: "Please register patients first.",
          variant: "default",
        });
      }
    } catch (error) {
      console.error("Error fetching all patients:", error);
      if (
        !isEditMode &&
        !patientIdFromParams &&
        requestId === activeRequestRef.current
      ) {
        toast({
          title: "Error",
          description: "Failed to load patient list.",
          variant: "destructive",
        });
      }
    } finally {
      if (requestId === activeRequestRef.current) {
        setIsPatientListLoading(false);
      }
    }
  };

  // Optimize this effect to prevent cascading updates
  useEffect(() => {
    if (!isSubmitting) {
      // Use functional update to prevent unintended re-renders
      setIsLoading((prevLoading) => {
        const newLoadingState = isPatientListLoading || isPlanDetailsLoading;
        return prevLoading !== newLoadingState ? newLoadingState : prevLoading;
      });
    }
  }, [isPatientListLoading, isPlanDetailsLoading, isSubmitting]);

  // Auto-load patients with skeleton loading for better UX
  useEffect(() => {
    // Set loading state immediately for skeleton, then use working retry logic
    if (
      allPatients.length === 0 &&
      !isPatientListLoading &&
      !hasAttemptedPatientFetch
    ) {
      console.log("TreatmentPlanPage: Starting auto-load with skeleton");
      setIsPatientListLoading(true);

      // Use the working handleRetryFetch after short delay for component stabilization
      const autoLoadTimer = setTimeout(() => {
        console.log("TreatmentPlanPage: Triggering auto-load via retry logic");
        handleRetryFetch();
      }, 500);

      return () => clearTimeout(autoLoadTimer);
    }
  }, []); // Empty deps - only run once on mount

  // Add debouncing for search and filtering
  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      let results = allPatients;
      const searchLower = searchQuery.toLowerCase();

      if (searchQuery) {
        results = results.filter(
          (patient) =>
            (patient.name &&
              patient.name.toLowerCase().includes(searchLower)) ||
            (patient.tb_code &&
              patient.tb_code.toLowerCase().includes(searchLower))
        );
      }

      if (statusFilter !== "all") {
        results = results.filter((patient) => patient.status === statusFilter);
      }
      setFilteredPatients(results);
    }, 300); // 300ms debounce

    return () => clearTimeout(debounceTimer);
  }, [allPatients, searchQuery, statusFilter]);

  // Optimize this effect to prevent race conditions
  useEffect(() => {
    let isActive = true;

    const initializeWithParams = async () => {
      try {
        // Increment for this request batch
        const requestId = ++activeRequestRef.current;

        if (planIdFromParams) {
          if (
            !existingPlanData &&
            !isPlanDetailsLoading &&
            isActive &&
            requestId === activeRequestRef.current
          ) {
            // Call loadExistingPlanForEdit directly to avoid dependency issues
            const requestIdLocal = ++activeRequestRef.current;
            setIsPlanDetailsLoading(true);

            try {
              const plan = await treatmentPlanService.getTreatmentPlanById(
                planIdFromParams
              );

              if (requestIdLocal !== activeRequestRef.current || !isActive) {
                return;
              }

              if (!plan) {
                toast({
                  title: "Error",
                  description: "Treatment plan not found.",
                  variant: "destructive",
                });
                navigate("/dashboard/treatment-plans");
                return;
              }

              setExistingPlanData(plan);

              if (plan && plan.patient_ref) {
                const patientDocSnap = await getDoc(plan.patient_ref);

                if (requestIdLocal !== activeRequestRef.current || !isActive) {
                  return;
                }

                if (patientDocSnap.exists()) {
                  const patientRecord = patientDocSnap.data();
                  let patientInfo: PatientPageData = {
                    id: patientDocSnap.id,
                    ...patientRecord,
                  } as PatientPageData;

                  if (patientRecord.user_ref) {
                    try {
                      const userDoc = await getDoc(patientRecord.user_ref);
                      if (userDoc.exists()) {
                        const fetchedUserData = userDoc.data() as any;
                        patientInfo.user_data = {
                          first_name: fetchedUserData.first_name,
                          last_name: fetchedUserData.last_name,
                          birth_date:
                            fetchedUserData.birth_date &&
                            typeof fetchedUserData.birth_date.seconds ===
                              "number" &&
                            typeof fetchedUserData.birth_date.nanoseconds ===
                              "number"
                              ? fetchedUserData.birth_date
                              : undefined,
                        };
                      }
                    } catch (userError) {
                      console.error("Error fetching user document:", userError);
                      patientInfo.user_data = {};
                    }
                  } else {
                    patientInfo.user_data = {};
                  }

                  // Get latest weight
                  const latestWeightValue =
                    await globalWorkflowOrchestrator.getLatestWeight(
                      patientDocSnap.id
                    );
                  patientInfo.current_weight =
                    latestWeightValue !== null ? latestWeightValue : undefined;

                  if (requestIdLocal === activeRequestRef.current && isActive) {
                    setPatientData(patientInfo);
                    setSelectedPatientId(patientDocSnap.id);
                    setIsPatientDeceased(
                      patientInfo.status?.toLowerCase() === "deceased"
                    );
                  }
                }
              }
            } catch (error) {
              console.error("Error loading existing plan for edit:", error);
              if (requestIdLocal === activeRequestRef.current && isActive) {
                toast({
                  title: "Error",
                  description: "Failed to load plan details.",
                  variant: "destructive",
                });
              }
            } finally {
              if (requestIdLocal === activeRequestRef.current && isActive) {
                setIsPlanDetailsLoading(false);
              }
            }
          }
        } else if (patientIdFromParams) {
          if (
            !selectedPatientId &&
            !isPlanDetailsLoading &&
            isActive &&
            requestId === activeRequestRef.current
          ) {
            await handlePatientSelect(patientIdFromParams);
          }
        } else {
          if (isActive && requestId === activeRequestRef.current) {
            setIsPlanDetailsLoading(false);
          }
        }
      } catch (error) {
        console.error("Error in initializeWithParams:", error);
        if (isActive) {
          setIsPlanDetailsLoading(false);
        }
      }
    };

    initializeWithParams();

    return () => {
      isActive = false;
    };
  }, [
    planIdFromParams,
    patientIdFromParams,
    existingPlanData,
    selectedPatientId,
    isPlanDetailsLoading,
  ]); // Removed loadExistingPlanForEdit from dependencies

  const isPatientDataReady = patientData && !isLoading && !isSubmitting;

  const loadExistingPlanForEdit = useCallback(
    async (id: string) => {
      const requestId = ++activeRequestRef.current;
      setIsPlanDetailsLoading(true);

      // Set loading state instead of SweetAlert2
      console.log("Loading treatment plan details...");

      try {
        const plan = await treatmentPlanService.getTreatmentPlanById(id);

        // Check if this request is still active
        if (requestId !== activeRequestRef.current) {
          return;
        }

        if (!plan) {
          toast({
            title: "Error",
            description: "Treatment plan not found.",
            variant: "destructive",
          });
          navigate("/dashboard/treatment-plans");
          return;
        }

        setExistingPlanData(plan);

        if (plan && plan.patient_ref) {
          const patientDocSnap = await getDoc(plan.patient_ref);

          // Check if this request is still active
          if (requestId !== activeRequestRef.current) {
            return;
          }

          if (patientDocSnap.exists()) {
            const patientRecord = patientDocSnap.data();
            let patientInfo: PatientPageData = {
              id: patientDocSnap.id,
              ...patientRecord,
            } as PatientPageData;

            if (patientRecord.user_ref) {
              try {
                const userDoc = await getDoc(patientRecord.user_ref);
                if (userDoc.exists()) {
                  const fetchedUserData = userDoc.data() as any;
                  patientInfo.user_data = {
                    first_name: fetchedUserData.first_name,
                    last_name: fetchedUserData.last_name,
                    birth_date:
                      fetchedUserData.birth_date &&
                      typeof fetchedUserData.birth_date.seconds === "number" &&
                      typeof fetchedUserData.birth_date.nanoseconds === "number"
                        ? fetchedUserData.birth_date
                        : undefined,
                  };
                }
              } catch (userError) {
                console.error("Error fetching user document:", userError);
                patientInfo.user_data = {};
              }
            } else {
              patientInfo.user_data = {};
            }

            // Get latest weight
            const latestWeightValue =
              await globalWorkflowOrchestrator.getLatestWeight(
                patientDocSnap.id
              );
            patientInfo.current_weight =
              latestWeightValue !== null ? latestWeightValue : undefined;

            if (requestId === activeRequestRef.current) {
              setPatientData(patientInfo);
              setSelectedPatientId(patientDocSnap.id);
              setIsPatientDeceased(
                patientInfo.status?.toLowerCase() === "deceased"
              );
            }
          }
        }

        // Success - loading complete
        if (requestId === activeRequestRef.current) {
          console.log("Treatment plan loaded successfully");
        }
      } catch (error) {
        console.error("Error loading existing plan for edit:", error);
        if (requestId === activeRequestRef.current) {
          toast({
            title: "Error",
            description: "Failed to load plan details.",
            variant: "destructive",
          });
        }
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsPlanDetailsLoading(false);
        }
      }
    },
    [toast, navigate]
  );

  const handlePatientSelect = async (patientId: string) => {
    // Use mutex pattern to prevent concurrent executions
    if (isHandlingPatientSelectRef.current) {
      console.log(
        "🚫 handlePatientSelect already running, ignoring duplicate call"
      );
      return;
    }

    isHandlingPatientSelectRef.current = true;

    // Loading patient details
    console.log("Loading patient details...");

    try {
      // Prevent multiple rapid calls for the same patient
      if (selectedPatientId === patientId && isPlanDetailsLoading) {
        console.log(
          "🚫 Ignoring duplicate call for same patient while already loading"
        );
        return;
      }

      const newRequestId = ++activeRequestRef.current;
      console.log(
        "🟡 handlePatientSelect STARTED for patientId:",
        patientId,
        "NEW requestId:",
        newRequestId
      );

      if (!patientId) {
        // Batch reset all related states
        setSelectedPatientId(undefined);
        setPatientData(null);
        setPatientPrerequisites(null);
        setIsLoadingPrerequisites(false);
        setHasScreening(false);
        setHasExistingPlan(false);
        setExistingPlanData(null);
        setHasValidGeneXpert(false);
        setIsRifampicinResistant(false);
        setHasExistingDrTbReferral(false);
        setDrTbReferralLoading(false);
        setIsPatientDeceased(false);
        return;
      }

      if (selectedPatientId === patientId && !patientIdFromParams) {
        return;
      }

      const requestId = newRequestId;

      // Find patient in list first for immediate UI feedback
      const patientFromList = allPatients.find((p) => p.id === patientId);
      if (patientFromList) {
        setSelectedPatientId(patientId);
        setPatientData(patientFromList);
        setIsPatientDeceased(
          patientFromList.status?.toLowerCase() === "deceased"
        );
        console.log(
          "[handlePatientSelect] Immediate patient data set from list:",
          patientFromList
        );
      } else {
        setSelectedPatientId(patientId);
        console.log(
          "[handlePatientSelect] Patient not in list, selectedId set:",
          patientId
        );
      }

      setIsPlanDetailsLoading(true);

      try {
        console.log("🔵 Starting sequential operations...");

        // 1. Get patient details
        console.log("🔵 Step 1: Fetching patient details...");
        const fullPatientDetailsDocRef = doc(
          db,
          COLLECTIONS.PATIENTS,
          patientId
        );
        const patientSnap = await getDoc(fullPatientDetailsDocRef);
        console.log("🔵 Step 1 completed: Patient details fetched");

        // 2. Get latest weight
        console.log("🔵 Step 2: Fetching latest weight...");
        const latestWeightValue =
          await globalWorkflowOrchestrator.getLatestWeight(patientId);
        console.log("🔵 Step 2 completed: Weight fetched");

        // 3. Check for existing treatment plans
        console.log("🔵 Step 3: Checking existing treatment plans...");
        const patientDocRefForPlanCheck = doc(db, "patients", patientId);
        const existingPlansQuery = query(
          collection(db, "treatment_plans"),
          where("patient_ref", "==", patientDocRefForPlanCheck),
          where("status", "in", ["Ongoing", "Pending Start"])
        );
        const existingPlansSnapshot = await getDocs(existingPlansQuery);
        console.log("🔵 Step 3 completed: Treatment plans checked");

        console.log("🔵 All sequential operations completed successfully");

        // Check if this request is still active
        console.log("🔵 Checking if request is still active...", {
          requestId,
          currentActiveRequest: activeRequestRef.current,
        });
        if (requestId !== activeRequestRef.current) {
          console.log("🔴 Request is no longer active, returning early");
          return;
        }
        console.log("🔵 Request is still active, continuing...");

        let detailedPatientData: PatientPageData;
        if (patientSnap.exists()) {
          const patientRecord = patientSnap.data();
          detailedPatientData = {
            ...(patientFromList || {}),
            id: patientSnap.id,
            ...patientRecord,
            tb_code: patientRecord.tb_code || patientFromList?.tb_code || "",
            current_weight:
              latestWeightValue !== null ? latestWeightValue : undefined,
          };

          if (patientRecord.user_ref) {
            try {
              const userDoc = await getDoc(patientRecord.user_ref);
              if (userDoc.exists()) {
                const fetchedUserData = userDoc.data() as any;
                detailedPatientData.user_data = {
                  first_name: fetchedUserData.first_name,
                  last_name: fetchedUserData.last_name,
                  birth_date:
                    fetchedUserData.birth_date &&
                    typeof fetchedUserData.birth_date.seconds === "number" &&
                    typeof fetchedUserData.birth_date.nanoseconds === "number"
                      ? fetchedUserData.birth_date
                      : undefined,
                };
              }
            } catch (userError) {
              console.error(
                "[handlePatientSelect] Error fetching user document:",
                userError
              );
            }
          }
        } else {
          toast({
            title: "Error",
            description: "Could not load full patient details.",
            variant: "destructive",
          });
          setIsPlanDetailsLoading(false);
          return;
        }

        // Check if this request is still active
        if (requestId !== activeRequestRef.current) {
          return;
        }

        // Update patient data state
        setPatientData(detailedPatientData);
        setIsPatientDeceased(
          detailedPatientData.status?.toLowerCase() === "deceased"
        );

        if (!isEditMode) {
          navigate(`/dashboard/treatment-plans/new/${patientId}`, {
            replace: true,
          });
        }

        console.log("🔍 Checking existing treatment plans:", {
          patientId,
          isEditMode,
          planBeingEditedId: planIdFromParams,
          existingPlansFound: existingPlansSnapshot.docs.length,
          plansData: existingPlansSnapshot.docs.map((doc) => ({
            id: doc.id,
            status: doc.data().status,
            created_at: doc.data().created_at,
          })),
        });

        if (!existingPlansSnapshot.empty) {
          const existingPlan =
            existingPlansSnapshot.docs[0].data() as TreatmentPlan;
          const planBeingEditedId = planIdFromParams;

          console.log("🚨 Found existing treatment plan:", {
            existingPlanId: existingPlansSnapshot.docs[0].id,
            existingPlanStatus: existingPlan.status,
            isEditMode,
            planBeingEditedId,
            shouldSetHasExistingPlan: !isEditMode,
          });

          if (!isEditMode) {
            setHasExistingPlan(true);
            setExistingPlanData({
              id: existingPlansSnapshot.docs[0].id,
              ...existingPlan,
            });
            toast({
              title: "Existing Active/Pending Plan",
              description: `Patient already has an ${existingPlan.status.toLowerCase()} treatment plan. Review before creating a new one.`,
              variant: "default",
              duration: 7000,
            });
          } else if (existingPlansSnapshot.docs[0].id !== planBeingEditedId) {
            toast({
              title: "Multiple Active/Pending Plans Detected",
              description: `Patient has another ${existingPlan.status.toLowerCase()} plan besides the one being edited. Review patient records.`,
              variant: "default",
              duration: 7000,
            });
          }
        } else {
          console.log("✅ No existing treatment plans found");
          if (!isEditMode) {
            setHasExistingPlan(false);
            setExistingPlanData(null);
          }
        }

        // 4. Check comprehensive prerequisites (only for new plan creation)
        if (!isEditMode) {
          console.log("🔵 Step 4: Checking comprehensive prerequisites...");
          setIsLoadingPrerequisites(true);

          try {
            const patientChecklist =
              await globalWorkflowOrchestrator.getPatientChecklist(patientId);

            console.log(
              "🎯 Comprehensive prerequisite check result:",
              patientChecklist
            );

            // Check if this request is still active before updating validation states
            if (requestId !== activeRequestRef.current) {
              console.log(
                "🔴 Request no longer active, skipping prerequisite state update"
              );
              return;
            }

            // Update comprehensive prerequisite status
            setPatientPrerequisites(patientChecklist);

            // Update individual states for backward compatibility
            setHasScreening(patientChecklist.hasScreening);
            setHasValidGeneXpert(patientChecklist.hasValidGeneXpert || false);
            setIsRifampicinResistant(
              patientChecklist.isRifampicinResistant || false
            );

            console.log("🔧 Comprehensive prerequisite states updated:", {
              canCreateTreatmentPlan: patientChecklist.canCreateTreatmentPlan,
              hasScreening: patientChecklist.hasScreening,
              hasNotificationForm: patientChecklist.hasNotificationForm,
              hasWeightRecord: patientChecklist.hasWeightRecord,
              hasValidGeneXpert: patientChecklist.hasValidGeneXpert,
              isRifampicinResistant: patientChecklist.isRifampicinResistant,
              isDeceased: patientChecklist.isDeceased,
              message: patientChecklist.message,
            });

            // ⚠️ CRITICAL DEBUG: Check if form should be hidden
            console.log("⚠️ SHOULD FORM BE HIDDEN?", {
              canCreateTreatmentPlan: patientChecklist.canCreateTreatmentPlan,
              isDeceased: patientChecklist.isDeceased,
              shouldHideForm:
                !patientChecklist.canCreateTreatmentPlan ||
                patientChecklist.isDeceased,
            });
          } catch (error) {
            console.error("Error checking comprehensive prerequisites:", error);
            // Check if this request is still active before updating error states
            if (requestId === activeRequestRef.current) {
              setPatientPrerequisites(null);
              setHasScreening(false);
              setHasValidGeneXpert(false);
              setIsRifampicinResistant(false);
            }
          } finally {
            if (requestId === activeRequestRef.current) {
              setIsLoadingPrerequisites(false);
            }
          }
          console.log(
            "🔵 Step 4 completed: Comprehensive prerequisite check done"
          );
        } else {
          // For edit mode, we don't need to check prerequisites
          if (requestId === activeRequestRef.current) {
            setPatientPrerequisites(null);
            setHasScreening(true);
            setHasValidGeneXpert(true);
            setIsRifampicinResistant(false);
            setIsLoadingPrerequisites(false);
          }
        }

        // Success - loading complete
        if (requestId === activeRequestRef.current) {
          console.log("Patient selection completed successfully");
        }
      } catch (error) {
        console.error("🔥 ERROR in handlePatientSelect:", error);
        console.error("🔥 ERROR stack:", error.stack);
        if (requestId === activeRequestRef.current) {
          toast({
            title: "Error",
            description: "Failed to load patient details for the form.",
            variant: "destructive",
          });
          setSelectedPatientId(undefined);
          setPatientData(null);
          setPatientPrerequisites(null);
          setIsLoadingPrerequisites(false);
        }
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsPlanDetailsLoading(false);
        }
      }
    } finally {
      // Always reset the mutex when done
      isHandlingPatientSelectRef.current = false;
    }
  };

  // validateDependencies function removed - now handled by form component

  const handleSubmit = async (formData: TreatmentPlanFormData) => {
    setIsSubmitting(true);
    const requestId = ++activeRequestRef.current;

    try {
      if (
        formData.current_weight === undefined ||
        formData.current_weight === null ||
        formData.current_weight <= 0
      ) {
        toast({
          title: "Missing or Invalid Weight",
          description:
            "Patient's current weight is required and must be greater than 0.",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      const startDateValidation = validateDateForFirestore(formData.start_date);
      const endDateValidation = validateDateForFirestore(formData.end_date);

      if (!startDateValidation.isValid || !endDateValidation.isValid) {
        toast({
          title: "Invalid Date Format",
          description:
            startDateValidation.errorMessage ||
            endDateValidation.errorMessage ||
            "Please ensure dates are valid.",
          variant: "destructive",
        });
        setIsSubmitting(false);
        return;
      }

      const submissionDataForCreate: Omit<
        TreatmentPlan,
        "id" | "created_at" | "updated_at" | "weight_band" | "tablet_count"
      > & { current_weight: number; end_date: Timestamp } = {
        patient_ref: formData.patient_ref as DocumentReference,
        tb_code: formData.tb_code,
        regimen_ref: formData.regimen_ref as DocumentReference,
        healthcare_worker_ref:
          formData.healthcare_worker_ref as DocumentReference,
        start_date: startDateValidation.timestamp as Timestamp,
        end_date: endDateValidation.timestamp as Timestamp,
        status: formData.status,
        notes: formData.notes,
        relapse_reference_ref: formData.relapse_reference_ref || null,
        current_weight: formData.current_weight,
        is_adult_dosing: formData.is_adult_dosing, // Include is_adult_dosing field
        // Include new prescription fields
        prescribed_by_name: (formData as any).prescribed_by_name,
        prescription_proof_url: (formData as any).prescription_proof_url,
      };

      if (isEditMode && planIdFromParams) {
        console.log(
          "Updating treatment plan with ID:",
          planIdFromParams,
          formData
        );
        const updateData = {
          ...formData,
          start_date: startDateValidation.timestamp as Timestamp,
          end_date: endDateValidation.timestamp as Timestamp,
        };
        await treatmentPlanService.updateTreatmentPlan(
          planIdFromParams,
          updateData as any
        );

        if (requestId === activeRequestRef.current) {
          toast({
            title: "Treatment Plan Updated",
            description: "The treatment plan has been updated successfully.",
          });
        }
      } else {
        console.log(
          "🚨🚨🚨 ABOUT TO CALL createTreatmentPlan 🚨🚨🚨",
          submissionDataForCreate
        );
        console.log("🔍 DEBUG submissionDataForCreate.is_adult_dosing:", {
          is_adult_dosing: submissionDataForCreate.is_adult_dosing,
          typeof_is_adult_dosing:
            typeof submissionDataForCreate.is_adult_dosing,
          current_weight: submissionDataForCreate.current_weight,
          typeof_current_weight: typeof submissionDataForCreate.current_weight,
        });
        const newPlanId = await treatmentPlanService.createTreatmentPlan(
          submissionDataForCreate
        );

        if (requestId === activeRequestRef.current) {
          toast({
            title: "Treatment Plan Created",
            description: "The treatment plan has been created successfully.",
          });

          // Don't navigate immediately - let the form component handle navigation
          // after showing success dialog to prevent hook violations
          // The form's success dialog will handle navigation
        }
      }
    } catch (error: any) {
      console.error("Error saving treatment plan:", error);
      console.error("Error stack:", error.stack);
      console.error("Error details:", {
        name: error.name,
        message: error.message,
        cause: error.cause,
        code: error.code,
      });

      if (requestId === activeRequestRef.current) {
        toast({
          title: "Error",
          description: `Failed to save treatment plan: ${
            error.message || "Unknown error"
          }`,
          variant: "destructive",
        });
      }
    } finally {
      if (requestId === activeRequestRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  // Add debouncing to search function
  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
  };

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value);
  };

  const handleRetryFetch = () => {
    try {
      // Reset request tracking
      activeRequestRef.current = 0;
      // Clear existing data
      setAllPatients([]);
      setFilteredPatients([]);
      setIsPatientListLoading(true);
      setHasAttemptedPatientFetch(false); // Reset this so useEffect can trigger again

      // Use setTimeout to avoid direct call that might cause error boundary
      setTimeout(() => {
        fetchAllPatientsAdapted().catch((error) => {
          console.error("Error in retry fetch:", error);
          setIsPatientListLoading(false);
          toast({
            title: "Retry Failed",
            description: "Failed to reload patients. Please refresh the page.",
            variant: "destructive",
          });
        });
      }, 100);
    } catch (error) {
      console.error("Error in handleRetryFetch:", error);
      setIsPatientListLoading(false);
    }
  };

  // Show skeleton loader only when absolutely necessary - avoid blocking the whole page
  const shouldShowFullPageLoader =
    isLoading &&
    allPatients.length === 0 &&
    !selectedPatientId &&
    !planIdFromParams &&
    hasAttemptedPatientFetch; // Only show if we've actually attempted to fetch

  // Add warning for ongoing async operations
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      // Check if any critical async operations are ongoing
      const hasOngoingOperations =
        isSubmitting ||
        isPlanDetailsLoading ||
        isPatientListLoading ||
        isHandlingPatientSelectRef.current;

      if (hasOngoingOperations) {
        const message =
          "You have unsaved changes or ongoing operations. Are you sure you want to leave?";
        event.preventDefault();
        event.returnValue = message; // For older browsers
        return message;
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isSubmitting, isPlanDetailsLoading, isPatientListLoading]);

  return (
    <>
      {/* Always render submitting indicator when needed */}
      {isSubmitting && <SubmittingIndicator />}

      {/* Show full page loader when needed */}
      {shouldShowFullPageLoader && (
        <div className="container mx-auto py-6 sm:py-10 flex justify-center items-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="h-10 w-10 sm:h-12 sm:w-12 animate-spin text-primary" />
            <span className="text-sm sm:text-lg text-muted-foreground">
              Loading Treatment Plan Module...
            </span>
          </div>
        </div>
      )}

      {/* Main content - only show when not submitting and not showing full page loader */}
      {!isSubmitting && !shouldShowFullPageLoader && (
        <WithAuthorization
          resource="treatment_plan"
          action={isEditMode ? "update" : "create"}
          fallback={
            <AccessDenied message="You are not authorized for this action." />
          }
        >
          <div className="container mx-auto py-4 sm:py-6 px-3 sm:px-4 lg:px-6">
            {/* Enhanced header with better mobile layout */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4 sm:mb-6">
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    navigate(
                      isEditMode && planIdFromParams
                        ? `/dashboard/treatment-plans/view/${planIdFromParams}`
                        : "/dashboard/treatment-plans"
                    )
                  }
                  className="shrink-0"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-semibold truncate">
                    {isEditMode
                      ? existingPlanData?.status === "Ongoing"
                        ? "View Treatment Plan (Ongoing)"
                        : "Edit Treatment Plan"
                      : "Create New Treatment Plan"}
                  </h1>
                </div>
              </div>
              {isEditMode && patientData && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => loadExistingPlanForEdit(planIdFromParams!)}
                  disabled={isPlanDetailsLoading}
                  className="w-full sm:w-auto"
                >
                  <RefreshCw
                    className={`mr-2 h-4 w-4 ${
                      isPlanDetailsLoading ? "animate-spin" : ""
                    }`}
                  />
                  Refresh Plan Data
                </Button>
              )}
            </div>

            {/* Mobile-responsive grid layout */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
              {/* Patient Selection Sidebar - Enhanced for mobile */}
              <div
                className={cn("xl:col-span-1 order-first xl:order-none", {
                  "hidden xl:block": isEditMode && selectedPatientId,
                })}
              >
                <Card className="shadow-sm border border-border/50">
                  <CardHeader className="border-b p-4 sm:p-6">
                    <CardTitle className="text-lg sm:text-xl flex items-center">
                      <Users className="mr-2 h-5 w-5 text-primary" />
                      <span className="truncate">Select Patient</span>
                    </CardTitle>
                    <div className="space-y-3">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by name or TB code..."
                          className="pl-10 h-9 text-sm"
                          value={searchQuery}
                          onChange={handleSearchChange}
                        />
                      </div>
                      <Tabs
                        value={statusFilter}
                        onValueChange={handleStatusFilterChange}
                        className="w-full"
                      >
                        <TabsList className="grid grid-cols-3 w-full h-8 text-xs sm:h-9 sm:text-sm">
                          <TabsTrigger
                            value="all"
                            className="text-xs sm:text-sm"
                          >
                            All
                          </TabsTrigger>
                          <TabsTrigger
                            value="active"
                            className="text-xs sm:text-sm"
                          >
                            Active
                          </TabsTrigger>
                          <TabsTrigger
                            value="inactive"
                            className="text-xs sm:text-sm"
                          >
                            Inactive
                          </TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 max-h-[50vh] xl:max-h-[calc(100vh-350px)] overflow-y-auto">
                    {isPatientListLoading && allPatients.length === 0 ? (
                      <div className="p-4 sm:p-6 text-center">
                        <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto mb-2" />
                        <p className="text-sm text-muted-foreground">
                          Loading patients...
                        </p>
                      </div>
                    ) : filteredPatients.length > 0 ? (
                      <div className="divide-y divide-border">
                        {filteredPatients.map((patient) => (
                          <div
                            key={patient.id}
                            className={cn(
                              "flex items-center p-3 sm:p-4 hover:bg-muted/50 cursor-pointer transition-colors group",
                              selectedPatientId === patient.id
                                ? "bg-primary/10 border-l-4 border-l-primary"
                                : "border-l-4 border-l-transparent"
                            )}
                            onClick={() => handlePatientSelect(patient.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handlePatientSelect(patient.id);
                              }
                            }}
                            aria-label={`Select patient ${patient.name}`}
                          >
                            <User className="mr-3 h-5 w-5 flex-shrink-0 text-muted-foreground group-hover:text-primary" />
                            <div className="flex-grow min-w-0">
                              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1 sm:gap-2">
                                <span
                                  className="font-medium text-sm sm:text-base truncate"
                                  title={patient.name}
                                >
                                  {patient.name || "Unnamed Patient"}
                                </span>
                                <Badge
                                  variant={
                                    selectedPatientId === patient.id
                                      ? "default"
                                      : "secondary"
                                  }
                                  className="text-xs shrink-0 self-start"
                                >
                                  {patient.tb_code}
                                </Badge>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mt-1">
                                <p className="text-xs text-muted-foreground">
                                  DOB:{" "}
                                  {patient.user_data?.birth_date
                                    ? format(
                                        new Date(
                                          patient.user_data.birth_date.seconds *
                                            1000
                                        ),
                                        "MM/dd/yyyy"
                                      )
                                    : "N/A"}
                                </p>
                                <Badge
                                  variant={getPatientStatusVariant(
                                    patient.status
                                  )}
                                  className="text-xs capitalize self-start"
                                >
                                  {patient.status}
                                </Badge>
                              </div>
                            </div>
                            {selectedPatientId === patient.id && (
                              <CheckCircle2 className="ml-3 h-5 w-5 text-primary flex-shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 sm:p-6 text-center text-muted-foreground">
                        <Users className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                        <p className="text-sm font-medium">No patients found</p>
                        <p className="text-xs mt-1">
                          {allPatients.length === 0 && !isPatientListLoading
                            ? "No patients registered yet."
                            : "Try adjusting your search or filter."}
                        </p>
                        {allPatients.length === 0 && !isPatientListLoading && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRetryFetch}
                            className="mt-3"
                          >
                            <RefreshCw className="mr-2 h-3 w-3" />
                            {hasAttemptedPatientFetch
                              ? "Retry Loading Patients"
                              : "Load Patients"}
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Main Content Area - Enhanced for mobile */}
              <div className="xl:col-span-2">
                {(() => {
                  // 1. No patient selected - Enhanced empty state
                  if (!selectedPatientId) {
                    return (
                      <Card className="shadow-sm h-full flex flex-col items-center justify-center min-h-[400px] sm:min-h-[500px] bg-muted/20 border-dashed">
                        <div className="text-center p-6 sm:p-10 max-w-md mx-auto">
                          <div className="p-4 rounded-full bg-primary/10 mx-auto mb-6 w-fit">
                            <Users className="h-12 w-12 sm:h-16 sm:w-16 text-primary/60" />
                          </div>
                          <h3 className="text-lg sm:text-xl font-semibold text-muted-foreground mb-2">
                            Select a Patient
                          </h3>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            Choose a patient from the list on the left to
                            proceed with creating their treatment plan.
                          </p>
                          {/* Mobile hint */}
                          <div className="xl:hidden mt-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                            <p className="text-xs text-blue-700 text-center">
                              💡 Scroll up to see the patient list on mobile
                            </p>
                          </div>
                        </div>
                      </Card>
                    );
                  }

                  // Show loading while patient details are being fetched
                  if (
                    isLoading ||
                    (isPlanDetailsLoading && (!patientData || !patientData.id))
                  ) {
                    return <LoadingSkeletonForm />;
                  }

                  // Patient not found error
                  if (!patientData || !patientData.id) {
                    return (
                      <Card className="shadow-sm h-full flex flex-col items-center justify-center min-h-[400px] bg-muted/20 border-dashed">
                        <div className="text-center p-10">
                          <FileWarning className="mx-auto h-16 w-16 text-destructive/50 mb-6" />
                          <h3 className="text-xl font-semibold text-destructive mb-2">
                            Patient Details Not Found
                          </h3>
                          <p className="text-muted-foreground">
                            The selected patient could not be found or their
                            details could not be loaded.
                          </p>
                          <Button
                            variant="outline"
                            onClick={() =>
                              handlePatientSelect(selectedPatientId)
                            }
                            disabled={isPlanDetailsLoading || isLoading}
                            className="mt-4"
                          >
                            {isPlanDetailsLoading || isLoading ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                                Retrying...
                              </>
                            ) : (
                              "Retry"
                            )}
                          </Button>
                        </div>
                      </Card>
                    );
                  }

                  // Patient is deceased
                  if (isPatientDeceased) {
                    return (
                      <Alert
                        variant="destructive"
                        className="border-red-500 bg-red-50 dark:bg-red-900/30 p-6"
                      >
                        <Skull className="h-6 w-6 text-red-700 dark:text-red-400" />
                        <AlertTitle className="text-lg font-semibold text-red-700 dark:text-red-300">
                          Patient Deceased
                        </AlertTitle>
                        <AlertDescription className="text-red-600 dark:text-red-400 mt-1">
                          This patient has been marked as deceased. No further
                          treatment plans can be created or modified.
                        </AlertDescription>
                      </Alert>
                    );
                  }

                  // Show loading state for prerequisites check
                  if (isLoadingPrerequisites && !isEditMode) {
                    return (
                      <Card className="shadow-sm">
                        <CardHeader className="bg-muted/30 border-b">
                          <CardTitle className="text-xl flex items-center gap-2">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            Checking Prerequisites
                          </CardTitle>
                          <CardDescription>
                            Verifying requirements for patient:{" "}
                            <span className="font-semibold">
                              {patientData.user_data?.first_name ||
                                patientData.name ||
                                "N/A"}{" "}
                              {patientData.user_data?.last_name || ""}(
                              {patientData.tb_code || "N/A"})
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6 pb-8">
                          <div className="flex items-center justify-center p-8">
                            <div className="text-center">
                              <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
                              <p className="text-muted-foreground">
                                Checking patient prerequisites...
                              </p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  }

                  // Show prerequisite checklist if requirements are not met
                  console.log(
                    "🔍 Checking prerequisite rendering conditions:",
                    {
                      isEditMode,
                      patientPrerequisites,
                      canCreateTreatmentPlan:
                        patientPrerequisites?.canCreateTreatmentPlan,
                      isDeceased: patientPrerequisites?.isDeceased,
                      isRifampicinResistant:
                        patientPrerequisites?.isRifampicinResistant,
                      shouldShowChecklist:
                        !isEditMode &&
                        patientPrerequisites &&
                        (!patientPrerequisites.canCreateTreatmentPlan ||
                          patientPrerequisites.isDeceased),
                    }
                  );

                  if (
                    !isEditMode &&
                    patientPrerequisites &&
                    (!patientPrerequisites.canCreateTreatmentPlan ||
                      patientPrerequisites.isDeceased)
                  ) {
                    return (
                      <Card className="shadow-sm">
                        <CardHeader className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800">
                          <div className="flex justify-between items-center">
                            <div>
                              <CardTitle className="text-xl flex items-center gap-2 text-amber-800 dark:text-amber-200">
                                <AlertTriangle className="h-5 w-5" />
                                Prerequisites Not Met
                              </CardTitle>
                              <CardDescription className="text-amber-700 dark:text-amber-300">
                                For patient:{" "}
                                <span className="font-semibold">
                                  {patientData.user_data?.first_name ||
                                    patientData.name ||
                                    "N/A"}{" "}
                                  {patientData.user_data?.last_name || ""}(
                                  {patientData.tb_code || "N/A"})
                                </span>
                              </CardDescription>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedPatientId(undefined);
                                setPatientData(null);
                                setPatientPrerequisites(null);
                                setExistingPlanData(null);
                                setHasExistingPlan(false);
                                setHasScreening(false);
                                setHasValidGeneXpert(false);
                                setIsRifampicinResistant(false);
                                setHasExistingDrTbReferral(false);
                                setIsPatientDeceased(false);
                                navigate("/dashboard/treatment-plans/new", {
                                  replace: true,
                                });
                              }}
                            >
                              <Users className="mr-2 h-4 w-4" /> Change Patient
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="pt-6 pb-8">
                          {/* Show summary of what's missing */}
                          <div className="mb-6">
                            <Alert
                              variant="warning"
                              className="border-amber-400 bg-amber-50 dark:bg-amber-950/50"
                            >
                              <AlertCircle className="h-4 w-4" />
                              <AlertTitle>
                                Treatment Plan Cannot Be Created
                              </AlertTitle>
                              <AlertDescription>
                                {patientPrerequisites.message}
                              </AlertDescription>
                            </Alert>
                          </div>

                          {/* Patient Summary */}
                          <div className="bg-stone-50 dark:bg-stone-800/30 p-4 rounded-lg mb-6 border border-stone-200 dark:border-stone-700/50">
                            <h3 className="text-sm font-medium mb-3 flex items-center text-muted-foreground">
                              <ClipboardList className="h-4 w-4 mr-2" /> Patient
                              Summary
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                              <div>
                                <span className="text-muted-foreground">
                                  TB Code:
                                </span>{" "}
                                {patientData.tb_code || "N/A"}
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  Type:
                                </span>{" "}
                                {patientData.patient_type || "N/A"}
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  DOB:
                                </span>{" "}
                                {patientData.user_data?.birth_date
                                  ? format(
                                      new Date(
                                        patientData.user_data.birth_date
                                          .seconds * 1000
                                      ),
                                      "MM/dd/yyyy"
                                    )
                                  : "N/A"}
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  Weight:
                                </span>{" "}
                                {patientData.current_weight
                                  ? `${patientData.current_weight} kg`
                                  : "N/A"}
                              </div>
                            </div>
                          </div>

                          {/* Show Patient Checklist Component */}
                          <PatientChecklist
                            prerequisiteStatus={{
                              isValid:
                                patientPrerequisites.canCreateTreatmentPlan,
                              patientData: patientPrerequisites.patientData,
                              latestWeight: patientPrerequisites.latestWeight,
                              hasScreening: patientPrerequisites.hasScreening,
                              hasNotificationForm:
                                patientPrerequisites.hasNotificationForm,
                              hasValidGeneXpert:
                                patientPrerequisites.hasValidGeneXpert,
                              isRifampicinResistant:
                                patientPrerequisites.isRifampicinResistant,
                              hasExistingActivePlan: hasExistingPlan,
                              message: patientPrerequisites.message,
                            }}
                            patientId={selectedPatientId!}
                          />

                          {/* Refresh Prerequisites Button */}
                          <div className="mt-6 flex justify-center">
                            <Button
                              variant="outline"
                              onClick={() =>
                                handlePatientSelect(selectedPatientId!)
                              }
                              disabled={isLoadingPrerequisites}
                            >
                              {isLoadingPrerequisites ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Checking...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="mr-2 h-4 w-4" />
                                  Recheck Prerequisites
                                </>
                              )}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  }

                  // Show main form (prerequisites are met or in edit mode)
                  return (
                    <Card className="shadow-sm">
                      <CardHeader className="bg-muted/30 border-b">
                        <div className="flex justify-between items-center">
                          <div>
                            <CardTitle className="text-xl">
                              Treatment Plan Details
                            </CardTitle>
                            <CardDescription>
                              For patient:{" "}
                              <span className="font-semibold">
                                {patientData.user_data?.first_name ||
                                  patientData.name ||
                                  "N/A"}{" "}
                                {patientData.user_data?.last_name || ""}(
                                {patientData.tb_code || "N/A"})
                              </span>
                            </CardDescription>
                          </div>
                          {!isEditMode && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedPatientId(undefined);
                                setPatientData(null);
                                setPatientPrerequisites(null);
                                setExistingPlanData(null);
                                setHasExistingPlan(false);
                                setHasScreening(false);
                                setHasValidGeneXpert(false);
                                setIsRifampicinResistant(false);
                                setHasExistingDrTbReferral(false);
                                setIsPatientDeceased(false);
                                navigate("/dashboard/treatment-plans/new", {
                                  replace: true,
                                });
                              }}
                            >
                              <Users className="mr-2 h-4 w-4" /> Change Patient
                            </Button>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent className="pt-6 pb-8">
                        {/* Show success indicator if prerequisites were checked and passed */}
                        {!isEditMode &&
                          patientPrerequisites &&
                          patientPrerequisites.canCreateTreatmentPlan && (
                            <div className="mb-6">
                              <Alert className="border-green-400 bg-green-50 dark:bg-green-950/50">
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                                <AlertTitle className="text-green-800 dark:text-green-200">
                                  Prerequisites Met
                                </AlertTitle>
                                <AlertDescription className="text-green-700 dark:text-green-300">
                                  All requirements satisfied. Ready to create
                                  treatment plan.
                                </AlertDescription>
                              </Alert>
                            </div>
                          )}

                        <div className="bg-stone-50 dark:bg-stone-800/30 p-4 rounded-lg mb-6 border border-stone-200 dark:border-stone-700/50">
                          <h3 className="text-sm font-medium mb-3 flex items-center text-muted-foreground">
                            <ClipboardList className="h-4 w-4 mr-2" /> Patient
                            Summary
                          </h3>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                            <div>
                              <span className="text-muted-foreground">
                                TB Code:
                              </span>{" "}
                              {patientData.tb_code || "N/A"}
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Type:
                              </span>{" "}
                              {patientData.patient_type || "N/A"}
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                DOB:
                              </span>{" "}
                              {patientData.user_data?.birth_date
                                ? format(
                                    new Date(
                                      patientData.user_data.birth_date.seconds *
                                        1000
                                    ),
                                    "MM/dd/yyyy"
                                  )
                                : "N/A"}
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Weight:
                              </span>{" "}
                              {isEditMode && existingPlanData?.current_weight
                                ? `${existingPlanData.current_weight} kg`
                                : patientData.current_weight
                                ? `${patientData.current_weight} kg`
                                : "N/A"}
                            </div>
                          </div>
                        </div>

                        <TreatmentPlanForm
                          onSave={handleSubmit}
                          isSubmitting={isSubmitting}
                          patientId={selectedPatientId}
                          tbCode={patientData?.tb_code}
                          existingPlan={existingPlanData}
                          currentUser={user}
                          isEditMode={isEditMode}
                          patientData={patientData}
                        />
                      </CardContent>
                    </Card>
                  );
                })()}
              </div>
            </div>
          </div>
        </WithAuthorization>
      )}
    </>
  );
}

// Export the component wrapped with error boundary
export default function TreatmentPlanPageWithErrorBoundary() {
  return (
    <TreatmentPlanErrorBoundary>
      <TreatmentPlanPage />
    </TreatmentPlanErrorBoundary>
  );
}
