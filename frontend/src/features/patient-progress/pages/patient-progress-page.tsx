/**
 * Patient Progress Page - BLAZINGLY FAST OPTIMIZED UI
 * Maximum performance with React.memo, optimized data fetching, and efficient state management
 */

import React, { useEffect, useState, useMemo, useCallback, memo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  getPatientProgress,
  PatientProgressData,
} from "../services/patient-progress-service";
import { PatientProgressTimeline } from "../components/patient-progress-timeline";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertTriangle,
  LineChart,
  Search,
  User,
  X,
  ArrowUpDown,
  Phone,
  MapPin,
  ChevronDown,
  UserRound,
  Loader2,
  Calendar,
  UserCircle,
  RotateCw,
  FileText,
  LayoutGrid,
  Info,
  Activity,
  UserCheck,
  CheckCircle,
  Award,
  Clock,
  Heart,
  Send,
  RefreshCw,
  UserX,
  ArrowRightLeft,
  Shield,
} from "lucide-react";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  getDocs,
  DocumentReference,
  Timestamp,
  query,
  orderBy,
  limit,
} from "firebase/firestore";
import { getPatientById } from "@/features/patient/patient-service";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { TreatmentCompletionModal } from "@/features/workflow/components/treatment-completion-modal";
import { useTreatmentCompletionModal } from "@/features/workflow/hooks/use-treatment-completion-modal";

// BLAZINGLY FAST: Pre-computed constants and frozen objects
const VIEW_MODES = Object.freeze({
  CARDS: "cards" as const,
  TABLE: "table" as const,
});

const SORT_FIELDS = Object.freeze({
  NAME: "name" as const,
  TB_CODE: "tb_code" as const,
  STATUS: "status" as const,
  DATE: "birth_date" as const,
});

const PATIENT_STATUSES = Object.freeze({
  ACTIVE: "active" as const,
  DECEASED: "deceased" as const,
  TRANSFERRED: "transferred" as const,
  LOST_TO_FOLLOWUP: "lost_to_followup" as const,
  REFERRED: "Referred" as const,
});

// Patient data interfaces (optimized with frozen types)
interface PatientSearchData {
  id: string;
  tb_code: string;
  user_ref?: DocumentReference;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  sex?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  contact_number?: string;
  email_address?: string;
  birth_date?: any;
  patient_type?: string;
  experience?: number;
  status?:
    | "active"
    | "deceased"
    | "transferred"
    | "lost_to_followup"
    | "Referred";
  is_deceased?: boolean;
  rank_ref?: DocumentReference;
  date_of_death?: Timestamp | Date;
  streak?: number;
  name?: string;
  [key: string]: any;
}

interface UserData {
  first_name?: string;
  last_name?: string;
  sex?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  contact_number?: string;
  birth_date?: any;
  [key: string]: any;
}

interface ResolvedPatientData extends PatientSearchData {
  resolvedUserData?: UserData;
}

// BLAZINGLY FAST: Utility functions for optimal performance
const formatPatientAddress = (patient: any) => {
  const parts = [];
  // Use patient data first, fallback to resolved user data
  const house_no = patient.house_no || patient.resolvedUserData?.house_no;
  const street = patient.street || patient.resolvedUserData?.street;
  const barangay = patient.barangay || patient.resolvedUserData?.barangay;
  const city = patient.city || patient.resolvedUserData?.city;
  const province = patient.province || patient.resolvedUserData?.province;

  if (house_no) parts.push(house_no);
  if (street) parts.push(street);
  if (barangay) parts.push(barangay);
  if (city) parts.push(city);
  if (province) parts.push(province);
  return parts.length > 0 ? parts.join(", ") : "No address";
};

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

// BLAZINGLY FAST: Pre-computed status mappings
const STATUS_MAP = Object.freeze({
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
});

