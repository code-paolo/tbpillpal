import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  collection,
  getDocs,
  query,
  where,
  getDoc,
  doc,
  Timestamp,
  DocumentReference,
  limit,
  startAfter,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { LabResultsForm } from "./lab-results-form";
import {
  labResultsService,
  LabResult,
  LabTestType,
} from "./lab-results-service";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertCircle,
  Loader2,
  FileImage,
  Calendar,
  Edit,
  ExternalLink,
  ArrowLeft,
  Plus,
  LayoutGrid,
  List,
  X,
  Printer,
  Skull,
  Search as SearchIcon,
  User as UserIcon,
  ChevronDown,
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { LabResultEditModal } from "./components/lab-result-edit-modal";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { workflowOrchestrator as globalWorkflowOrchestrator } from "@/features/workflow/workflow-orchestrator";
import { COLLECTIONS } from "@/lib/constants/collections";
import { drTbWorkflowService } from "./dr-tb-workflow-service";
import { tbCaseHistoryService } from "../tb-case-history/tb-case-history-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowUpDown,
  User,
  Phone,
  UserCircle,
  MapPin,
  Stethoscope,
  Hash,
  CreditCard,
} from "lucide-react";

// Performance optimization: Use weak caching for frequently accessed data
const userDataCache = new Map<string, any>();
const patientDataCache = new Map<string, EnhancedLabPagePatientData>();
const screeningCache = new Map<string, boolean>();

// Debounce hook for search optimization
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

// Helper function to fetch user name from a user document reference with caching
const fetchUserNameFromUserRef = async (
  userDocRef: DocumentReference | undefined
): Promise<string> => {
  if (!userDocRef) return "Unknown User (No Ref)";

  const cacheKey = userDocRef.id;
  if (userDataCache.has(cacheKey)) {
    const userData = userDataCache.get(cacheKey);
    const fullName = `${userData.first_name || ""} ${
      userData.middle_name ? userData.middle_name.charAt(0) + ". " : ""
    }${userData.last_name || ""} ${userData.suffix || ""}`
      .replace(/\s+/g, " ")
      .trim();
    return fullName || "Unnamed User";
  }

  try {
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
      const userData = userDoc.data();
      userDataCache.set(cacheKey, userData);
      const fullName = `${userData.first_name || ""} ${
        userData.middle_name ? userData.middle_name.charAt(0) + ". " : ""
      }${userData.last_name || ""} ${userData.suffix || ""}`
        .replace(/\s+/g, " ")
        .trim();
      return fullName || "Unnamed User";
    }
    return "User Not Found";
  } catch (error) {
    console.error("Error fetching user name by ref:", error);
    return "Error Fetching Name";
  }
};

// Enhanced patient data interface with all fields for comprehensive filtering
interface EnhancedLabPagePatientData {
  id: string;
  name: string; // Combined name for display
  display_name?: string; // Formatted display name
  tb_code: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  suffix?: string;
  sex?: string;
  birth_date?: Timestamp | Date | null;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  contact_number?: string;
  email_address?: string;
  is_deceased: boolean;
  user_ref: DocumentReference;
  experience: number;
  patient_type: string;
  status?: "active" | "deceased" | "transferred" | "lost_to_followup";
  rank_ref?: DocumentReference;
  date_of_death?: Timestamp | Date;
  streak?: number;
  created_at?: Timestamp | Date | null;
  updated_at?: Timestamp | Date | null;
}

// Define possible patient statuses
const PATIENT_STATUSES = [
  "Screening",
  "Active",
  "Treatment Completed",
  "Cured",
  "Lost to Follow-up",
  "Deceased",
] as const;
type PatientStatus = (typeof PATIENT_STATUSES)[number];

