import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { PatientForm } from "./components/patient-form";
import { useToast } from "@/components/ui/use-toast";
import { db } from "@/lib/firebase";
import {
  getDocs,
  collection,
  limit,
  query,
  where,
  orderBy,
  doc,
  getDoc,
} from "firebase/firestore";
import {
  Search,
  Plus,
  User,
  RotateCw,
  X,
  Info,
  MapPin,
  Phone,
  Calendar,
  AlertCircle,
  CheckCircle2,
  ArrowUpDown,
  Eye,
  FileText,
  ArrowRight,
  UserCircle,
  LayoutGrid,
  Loader2,
  Activity,
  UserCheck,
  CheckCircle,
  Award,
  Clock,
  Heart,
  Send,
  Hourglass,
  RefreshCw,
  UserX,
  ArrowRightLeft,
  Shield,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Patient } from "./patient-types";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useAuthorization, WithAuthorization } from "../../lib/rbac";
import { useAuth } from "@/hooks/use-auth";
import { patientServiceRBAC } from "./patient-service-rbac";
import { UserRole } from "../../lib/roles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AccessDenied } from "@/components/ui/access-denied";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Firestore Debug Component
const FirestoreDebug = () => {
  const [status, setStatus] = useState<"checking" | "connected" | "error">(
    "checking"
  );
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  useEffect(() => {
    const checkConnection = async () => {
      try {
        // Try to fetch a small amount of data to test the connection
        const q = query(collection(db, "users"), limit(1));
        await getDocs(q);
        setStatus("connected");
      } catch (error: any) {
        console.error("Firestore connection test failed:", error);
        setStatus("error");
        setErrorDetails(
          error.message || "Unknown error connecting to Firestore"
        );
      }
    };

    checkConnection();
  }, []);

  return (
    <Card className="mb-4 border-dashed shadow-sm">
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
          <div
            className={`h-2 w-2 rounded-full ${
              status === "connected"
                ? "bg-green-500"
                : status === "error"
                ? "bg-red-500"
                : "bg-yellow-500"
            }`}
          />
          Firebase Connection Status:
        </h3>
        {status === "checking" && (
          <div className="flex items-center text-sm text-yellow-600">
            <RotateCw className="h-3 w-3 mr-1 animate-spin" />
            Checking connection...
          </div>
        )}
        {status === "connected" && (
          <div className="flex items-center text-sm text-green-600">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Connected to Firestore ✓
          </div>
        )}
        {status === "error" && (
          <div>
            <div className="flex items-center text-sm text-red-600">
              <AlertCircle className="h-3 w-3 mr-1" />
              Error connecting to Firestore
            </div>
            {errorDetails && (
              <p className="text-xs mt-1 text-muted-foreground">
                {errorDetails}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// Format patient address for display
const formatPatientAddress = (patient: any) => {
  const parts = [];

  // Include house_no and street from the database schema
  if (patient.house_no) parts.push(patient.house_no);
  if (patient.street) parts.push(patient.street);
  if (patient.barangay) parts.push(patient.barangay);
  if (patient.city) parts.push(patient.city);
  if (patient.province) parts.push(patient.province);

  return parts.length > 0 ? parts.join(", ") : "No address";
};

// Format date for display
const formatDate = (dateValue: any) => {
  if (!dateValue) return "";

  try {
    if (dateValue instanceof Date) {
      return dateValue.toLocaleDateString();
    } else if (dateValue.toDate && typeof dateValue.toDate === "function") {
      return dateValue.toDate().toLocaleDateString();
    } else if (dateValue.seconds) {
      return new Date(dateValue.seconds * 1000).toLocaleDateString();
    } else if (typeof dateValue === "string" || typeof dateValue === "number") {
      return new Date(dateValue).toLocaleDateString();
    } else {
      return "Invalid date";
    }
  } catch (e) {
    console.error("Error formatting date:", e);
    return "Invalid date";
  }
};

// Updated PatientActions component
const PatientActions = ({
  patientId,
  openQuickView,
}: {
  patientId: string;
  openQuickView: () => void;
}) => {
  const { canAccess: canViewPatient } = useAuthorization(
    "patient",
    "view",
    patientId
  );

  // Don't render actions if user doesn't have permission to view this patient
  if (!canViewPatient) return null;

  return (
    <div className="flex items-center justify-end gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0 hover:bg-primary/10 hover:text-primary"
        onClick={openQuickView}
        title="Quick view"
      >
        <Info className="h-4 w-4" />
      </Button>

      <WithAuthorization
        resource="patient"
        action="view"
        resourceId={patientId}
      >
        <Link to={`/dashboard/patients/${patientId}`}>
          <Button
            variant="secondary"
            size="sm"
            className="h-8"
            title="View details"
          >
            <span className="flex items-center gap-1">
              <Eye className="h-4 w-4" />
              View
            </span>
          </Button>
        </Link>
      </WithAuthorization>

      <PatientReferButton
        patientId={patientId}
        buttonVariant="outline"
        buttonSize="sm"
        buttonText="Refer"
      />
    </div>
  );
};

// Define possible patient statuses (adjust as per your actual data model)
const PATIENT_STATUSES = [
  "Screening",
  "Active",
  "Treatment Completed",
  "Cured",
  "Lost to Follow-up",
  "Deceased",
] as const;
type PatientStatus = (typeof PATIENT_STATUSES)[number];

// Helper function to convert status to title case
const formatStatusToTitleCase = (status: string | undefined): string => {
  if (!status) return "Unknown";

  // Handle specific cases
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

  // Default title case conversion
  return status
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// Status definitions with descriptions
const STATUS_DEFINITIONS = {
  Active: {
    description: "Patient is currently receiving treatment",
    color:
      "bg-blue-500/20 text-blue-800 border-blue-500/30 dark:bg-blue-900/30 dark:text-blue-300",
    icon: Activity,
  },
  Screening: {
    description: "Patient is undergoing initial TB screening",
    color:
      "bg-purple-500/20 text-purple-800 border-purple-500/30 dark:bg-purple-900/30 dark:text-purple-300",
    icon: Shield,
  },
  "Treatment Completed": {
    description: "Patient has finished the full treatment course",
    color:
      "bg-indigo-500/20 text-indigo-800 border-indigo-500/30 dark:bg-indigo-900/30 dark:text-indigo-300",
    icon: CheckCircle,
  },
  Cured: {
    description: "Patient successfully completed treatment and is cured",
    color:
      "bg-emerald-500/20 text-emerald-800 border-emerald-500/30 dark:bg-emerald-900/30 dark:text-emerald-300",
    icon: Award,
  },
  "Lost to Follow-up": {
    description: "Patient missed appointments and cannot be contacted",
    color:
      "bg-amber-500/20 text-amber-800 border-amber-500/30 dark:bg-amber-900/30 dark:text-amber-300",
    icon: AlertCircle,
  },
  Deceased: {
    description: "Patient has passed away during treatment",
    color:
      "bg-red-500/20 text-red-800 border-red-500/30 dark:bg-red-900/30 dark:text-red-300",
    icon: Heart,
  },
  Referred: {
    description: "Patient has been referred to another facility",
    color:
      "bg-violet-500/20 text-violet-800 border-violet-500/30 dark:bg-violet-900/30 dark:text-violet-300",
    icon: Send,
  },
  Pending: {
    description: "Patient status is awaiting confirmation or action",
    color:
      "bg-orange-500/20 text-orange-800 border-orange-500/30 dark:bg-orange-900/30 dark:text-orange-300",
    icon: Clock,
  },
  Ongoing: {
    description: "Treatment is currently in progress",
    color:
      "bg-cyan-500/20 text-cyan-800 border-cyan-500/30 dark:bg-cyan-900/30 dark:text-cyan-300",
    icon: RefreshCw,
  },
  Abandoned: {
    description: "Patient discontinued treatment against medical advice",
    color:
      "bg-rose-500/20 text-rose-800 border-rose-500/30 dark:bg-rose-900/30 dark:text-rose-300",
    icon: UserX,
  },
  Transferred: {
    description: "Patient care transferred to another healthcare provider",
    color:
      "bg-slate-500/20 text-slate-800 border-slate-500/30 dark:bg-slate-900/30 dark:text-slate-300",
    icon: ArrowRightLeft,
  },
  Completed: {
    description: "Patient has completed all required procedures",
    color:
      "bg-teal-500/20 text-teal-800 border-teal-500/30 dark:bg-teal-900/30 dark:text-teal-300",
    icon: UserCheck,
  },
} as const;

// Helper function for patient status styling with improved distinctiveness
const getPatientStatusStyles = (
  status: PatientStatus | string | undefined,
  viewMode: "table" | "cards"
) => {
  // Keep table rows and cards with neutral styling
  let tableClassName = "group hover:bg-muted/50";
  let cardClassName =
    "overflow-hidden hover:shadow-md transition-all duration-300 border-l-4 border-muted";

  // Normalize status for comparison
  const normalizedStatus = formatStatusToTitleCase(status);
  const statusInfo =
    STATUS_DEFINITIONS[normalizedStatus as keyof typeof STATUS_DEFINITIONS];

  const badgeClassName =
    statusInfo?.color ||
    "bg-gray-500/20 text-gray-800 border-gray-500/30 dark:bg-gray-800 dark:text-gray-300 font-medium";

  return { tableClassName, cardClassName, badgeClassName, statusInfo };
};

// Status Legend Component - only shows statuses found in firestore
const StatusLegend = ({
  isOpen,
  onToggle,
  availableStatuses,
}: {
  isOpen: boolean;
  onToggle: () => void;
  availableStatuses: string[];
}) => {
  if (!isOpen) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={onToggle}
        className="fixed bottom-6 right-6 z-50 shadow-lg bg-background/95 backdrop-blur-sm border-primary/20 hover:bg-primary/5"
      >
        <Info className="h-4 w-4 mr-2" />
        Status Guide
      </Button>
    );
  }

  // Filter to only show statuses that exist in the data
  const relevantStatuses = Object.entries(STATUS_DEFINITIONS).filter(
    ([status]) => availableStatuses.includes(status)
  );

  return (
    <Card className="fixed bottom-6 right-6 z-50 w-80 shadow-xl bg-background/95 backdrop-blur-sm border-primary/20">
      <div className="flex items-center justify-between p-4 border-b">
        <h3 className="font-semibold text-primary flex items-center gap-2">
          <Info className="h-4 w-4" />
          Patient Status Guide
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className="h-8 w-8 p-0"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="p-4 max-h-80 overflow-y-auto">
        {relevantStatuses.length > 0 ? (
          <div className="space-y-3">
            {relevantStatuses.map(([status, info]) => {
              const IconComponent = info.icon;
              return (
                <div
                  key={status}
                  className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/30 transition-colors"
                >
                  <IconComponent className="h-4 w-4 flex-shrink-0 mt-1 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge
                        variant="outline"
                        className={`${info.color} text-xs font-medium px-2 py-0.5`}
                      >
                        {status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {info.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-sm text-muted-foreground">
              No patient statuses found in current data
            </p>
          </div>
        )}
        <div className="mt-4 pt-3 border-t border-border/50">
          <p className="text-xs text-muted-foreground text-center">
            Status colors help identify patient progress at a glance
          </p>
        </div>
      </div>
    </Card>
  );
};

// Create a new PatientReferButton component
const PatientReferButton = ({
  patientId,
  buttonVariant = "default",
  buttonSize = "default",
  buttonText = "Refer Patient",
  showAlert = false,
}: {
  patientId: string;
  buttonVariant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link";
  buttonSize?: "default" | "sm" | "lg" | "icon";
  buttonText?: string;
  showAlert?: boolean;
}) => {
  const navigate = useNavigate();
  const [isDisabled, setIsDisabled] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [disabledReason, setDisabledReason] = useState<string | null>(null);
  const { toast } = useToast();

  // Allow referring any patient - removed restrictions
  useEffect(() => {
    // Simply enable the button for all patients
    setIsChecking(false);
    setIsDisabled(false);
    setDisabledReason(null);
  }, [patientId]);

  const handleClick = () => {
    // Always allow navigation to referral page
    navigate(`/dashboard/refer-patient/${patientId}`);
  };

  return (
    <Button
      variant={buttonVariant}
      size={buttonSize}
      onClick={handleClick}
      title="Refer patient"
    >
      {buttonText}
    </Button>
  );
};

export const PatientPage = ({
  newPatient = false,
}: {
  newPatient?: boolean;
}) => {
  // Authorization checks - moved to the top for early access check
  const { user } = useAuth();
  const navigate = useNavigate();
  // Debug user object to see what we're getting
  console.log("PatientPage - User object:", user);
  console.log("PatientPage - User type:", user?.userType);
  console.log("PatientPage - Is healthcare worker:", user?.isHealthcareWorker);

  const { canAccess: canListPatients, isLoading: authLoading } =
    useAuthorization("patient", "list");

  console.log("PatientPage - Can list patients:", canListPatients);
  console.log("PatientPage - Auth loading:", authLoading);

  // State initialization
  const [isCreatingPatient, setIsCreatingPatient] = useState(newPatient);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [showDebug, setShowDebug] = useState(false);

  // Add debug logging for state changes
  useEffect(() => {
    console.log("isCreatingPatient state changed:", isCreatingPatient);
  }, [isCreatingPatient]);

  // Sorting and filtering state
  const [sortBy, setSortBy] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [searchTerm, setSearchTerm] = useState("");
  const [patientTypeFilter, setPatientTypeFilter] = useState<string>("all");
  const [genderFilter, setGenderFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all"); // New status filter state
  const [barangayFilter, setBarangayFilter] = useState<string[]>([]); // Changed to string array for multi-select
  const [ageFilter, setAgeFilter] = useState<{
    min?: number;
    max?: number;
    error?: string;
  }>({}); // Added error field for validation

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [showPatientModal, setShowPatientModal] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [showStatusLegend, setShowStatusLegend] = useState(false);

  // Data fetching with React Query - ensure this is always called
  const {
    data: patients,
    isLoading,
    refetch,
    isError,
    error: queryError,
  } = useQuery({
    queryKey: ["patients"],
    queryFn: () => {
      if (!user?.uid || !user?.userType) {
        return [];
      }
      return patientServiceRBAC.getPatients(
        user.uid,
        user.userType as UserRole
      );
    },
    enabled: !!user && canListPatients, // Only fetch if user is loaded and has permission
  });

  // Define all handlers here - before any conditional returns
  // Function to handle successful patient creation
  const handleCreateSuccess = () => {
    setIsCreatingPatient(false);
    toast({
      title: "Success",
      description: "Patient was created successfully",
      variant: "default",
    });
    refetch();
  };

  const handleSort = (column: string) => {
    if (sortBy === column) {
      // If already sorting by this column, toggle order
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      // Otherwise, sort by this column ascending
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const clearFilters = () => {
    setSearchTerm("");
    setPatientTypeFilter("all");
    setGenderFilter("all");
    setStatusFilter("all"); // Clear status filter
    setBarangayFilter([]); // Clear barangay filter to empty array
    setAgeFilter({}); // Clear age filter
  };

  // Helper function to handle patient type filter change
  const handlePatientTypeFilterChange = (value: string) => {
    setPatientTypeFilter(value);
  };

  // Helper function to handle gender filter change
  const handleGenderFilterChange = (value: string) => {
    setGenderFilter(value);
  };

  // Helper function to handle barangay filter change
  const handleBarangayFilterChange = (barangay: string) => {
    setBarangayFilter((prev) =>
      prev.includes(barangay)
        ? prev.filter((b) => b !== barangay)
        : [...prev, barangay]
    );
  };

  const openPatientDetails = (patient: Patient) => {
    setSelectedPatient(patient);
    setShowPatientModal(true);
  };

  // Use useEffect for side effects - this must also be at the top level
  useEffect(() => {
    if (isError && queryError) {
      console.error("Error fetching patients:", queryError);
      setError(
        queryError instanceof Error
          ? queryError.message
          : "Failed to load patients"
      );
      setShowDebug(true);
      toast({
        title: "Error",
        description: "Failed to load patients. Please try again later.",
        variant: "destructive",
      });
    }
  }, [isError, queryError, toast]);

  // Use useMemo for derived values
  const getUniqueValues = (field: keyof Patient) => {
    if (!patients) return [];
    const values = new Set<string>();
    patients.forEach((patient: any) => {
      if (patient[field]) {
        values.add(patient[field] as string);
      }
    });
    return Array.from(values).sort();
  };

  const uniquePatientTypes = useMemo(
    () => getUniqueValues("patient_type"),
    [patients]
  );

  const uniqueStatuses = useMemo(() => {
    if (!patients) return [];
    const values = new Set<string>();
    patients.forEach((patient: Patient) => {
      if (patient.status) {
        // Store the title case version for consistent matching
        values.add(formatStatusToTitleCase(patient.status));
      }
    });
    return Array.from(values).sort();
  }, [patients]);

  const uniqueBarangays = useMemo(() => {
    if (!patients) return [];
    const values = new Set<string>();
    patients.forEach((patient: Patient) => {
      if (patient.barangay) {
        values.add(patient.barangay);
      }
    });
    return Array.from(values).sort();
  }, [patients]);

  // Add role-based filtering
  const filteredPatients = useMemo(() => {
    if (!patients) return [];

    // For patient users, they already only get their own data
    if (user?.userType === "patient") {
      // Convert single patient to array if needed
      return Array.isArray(patients) ? patients : [patients];
    }

    // For healthcare workers & admins, apply filters
    const patientsArray = Array.isArray(patients) ? patients : [patients];

    return patientsArray.filter((patient) => {
      // Search term filter
      const searchLower = searchTerm.toLowerCase();

      // Create multiple name variations for comprehensive searching
      const firstName = patient.first_name || "";
      const middleName = patient.middle_name || "";
      const lastName = patient.last_name || "";

      // Full name with complete middle name
      const fullName = `${firstName} ${middleName} ${lastName}`
        .trim()
        .toLowerCase();

      // Full name with middle initial (how it's displayed in UI)
      const fullNameWithInitial = middleName
        ? `${firstName} ${middleName.charAt(0)}. ${lastName}`
            .trim()
            .toLowerCase()
        : `${firstName} ${lastName}`.trim().toLowerCase();

      // Full name with middle initial without period
      const fullNameWithInitialNoPeriod = middleName
        ? `${firstName} ${middleName.charAt(0)} ${lastName}`
            .trim()
            .toLowerCase()
        : `${firstName} ${lastName}`.trim().toLowerCase();

      const matchesSearch =
        !searchTerm ||
        patient.first_name?.toLowerCase().includes(searchLower) ||
        patient.last_name?.toLowerCase().includes(searchLower) ||
        patient.middle_name?.toLowerCase().includes(searchLower) ||
        fullName.includes(searchLower) ||
        fullNameWithInitial.includes(searchLower) ||
        fullNameWithInitialNoPeriod.includes(searchLower) ||
        patient.tb_code?.toLowerCase().includes(searchLower) ||
        patient.contact_number?.toLowerCase().includes(searchLower);

      // Patient type filter
      const matchesType =
        !patientTypeFilter ||
        patientTypeFilter === "all" ||
        patient.patient_type === patientTypeFilter;

      // Gender filter
      const matchesGender =
        !genderFilter || genderFilter === "all" || patient.sex === genderFilter;

      // Status filter (New) - compare normalized versions
      const matchesStatus =
        !statusFilter ||
        statusFilter === "all" ||
        formatStatusToTitleCase(patient.status) === statusFilter;

      // Barangay filter
      const matchesBarangay =
        barangayFilter.length === 0 ||
        (patient.barangay && barangayFilter.includes(patient.barangay));

      // Age filter
      let matchesAge = true;

      // Only apply age filter if there's no validation error
      if (!ageFilter.error) {
        if (patient.birth_date) {
          // Ensure birth_date is valid before creating Date object
          let birthDateTimestamp = patient.birth_date;
          if (
            typeof patient.birth_date === "object" &&
            patient.birth_date.seconds
          ) {
            birthDateTimestamp = patient.birth_date.seconds * 1000;
          }
          const birthDate = new Date(birthDateTimestamp);

          if (!isNaN(birthDate.getTime())) {
            // Check if date is valid
            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }

            if (ageFilter.min !== undefined && age < ageFilter.min) {
              matchesAge = false;
            }
            if (ageFilter.max !== undefined && age > ageFilter.max) {
              matchesAge = false;
            }
          } else {
            // If birth_date is invalid, don't filter by age or treat as not matching if age filter is set
            if (ageFilter.min !== undefined || ageFilter.max !== undefined) {
              matchesAge = false;
            }
          }
        } else {
          // If no birth_date, don't filter by age unless an age filter is specifically set
          if (ageFilter.min !== undefined || ageFilter.max !== undefined) {
            matchesAge = false;
          }
        }
      }

      // Hide already referred patients when creating a new referral
      // Get the path from the URL to check if we're on a referral page
      const path = window.location.pathname;
      const isReferralPage =
        path.includes("/refer-patient/") || path.includes("/refer-dr-tb/");
      const hideReferred = isReferralPage && patient.status === "Referred";

      return (
        matchesSearch &&
        matchesType &&
        matchesGender &&
        matchesStatus &&
        matchesBarangay &&
        matchesAge && // Added age filter match
        !hideReferred // Hide referred patients on referral pages
      );
    });
  }, [
    patients,
    searchTerm,
    patientTypeFilter,
    genderFilter,
    statusFilter,
    barangayFilter,
    ageFilter, // Added ageFilter dependency
    user?.userType,
    // Adding window.location.pathname would cause excessive rerenders,
    // so we rely on the filter function accessing it directly
  ]);

  // Fix the sorting method to handle different field types properly
  const sortedPatients = useMemo(() => {
    if (!filteredPatients.length) return [];

    return [...filteredPatients].sort((a, b) => {
      // Default comparison for when values are equal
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

  // Modified renderPatientCard with role-based permissions
  const renderPatientCard = (patient: Patient) => {
    // Determine if the current user has permission to view this patient's details
    const canViewDetails =
      user?.userType === "admin" || user?.userType === "healthcare_worker";

    // Get dynamic styles based on patient status
    const { cardClassName, badgeClassName } = getPatientStatusStyles(
      patient.status as PatientStatus, // Assuming patient.status exists
      "cards"
    );

    return (
      <Card
        key={patient.id}
        className={cardClassName + " h-full flex flex-col"}
      >
        <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center">
            <div className="p-2 rounded-full bg-primary/10 text-primary mr-3">
              <UserCircle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-medium text-primary flex items-center">
                {patient.first_name}{" "}
                {patient.middle_name
                  ? patient.middle_name.charAt(0) + ". "
                  : ""}
                {patient.last_name}
                {patient.status?.toLowerCase() === "deceased" && (
                  <span className="inline-flex items-center ml-2 px-1.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border border-red-300">
                    Deceased
                  </span>
                )}
              </h3>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <User className="h-3 w-3" />
                TB Code:{" "}
                <span className="font-medium text-primary">
                  {patient.tb_code || "N/A"}
                </span>
              </p>
            </div>
          </div>
          <Badge variant="outline" className={badgeClassName}>
            <span className="flex items-center gap-1">
              {(() => {
                const IconComponent = getPatientStatusStyles(
                  patient.status as PatientStatus,
                  "cards"
                ).statusInfo?.icon;
                return IconComponent ? (
                  <IconComponent className="h-3 w-3" />
                ) : null;
              })()}
              {formatStatusToTitleCase(patient.status)}
            </span>
          </Badge>
        </div>

        <CardContent className="p-4 flex-1">
          <div className="space-y-2 text-sm">
            <div className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span className="text-muted-foreground">
                {formatPatientAddress(patient)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">
                {patient.contact_number || "No contact number"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">
                Birth date: {formatDate(patient.birth_date)}
              </span>
            </div>

            {/* Add DR-TB referral button for healthcare workers and admins, and not for deceased patients */}
            {(user?.userType === "admin" ||
              user?.userType === "healthcare_worker") &&
              patient.status?.toLowerCase() !== "deceased" && (
                <DrTbReferButton patientId={patient.id} />
              )}
          </div>
        </CardContent>

        <CardFooter className="bg-muted/30 px-4 py-3 flex justify-between items-center mt-auto flex-wrap gap-2">
          <div className="flex flex-wrap gap-2">
            <Badge
              variant="outline"
              className={`
                ${
                  patient.patient_type === "new"
                    ? "border-secondary/50 bg-secondary/10 text-primary"
                    : "border-primary/50 bg-primary/10 text-primary"
                }
              `}
            >
              {patient.patient_type || "Unknown"} patient
            </Badge>
          </div>
          {canViewDetails && (
            <Button variant="ghost" size="sm" asChild>
              <Link
                to={`/dashboard/patients/${patient.id}`}
                className="flex items-center gap-1 text-primary hover:text-secondary"
              >
                Details
                <ArrowRight className="h-3 w-3 ml-1" />
              </Link>
            </Button>
          )}
        </CardFooter>
      </Card>
    );
  };

  // EARLY RETURNS for loading states and permission checks
  // This ensures we don't render anything else until these conditions are checked

  // 1. Check authorization loading state
  if (authLoading) {
    return (
      <div className="flex justify-center items-center p-8 h-[70vh]">
        <div className="text-center">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
            <RotateCw className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
          </div>
          <h3 className="text-lg font-medium mb-2">Checking permissions</h3>
          <p className="text-muted-foreground">
            Please wait while we verify your access...
          </p>
        </div>
      </div>
    );
  }

  // 2. Check if user has permission
  if (!canListPatients) {
    return (
      <AccessDenied message="You don't have permission to view the patient list." />
    );
  }

  // 3. Check data loading state
  if (isLoading) {
    return (
      <div className="flex justify-center items-center p-8 h-[70vh]">
        <div className="text-center">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
            <RotateCw className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
          </div>
          <h3 className="text-lg font-medium mb-2">Loading patients</h3>
          <p className="text-muted-foreground">
            Please wait while we retrieve patient data...
          </p>
        </div>
      </div>
    );
  }

  // 4. Check for errors
  if (isError && !patients) {
    return (
      <div className="container mx-auto py-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">Patients</h1>
          <Button onClick={() => navigate("/dashboard/patients/new")}>
            <Plus className="h-4 w-4 mr-2" />
            Add New Patient
          </Button>
        </div>

        <div className="p-8 border border-red-300 bg-red-50/50 rounded-md flex flex-col items-center">
          <AlertCircle className="h-10 w-10 text-red-500 mb-4" />
          <h2 className="text-xl font-semibold text-red-700 mb-2">
            Error Loading Patients
          </h2>
          <p className="text-center text-muted-foreground mb-4">
            {error ||
              "We encountered an issue retrieving patient data. Please try again."}
          </p>
          <Button onClick={() => refetch()} className="mt-2" variant="outline">
            <RotateCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </div>

        {showDebug && <FirestoreDebug />}

        {/* Patient Creation Dialog - Using a different approach for error case too */}
        {isCreatingPatient && (
          <Dialog
            open={true}
            onOpenChange={(open) => {
              console.log("Dialog onOpenChange called with value:", open);
              setIsCreatingPatient(open);
            }}
          >
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-auto">
              <DialogHeader>
                <DialogTitle>Create New Patient</DialogTitle>
                <DialogDescription>
                  Fill in the details to register a new patient
                </DialogDescription>
              </DialogHeader>
              <PatientForm
                onSuccess={handleCreateSuccess}
                onCancel={() => {
                  console.log("PatientForm onCancel called");
                  setIsCreatingPatient(false);
                }}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>
    );
  }

  // Now the component will only render the main UI when all checks have passed
  return (
    <div className="container p-4 mx-auto max-w-7xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            Patients
          </h1>
          <p className="text-muted-foreground">
            Manage and view patient records
          </p>
        </div>
        <WithAuthorization resource="patient" action="create" fallback={null}>
          <Button onClick={() => navigate("/dashboard/patients/new")}>
            <Plus className="h-4 w-4 mr-2" />
            Add New Patient
          </Button>
        </WithAuthorization>
      </div>

      {/* Enhanced filter section with better styling */}
      <Card className="mb-6 bg-muted/10 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="search"
                className="text-sm font-medium text-primary"
              >
                Search Patients
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Search by name, TB code, or contact number..."
                  className="pl-8 bg-background border-primary/20"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                <div className="space-y-1">
                  <label
                    htmlFor="type"
                    className="text-sm font-medium text-primary"
                  >
                    Patient Type
                  </label>
                  <Select
                    value={patientTypeFilter}
                    onValueChange={handlePatientTypeFilterChange}
                  >
                    <SelectTrigger
                      id="type"
                      className="bg-background border-primary/20"
                    >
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

                <div className="space-y-1">
                  <label
                    htmlFor="sex"
                    className="text-sm font-medium text-primary"
                  >
                    Sex
                  </label>
                  <Select
                    value={genderFilter}
                    onValueChange={handleGenderFilterChange}
                  >
                    <SelectTrigger
                      id="sex"
                      className="bg-background border-primary/20"
                    >
                      <SelectValue placeholder="Any sex" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any sex</SelectItem>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="status-filter"
                    className="text-sm font-medium text-primary"
                  >
                    Patient Status
                  </label>
                  <Select
                    value={statusFilter}
                    onValueChange={setStatusFilter} // Direct state update
                  >
                    <SelectTrigger
                      id="status-filter"
                      className="bg-background border-primary/20"
                    >
                      <SelectValue placeholder="Any status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any status</SelectItem>
                      {/* Populate with actual statuses found or predefined ones */}
                      {uniqueStatuses.length > 0
                        ? uniqueStatuses.map((status) => (
                            <SelectItem key={status} value={status}>
                              {status}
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

                <div className="space-y-1">
                  <label
                    htmlFor="barangay-filter"
                    className="text-sm font-medium text-primary"
                  >
                    Barangay
                  </label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full justify-between bg-background border-primary/20 min-h-[40px] items-center"
                      >
                        <span className="truncate">
                          {barangayFilter.length === 0
                            ? "Any barangay"
                            : barangayFilter.length === 1
                            ? barangayFilter[0]
                            : `${barangayFilter.length} selected`}
                        </span>
                        <ArrowUpDown className="ml-2 h-4 w-4 opacity-50 shrink-0" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Filter by Barangay</DropdownMenuLabel>
                      <DropdownMenuSeparator />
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

                <div className="space-y-1">
                  <label
                    htmlFor="age-min"
                    className="text-sm font-medium text-primary"
                  >
                    Min Age
                  </label>
                  <Input
                    id="age-min"
                    type="number"
                    placeholder="Min"
                    className={`bg-background border-primary/20 ${
                      ageFilter.error ? "border-red-500" : ""
                    }`}
                    value={ageFilter.min === undefined ? "" : ageFilter.min}
                    onChange={(e) => {
                      const value = e.target.value
                        ? parseInt(e.target.value)
                        : undefined;
                      setAgeFilter((prev) => {
                        // Clear previous errors
                        const newFilter = {
                          ...prev,
                          min: value,
                          error: undefined,
                        };

                        // Validate min age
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
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="age-max"
                    className="text-sm font-medium text-primary"
                  >
                    Max Age
                  </label>
                  <Input
                    id="age-max"
                    type="number"
                    placeholder="Max"
                    className={`bg-background border-primary/20 ${
                      ageFilter.error ? "border-red-500" : ""
                    }`}
                    value={ageFilter.max === undefined ? "" : ageFilter.max}
                    onChange={(e) => {
                      const value = e.target.value
                        ? parseInt(e.target.value)
                        : undefined;
                      setAgeFilter((prev) => {
                        // Clear previous errors
                        const newFilter = {
                          ...prev,
                          max: value,
                          error: undefined,
                        };

                        // Validate max age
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
                            newFilter.error = "Please enter a reasonable age";
                          }
                        }

                        return newFilter;
                      });
                    }}
                    min={0}
                    max={120}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between mt-2">
                <div className="flex flex-col">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="text-sm border-primary/20"
                    disabled={
                      !searchTerm &&
                      patientTypeFilter === "all" &&
                      genderFilter === "all" &&
                      statusFilter === "all" &&
                      barangayFilter.length === 0 &&
                      (ageFilter.min === undefined || ageFilter.min === null) &&
                      (ageFilter.max === undefined || ageFilter.max === null)
                    }
                  >
                    <X className="mr-1 h-4 w-4" />
                    Clear Filters
                  </Button>
                  {ageFilter.error && (
                    <p className="text-xs text-red-500 mt-1">
                      {ageFilter.error}
                    </p>
                  )}
                </div>

                <div className="flex rounded-md overflow-hidden border border-primary/20 bg-background">
                  <Button
                    type="button"
                    variant={viewMode === "table" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setViewMode("table")}
                    className={
                      viewMode === "table"
                        ? "rounded-r-none"
                        : "rounded-r-none hover:bg-muted"
                    }
                    aria-label="View as table"
                  >
                    <FileText className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant={viewMode === "cards" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setViewMode("cards")}
                    className={
                      viewMode === "cards"
                        ? "rounded-l-none"
                        : "rounded-l-none hover:bg-muted"
                    }
                    aria-label="View as cards"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center h-64">
          <RotateCw className="h-10 w-10 animate-spin text-primary/70 mb-4" />
          <p className="text-muted-foreground">Loading patients...</p>
        </div>
      ) : sortedPatients.length > 0 ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              Showing {sortedPatients.length} patients
            </div>
          </div>

          {viewMode === "table" ? (
            <div className="rounded-md border shadow-sm bg-background overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[220px] md:w-[300px]">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("name")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Patient
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[100px]">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("tb_code")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        TB Code
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[90px]">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("type")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Type
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="w-[100px]">Status</TableHead>
                    <TableHead className="hidden md:table-cell">
                      Contact
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("location")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Location
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("date")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Registered
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPatients.map((patient) => {
                    const { tableClassName } = getPatientStatusStyles(
                      patient.status as PatientStatus,
                      "table"
                    );
                    return (
                      <TableRow
                        key={patient.id}
                        className={tableClassName} // Apply dynamic class here
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center space-x-3">
                            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <User className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <div className="font-medium">
                                {patient.first_name}{" "}
                                {patient.middle_name
                                  ? patient.middle_name.charAt(0) + ". "
                                  : ""}
                                {patient.last_name}
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {patient.sex && (
                                  <span className="capitalize">
                                    {patient.sex}
                                  </span>
                                )}
                                {patient.birth_date && patient.sex && " • "}
                                {patient.birth_date && (
                                  <span>{formatDate(patient.birth_date)}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{patient.tb_code}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {patient.patient_type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              getPatientStatusStyles(
                                patient.status as PatientStatus,
                                "table"
                              ).badgeClassName
                            }
                          >
                            <span className="flex items-center gap-1">
                              {(() => {
                                const IconComponent = getPatientStatusStyles(
                                  patient.status as PatientStatus,
                                  "table"
                                ).statusInfo?.icon;
                                return IconComponent ? (
                                  <IconComponent className="h-3 w-3" />
                                ) : null;
                              })()}
                              {formatStatusToTitleCase(patient.status)}
                            </span>
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {patient.contact_number ? (
                            <div className="flex items-center">
                              <Phone className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                              <span>{patient.contact_number}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">
                              Not provided
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex items-start gap-2">
                            <MapPin className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                            <span
                              className="text-sm break-words leading-tight"
                              title={formatPatientAddress(patient)}
                            >
                              {formatPatientAddress(patient)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {patient.created_at ? (
                            <span>{formatDate(patient.created_at)}</span>
                          ) : (
                            <span className="text-muted-foreground italic">
                              Unknown
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <PatientActions
                            patientId={patient.id}
                            openQuickView={() => openPatientDetails(patient)}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {sortedPatients.map((patient) => renderPatientCard(patient))}
            </div>
          )}
        </>
      ) : (
        <Card className="border-dashed bg-muted/10 shadow-md border-primary/10">
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
              <User className="h-8 w-8 text-primary/70" />
            </div>
            <h3 className="text-xl font-medium mb-2 text-primary">
              No patients found
            </h3>
            <p className="text-muted-foreground text-center max-w-md mb-6">
              {searchTerm ||
              patientTypeFilter !== "all" ||
              genderFilter !== "all" ||
              statusFilter !== "all" ||
              barangayFilter.length > 0 ||
              ageFilter.min !== undefined ||
              ageFilter.max !== undefined
                ? "Try adjusting your search or filters to find what you're looking for."
                : "Create a new patient to get started with managing TB treatment."}
            </p>
            {searchTerm ||
            patientTypeFilter !== "all" ||
            genderFilter !== "all" ||
            statusFilter !== "all" ||
            barangayFilter.length > 0 ||
            ageFilter.min !== undefined ||
            ageFilter.max !== undefined ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear all filters
              </Button>
            ) : (
              <Button onClick={() => navigate("/dashboard/patients/new")}>
                <Plus className="h-4 w-4 mr-2" />
                Add New Patient
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Patient details modal */}
      {selectedPatient && (
        <Dialog open={showPatientModal} onOpenChange={setShowPatientModal}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <DialogTitle className="text-xl">
                    {selectedPatient.first_name} {selectedPatient.last_name}
                  </DialogTitle>
                  <DialogDescription className="text-sm font-medium">
                    TB Code: {selectedPatient.tb_code}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <Tabs defaultValue="details" className="mt-2">
              <TabsList className="mb-4 grid grid-cols-2">
                <TabsTrigger value="details">Patient Details</TabsTrigger>
                <TabsTrigger value="actions">Quick Actions</TabsTrigger>
              </TabsList>

              <TabsContent value="details" className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">
                      Personal Information
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Full Name
                        </p>
                        <p className="font-medium">
                          {selectedPatient.first_name}{" "}
                          {selectedPatient.middle_name}{" "}
                          {selectedPatient.last_name}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Patient Type
                        </p>
                        <p className="capitalize font-medium">
                          {selectedPatient.patient_type}
                        </p>
                      </div>
                      {selectedPatient.sex && (
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">
                            Gender
                          </p>
                          <p className="capitalize font-medium">
                            {selectedPatient.sex}
                          </p>
                        </div>
                      )}
                      {selectedPatient.birth_date && (
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">
                            Birth Date
                          </p>
                          <p className="font-medium">
                            {formatDate(selectedPatient.birth_date)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">
                      Contact Information
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Contact Number
                        </p>
                        <p className="font-medium">
                          {selectedPatient.contact_number || "None provided"}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">
                          Email
                        </p>
                        <p className="font-medium">
                          {selectedPatient.email_address || "None provided"}
                        </p>
                      </div>
                      {(selectedPatient.house_no ||
                        selectedPatient.street ||
                        selectedPatient.barangay ||
                        selectedPatient.city ||
                        selectedPatient.province) && (
                        <div>
                          <p className="text-sm font-medium text-muted-foreground">
                            Location
                          </p>
                          <p className="font-medium">
                            {formatPatientAddress(selectedPatient)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="actions">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Link to={`/dashboard/patients/${selectedPatient.id}`}>
                    <Button className="w-full">View Full Profile</Button>
                  </Link>
                  <Link
                    to={`/dashboard/treatment-plans/create?patient=${selectedPatient.id}`}
                  >
                    <Button variant="outline" className="w-full">
                      Create Treatment Plan
                    </Button>
                  </Link>
                  <Link
                    to={`/dashboard/screening?patient=${selectedPatient.id}`}
                  >
                    <Button variant="outline" className="w-full">
                      Conduct Screening
                    </Button>
                  </Link>
                  <Link
                    to={`/dashboard/lab-results?patient=${selectedPatient.id}`}
                  >
                    <Button variant="outline" className="w-full">
                      Record Lab Results
                    </Button>
                  </Link>
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      )}

      {/* Add Patient Dialog - Consistent implementation */}
      {isCreatingPatient && (
        <Dialog
          open={true}
          onOpenChange={(open) => {
            console.log(
              "Add Patient Dialog onOpenChange called with value:",
              open
            );
            setIsCreatingPatient(open);
          }}
        >
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-auto">
            <DialogHeader>
              <DialogTitle>Create New Patient</DialogTitle>
              <DialogDescription>
                Fill in the details to register a new patient
              </DialogDescription>
            </DialogHeader>
            <PatientForm
              onSuccess={handleCreateSuccess}
              onCancel={() => {
                console.log("PatientForm onCancel called");
                setIsCreatingPatient(false);
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Status Legend */}
      <StatusLegend
        isOpen={showStatusLegend}
        onToggle={() => setShowStatusLegend(!showStatusLegend)}
        availableStatuses={uniqueStatuses}
      />
    </div>
  );
};

// DrTbReferButton component - updated to not use removed PatientReferButton
const DrTbReferButton = ({ patientId }: { patientId: string }) => {
  const navigate = useNavigate();
  const [isDisabled, setIsDisabled] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [disabledReason, setDisabledReason] = useState<string | null>(null);
  const { toast } = useToast();

  // Allow referring any patient - removed restrictions
  useEffect(() => {
    // Simply enable the button for all patients
    setIsChecking(false);
    setIsDisabled(false);
    setDisabledReason(null);
  }, [patientId]);

  const handleClick = () => {
    // Always allow navigation to referral page
    navigate(`/dashboard/refer-patient/${patientId}`);
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      title="Refer to DR-TB Center"
    >
      Refer to DR-TB Center
    </Button>
  );
};

// Add a default export that uses the named export
export default PatientPage;