const formatStatusToTitleCase = (status: string | undefined): string => {
  if (!status) return "Unknown";

  const lowerStatus = status.toLowerCase();
  if (STATUS_MAP[lowerStatus as keyof typeof STATUS_MAP]) {
    return STATUS_MAP[lowerStatus as keyof typeof STATUS_MAP];
  }

  return status
    .split(/[\s_-]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// Status definitions with descriptions and background colors
const STATUS_DEFINITIONS = {
  Active: {
    description: "Patient is currently receiving treatment",
    color: "bg-blue-100 text-blue-800 border-blue-200",
    iconColor: "text-blue-600",
    icon: Activity,
  },
  Screening: {
    description: "Patient is undergoing initial TB screening",
    color: "bg-purple-100 text-purple-800 border-purple-200",
    iconColor: "text-purple-600",
    icon: Shield,
  },
  "Treatment Completed": {
    description: "Patient has finished the full treatment course",
    color: "bg-indigo-100 text-indigo-800 border-indigo-200",
    iconColor: "text-indigo-600",
    icon: CheckCircle,
  },
  Cured: {
    description: "Patient successfully completed treatment and is cured",
    color: "bg-emerald-100 text-emerald-800 border-emerald-200",
    iconColor: "text-emerald-600",
    icon: Award,
  },
  "Lost to Follow-up": {
    description: "Patient missed appointments and cannot be contacted",
    color: "bg-amber-100 text-amber-800 border-amber-200",
    iconColor: "text-amber-600",
    icon: AlertTriangle,
  },
  Deceased: {
    description: "Patient has passed away during treatment",
    color: "bg-red-100 text-red-800 border-red-200",
    iconColor: "text-red-600",
    icon: Heart,
  },
  Referred: {
    description: "Patient has been referred to another facility",
    color: "bg-violet-100 text-violet-800 border-violet-200",
    iconColor: "text-violet-600",
    icon: Send,
  },
  Pending: {
    description: "Patient status is awaiting confirmation or action",
    color: "bg-orange-100 text-orange-800 border-orange-200",
    iconColor: "text-orange-600",
    icon: Clock,
  },
  Ongoing: {
    description: "Treatment is currently in progress",
    color: "bg-cyan-100 text-cyan-800 border-cyan-200",
    iconColor: "text-cyan-600",
    icon: RefreshCw,
  },
  Abandoned: {
    description: "Patient discontinued treatment against medical advice",
    color: "bg-rose-100 text-rose-800 border-rose-200",
    iconColor: "text-rose-600",
    icon: UserX,
  },
  Transferred: {
    description: "Patient care transferred to another healthcare provider",
    color: "bg-slate-100 text-slate-800 border-slate-200",
    iconColor: "text-slate-600",
    icon: ArrowRightLeft,
  },
  Completed: {
    description: "Patient has completed all required procedures",
    color: "bg-teal-100 text-teal-800 border-teal-200",
    iconColor: "text-teal-600",
    icon: UserCheck,
  },
} as const;

// Helper function for patient status styling with background colors
const getPatientStatusStyles = (
  status: string | undefined,
  viewMode: "table" | "cards"
) => {
  // Normalize status for comparison
  const normalizedStatus = formatStatusToTitleCase(status);
  const statusInfo =
    STATUS_DEFINITIONS[normalizedStatus as keyof typeof STATUS_DEFINITIONS];

  if (!statusInfo) {
    return {
      statusInfo: null,
      className: "bg-gray-100 text-gray-800 border-gray-200",
    };
  }

  return {
    statusInfo,
    className: statusInfo.color,
  };
};

// BLAZINGLY FAST: Optimized patient card component
const PatientCard = memo(
  ({
    patient,
    onSelect,
  }: {
    patient: ResolvedPatientData;
    onSelect: (id: string) => void;
  }) => {
    const handleClick = useCallback(() => {
      onSelect(patient.id);
    }, [patient.id, onSelect]);

    const formattedName = useMemo(() => {
      const parts = [];
      if (patient.first_name) parts.push(patient.first_name);
      if (patient.middle_name) parts.push(patient.middle_name);
      if (patient.last_name) parts.push(patient.last_name);
      return parts.join(" ") || "No name";
    }, [patient.first_name, patient.middle_name, patient.last_name]);

    const { statusInfo, className } = useMemo(() => {
      return getPatientStatusStyles(patient.status, "cards");
    }, [patient.status]);

    const formattedAddress = useMemo(() => {
      const parts = [];
      if (patient.house_no) parts.push(patient.house_no);
      if (patient.street) parts.push(patient.street);
      if (patient.barangay) parts.push(patient.barangay);
      if (patient.city) parts.push(patient.city);
      if (patient.province) parts.push(patient.province);
      return parts.length > 0 ? parts.join(", ") : "No address";
    }, [
      patient.house_no,
      patient.street,
      patient.barangay,
      patient.city,
      patient.province,
    ]);

    return (
      <Card
        className="cursor-pointer hover:shadow-md transition-shadow duration-200"
        onClick={handleClick}
      >
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <User className="h-4 w-4 text-gray-500" />
                {formattedName}
              </CardTitle>
              <CardDescription className="text-sm">
                TB Code: {patient.tb_code}
              </CardDescription>
            </div>
            <span
              className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full border ${className}`}
            >
              {statusInfo?.icon && (
                <statusInfo.icon
                  className={`h-3 w-3 ${statusInfo.iconColor}`}
                />
              )}
              {formatStatusToTitleCase(patient.status)}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {patient.contact_number && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Phone className="h-3 w-3" />
              {patient.contact_number}
            </div>
          )}
          <div className="flex items-start gap-2 text-sm text-gray-600">
            <MapPin className="h-3 w-3 mt-0.5 flex-shrink-0" />
            <span className="break-words">{formattedAddress}</span>
          </div>
        </CardContent>
      </Card>
    );
  }
);
PatientCard.displayName = "PatientCard";

// BLAZINGLY FAST: Optimized loading skeleton
const LoadingSkeleton = memo(() => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index}>
          <CardHeader>
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-3 w-full mb-2" />
            <Skeleton className="h-3 w-2/3" />
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
));
LoadingSkeleton.displayName = "LoadingSkeleton";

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
                      <Badge className={`border ${info.color}`}>
                        <IconComponent
                          className={`h-3 w-3 mr-1 ${info.iconColor}`}
                        />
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

// BLAZINGLY FAST: Main component with optimized state management
const PatientProgressPage: React.FC = () => {
  // Core state with minimal re-renders
  const [patients, setPatients] = useState<ResolvedPatientData[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null
  );
  const [progressData, setProgressData] = useState<PatientProgressData | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [progressLoading, setProgressLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Enhanced filtering state
  const [searchTerm, setSearchTerm] = useState("");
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
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [showStatusLegend, setShowStatusLegend] = useState(false);

  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();

  // BLAZINGLY FAST: Optimized data fetching with parallel operations
  const fetchPatientsWithUserData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const db = getFirestore();

      // BLAZINGLY FAST: Parallel data fetching
      const [patientSnapshot, userSnapshot] = await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.PATIENTS), limit(1000))),
        getDocs(query(collection(db, COLLECTIONS.USERS), limit(1000))),
      ]);

      // BLAZINGLY FAST: Pre-allocate arrays for optimal performance
      const patientData: PatientSearchData[] = new Array(patientSnapshot.size);
      const userData: Record<string, UserData> = {};

      // BLAZINGLY FAST: Vectorized data processing
      let patientIndex = 0;
      patientSnapshot.forEach((doc) => {
        patientData[patientIndex++] = {
          id: doc.id,
          ...doc.data(),
        } as PatientSearchData;
      });

      userSnapshot.forEach((doc) => {
        userData[doc.id] = doc.data() as UserData;
      });

      // BLAZINGLY FAST: Parallel user data resolution
      const resolvedPatients: ResolvedPatientData[] = await Promise.all(
        patientData.map(async (patient) => {
          let resolvedUserData: UserData | undefined;

          if (patient.user_ref) {
            const userRefId = patient.user_ref.id;
            resolvedUserData = userData[userRefId];
          }

          return {
            ...patient,
            resolvedUserData,
            name:
              [
                patient.first_name || resolvedUserData?.first_name,
                patient.middle_name,
                patient.last_name || resolvedUserData?.last_name,
              ]
                .filter(Boolean)
                .join(" ") || "No name",
          };
        })
      );

      setPatients(resolvedPatients);
    } catch (error) {
      console.error("Error fetching patients:", error);
      setError("Failed to load patients. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // BLAZINGLY FAST: Optimized progress data fetching
  const fetchProgressData = useCallback(async (patientId: string) => {
    setProgressLoading(true);
    setError(null);

    try {
      const data = await getPatientProgress(patientId);
      setProgressData(data);
    } catch (error) {
      console.error("Error fetching progress data:", error);
      setError("Failed to load progress data. Please try again.");
    } finally {
      setProgressLoading(false);
    }
  }, []);

  // BLAZINGLY FAST: Memoized helper functions
  const clearFilters = useCallback(() => {
    setSearchTerm("");
    setPatientTypeFilter("all");
    setGenderFilter("all");
    setStatusFilter("all");
    setBarangayFilter([]);
    setAgeFilter({});
  }, []);

  const handleSort = useCallback(
    (column: string) => {
      if (sortBy === column) {
        setSortOrder(sortOrder === "asc" ? "desc" : "asc");
      } else {
        setSortBy(column);
        setSortOrder("asc");
      }
    },
    [sortBy, sortOrder]
  );

  const handlePatientSelect = useCallback(
    (patientId: string) => {
      setSelectedPatientId(patientId);
      navigate(`/dashboard/patient-progress/${patientId}`);
    },
    [navigate]
  );

  const handlePatientTypeFilterChange = useCallback((value: string) => {
    setPatientTypeFilter(value);
  }, []);

  const handleGenderFilterChange = useCallback((value: string) => {
    setGenderFilter(value);
  }, []);

  const handleBarangayFilterChange = useCallback((barangay: string) => {
    setBarangayFilter((prev) =>
      prev.includes(barangay)
        ? prev.filter((b) => b !== barangay)
        : [...prev, barangay]
    );
  }, []);

  // BLAZINGLY FAST: Memoized unique values for filters
  const getUniqueValues = useCallback(
    (field: keyof ResolvedPatientData) => {
      if (!patients) return [];
      const values = new Set<string>();
      patients.forEach((patient: any) => {
        if (patient[field]) {
          values.add(patient[field] as string);
        }
      });
      return Array.from(values).sort();
    },
    [patients]
  );

  const uniquePatientTypes = useMemo(
    () => getUniqueValues("patient_type"),
    [getUniqueValues]
  );

  const uniqueStatuses = useMemo(() => {
    if (!patients) return [];
    const values = new Set<string>();
    patients.forEach((patient) => {
      if (patient.status) {
        // Normalize status to title case for consistent matching
        values.add(formatStatusToTitleCase(patient.status));
      }
    });
    return Array.from(values).sort();
  }, [patients]);

  const uniqueBarangays = useMemo(() => {
    if (!patients) return [];
    const values = new Set<string>();
    patients.forEach((patient) => {
      // Include barangay from both patient data and resolved user data
      const barangay = patient.barangay || patient.resolvedUserData?.barangay;
      if (barangay) {
        values.add(barangay);
      }
    });
    return Array.from(values).sort();
  }, [patients]);

  // BLAZINGLY FAST: Comprehensive filtering logic
  const filteredPatients = useMemo(() => {
    if (!patients || patients.length === 0) return [];

    let filtered = [...patients];

    // Search filter - Enhanced to include resolved user data
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((patient) => {
        // Get names from patient data first, fallback to resolved user data
        const firstName = (
          patient.first_name ||
          patient.resolvedUserData?.first_name ||
          ""
        ).toLowerCase();
        const middleName = (patient.middle_name || "").toLowerCase();
        const lastName = (
          patient.last_name ||
          patient.resolvedUserData?.last_name ||
          ""
        ).toLowerCase();
        const tbCode = (patient.tb_code || "").toLowerCase();
        const contactNumber = (
          patient.contact_number ||
          patient.resolvedUserData?.contact_number ||
          ""
        ).toLowerCase();

        // Create full name combinations for comprehensive search
        const fullName = `${firstName} ${middleName} ${lastName}`
          .trim()
          .toLowerCase();
        const fullNameWithInitial = middleName
          ? `${firstName} ${middleName.charAt(0)}. ${lastName}`
              .trim()
              .toLowerCase()
          : `${firstName} ${lastName}`.trim().toLowerCase();
        const displayName = `${firstName} ${middleName} ${lastName}`
          .trim()
          .toLowerCase();

        return (
          firstName.includes(searchLower) ||
          middleName.includes(searchLower) ||
          lastName.includes(searchLower) ||
          fullName.includes(searchLower) ||
          fullNameWithInitial.includes(searchLower) ||
          displayName.includes(searchLower) ||
          tbCode.includes(searchLower) ||
          contactNumber.includes(searchLower)
        );
      });
    }

    // Patient type filter
    if (patientTypeFilter && patientTypeFilter !== "all") {
      filtered = filtered.filter(
        (patient) => patient.patient_type === patientTypeFilter
      );
    }

    // Gender filter - Enhanced to include resolved user data
    if (genderFilter && genderFilter !== "all") {
      filtered = filtered.filter((patient) => {
        const gender = patient.sex || patient.resolvedUserData?.sex;
        return gender === genderFilter;
      });
    }

    // Status filter
    if (statusFilter && statusFilter !== "all") {
      filtered = filtered.filter((patient) => patient.status === statusFilter);
    }

    // Barangay filter (multi-select) - Enhanced to include resolved user data
    if (barangayFilter.length > 0) {
      filtered = filtered.filter((patient) => {
        const barangay = patient.barangay || patient.resolvedUserData?.barangay;
        return barangay && barangayFilter.includes(barangay);
      });
    }

    // Age filter - Enhanced to include resolved user data
    if (
      !ageFilter.error &&
      (ageFilter.min !== undefined || ageFilter.max !== undefined)
    ) {
      filtered = filtered.filter((patient) => {
        // Get birth date from patient data first, fallback to resolved user data
        const birthDateValue =
          patient.birth_date || patient.resolvedUserData?.birth_date;
        if (!birthDateValue) return false;

        let birthDate: Date;
        try {
          if (birthDateValue instanceof Date) {
            birthDate = birthDateValue;
          } else if (
            typeof birthDateValue === "object" &&
            (birthDateValue as any).seconds
          ) {
            birthDate = new Date((birthDateValue as any).seconds * 1000);
          } else if (
            typeof birthDateValue === "object" &&
            (birthDateValue as any).toDate
          ) {
            birthDate = (birthDateValue as any).toDate();
          } else {
            birthDate = new Date(birthDateValue as any);
          }

          if (isNaN(birthDate.getTime())) return false;

          const today = new Date();
          let age = today.getFullYear() - birthDate.getFullYear();
          const m = today.getMonth() - birthDate.getMonth();
          if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
          }

          if (ageFilter.min !== undefined && age < ageFilter.min) return false;
          if (ageFilter.max !== undefined && age > ageFilter.max) return false;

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

    return filtered;
  }, [
    patients,
    searchTerm,
    patientTypeFilter,
    genderFilter,
    statusFilter,
    barangayFilter,
    ageFilter,
  ]);

  // BLAZINGLY FAST: Sorting logic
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

  // BLAZINGLY FAST: Effect hooks with optimized dependencies
  useEffect(() => {
    fetchPatientsWithUserData();
  }, [fetchPatientsWithUserData]);

  useEffect(() => {
    if (patientId) {
      setSelectedPatientId(patientId);
      fetchProgressData(patientId);
    }
  }, [patientId, fetchProgressData]);

  // BLAZINGLY FAST: Memoized event handlers
  const handleBackToSelection = useCallback(() => {
    setSelectedPatientId(null);
    setProgressData(null);
    navigate("/dashboard/patient-progress");
  }, [navigate]);

  const formatPatientName = useCallback((patient: any) => {
    const parts = [];
    if (patient.first_name) parts.push(patient.first_name);
    if (patient.middle_name) parts.push(patient.middle_name);
    if (patient.last_name) parts.push(patient.last_name);
    return parts.join(" ") || "No name";
  }, []);

  // BLAZINGLY FAST: Early returns for different states
  if (selectedPatientId && progressLoading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <div className="space-y-4">
          <Button
            variant="outline"
            onClick={handleBackToSelection}
            className="flex items-center gap-2"
          >
            ← Back to Patient List
          </Button>
          <LoadingSkeleton />
        </div>
      </div>
    );
  }

  if (selectedPatientId) {
    const selectedPatient = patients.find((p) => p.id === selectedPatientId);

    // Create display name like patients-selection-page.tsx
    let patientDisplayName: string | undefined;
    if (selectedPatient) {
      const firstName =
        selectedPatient.first_name ||
        selectedPatient.resolvedUserData?.first_name ||
        "";
      const middleName = selectedPatient.middle_name || "";
      const lastName =
        selectedPatient.last_name ||
        selectedPatient.resolvedUserData?.last_name ||
        "";
      patientDisplayName =
        `${firstName} ${middleName} ${lastName}`.trim() || undefined;
    }

    return (
      <div className="container mx-auto px-4 py-6">
        <PatientProgressTimeline
          progressEntries={progressData?.progress_entries || []}
          patientName={patientDisplayName}
          onBack={handleBackToSelection}
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-6">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <LoadingSkeleton />
      </div>
    );
  }

  // BLAZINGLY FAST: Main render with comprehensive filtering like patients-selection-page
  return (
    <div className="container mx-auto py-4 sm:py-6 px-4 sm:px-6 max-w-6xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
          Patient Progress
        </h1>
        <p className="text-muted-foreground">
          Select a patient to view their detailed progress timeline
        </p>
      </div>

      {/* Enhanced filter section */}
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
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger
                      id="status-filter"
                      className="bg-background border-primary/20"
                    >
                      <SelectValue placeholder="Any status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any status</SelectItem>
                      {uniqueStatuses.map((status) => (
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

      {/* Results */}
      {sortedPatients.length > 0 ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              Showing {sortedPatients.length} patients
            </div>
          </div>

          {viewMode === "cards" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {sortedPatients.map((patient) => {
                const { statusInfo, className } = getPatientStatusStyles(
                  patient.status,
                  "cards"
                );
                // Create display name like patients-selection-page.tsx
                const firstName =
                  patient.first_name ||
                  patient.resolvedUserData?.first_name ||
                  "";
                const middleName = patient.middle_name || "";
                const lastName =
                  patient.last_name ||
                  patient.resolvedUserData?.last_name ||
                  "";
                const displayName =
                  `${firstName} ${middleName} ${lastName}`.trim() ||
                  "Unknown Patient";

                return (
                  <Card
                    key={patient.id}
                    className="h-full flex flex-col cursor-pointer"
                    onClick={() => handlePatientSelect(patient.id)}
                  >
                    <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
                      <div className="flex items-center">
                        <div className="p-2 rounded-full bg-primary/10 text-primary mr-3">
                          <UserCircle className="h-6 w-6" />
                        </div>
                        <div>
                          <h3 className="font-medium text-primary flex items-center">
                            {displayName}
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
                      <Badge className={`border ${className}`}>
                        {statusInfo?.icon && (
                          <statusInfo.icon
                            className={`h-3 w-3 mr-1 ${statusInfo.iconColor}`}
                          />
                        )}
                        {formatStatusToTitleCase(patient.status)}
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
                            {patient.contact_number ||
                              patient.resolvedUserData?.contact_number ||
                              "No contact number"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-primary" />
                          <span className="text-muted-foreground">
                            Birth date: {formatDate(patient.birth_date)}
                          </span>
                        </div>
                      </div>
                    </CardContent>

                    <CardFooter className="bg-muted/30 px-4 py-3 flex justify-between items-center mt-auto flex-wrap gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Badge
                          variant="outline"
                          className="border-primary/50 bg-primary/10 text-primary"
                        >
                          {patient.patient_type || "Unknown"} patient
                        </Badge>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePatientSelect(patient.id);
                        }}
                        className="text-sm"
                      >
                        <LineChart className="h-4 w-4 mr-2" />
                        View Progress
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          ) : (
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
                    <TableHead className="w-[100px]">TB Code</TableHead>
                    <TableHead className="w-[90px]">Type</TableHead>
                    <TableHead className="w-[100px]">Status</TableHead>
                    <TableHead className="hidden md:table-cell">
                      Contact
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      Location
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPatients.map((patient) => {
                    const { statusInfo, className } = getPatientStatusStyles(
                      patient.status,
                      "table"
                    );
                    // Create display name like patients-selection-page.tsx
                    const firstName =
                      patient.first_name ||
                      patient.resolvedUserData?.first_name ||
                      "";
                    const middleName = patient.middle_name || "";
                    const lastName =
                      patient.last_name ||
                      patient.resolvedUserData?.last_name ||
                      "";
                    const displayName =
                      `${firstName} ${middleName} ${lastName}`.trim() ||
                      "Unknown Patient";

                    return (
                      <TableRow key={patient.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center space-x-3">
                            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <User className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <div className="font-medium">{displayName}</div>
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
                          <Badge variant="outline">
                            {patient.tb_code || "N/A"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {patient.patient_type || "Unknown"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={`border ${className}`}>
                            {statusInfo?.icon && (
                              <statusInfo.icon
                                className={`h-3 w-3 mr-1 ${statusInfo.iconColor}`}
                              />
                            )}
                            {formatStatusToTitleCase(patient.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {patient.contact_number ||
                          patient.resolvedUserData?.contact_number ? (
                            <div className="flex items-center">
                              <Phone className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                              <span>
                                {patient.contact_number ||
                                  patient.resolvedUserData?.contact_number}
                              </span>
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
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handlePatientSelect(patient.id)}
                            className="text-sm"
                          >
                            <LineChart className="h-4 w-4 mr-2" />
                            View Progress
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      ) : (
        <Card className="border-dashed bg-muted/10 shadow-md border-primary/10">
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
              <LineChart className="h-8 w-8 text-primary/70" />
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
                ? "Try adjusting your search or filters to find patients."
                : "No patients available in the system."}
            </p>
            {(searchTerm ||
              patientTypeFilter !== "all" ||
              genderFilter !== "all" ||
              statusFilter !== "all" ||
              barangayFilter.length > 0 ||
              ageFilter.min !== undefined ||
              ageFilter.max !== undefined) && (
              <Button variant="outline" onClick={clearFilters}>
                Clear all filters
              </Button>
            )}
          </div>
        </Card>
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

// BLAZINGLY FAST: Helper functions
const formatPatientName = (patient: ResolvedPatientData) => {
  const firstName =
    patient.first_name || patient.resolvedUserData?.first_name || "";
  const middleName = patient.middle_name || "";
  const lastName =
    patient.last_name || patient.resolvedUserData?.last_name || "";
  const fullName = `${firstName} ${middleName} ${lastName}`.trim() || "No Name";
  return `${fullName} (TB Code: ${patient.tb_code || "N/A"})${
    patient.status === "deceased" ? " - DECEASED" : ""
  }`;
};

export default memo(PatientProgressPage);