// Helper function to convert status to title case - exactly like patients-selection-page
const formatStatusToTitleCase = (status: string | undefined): string => {
  if (!status) return "Unknown";

  const statusMap: Record<string, string> = {
    active: "Active",
    screening: "Screening",
    treatment_completed: "Treatment Completed",
    "treatment completed": "Treatment Completed",
    cured: "Cured",
    lost_to_followup: "Lost to Follow-up",
    "lost to follow-up": "Lost to Follow-up",
    lost_to_follow_up: "Lost to Follow-up",
    deceased: "Deceased",
    referred: "Referred",
    pending: "Pending",
    completed: "Completed",
    ongoing: "Ongoing",
    failed: "Failed",
    abandoned: "Abandoned",
    transferred: "Transferred",
  };

  const lowerStatus = status.toLowerCase();
  if (statusMap[lowerStatus]) {
    return statusMap[lowerStatus];
  }

  return status
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// Format patient address for display
const formatPatientAddress = (patient: any) => {
  const parts = [];
  if (patient.house_no) parts.push(patient.house_no);
  if (patient.street) parts.push(patient.street);
  if (patient.barangay) parts.push(patient.barangay);
  if (patient.city) parts.push(patient.city);
  if (patient.province) parts.push(patient.province);
  return parts.length > 0 ? parts.join(", ") : "No address";
};

// Helper function for patient status styling - exactly like patients-selection-page
const getPatientStatusStyles = (
  status: PatientStatus | string | undefined,
  viewMode: "table" | "cards" = "table"
) => {
  // Keep table rows and cards with neutral styling
  let tableClassName = "group hover:bg-muted/50";
  let cardClassName =
    "overflow-hidden hover:shadow-md transition-all duration-300 border-l-4 border-muted";
  let badgeClassName = "";

  // Normalize status for comparison
  const normalizedStatus = formatStatusToTitleCase(status);

  // Only apply colors to the badge, not the row/card borders
  switch (normalizedStatus) {
    case "Active":
      badgeClassName =
        "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-300 font-medium";
      break;
    case "Screening":
      badgeClassName =
        "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border-blue-300 font-medium";
      break;
    case "Treatment Completed":
      badgeClassName =
        "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300 border-indigo-300 font-medium";
      break;
    case "Cured":
      badgeClassName =
        "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 border-emerald-300 font-medium";
      break;
    case "Completed":
      badgeClassName =
        "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border-teal-300 font-medium";
      break;
    case "Lost to Follow-up":
      badgeClassName =
        "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 border-amber-300 font-medium";
      break;
    case "Deceased":
      badgeClassName =
        "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-300 font-medium";
      break;
    case "Referred":
      badgeClassName =
        "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border-purple-300 font-medium";
      break;
    case "Pending":
      badgeClassName =
        "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300 border-orange-300 font-medium";
      break;
    case "Ongoing":
      badgeClassName =
        "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300 border-cyan-300 font-medium";
      break;
    case "Failed":
      badgeClassName =
        "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-300 font-medium";
      break;
    case "Abandoned":
      badgeClassName =
        "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300 border-rose-300 font-medium";
      break;
    case "Transferred":
      badgeClassName =
        "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300 border-violet-300 font-medium";
      break;
    default:
      badgeClassName =
        "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300 border-gray-300 font-medium";
      break;
  }
  return { tableClassName, cardClassName, badgeClassName };
};

// Optimized patient data fetching with enhanced user data and parallel queries
const fetchPatientWithUserData = async (
  patientDoc: any
): Promise<EnhancedLabPagePatientData | null> => {
  const patient = { id: patientDoc.id, ...patientDoc.data() };

  if (!patient.user_ref) {
    console.warn(`Patient ${patient.id} is missing user_ref.`);
    return null;
  }

  const cacheKey = patient.id;
  if (patientDataCache.has(cacheKey)) {
    return patientDataCache.get(cacheKey)!;
  }

  try {
    const userSnap = await getDoc(patient.user_ref);
    if (userSnap.exists()) {
      const userData = userSnap.data() as {
        first_name?: string;
        middle_name?: string;
        last_name?: string;
        suffix?: string;
        sex?: string;
        birth_date?: Timestamp | Date;
        house_no?: string;
        street?: string;
        barangay?: string;
        city?: string;
        province?: string;
        contact_number?: string;
        email_address?: string;
      };

      // Create display name with middle initial format
      const firstName = userData.first_name || "";
      const middleName = userData.middle_name || "";
      const lastName = userData.last_name || "";
      const suffix = userData.suffix || "";

      let display_name = "";
      if (middleName) {
        display_name = `${firstName} ${middleName.charAt(0)}. ${lastName}`;
      } else {
        display_name = `${firstName} ${lastName}`;
      }

      // Only add suffix if it exists and is not empty
      if (suffix && suffix.trim() !== "") {
        display_name += ` ${suffix}`;
      }

      display_name = display_name.trim();

      const patientData: EnhancedLabPagePatientData = {
        id: patient.id,
        name: `${display_name} (${patient.tb_code || "N/A"})`,
        display_name,
        tb_code: patient.tb_code || "N/A",
        first_name: userData.first_name || "",
        middle_name: userData.middle_name || "",
        last_name: userData.last_name || "",
        suffix: userData.suffix || "",
        sex: userData.sex || "",
        birth_date: userData.birth_date || null,
        house_no: userData.house_no || "",
        street: userData.street || "",
        barangay: userData.barangay || "",
        city: userData.city || "",
        province: userData.province || "",
        contact_number: userData.contact_number || "",
        email_address: userData.email_address || "",
        is_deceased: patient.status === "deceased",
        user_ref: patient.user_ref,
        experience: patient.experience || 0,
        patient_type: patient.patient_type || "new",
        status:
          (patient.status as EnhancedLabPagePatientData["status"]) || "active",
        rank_ref: patient.rank_ref,
        date_of_death: patient.date_of_death,
        streak: patient.streak || 0,
        created_at: patient.created_at,
        updated_at: patient.updated_at,
      };

      patientDataCache.set(cacheKey, patientData);
      return patientData;
    }

    console.warn(
      `User document not found for user_ref ${patient.user_ref.id} on patient ${patient.id}`
    );
    return null;
  } catch (error) {
    console.error(`Error fetching user data for patient ${patient.id}:`, error);
    return null;
  }
};

// Helper function to format dates nicely
const formatDate = (date: Date | Timestamp | string | undefined) => {
  if (!date) return "Unknown date";

  if (date instanceof Timestamp) {
    return new Date(date.seconds * 1000).toLocaleDateString();
  }

  return new Date(date).toLocaleDateString();
};

// Helper function to convert Timestamp to Date
const convertTimestampToDate = (timestamp: Timestamp | Date | any): Date => {
  if (timestamp instanceof Timestamp) {
    return new Date(timestamp.seconds * 1000);
  }
  if (timestamp && typeof timestamp === "object" && "seconds" in timestamp) {
    return new Date(timestamp.seconds * 1000);
  }
  if (timestamp instanceof Date) {
    return timestamp;
  }
  return new Date(timestamp);
};

// Define a local interface for patient data used within this page (keeping for backward compatibility)
interface LabPagePatientData {
  id: string;
  name: string; // Combined name for display
  tb_code: string;
  first_name?: string;
  last_name?: string;
  contact_number?: string;
  is_deceased: boolean;
  user_ref: DocumentReference;
  experience: number;
  patient_type: string;
  status?: "active" | "deceased" | "transferred" | "lost_to_followup";
  rank_ref?: DocumentReference;
  date_of_death?: Timestamp | Date;
  streak?: number;
}

interface LabResultWithId
  extends Omit<
    LabResult,
    | "created_at"
    | "updated_at"
    | "test_date"
    | "tested_by"
    | "medical_technologist_name"
    | "medical_technologist_license"
  > {
  id: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  test_date?: Timestamp | Date | string;
  patient_ref: DocumentReference;
  tb_code: string;
  test_type: LabTestType;
  result: string;
  tested_by: DocumentReference;
  file_upload?: string;
  medical_technologist_name?: string;
  medical_technologist_license?: string;
}

// Moved CheckIcon definition here to be available for LabResultsPage
const CheckIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export function LabResultsPage() {
  const { labResultId } = useParams<{ labResultId: string }>();
  const location = useLocation();

  // Loading states - more granular for better UX
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const [isCheckingDeps, setIsCheckingDeps] = useState(false);

  // Data states
  const [allPatients, setAllPatients] = useState<EnhancedLabPagePatientData[]>(
    []
  );
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [patientData, setPatientData] =
    useState<EnhancedLabPagePatientData | null>(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);
  const [hasScreening, setHasScreening] = useState(false);
  const [recentResults, setRecentResults] = useState<LabResultWithId[]>([]);

  // UI states
  const [selectedTestType, setSelectedTestType] = useState<LabTestType | "All">(
    "All"
  );
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedLabResult, setSelectedLabResult] =
    useState<LabResultWithId | null>(null);
  const [previewImageDialogOpen, setPreviewImageDialogOpen] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState("");
  const [testTypeFromQuery, setTestTypeFromQuery] =
    useState<LabTestType | null>(null);

  // Enhanced search and filtering states - like patients-selection-page
  const [patientSearchTerm, setPatientSearchTerm] = useState("");
  const [patientSearchPopoverOpen, setPatientSearchPopoverOpen] =
    useState(false);
  const [patientTypeFilter, setPatientTypeFilter] = useState<string>("all");
  const [genderFilter, setGenderFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [barangayFilter, setBarangayFilter] = useState<string[]>([]);
  const [ageFilter, setAgeFilter] = useState<{
    min?: number;
    max?: number;
    error?: string;
  }>({});
  const [sortBy, setSortBy] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [patientViewMode, setPatientViewMode] = useState<"table" | "cards">(
    "table"
  );

  // Debounced search for better performance
  const debouncedSearchTerm = useDebounce(patientSearchTerm, 300);

  // Refs for cleanup
  const abortControllerRef = useRef<AbortController | null>(null);

  const navigate = useNavigate();
  const { toast } = useToast();

  // Helper functions for filtering - like patients-selection-page
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const clearFilters = () => {
    setPatientSearchTerm("");
    setPatientTypeFilter("all");
    setGenderFilter("all");
    setStatusFilter("all");
    setBarangayFilter([]);
    setAgeFilter({});
  };

  const handlePatientTypeFilterChange = (value: string) => {
    setPatientTypeFilter(value);
  };

  const handleGenderFilterChange = (value: string) => {
    setGenderFilter(value);
  };

  const handleBarangayFilterChange = (barangay: string) => {
    setBarangayFilter((prev) =>
      prev.includes(barangay)
        ? prev.filter((b) => b !== barangay)
        : [...prev, barangay]
    );
  };

  // Compute unique values for filters
  const getUniqueValues = (field: keyof EnhancedLabPagePatientData) => {
    if (!allPatients) return [];
    const values = new Set<string>();
    allPatients.forEach((patient: any) => {
      if (patient[field]) {
        values.add(patient[field] as string);
      }
    });
    return Array.from(values).sort();
  };

  const uniquePatientTypes = useMemo(
    () => getUniqueValues("patient_type"),
    [allPatients]
  );

  const uniqueStatuses = useMemo(() => {
    if (!allPatients) return [];
    const values = new Set<string>();
    allPatients.forEach((patient) => {
      if (patient.status) {
        values.add(patient.status);
      }
    });
    return Array.from(values).sort();
  }, [allPatients]);

  const uniqueBarangays = useMemo(() => {
    if (!allPatients) return [];
    const values = new Set<string>();
    allPatients.forEach((patient) => {
      if (patient.barangay) {
        values.add(patient.barangay);
      }
    });
    return Array.from(values).sort();
  }, [allPatients]);

  // Optimized initial data loading with lazy loading approach
  useEffect(() => {
    const initializePage = async () => {
      setIsInitialLoading(true);

      try {
        // Parse URL parameters first
        const queryParams = new URLSearchParams(location.search);
        const patientIdFromQuery = queryParams.get("patientId");
        const testTypeParam = queryParams.get("testType") as LabTestType | null;

        if (testTypeParam) {
          setSelectedTestType(testTypeParam);
          setTestTypeFromQuery(testTypeParam);
        }

        // If we have a specific patient ID, fetch only that patient initially
        if (patientIdFromQuery) {
          await loadSpecificPatient(patientIdFromQuery);
        } else {
          // Load minimal patient list for search - just basic info
          await loadPatientList();
        }
      } catch (error) {
        console.error("Error during page initialization:", error);
        toast({
          title: "Error",
          description: "Failed to initialize page",
          variant: "destructive",
        });
      } finally {
        setIsInitialLoading(false);
      }
    };

    initializePage();

    // Cleanup function
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [location.search, toast]);

  // Optimized patient loading functions
  const loadSpecificPatient = useCallback(
    async (patientId: string) => {
      try {
        // Check cache first
        if (patientDataCache.has(patientId)) {
          const cachedPatient = patientDataCache.get(patientId)!;
          setSelectedPatient(patientId);
          setPatientData(cachedPatient);
          setIsPatientDeceased(cachedPatient.is_deceased || false);
          return;
        }

        const patientDocRef = doc(db, "patients", patientId);
        const patientDocSnap = await getDoc(patientDocRef);

        if (patientDocSnap.exists()) {
          const patientData = await fetchPatientWithUserData(patientDocSnap);
          if (patientData) {
            setSelectedPatient(patientId);
            setPatientData(patientData);
            setIsPatientDeceased(patientData.is_deceased || false);

            // Add to allPatients if not already there
            setAllPatients((prev) => {
              const exists = prev.some((p) => p.id === patientId);
              return exists ? prev : [...prev, patientData];
            });
          }
        }
      } catch (error) {
        console.error("Error loading specific patient:", error);
        toast({
          title: "Error",
          description: "Failed to load patient data",
          variant: "destructive",
        });
      }
    },
    [toast]
  );

  const loadPatientList = useCallback(async () => {
    try {
      // Load patients in batches for better performance
      const patientsQuery = query(
        collection(db, "patients"),
        orderBy("tb_code"),
        limit(50) // Initial batch
      );

      const querySnapshot = await getDocs(patientsQuery);

      // Process patients in parallel with Promise.all for better performance
      const patientPromises = querySnapshot.docs.map((pDoc) =>
        fetchPatientWithUserData(pDoc)
      );

      const patientResults = await Promise.all(patientPromises);
      const validPatients = patientResults.filter(
        (p): p is EnhancedLabPagePatientData => p !== null
      );

      setAllPatients(validPatients);
    } catch (error) {
      console.error("Error loading patient list:", error);
      toast({
        title: "Error",
        description: "Failed to load patient list",
        variant: "destructive",
      });
    }
  }, [toast]);

  // Optimized patient dependencies check with caching
  const checkPatientDependencies = useCallback(
    async (patientId: string) => {
      if (!patientId || !patientData) {
        setHasScreening(false);
        setRecentResults([]);
        return;
      }

      // Check cache for screening status
      if (screeningCache.has(patientId)) {
        setHasScreening(screeningCache.get(patientId)!);
        await fetchRecentResults(patientId);
        return;
      }

      setIsCheckingDeps(true);
      try {
        const patientDocRef = doc(db, "patients", patientId);

        // Run screening check and results fetch in parallel
        const [screeningDocs] = await Promise.all([
          getDocs(
            query(
              collection(db, COLLECTIONS.SCREENING),
              where("patient_ref", "==", patientDocRef)
            )
          ),
          fetchRecentResults(patientId),
        ]);

        const hasScreeningResult = !screeningDocs.empty;
        setHasScreening(hasScreeningResult);
        screeningCache.set(patientId, hasScreeningResult);
      } catch (error) {
        console.error("Error checking patient dependencies:", error);
        toast({
          title: "Error",
          description: "Failed to check patient dependencies.",
          variant: "destructive",
        });
        setHasScreening(false);
      } finally {
        setIsCheckingDeps(false);
      }
    },
    [patientData, toast]
  );

  // Effect for patient dependencies - only run when patient changes
  useEffect(() => {
    if (selectedPatient && patientData) {
      checkPatientDependencies(selectedPatient);
    } else {
      setHasScreening(false);
      setRecentResults([]);
      setIsCheckingDeps(false);
    }
  }, [selectedPatient, patientData, checkPatientDependencies]);

  // Optimized results fetching with abort controller
  const fetchRecentResults = useCallback(
    async (patientIdToFetch: string | null) => {
      if (!patientIdToFetch) return;

      // Cancel previous request if still pending
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      setIsLoadingResults(true);

      try {
        let results: LabResultWithId[];
        if (selectedTestType !== "All") {
          results = (await labResultsService.getLabResultsByTestType(
            patientIdToFetch,
            selectedTestType
          )) as any;
        } else {
          results = (await labResultsService.getLabResultsByPatient(
            patientIdToFetch
          )) as any;
        }

        // Check if request was aborted
        if (abortControllerRef.current?.signal.aborted) {
          return;
        }

        setRecentResults(results);
      } catch (error: any) {
        if (error.name !== "AbortError") {
          console.error("Error fetching lab results:", error);
          toast({
            title: "Error",
            description: "Failed to fetch lab results",
            variant: "destructive",
          });
        }
      } finally {
        setIsLoadingResults(false);
      }
    },
    [selectedTestType, toast]
  );

  // Enhanced filtering logic with comprehensive filters - like patients-selection-page
  const filteredPatients = useMemo(() => {
    if (!allPatients || allPatients.length === 0) {
      return [];
    }

    let filtered = [...allPatients];

    // Always filter out deceased patients for lab results
    filtered = filtered.filter((p) => !p.is_deceased);

    // Search filter with comprehensive name matching
    if (debouncedSearchTerm.trim()) {
      const searchLower = debouncedSearchTerm.toLowerCase();
      filtered = filtered.filter((patient) => {
        // Create comprehensive search terms
        const displayName = patient.display_name?.toLowerCase() || "";
        const firstName = patient.first_name?.toLowerCase() || "";
        const middleName = patient.middle_name?.toLowerCase() || "";
        const lastName = patient.last_name?.toLowerCase() || "";
        const tbCode = patient.tb_code?.toLowerCase() || "";
        const contactNumber = (patient.contact_number || "").toLowerCase();

        // Create multiple name variations for comprehensive searching
        const fullName = `${firstName} ${middleName} ${lastName}`
          .trim()
          .toLowerCase();

        const fullNameWithInitial = middleName
          ? `${firstName} ${middleName.charAt(0)}. ${lastName}`
              .trim()
              .toLowerCase()
          : `${firstName} ${lastName}`.trim().toLowerCase();

        const fullNameWithInitialNoPeriod = middleName
          ? `${firstName} ${middleName.charAt(0)} ${lastName}`
              .trim()
              .toLowerCase()
          : `${firstName} ${lastName}`.trim().toLowerCase();

        return (
          displayName.includes(searchLower) ||
          firstName.includes(searchLower) ||
          middleName.includes(searchLower) ||
          lastName.includes(searchLower) ||
          fullName.includes(searchLower) ||
          fullNameWithInitial.includes(searchLower) ||
          fullNameWithInitialNoPeriod.includes(searchLower) ||
          tbCode.includes(searchLower) ||
          contactNumber.includes(searchLower)
        );
      });
    }

    // Patient type filter
    if (patientTypeFilter && patientTypeFilter !== "all") {
      filtered = filtered.filter((patient) => {
        return patient.patient_type === patientTypeFilter;
      });
    }

    // Gender filter
    if (genderFilter && genderFilter !== "all") {
      filtered = filtered.filter((patient) => {
        return patient.sex === genderFilter;
      });
    }

    // Status filter
    if (statusFilter && statusFilter !== "all") {
      filtered = filtered.filter((patient) => {
        return patient.status === statusFilter;
      });
    }

    // Barangay filter (multi-select)
    if (barangayFilter.length > 0) {
      filtered = filtered.filter((patient) => {
        return patient.barangay && barangayFilter.includes(patient.barangay);
      });
    }

    // Age filter
    if (!ageFilter.error) {
      if (ageFilter.min !== undefined || ageFilter.max !== undefined) {
        filtered = filtered.filter((patient) => {
          if (!patient.birth_date) return false;

          let birthDate: Date;
          try {
            if (patient.birth_date instanceof Date) {
              birthDate = patient.birth_date;
            } else if (
              typeof patient.birth_date === "object" &&
              (patient.birth_date as any).seconds
            ) {
              birthDate = new Date((patient.birth_date as any).seconds * 1000);
            } else if (
              typeof patient.birth_date === "object" &&
              (patient.birth_date as any).toDate
            ) {
              birthDate = (patient.birth_date as any).toDate();
            } else {
              birthDate = new Date(patient.birth_date as any);
            }

            if (isNaN(birthDate.getTime())) return false;

            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }

            if (ageFilter.min !== undefined && age < ageFilter.min)
              return false;
            if (ageFilter.max !== undefined && age > ageFilter.max)
              return false;

            return true;
          } catch (error) {
            console.warn(
              "Error parsing birth date for patient:",
              patient.id,
              error
            );
            return false;
          }
        });
      }
    }

    return filtered;
  }, [
    allPatients,
    debouncedSearchTerm,
    patientTypeFilter,
    genderFilter,
    statusFilter,
    barangayFilter,
    ageFilter,
  ]);

  // Sorting logic - like patients-selection-page
  const sortedPatients = useMemo(() => {
    if (!filteredPatients.length) return [];

    return [...filteredPatients].sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case "name":
          comparison = `${a.first_name || ""} ${
            a.last_name || ""
          }`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`);
          break;
        case "tb_code":
          comparison = (a.tb_code || "").localeCompare(b.tb_code || "");
          break;
        case "type":
          comparison = (a.patient_type || "").localeCompare(
            b.patient_type || ""
          );
          break;
        case "location":
          comparison = formatPatientAddress(a).localeCompare(
            formatPatientAddress(b)
          );
          break;
        case "date":
          const dateA = a.created_at
            ? (a.created_at as any).seconds
              ? new Date((a.created_at as any).seconds * 1000)
              : a.created_at instanceof Date
              ? a.created_at
              : new Date(0)
            : new Date(0);
          const dateB = b.created_at
            ? (b.created_at as any).seconds
              ? new Date((b.created_at as any).seconds * 1000)
              : b.created_at instanceof Date
              ? b.created_at
              : new Date(0)
            : new Date(0);
          comparison = dateA.getTime() - dateB.getTime();
          break;
        default:
          comparison = `${a.first_name || ""} ${
            a.last_name || ""
          }`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`);
      }

      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [filteredPatients, sortBy, sortOrder]);

  // Optimized patient selection handler
  const handlePatientSelection = useCallback(
    (patientId: string) => {
      if (patientId) {
        const selected = allPatients.find((p) => p.id === patientId);
        if (selected) {
          setSelectedPatient(patientId);
          setPatientData(selected);
          setIsPatientDeceased(selected.is_deceased || false);
          setPatientSearchPopoverOpen(false);

          navigate(
            `/dashboard/lab-results?patientId=${patientId}${
              selectedTestType !== "All" ? `&testType=${selectedTestType}` : ""
            }`,
            { replace: true }
          );
        } else {
          // Patient not in current list - load it specifically
          loadSpecificPatient(patientId);
          setPatientSearchPopoverOpen(false);
        }
      } else {
        setSelectedPatient(null);
        setPatientData(null);
        setIsPatientDeceased(false);
        setPatientSearchPopoverOpen(false);
        navigate(`/dashboard/lab-results`, { replace: true });
      }
    },
    [allPatients, selectedTestType, navigate, loadSpecificPatient]
  );

  // Optimized submit handler with better error handling
  const handleSubmit = useCallback(
    async (
      data:
        | Omit<LabResult, "created_at" | "updated_at">
        | Omit<LabResult, "created_at" | "updated_at">[]
    ) => {
      setIsSubmitting(true);
      try {
        if (!patientData || !patientData.id || !patientData.user_ref) {
          toast({
            title: "Error",
            description: "Selected patient data is incomplete.",
            variant: "destructive",
          });
          return;
        }

        // Handle both single lab result and array of lab results
        const labResults = Array.isArray(data) ? data : [data];

        // Check if we're editing an existing result
        const isEditingExisting =
          selectedLabResult &&
          labResults.length === 1 &&
          (labResults[0] as any).id;

        if (isEditingExisting) {
          // Update existing lab result
          const labResultToUpdate = labResults[0] as any;
          const updateData = {
            ...labResultToUpdate,
          };
          delete updateData.id; // Remove id from update data

          try {
            await labResultsService.updateLabResult(
              selectedLabResult.id,
              updateData
            );
            toast({
              title: "Success",
              description: "Lab result updated successfully.",
            });

            // Refresh results for selected patient
            if (selectedPatient) {
              await fetchRecentResults(selectedPatient);
            }

            // Close the edit modal
            setIsEditDialogOpen(false);
            setSelectedLabResult(null);

            return; // Exit early for update case
          } catch (updateError) {
            console.error("Error updating lab result:", updateError);
            throw updateError;
          }
        }

        // Create new lab results (original logic for new results)
        const createdLabResultIds: string[] = [];
        for (const labResult of labResults) {
          try {
            const newLabResultId = await labResultsService.createLabResult(
              labResult
            );
            createdLabResultIds.push(newLabResultId);
          } catch (createError) {
            console.error("Error creating individual lab result:", createError);
            throw createError; // Re-throw to handle in outer catch block
          }
        }

        const data_single = labResults[0]; // Use first lab result for backward compatibility logic
        toast({
          title: "Success",
          description: `${labResults.length} lab result${
            labResults.length > 1 ? "s" : ""
          } added successfully.`,
        });

        // Refresh results for selected patient
        if (selectedPatient) {
          await fetchRecentResults(selectedPatient);
        }

        const queryParams = new URLSearchParams(location.search);
        const assessmentContext = queryParams.get("assessmentContext");
        const patientRef = doc(db, "patients", patientData.id);
        const currentTbCode = data_single.tb_code;

        if (
          assessmentContext === "relapse" &&
          data_single.test_type === "GeneXpert"
        ) {
          toast({
            title: "Relapse Assessment",
            description: "Processing GeneXpert result for relapse...",
            duration: 4000,
          });

          if (
            data_single.result ===
            "MTB Detected, Rifampicin Resistance Detected"
          ) {
            try {
              // Use the first created lab result ID for DR-TB workflow
              const labResultIdForWorkflow =
                createdLabResultIds[0] || "unknown";
              await drTbWorkflowService.processRifampicinResistance(
                patientRef,
                currentTbCode,
                labResultIdForWorkflow
              );
              await tbCaseHistoryService.updatePreviousCaseOutcomeOnRelapse(
                patientRef,
                currentTbCode,
                "DR-TB Relapse"
              );
              toast({
                title: "DR-TB Relapse Protocol Initiated",
                description:
                  "Patient referred for DR-TB care. Previous history updated.",
                duration: 7000,
                variant: "destructive",
              });
              if (patientData && patientData.id)
                navigate(`/dashboard/patients/${patientData.id}`);
            } catch (drError) {
              console.error("DR-TB Relapse processing error:", drError);
              toast({
                title: "Error",
                description:
                  "Failed to process DR-TB workflow or update previous history.",
                variant: "destructive",
              });
            }
          } else if (
            data_single.result ===
            "MTB Detected, Rifampicin Resistance Not Detected"
          ) {
            try {
              await tbCaseHistoryService.updatePreviousCaseOutcomeOnRelapse(
                patientRef,
                currentTbCode,
                "DS-TB Retreatment"
              );
              toast({
                title: "DS-TB Relapse Confirmed",
                description:
                  "Please create a new treatment plan for this relapse episode. Previous history updated.",
                duration: 7000,
                variant: "default",
              });
              navigate(
                `/dashboard/treatment-plans/new?patientId=${patientData.id}&tbCode=${currentTbCode}&planContext=ds_tb_relapse`
              );
            } catch (dsError) {
              console.error("DS-TB Relapse processing error:", dsError);
              toast({
                title: "Error",
                description:
                  "Failed to update previous case history for DS-TB relapse.",
                variant: "destructive",
              });
            }
          } else if (data_single.result === "MTB Not Detected") {
            try {
              await patientTimelineService.addTimelineEntry({
                patient_ref: patientRef,
                tb_code: currentTbCode,
                info: "Relapse assessment: GeneXpert result - MTB Not Detected. Investigate other causes.",
              });
              toast({
                title: "GeneXpert: MTB Not Detected",
                description:
                  "TB relapse not confirmed by this test. Previous history not updated for relapse.",
                duration: 7000,
              });
              if (patientData && patientData.id)
                navigate(`/dashboard/patients/${patientData.id}`);
            } catch (timelineError) {
              console.error(
                "Error logging MTB Not Detected to timeline:",
                timelineError
              );
            }
          } else {
            try {
              await patientTimelineService.addTimelineEntry({
                patient_ref: patientRef,
                tb_code: currentTbCode,
                info: `Relapse assessment: GeneXpert result - ${data_single.result}. Further action may be needed.`,
              });
              toast({
                title: `GeneXpert: ${data_single.result}`,
                description: "Further action or re-testing may be needed.",
                duration: 7000,
              });
              if (patientData && patientData.id)
                navigate(`/dashboard/patients/${patientData.id}`);
            } catch (timelineError) {
              console.error(
                "Error logging other GeneXpert result to timeline:",
                timelineError
              );
            }
          }
        } else {
          if (labResultId) {
            navigate("/dashboard/lab-results");
          } else {
            if (patientData && patientData.id)
              navigate(`/dashboard/patients/${patientData.id}`);
          }
        }
      } catch (error: any) {
        console.error("Error submitting lab result:", error);
        toast({
          title: "Error",
          description:
            error.message || "Failed to submit lab result. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      patientData,
      selectedPatient,
      fetchRecentResults,
      labResultId,
      toast,
      navigate,
      selectedLabResult,
    ]
  );

  const handleEditLabResult = useCallback((result: LabResultWithId) => {
    setSelectedLabResult(result);
    setIsEditDialogOpen(true);
  }, []);

  const handleOpenImagePreview = useCallback((imageUrl: string) => {
    setPreviewImageUrl(imageUrl);
    setPreviewImageDialogOpen(true);
  }, []);

  const handlePrintLabResult = useCallback(
    async (result: LabResultWithId) => {
      console.log(
        "handlePrintLabResult called with result:",
        JSON.stringify(result, null, 2)
      );

      try {
        let patientName = "Unknown Patient";
        let patientRefPath = null;

        if (result.patient_ref) {
          try {
            const patientDoc = await getDoc(result.patient_ref);
            if (patientDoc.exists()) {
              const patientDetails = patientDoc.data();
              // Store the patient reference path as a string for the print component
              patientRefPath = result.patient_ref.path;

              if (patientDetails.user_ref) {
                patientName = await fetchUserNameFromUserRef(
                  patientDetails.user_ref as DocumentReference
                );
              }
            }
          } catch (patientError) {
            console.warn("Error fetching patient details:", patientError);
            patientName = "Error fetching patient name";
          }
        } else {
          console.warn(
            "Patient reference is missing in lab result for printing."
          );
        }

        let testedByName = "Unknown Healthcare Worker";
        if (result.tested_by && typeof result.tested_by !== "string") {
          try {
            const healthcareWorkerDocRef =
              result.tested_by as DocumentReference;
            const healthcareWorkerDoc = await getDoc(healthcareWorkerDocRef);
            if (healthcareWorkerDoc.exists()) {
              const healthcareWorkerData = healthcareWorkerDoc.data();
              if (healthcareWorkerData.user_ref) {
                testedByName = await fetchUserNameFromUserRef(
                  healthcareWorkerData.user_ref as DocumentReference
                );
              }
            }
          } catch (testedByError) {
            console.warn("Error fetching tested_by details:", testedByError);
            testedByName = "Error fetching technologist name";
          }
        } else {
          console.warn(
            "Tested_by (Healthcare Worker reference) is missing or not a DocumentReference."
          );
        }

        // Convert test_date safely
        let testDate;
        try {
          testDate = result.test_date
            ? convertTimestampToDate(result.test_date)
            : new Date();
        } catch (dateError) {
          console.warn("Error converting test_date:", dateError);
          testDate = new Date();
        }

        const printableResult = {
          id: result.id,
          tb_code: result.tb_code || "N/A",
          test_type: result.test_type || "Unknown Test",
          result: result.result || "No result",
          test_date: testDate,
          patient_ref: patientRefPath, // Keep the patient reference path for the print component
          patient_name: patientName,
          tested_by_name: testedByName,
          medical_technologist_name: result.medical_technologist_name || "",
          medical_technologist_license:
            result.medical_technologist_license || "",
          file_upload: result.file_upload || "",
          notes: (result as any).notes || "",
        };

        console.log(
          "Navigating to print page with printableResult:",
          JSON.stringify(printableResult, null, 2)
        );

        navigate(`/lab-results/print/${result.id}`, {
          state: { labResult: printableResult },
        });
      } catch (error) {
        console.error("Error preparing lab result for printing:", error);
        toast({
          title: "Print Error",
          description: "Failed to prepare lab result details for printing.",
          variant: "destructive",
        });
      }
    },
    [navigate, toast]
  );

  const renderEnhancedPatientSearch = () => {
    const currentSelectedPatientDetails = patientData;

    return (
      <div className="space-y-6">
        {/* Patient Filters - Above the Selection */}
        <Card className="shadow-sm bg-muted/10">
          <CardContent className="p-4">
            <div className="flex flex-col gap-4">
              {/* Advanced Filters Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-medium text-primary">
                    Patient Filters
                  </h4>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="text-xs border-primary/20"
                    disabled={
                      !patientSearchTerm &&
                      patientTypeFilter === "all" &&
                      genderFilter === "all" &&
                      statusFilter === "all" &&
                      barangayFilter.length === 0 &&
                      (ageFilter.min === undefined || ageFilter.min === null) &&
                      (ageFilter.max === undefined || ageFilter.max === null)
                    }
                  >
                    <X className="mr-1 h-3 w-3" />
                    Clear
                  </Button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  {/* Patient Type Filter */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-primary">
                      Patient Type
                    </label>
                    <Select
                      value={patientTypeFilter}
                      onValueChange={handlePatientTypeFilterChange}
                    >
                      <SelectTrigger className="bg-background border-primary/20 h-8 text-xs">
                        <SelectValue placeholder="Any type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any type</SelectItem>
                        {uniquePatientTypes.map((type) => (
                          <SelectItem key={type} value={type}>
                            {type.charAt(0).toUpperCase() + type.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Gender Filter */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-primary">
                      Sex
                    </label>
                    <Select
                      value={genderFilter}
                      onValueChange={handleGenderFilterChange}
                    >
                      <SelectTrigger className="bg-background border-primary/20 h-8 text-xs">
                        <SelectValue placeholder="Any sex" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any sex</SelectItem>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status Filter */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-primary">
                      Status
                    </label>
                    <Select
                      value={statusFilter}
                      onValueChange={setStatusFilter}
                    >
                      <SelectTrigger className="bg-background border-primary/20 h-8 text-xs">
                        <SelectValue placeholder="Any status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any status</SelectItem>
                        {uniqueStatuses.length > 0
                          ? uniqueStatuses.map((status) => (
                              <SelectItem key={status} value={status}>
                                {formatStatusToTitleCase(status)}
                              </SelectItem>
                            ))
                          : PATIENT_STATUSES.map((status) => (
                              <SelectItem key={status} value={status}>
                                {formatStatusToTitleCase(status)}
                              </SelectItem>
                            ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Barangay Filter */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-primary">
                      Barangay
                    </label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-between bg-background border-primary/20 h-8 text-xs"
                        >
                          <span className="truncate">
                            {barangayFilter.length === 0
                              ? "Any barangay"
                              : barangayFilter.length === 1
                              ? barangayFilter[0]
                              : `${barangayFilter.length} selected`}
                          </span>
                          <ChevronDown className="ml-2 h-3 w-3 opacity-50 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-56">
                        <DropdownMenuLabel>
                          Filter by Barangay
                        </DropdownMenuLabel>
                        <Separator />
                        <DropdownMenuCheckboxItem
                          checked={barangayFilter.length === 0}
                          onCheckedChange={() => setBarangayFilter([])}
                        >
                          Any barangay
                        </DropdownMenuCheckboxItem>
                        {uniqueBarangays.map((barangay) => (
                          <DropdownMenuCheckboxItem
                            key={barangay}
                            checked={barangayFilter.includes(barangay)}
                            onCheckedChange={() =>
                              handleBarangayFilterChange(barangay)
                            }
                          >
                            {barangay}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Age Range Filters */}
                  <div className="space-y-1 col-span-1">
                    <label className="text-xs font-medium text-primary">
                      Age Range
                    </label>
                    <div className="flex gap-1">
                      <Input
                        type="number"
                        placeholder="Min"
                        className={`bg-background border-primary/20 h-8 text-xs ${
                          ageFilter.error ? "border-red-500" : ""
                        }`}
                        value={ageFilter.min === undefined ? "" : ageFilter.min}
                        onChange={(e) => {
                          const value = e.target.value
                            ? parseInt(e.target.value)
                            : undefined;
                          setAgeFilter((prev) => {
                            const newFilter = {
                              ...prev,
                              min: value,
                              error: undefined,
                            };

                            if (value !== undefined) {
                              if (value < 0) {
                                newFilter.error = "Min age cannot be negative";
                              } else if (
                                newFilter.max !== undefined &&
                                value > newFilter.max
                              ) {
                                newFilter.error =
                                  "Min age cannot be greater than max age";
                              }
                            }

                            return newFilter;
                          });
                        }}
                        min={0}
                      />
                      <Input
                        type="number"
                        placeholder="Max"
                        className={`bg-background border-primary/20 h-8 text-xs ${
                          ageFilter.error ? "border-red-500" : ""
                        }`}
                        value={ageFilter.max === undefined ? "" : ageFilter.max}
                        onChange={(e) => {
                          const value = e.target.value
                            ? parseInt(e.target.value)
                            : undefined;
                          setAgeFilter((prev) => {
                            const newFilter = {
                              ...prev,
                              max: value,
                              error: undefined,
                            };

                            if (value !== undefined) {
                              if (value < 0) {
                                newFilter.error = "Max age cannot be negative";
                              } else if (
                                newFilter.min !== undefined &&
                                value < newFilter.min
                              ) {
                                newFilter.error =
                                  "Max age cannot be less than min age";
                              } else if (value > 120) {
                                newFilter.error =
                                  "Please enter a reasonable age";
                              }
                            }

                            return newFilter;
                          });
                        }}
                        min={0}
                        max={120}
                      />
                    </div>
                    {ageFilter.error && (
                      <p className="text-xs text-red-500 mt-1">
                        {ageFilter.error}
                      </p>
                    )}
                  </div>
                </div>

                {/* Filter Results Summary */}
                {(sortedPatients.length > 0 ||
                  patientSearchTerm ||
                  patientTypeFilter !== "all" ||
                  genderFilter !== "all" ||
                  statusFilter !== "all" ||
                  barangayFilter.length > 0 ||
                  ageFilter.min !== undefined ||
                  ageFilter.max !== undefined) && (
                  <div className="mt-3 pt-3 border-t">
                    <p className="text-xs text-muted-foreground">
                      {sortedPatients.length} patient
                      {sortedPatients.length !== 1 ? "s" : ""} available for lab
                      results
                    </p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Patient Selection - Below Filters */}
        <Card className="shadow-sm bg-background">
          <CardContent className="p-4">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="patient-search"
                className="text-sm font-medium text-primary"
              >
                Selected Patient for Lab Results
              </label>
              <Popover
                open={patientSearchPopoverOpen}
                onOpenChange={setPatientSearchPopoverOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    id="patient-search"
                    variant="outline"
                    role="combobox"
                    aria-expanded={patientSearchPopoverOpen}
                    className="w-full justify-between bg-background border-primary/20"
                    disabled={isLoadingResults}
                  >
                    {currentSelectedPatientDetails ? (
                      <div className="flex items-center">
                        <UserIcon className="mr-2 h-4 w-4 text-primary" />
                        <span className="font-medium">
                          {currentSelectedPatientDetails.display_name ||
                            currentSelectedPatientDetails.name}
                        </span>
                        <span className="ml-2 text-muted-foreground">
                          ({currentSelectedPatientDetails.tb_code})
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center text-muted-foreground">
                        <SearchIcon className="mr-2 h-4 w-4" />
                        Select patient to add lab results...
                      </div>
                    )}
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-[--radix-popover-trigger-width] p-0"
                  align="start"
                >
                  <div className="border-b p-3 bg-muted/50">
                    <div className="flex items-center gap-2">
                      <SearchIcon className="h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Quick search in filtered results..."
                        value={patientSearchTerm}
                        onChange={(e) => setPatientSearchTerm(e.target.value)}
                        className="border-0 bg-transparent p-0 focus-visible:ring-0"
                      />
                    </div>
                  </div>
                  <div className="max-h-[400px] overflow-y-auto">
                    {sortedPatients.length > 0 ? (
                      <div className="p-1">
                        {sortedPatients.map((patient) => (
                          <Button
                            key={patient.id}
                            variant="ghost"
                            onClick={() => handlePatientSelection(patient.id)}
                            className="w-full justify-start h-auto p-3 hover:bg-muted/80"
                          >
                            <div className="flex items-center justify-between w-full">
                              <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                  <UserIcon className="h-4 w-4 text-primary" />
                                </div>
                                <div className="text-left">
                                  <div className="font-medium flex items-center gap-2">
                                    {patient.display_name || patient.name}
                                    {patient.status?.toLowerCase() ===
                                      "deceased" && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border border-red-300">
                                        Deceased
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    TB Code: {patient.tb_code} •{" "}
                                    {patient.sex && (
                                      <span className="capitalize">
                                        {patient.sex}
                                      </span>
                                    )}
                                    {patient.barangay && patient.sex && " • "}
                                    {patient.barangay && (
                                      <span>{patient.barangay}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {selectedPatient === patient.id && (
                                <CheckIcon className="ml-auto h-4 w-4 text-primary" />
                              )}
                            </div>
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 text-center text-muted-foreground">
                        <UserIcon className="mx-auto h-8 w-8 mb-2 opacity-50" />
                        <p className="text-sm">No patients found</p>
                        <p className="text-xs">
                          Try adjusting your filters above
                        </p>
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  const renderMainContent = () => {
    if (!selectedPatient || !patientData) {
      return (
        <div className="text-center py-10">
          <AlertCircle className="mx-auto h-12 w-12 text-muted-foreground" />
          <p className="mt-4 text-lg text-muted-foreground">
            Please select a patient to view or add lab results.
          </p>
        </div>
      );
    }

    if (isCheckingDeps) {
      return (
        <div className="space-y-6">
          <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
                <div className="absolute inset-0 bg-amber-600/20 rounded-full animate-ping"></div>
              </div>
              <div>
                <h3 className="font-semibold text-amber-900 dark:text-amber-100">
                  Validating Patient Requirements
                </h3>
                <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                  Checking screening status and dependencies for{" "}
                  {patientData?.first_name || "patient"}...
                </p>
              </div>
            </div>

            {/* Progress indicators */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <div className="w-3 h-3 bg-amber-600 rounded-full animate-pulse"></div>
                <span className="text-amber-700 dark:text-amber-300">
                  Verifying screening records
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <div
                  className="w-3 h-3 bg-amber-600 rounded-full animate-pulse"
                  style={{ animationDelay: "0.2s" }}
                ></div>
                <span className="text-amber-700 dark:text-amber-300">
                  Loading recent lab results
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <div
                  className="w-3 h-3 bg-amber-600 rounded-full animate-pulse"
                  style={{ animationDelay: "0.4s" }}
                ></div>
                <span className="text-amber-700 dark:text-amber-300">
                  Checking patient status
                </span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (isPatientDeceased) {
      return (
        <Alert variant="destructive" className="my-6">
          <Skull className="h-5 w-5" />
          <AlertTitle>Patient Deceased</AlertTitle>
          <AlertDescription>
            This patient is marked as deceased. Lab results can be viewed but no
            new results can be added.
          </AlertDescription>
        </Alert>
      );
    }

    if (!hasScreening) {
      return (
        <Alert variant="warning" className="my-6">
          <AlertCircle className="h-5 w-5" />
          <AlertTitle>Screening Required</AlertTitle>
          <AlertDescription>
            A screening record is required for this patient before adding lab
            results. Please complete the screening first.
            <Button
              variant="link"
              className="p-0 h-auto ml-1"
              onClick={() =>
                navigate(`/dashboard/screening?patientId=${selectedPatient}`)
              }
            >
              Go to Screening
            </Button>
          </AlertDescription>
        </Alert>
      );
    }

    // If all checks pass, show form and results
    return (
      <>
        <LabResultsForm
          patient={patientData}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          initialData={
            selectedLabResult
              ? {
                  id: selectedLabResult.id,
                  tb_code: selectedLabResult.tb_code,
                  test_type: selectedLabResult.test_type,
                  result: selectedLabResult.result,
                  test_date: selectedLabResult.test_date
                    ? new Date(selectedLabResult.test_date as any)
                    : new Date(),
                  file_upload: selectedLabResult.file_upload,
                }
              : undefined
          }
          key={selectedLabResult ? selectedLabResult.id : "new"}
          isPatientDeceased={isPatientDeceased}
        />
        {renderRecentResults()}
      </>
    );
  };

  // Skeleton loader components for better loading UX
  const LabResultSkeleton = () => (
    <Card className="overflow-hidden h-full flex flex-col animate-pulse">
      <div className="aspect-video bg-gray-200 dark:bg-gray-700"></div>
      <CardContent className="py-4 flex-grow">
        <div className="flex justify-between items-start">
          <div className="space-y-2">
            <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-20"></div>
            <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-24"></div>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-8 w-8 bg-gray-200 dark:bg-gray-700 rounded"></div>
            <div className="h-8 w-8 bg-gray-200 dark:bg-gray-700 rounded"></div>
          </div>
        </div>
        <div className="mt-2 space-y-1">
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
        </div>
      </CardContent>
    </Card>
  );

  const ListResultSkeleton = () => (
    <div className="py-4 first:pt-0 flex flex-col md:flex-row gap-4 animate-pulse">
      <div className="w-full md:w-32 h-24 bg-gray-200 dark:bg-gray-700 flex-shrink-0 rounded-md"></div>
      <div className="flex-grow">
        <div className="flex justify-between">
          <div className="space-y-2">
            <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-20"></div>
            <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-24"></div>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-8 w-8 bg-gray-200 dark:bg-gray-700 rounded"></div>
            <div className="h-8 w-8 bg-gray-200 dark:bg-gray-700 rounded"></div>
          </div>
        </div>
        <div className="mt-2 space-y-1">
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3"></div>
        </div>
      </div>
    </div>
  );

  const renderRecentResults = () => {
    if (isLoadingResults && recentResults.length === 0) {
      return (
        <div className="space-y-6">
          {/* Enhanced loading header */}
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <div className="absolute inset-0 bg-primary/20 rounded-full animate-ping"></div>
              </div>
              <div>
                <h3 className="font-semibold text-primary text-lg">
                  Loading Lab Results
                </h3>
                <p className="text-sm text-muted-foreground">
                  Retrieving{" "}
                  {selectedTestType !== "All" ? selectedTestType : "all"} test
                  records for {patientData?.first_name || "patient"}...
                </p>
              </div>
            </div>
          </div>

          {/* Enhanced skeleton loaders */}
          {viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {Array.from({ length: 8 }).map((_, index) => (
                <LabResultSkeleton key={index} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {Array.from({ length: 6 }).map((_, index) => (
                <ListResultSkeleton key={index} />
              ))}
            </div>
          )}
        </div>
      );
    }

    if (recentResults.length === 0) {
      return (
        <div className="text-center py-16 px-8">
          <div className="mx-auto w-24 h-24 bg-muted rounded-full flex items-center justify-center mb-6">
            <FileImage className="h-12 w-12 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold text-foreground mb-2">
            No lab results found
          </h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">
            {selectedTestType !== "All"
              ? `No ${selectedTestType} test results have been recorded for this patient yet.`
              : "This patient has no recorded lab results yet."}
          </p>
          <Button
            variant="default"
            className="gap-2"
            onClick={() => {
              const recordTab = document.querySelector(
                '[data-value="record"]'
              ) as HTMLButtonElement | null;
              if (recordTab) recordTab.click();
            }}
          >
            <Plus className="h-4 w-4" />
            Add First Lab Result
          </Button>
        </div>
      );
    }

    // Enhanced result count and summary
    const resultSummary = (
      <div className="mb-6 p-4 bg-secondary/30 rounded-lg border border-secondary/50">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <FileImage className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h4 className="font-semibold text-foreground">
                {recentResults.length} Lab Result
                {recentResults.length !== 1 ? "s" : ""}
              </h4>
              <p className="text-sm text-muted-foreground">
                {selectedTestType !== "All"
                  ? `Showing ${selectedTestType} tests`
                  : "Showing all test types"}{" "}
                for {patientData?.first_name || "patient"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Calendar className="h-4 w-4" />
            <span>
              Last updated:{" "}
              {formatDate(
                new Date(
                  Math.max(
                    ...recentResults.map((r) => {
                      const date = r.updated_at
                        ? (r.updated_at as any).toDate?.() || r.updated_at
                        : r.created_at
                        ? (r.created_at as any).toDate?.() || r.created_at
                        : new Date();
                      return date instanceof Date
                        ? date.getTime()
                        : new Date(date).getTime();
                    })
                  )
                )
              )}
            </span>
          </div>
        </div>
      </div>
    );

    return (
      <>
        {resultSummary}
        {viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {recentResults.map((result, index) => (
              <Card
                key={result.id}
                className="group overflow-hidden h-full flex flex-col border-2 border-transparent hover:border-primary/20 transition-all duration-300 hover:shadow-lg animate-in fade-in-0 slide-in-from-bottom-4"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                {/* Enhanced image display */}
                {result.file_upload ? (
                  <div
                    className="aspect-video relative bg-gradient-to-br from-secondary/20 to-secondary/5 flex items-center justify-center cursor-pointer overflow-hidden"
                    onClick={() => handleOpenImagePreview(result.file_upload!)}
                  >
                    <img
                      src={result.file_upload}
                      alt={`${result.test_type} result`}
                      className="object-contain w-full h-full max-h-[180px] group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors duration-300 flex items-center justify-center">
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-white/20 backdrop-blur-sm rounded-full p-3">
                        <ExternalLink className="h-6 w-6 text-white" />
                      </div>
                    </div>
                    {/* Test type badge */}
                    <div className="absolute top-3 left-3">
                      <span className="font-medium text-sm">
                        {result.test_type}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="aspect-video bg-gradient-to-br from-muted/50 to-muted/20 flex flex-col items-center justify-center relative">
                    <FileImage className="h-16 w-16 text-muted-foreground/50 mb-2" />
                    <p className="text-sm text-muted-foreground font-medium">
                      No image uploaded
                    </p>
                    {/* Test type badge */}
                    <div className="absolute top-3 left-3">
                      <span className="font-medium text-sm">
                        {result.test_type}
                      </span>
                    </div>
                  </div>
                )}

                {/* Enhanced card content */}
                <CardContent className="p-5 flex-grow">
                  <div className="space-y-4">
                    {/* Header with actions */}
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <h3 className="font-semibold text-lg text-foreground group-hover:text-primary transition-colors">
                          {result.test_type} Test
                        </h3>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Calendar className="h-4 w-4" />
                          <span className="font-medium">
                            {formatDate(result.test_date)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9"
                                onClick={() => handlePrintLabResult(result)}
                              >
                                <Printer className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Print result</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9"
                                onClick={() => handleEditLabResult(result)}
                                disabled={isPatientDeceased}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {isPatientDeceased
                                ? "Cannot edit - patient deceased"
                                : "Edit result"}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </div>

                    {/* Enhanced result display */}
                    <div className="space-y-3">
                      <div className="bg-secondary/20 rounded-lg p-3 border border-secondary/30">
                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Test Result
                        </label>
                        <p className="mt-1 text-sm font-medium text-foreground leading-relaxed">
                          {result.result}
                        </p>
                      </div>

                      {/* Additional details */}
                      <div className="space-y-2 text-sm">
                        {result.medical_technologist_name && (
                          <div className="flex items-center gap-2">
                            <Stethoscope className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">Tech:</span>
                            <span className="font-medium">
                              {result.medical_technologist_name}
                            </span>
                          </div>
                        )}
                        {result.tb_code && (
                          <div className="flex items-center gap-2">
                            <Hash className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              TB Code:
                            </span>
                            <span className="font-medium">
                              {result.tb_code}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {recentResults.map((result, index) => (
              <Card
                key={result.id}
                className="group overflow-hidden border-2 border-transparent hover:border-primary/20 transition-all duration-300 hover:shadow-md animate-in fade-in-0 slide-in-from-left-4"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <CardContent className="p-6">
                  <div className="flex flex-col lg:flex-row gap-6">
                    {/* Enhanced image section */}
                    {result.file_upload ? (
                      <div
                        className="w-full lg:w-48 h-32 bg-gradient-to-br from-secondary/20 to-secondary/5 flex-shrink-0 rounded-lg overflow-hidden cursor-pointer relative group/image"
                        onClick={() =>
                          handleOpenImagePreview(result.file_upload!)
                        }
                      >
                        <img
                          src={result.file_upload}
                          alt={`${result.test_type} result`}
                          className="object-contain w-full h-full group-hover/image:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover/image:bg-black/30 transition-colors duration-300 flex items-center justify-center">
                          <div className="opacity-0 group-hover/image:opacity-100 transition-opacity duration-300 bg-white/20 backdrop-blur-sm rounded-full p-2">
                            <ExternalLink className="h-5 w-5 text-white" />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full lg:w-48 h-32 bg-gradient-to-br from-muted/50 to-muted/20 flex-shrink-0 rounded-lg flex flex-col items-center justify-center">
                        <FileImage className="h-12 w-12 text-muted-foreground/50 mb-1" />
                        <span className="text-xs text-muted-foreground">
                          No image
                        </span>
                      </div>
                    )}

                    {/* Enhanced content section */}
                    <div className="flex-grow space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <h3 className="text-xl font-semibold text-foreground group-hover:text-primary transition-colors">
                              {result.test_type} Test
                            </h3>
                            <span className="font-medium text-sm text-muted-foreground">
                              {result.test_type}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-4 w-4" />
                            <span className="font-medium">
                              {formatDate(result.test_date)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-2"
                                  onClick={() => handlePrintLabResult(result)}
                                >
                                  <Printer className="h-4 w-4" />
                                  Print
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                Print this lab result
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-2"
                                  onClick={() => handleEditLabResult(result)}
                                  disabled={isPatientDeceased}
                                >
                                  <Edit className="h-4 w-4" />
                                  Edit
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                {isPatientDeceased
                                  ? "Cannot edit - patient deceased"
                                  : "Edit this lab result"}
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </div>
                      </div>

                      {/* Enhanced result display */}
                      <div className="bg-secondary/20 rounded-lg p-4 border border-secondary/30">
                        <label className="text-sm font-medium text-muted-foreground uppercase tracking-wide mb-2 block">
                          Test Result
                        </label>
                        <p className="text-base font-medium text-foreground leading-relaxed">
                          {result.result}
                        </p>
                      </div>

                      {/* Enhanced additional details */}
                      <div className="space-y-3">
                        {result.medical_technologist_name && (
                          <div className="flex items-center gap-3">
                            <Stethoscope className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <span className="text-xs text-muted-foreground uppercase tracking-wide">
                                Medical Tech
                              </span>
                              <p className="text-sm font-medium text-foreground">
                                {result.medical_technologist_name}
                              </p>
                            </div>
                          </div>
                        )}
                        {result.medical_technologist_license && (
                          <div className="flex items-center gap-3">
                            <CreditCard className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <span className="text-xs text-muted-foreground uppercase tracking-wide">
                                License
                              </span>
                              <p className="text-sm font-medium text-foreground">
                                {result.medical_technologist_license}
                              </p>
                            </div>
                          </div>
                        )}
                        {result.tb_code && (
                          <div className="flex items-center gap-3">
                            <Hash className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <span className="text-xs text-muted-foreground uppercase tracking-wide">
                                TB Code
                              </span>
                              <p className="text-sm font-medium text-foreground">
                                {result.tb_code}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </>
    );
  };

  const renderImagePreviewDialog = () => {
    if (previewImageDialogOpen) {
      return (
        <Dialog
          open={previewImageDialogOpen}
          onOpenChange={setPreviewImageDialogOpen}
        >
          <DialogContent className="max-w-4xl p-1 flex items-center justify-center">
            {previewImageUrl && (
              <img
                src={previewImageUrl}
                alt="Lab result"
                className="max-h-[80vh] max-w-full object-contain"
              />
            )}
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 h-8 w-8 rounded-full"
              onClick={() => setPreviewImageDialogOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </DialogContent>
        </Dialog>
      );
    }
    return null;
  };

  if (
    isInitialLoading &&
    allPatients.length === 0 &&
    !selectedPatient &&
    !labResultId
  ) {
    return (
      <div className="container max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {/* Header skeleton */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div className="space-y-2">
            <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-64 animate-pulse"></div>
            <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-80 animate-pulse"></div>
          </div>
          <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-32 animate-pulse"></div>
        </div>

        {/* Loading state with enhanced UI */}
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950 dark:to-indigo-950 border border-blue-200 dark:border-blue-800 rounded-lg p-6">
            <div className="flex flex-col items-center gap-4">
              <div className="relative">
                <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
                <div className="absolute inset-0 bg-blue-600/20 rounded-full animate-ping"></div>
              </div>
              <div className="text-center">
                <h2 className="text-xl font-semibold text-blue-900 dark:text-blue-100 mb-2">
                  Initializing Lab Results System
                </h2>
                <p className="text-blue-700 dark:text-blue-300 mb-4">
                  Setting up patient database and checking permissions...
                </p>
                <div className="flex items-center justify-center gap-2 text-sm text-blue-600 dark:text-blue-400">
                  <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                  <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                  <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce"></div>
                </div>
              </div>
            </div>
          </div>

          {/* Tabs skeleton */}
          <div className="space-y-4">
            <div className="flex space-x-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 w-[400px] animate-pulse">
              <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded flex-1"></div>
              <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded flex-1"></div>
            </div>

            {/* Content area skeleton */}
            <Card>
              <CardHeader className="animate-pulse">
                <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-48"></div>
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-64"></div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 animate-pulse">
                  <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-32"></div>
                  <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (allPatients.length === 0 && !isInitialLoading && !labResultId) {
    return (
      <div className="container max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Lab Test Results
            </h1>
            <p className="text-muted-foreground mt-1">
              Record and manage laboratory test results for TB patients
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/dashboard")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
        </div>

        <Alert variant="destructive" className="mb-8">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No patients found</AlertTitle>
          <AlertDescription>
            Please register a patient first before recording lab results.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="container max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Lab Test Results
          </h1>
          <p className="text-muted-foreground mt-1">
            Record and manage laboratory test results for TB patients
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate("/dashboard")}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Button>
      </div>

      <Tabs defaultValue={labResultId ? "edit" : "record"} className="w-full">
        <TabsList className="grid w-full md:w-[400px] grid-cols-2">
          <TabsTrigger value="record">Record New Result</TabsTrigger>
          <TabsTrigger value="view">View Results</TabsTrigger>
        </TabsList>

        <TabsContent value="record" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Record Lab Result</CardTitle>
              <CardDescription>
                Select a patient and enter their lab test results
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-8">
                <div>
                  <h3 className="text-lg font-medium mb-2">Select Patient</h3>
                  {renderEnhancedPatientSearch()}
                </div>

                {selectedPatient &&
                  !hasScreening &&
                  !isCheckingDeps &&
                  !isLoadingResults && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Screening Required</AlertTitle>
                      <AlertDescription>
                        This patient must complete TB screening before recording
                        lab results. Please go to the screening page.
                      </AlertDescription>
                    </Alert>
                  )}

                {selectedPatient && isCheckingDeps && (
                  <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
                        <div className="absolute inset-0 bg-amber-600/20 rounded-full animate-ping"></div>
                      </div>
                      <div>
                        <p className="font-medium text-amber-900 dark:text-amber-100">
                          Checking Patient Requirements
                        </p>
                        <p className="text-sm text-amber-700 dark:text-amber-300">
                          Validating screening and dependencies...
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {selectedPatient &&
                  hasScreening &&
                  patientData &&
                  !isPatientDeceased && (
                    <LabResultsForm
                      onSubmit={handleSubmit}
                      isSubmitting={isSubmitting}
                      patient={patientData as any}
                      isPatientDeceased={isPatientDeceased}
                      onClose={() => {
                        setSelectedPatient(null);
                        setPatientData(null);
                        navigate("/dashboard/lab-results", { replace: true });
                      }}
                      initialData={
                        testTypeFromQuery && !labResultId && !selectedLabResult
                          ? { test_type: testTypeFromQuery as any }
                          : selectedLabResult
                          ? {
                              id: selectedLabResult.id,
                              tb_code: selectedLabResult.tb_code,
                              test_type: selectedLabResult.test_type,
                              result: selectedLabResult.result,
                              test_date: selectedLabResult.test_date
                                ? convertTimestampToDate(
                                    selectedLabResult.test_date
                                  )
                                : undefined,
                              file_upload: selectedLabResult.file_upload,
                              medical_technologist_name:
                                (selectedLabResult as any)
                                  .medical_technologist_name || "",
                              medical_technologist_license:
                                (selectedLabResult as any)
                                  .medical_technologist_license || "",
                            }
                          : undefined
                      }
                    />
                  )}

                {selectedPatient && isLoadingResults && (
                  <div className="bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg p-4">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Loader2 className="h-5 w-5 animate-spin text-green-600" />
                        <div className="absolute inset-0 bg-green-600/20 rounded-full animate-ping"></div>
                      </div>
                      <div>
                        <p className="font-medium text-green-900 dark:text-green-100">
                          Loading Patient Status
                        </p>
                        <p className="text-sm text-green-700 dark:text-green-300">
                          Verifying patient information and current status...
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {selectedPatient && isPatientDeceased && (
                  <Alert variant="destructive" className="my-4">
                    <Skull className="h-5 w-5" />
                    <AlertTitle>Patient Deceased</AlertTitle>
                    <AlertDescription>
                      This patient is marked as deceased. No new lab results can
                      be added. Existing records are read-only.
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="view" className="mt-6">
          <Card className="border-2 border-transparent bg-gradient-to-br from-card to-secondary/5">
            <CardHeader className="pb-4 bg-gradient-to-r from-primary/5 to-secondary/5 border-b border-border/50">
              <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <FileImage className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-xl text-foreground">
                        Lab Result History
                      </CardTitle>
                      <CardDescription className="text-base">
                        View, manage, and track laboratory test results for TB
                        patients
                      </CardDescription>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  {/* Enhanced filter section */}
                  <div className="flex items-center gap-3">
                    <label className="text-sm font-medium text-muted-foreground whitespace-nowrap">
                      Filter by:
                    </label>
                    <Select
                      value={selectedTestType}
                      onValueChange={(value) => {
                        setSelectedTestType(value as LabTestType | "All");
                        if (selectedPatient) {
                          navigate(
                            `/dashboard/lab-results?patientId=${selectedPatient}&testType=${value}`,
                            { replace: true }
                          );
                        }
                      }}
                    >
                      <SelectTrigger className="w-[200px] bg-background border-2 border-border/50 hover:border-primary/30 transition-colors">
                        <SelectValue placeholder="Select test type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-primary rounded-full"></div>
                            All Test Types
                          </div>
                        </SelectItem>
                        <SelectItem value="Sputum">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                            Sputum Tests
                          </div>
                        </SelectItem>
                        <SelectItem value="GeneXpert">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
                            GeneXpert Tests
                          </div>
                        </SelectItem>
                        <SelectItem value="LFT">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                            LFT Tests
                          </div>
                        </SelectItem>
                        <SelectItem value="CBC">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                            CBC Tests
                          </div>
                        </SelectItem>
                        <SelectItem value="HIV">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-pink-500 rounded-full"></div>
                            HIV Tests
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Enhanced view mode toggle */}
                  <div className="flex items-center gap-3">
                    <label className="text-sm font-medium text-muted-foreground whitespace-nowrap">
                      View:
                    </label>
                    <div className="flex items-center bg-muted/50 rounded-lg p-1 border border-border/50">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant={
                                viewMode === "grid" ? "secondary" : "ghost"
                              }
                              size="sm"
                              className="gap-2 transition-all duration-200"
                              onClick={() => setViewMode("grid")}
                            >
                              <LayoutGrid className="h-4 w-4" />
                              <span className="hidden sm:inline">Grid</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            Grid view - Better for images
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant={
                                viewMode === "list" ? "secondary" : "ghost"
                              }
                              size="sm"
                              className="gap-2 transition-all duration-200"
                              onClick={() => setViewMode("list")}
                            >
                              <List className="h-4 w-4" />
                              <span className="hidden sm:inline">List</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            List view - Better for details
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-6 bg-gradient-to-b from-background/50 to-background">
              <div className="mb-4">{renderEnhancedPatientSearch()}</div>

              {selectedPatient &&
              isLoadingResults &&
              recentResults.length === 0 ? (
                <div className="space-y-6">
                  <div className="bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg p-6">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        <div className="absolute inset-0 bg-blue-600/20 rounded-full animate-ping"></div>
                      </div>
                      <div>
                        <h3 className="font-semibold text-blue-900 dark:text-blue-100">
                          Loading Lab Results
                        </h3>
                        <p className="text-sm text-blue-700 dark:text-blue-300">
                          Fetching{" "}
                          {selectedTestType !== "All"
                            ? selectedTestType
                            : "all"}{" "}
                          test records for{" "}
                          {patientData?.first_name || "selected patient"}...
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Results skeleton based on view mode */}
                  {viewMode === "grid" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {Array.from({ length: 6 }).map((_, index) => (
                        <LabResultSkeleton key={index} />
                      ))}
                    </div>
                  ) : (
                    <div className="divide-y space-y-4">
                      {Array.from({ length: 4 }).map((_, index) => (
                        <ListResultSkeleton key={index} />
                      ))}
                    </div>
                  )}
                </div>
              ) : selectedPatient && recentResults.length === 0 ? (
                <div className="text-center p-8 border rounded-lg bg-muted/40">
                  <FileImage className="h-8 w-8 mx-auto text-muted-foreground" />
                  <h3 className="mt-4 text-lg font-medium">
                    No lab results found
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    This patient has no recorded lab results for the selected
                    test type.
                  </p>
                  <Button
                    variant="link"
                    className="mt-4"
                    onClick={() => {
                      const recordTab = document.querySelector(
                        '[data-value="record"]'
                      ) as HTMLButtonElement | null;
                      if (recordTab) recordTab.click();
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Lab Result for this Patient
                  </Button>
                </div>
              ) : selectedPatient && recentResults.length > 0 ? (
                <>
                  {isPatientDeceased && (
                    <Alert variant="destructive" className="mb-6">
                      <Skull className="h-5 w-5" />
                      <AlertTitle>Patient Deceased</AlertTitle>
                      <AlertDescription>
                        This patient is marked as deceased. Lab results can be
                        viewed but no new results can be added.
                      </AlertDescription>
                    </Alert>
                  )}
                  {renderRecentResults()}
                </>
              ) : (
                <div className="text-center p-8 border rounded-lg bg-muted/40">
                  <h3 className="text-lg font-medium">Select a patient</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Choose a patient to view their lab results
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LabResultEditModal
        isOpen={isEditDialogOpen}
        onClose={() => {
          setIsEditDialogOpen(false);
          setSelectedLabResult(null);
          navigate("/dashboard/lab-results", { replace: true });
        }}
        selectedLabResult={selectedLabResult}
        patientData={patientData}
        isSubmitting={isSubmitting}
        isPatientDeceased={isPatientDeceased}
        onSubmit={handleSubmit}
        convertTimestampToDate={convertTimestampToDate}
      />

      {renderImagePreviewDialog()}
    </div>
  );
}
