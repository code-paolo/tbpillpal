import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Calendar,
  MapPin,
  X,
  RotateCw,
  ArrowUpDown,
  FileText,
  LayoutGrid,
  User,
  Phone,
  UserCircle,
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
  AlertCircle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  collection,
  query,
  where,
  getDocs,
  limit,
  doc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { patientServiceRBAC } from "../patient/patient-service-rbac";
import { UserRole } from "../../lib/roles";
import { useAuthorization } from "../../lib/rbac";
import { Patient } from "../patient/patient-types";

// Extended Patient interface for reminders
interface ExtendedPatient extends Patient {
  display_name?: string;
  has_reminders?: boolean;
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

// Helper function to convert status to title case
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

// Status definitions with descriptions - same as patient-page.tsx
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

// Helper function for patient status styling - updated to use STATUS_DEFINITIONS
const getPatientStatusStyles = (
  status: PatientStatus | string | undefined,
  viewMode: "table" | "cards"
) => {
  // Keep table rows and cards with neutral styling
  let tableClassName = "group hover:bg-muted/50";
  let cardClassName = "overflow-hidden hover:shadow-md border-l-4 border-muted";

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

/**
 * Patient Selection Page for Reminders
 * Simplified table-only view with barangay filtering
 */
export function PatientSelectionPage() {
  const [filteredPatients, setFilteredPatients] = useState<ExtendedPatient[]>(
    []
  );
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
  const [isProcessingReminders, setIsProcessingReminders] = useState(false);
  const [patientsWithRemindersData, setPatientsWithRemindersData] = useState<
    ExtendedPatient[]
  >([]);
  const [showStatusLegend, setShowStatusLegend] = useState(false);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { canAccess: canListPatients } = useAuthorization("patient", "list");

  // Helper functions for filtering
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const clearFilters = () => {
    setSearchTerm("");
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

  // Data fetching with React Query - optimized to prevent excessive refetching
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
    enabled: !!user && canListPatients,
    // Optimize React Query settings to prevent excessive refetching
    staleTime: 5 * 60 * 1000, // 5 minutes - data stays fresh for 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes - cache time (formerly cacheTime)
    refetchOnWindowFocus: false, // Don't refetch when window regains focus
    refetchOnMount: false, // Don't refetch on component mount if data exists
    refetchOnReconnect: false, // Don't refetch on network reconnect
    retry: 1, // Only retry once on failure
  });

  // Cache for processed patients to avoid re-processing the same data
  const processedPatientsCache = useMemo(
    () => new Map<string, ExtendedPatient>(),
    []
  );

  // Process patients with reminders - optimized with caching and memoization
  useEffect(() => {
    const processPatients = async () => {
      if (!patients || patients.length === 0) {
        setPatientsWithRemindersData([]);
        setIsProcessingReminders(false);
        return;
      }

      // Create a cache key based on patient data to detect actual changes
      const patientsKey = patients
        .map(
          (p) =>
            `${p.id}-${p.updated_at?.seconds || p.created_at?.seconds || 0}`
        )
        .join(",");

      // Check if we've already processed this exact dataset
      if (processedPatientsCache.has(patientsKey)) {
        const cachedResult = processedPatientsCache.get(patientsKey);
        if (cachedResult) {
          setPatientsWithRemindersData([cachedResult]);
          setIsProcessingReminders(false);
          return;
        }
      }

      setIsProcessingReminders(true);
      const enhancedPatients: ExtendedPatient[] = [];

      // Process patients in batches to improve performance
      const batchSize = 10;
      for (let i = 0; i < patients.length; i += batchSize) {
        const batch = patients.slice(i, i + batchSize);

        const batchPromises = batch.map(async (patient) => {
          if (!patient.id) return null;

          try {
            // Check individual patient cache first
            const patientCacheKey = `${patient.id}-reminders`;
            if (processedPatientsCache.has(patientCacheKey)) {
              return processedPatientsCache.get(patientCacheKey) || null;
            }

            // Check if patient has reminders
            const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patient.id);
            const remindersQuery = query(
              collection(db, COLLECTIONS.REMINDERS),
              where("patient_ref", "==", patientDocRef),
              limit(1)
            );

            const remindersSnapshot = await getDocs(remindersQuery);
            if (!remindersSnapshot.empty) {
              // Create display name
              const firstName = patient.first_name || "";
              const middleName = patient.middle_name || "";
              const lastName = patient.last_name || "";
              const display_name =
                `${firstName} ${middleName} ${lastName}`.trim();

              const enhancedPatient: ExtendedPatient = {
                ...patient,
                display_name,
                has_reminders: true,
              };

              // Cache the result
              processedPatientsCache.set(patientCacheKey, enhancedPatient);
              return enhancedPatient;
            } else {
              // Cache negative result too
              processedPatientsCache.set(patientCacheKey, null);
              return null;
            }
          } catch (error) {
            console.warn(
              `Failed to check reminders for patient ${patient.id}:`,
              error
            );
            return null;
          }
        });

        const batchResults = await Promise.all(batchPromises);
        enhancedPatients.push(
          ...(batchResults.filter(Boolean) as ExtendedPatient[])
        );
      }

      // Cache the final result
      if (enhancedPatients.length > 0) {
        processedPatientsCache.set(patientsKey, enhancedPatients[0]); // Cache first result as sample
      }

      setPatientsWithRemindersData(enhancedPatients);
      setIsProcessingReminders(false);
    };

    // Only run if patients data actually changed
    const currentPatientsKey = patients?.map((p) => p.id).join(",") || "";
    const previousPatientsKey = patientsWithRemindersData
      .map((p) => p.id)
      .join(",");

    if (currentPatientsKey !== previousPatientsKey) {
      processPatients();
    }
  }, [patients]); // Remove processedPatientsCache and patientsWithRemindersData from dependencies

  // Handle query errors similar to patient-page.tsx
  useEffect(() => {
    if (isError && queryError) {
      console.error("Error fetching patients:", queryError);
      toast({
        title: "Error",
        description: "Failed to load patients. Please try again later.",
        variant: "destructive",
      });
    }
  }, [isError, queryError, toast]);

  // State for barangay options from patients with reminders
  const [barangayOptions, setBarangayOptions] = useState<string[]>([]);

  // Compute unique values for filters
  const getUniqueValues = (field: keyof ExtendedPatient) => {
    if (!patientsWithRemindersData) return [];
    const values = new Set<string>();
    patientsWithRemindersData.forEach((patient: any) => {
      if (patient[field]) {
        values.add(patient[field] as string);
      }
    });
    return Array.from(values).sort();
  };

  const uniquePatientTypes = useMemo(
    () => getUniqueValues("patient_type"),
    [patientsWithRemindersData]
  );

  const uniqueStatuses = useMemo(() => {
    if (!patientsWithRemindersData) return [];
    const values = new Set<string>();
    patientsWithRemindersData.forEach((patient) => {
      if (patient.status) {
        // Normalize status to title case for consistent matching
        values.add(formatStatusToTitleCase(patient.status));
      }
    });
    return Array.from(values).sort();
  }, [patientsWithRemindersData]);

  const uniqueBarangays = useMemo(() => {
    if (!patientsWithRemindersData) return [];
    const values = new Set<string>();
    patientsWithRemindersData.forEach((patient) => {
      if (patient.barangay) {
        values.add(patient.barangay);
      }
    });
    return Array.from(values).sort();
  }, [patientsWithRemindersData]);

  // Update barangay options when patients with reminders changes
  useEffect(() => {
    if (!patientsWithRemindersData || patientsWithRemindersData.length === 0) {
      setBarangayOptions([]);
      return;
    }

    const barangays = new Set<string>();
    patientsWithRemindersData.forEach((patient) => {
      const barangay = patient.barangay;
      if (barangay && barangay.trim()) {
        barangays.add(barangay.trim());
      }
    });
    setBarangayOptions(Array.from(barangays).sort());
  }, [patientsWithRemindersData]);

  // Enhanced filtering logic - comprehensive like patient-page.tsx
  useEffect(() => {
    if (!patientsWithRemindersData || patientsWithRemindersData.length === 0) {
      setFilteredPatients([]);
      return;
    }

    let filtered = [...patientsWithRemindersData];

    // Search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((patient) => {
        // Create comprehensive search terms
        const displayName = patient.display_name?.toLowerCase() || "";
        const firstName = patient.first_name?.toLowerCase() || "";
        const middleName = patient.middle_name?.toLowerCase() || "";
        const lastName = patient.last_name?.toLowerCase() || "";
        const tbCode = patient.tb_code?.toLowerCase() || "";
        const contactNumber = (patient.contact_number || "").toLowerCase();

        // Create multiple name variations for comprehensive searching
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

    setFilteredPatients(filtered);
  }, [
    searchTerm,
    patientTypeFilter,
    genderFilter,
    statusFilter,
    barangayFilter,
    ageFilter,
    patientsWithRemindersData,
  ]);

  // Sorting logic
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

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const navigateToPatientReminders = (patientId: string) => {
    navigate(`/dashboard/reminders/patient/${patientId}`);
  };

  const renderSkeletonRows = () => {
    return Array(5)
      .fill(0)
      .map((_, index) => (
        <TableRow key={`skeleton-${index}`}>
          <TableCell>
            <Skeleton className="h-4 w-[200px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[120px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[150px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[100px]" />
          </TableCell>
          <TableCell className="text-right">
            <Skeleton className="h-9 w-[120px]" />
          </TableCell>
        </TableRow>
      ));
  };

  // Loading state - show loading while fetching patients or processing reminders
  if (isLoading || isProcessingReminders) {
    return (
      <div className="flex justify-center items-center p-8 h-[70vh]">
        <div className="text-center">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
            <RotateCw className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
          </div>
          <h3 className="text-lg font-medium mb-2">
            {isLoading ? "Loading patients" : "Processing reminders"}
          </h3>
          <p className="text-muted-foreground">
            {isLoading
              ? "Please wait while we retrieve patient data..."
              : "Checking which patients have active reminders... This will only happen once per session."}
          </p>
        </div>
      </div>
    );
  }

  // Error state similar to patient-page.tsx
  if (isError && !patients) {
    return (
      <div className="container mx-auto py-4 sm:py-6 px-4 sm:px-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
            Patient Selection for Reminders
          </h1>
          <p className="text-muted-foreground">
            Choose a patient to view their reminder calendar or create new
            reminders
          </p>
        </div>

        <div className="p-8 border border-red-300 bg-red-50/50 rounded-md flex flex-col items-center">
          <h2 className="text-xl font-semibold text-red-700 mb-2">
            Error Loading Patients
          </h2>
          <p className="text-center text-muted-foreground mb-4">
            We encountered an issue retrieving patient data. Please try again.
          </p>
          <Button onClick={() => refetch()} className="mt-2" variant="outline">
            <RotateCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-4 sm:py-6 px-4 sm:px-6 max-w-6xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
          Patient Selection for Reminders
        </h1>
        <p className="text-muted-foreground">
          Choose a patient to view their reminder calendar or create new
          reminders
        </p>
      </div>

      {/* Enhanced filter section with comprehensive filtering */}
      <Card className="mb-6 bg-muted/10 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="search"
                className="text-sm font-medium text-primary"
              >
                Search Patients with Reminders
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
                    htmlFor="Sex"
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

      {/* Results */}
      {sortedPatients.length > 0 ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              Showing {sortedPatients.length} patients with reminders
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
                  {isLoading || isProcessingReminders
                    ? renderSkeletonRows()
                    : sortedPatients.map((patient) => {
                        const { tableClassName, badgeClassName } =
                          getPatientStatusStyles(
                            patient.status as PatientStatus,
                            "table"
                          );
                        return (
                          <TableRow key={patient.id} className={tableClassName}>
                            <TableCell className="font-medium">
                              <div className="flex items-center space-x-3">
                                <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                  <User className="h-5 w-5 text-primary" />
                                </div>
                                <div>
                                  <div className="font-medium">
                                    {patient.display_name || "Unknown Patient"}
                                  </div>
                                  <div className="text-sm text-muted-foreground">
                                    {patient.sex && (
                                      <span className="capitalize">
                                        {patient.sex}
                                      </span>
                                    )}
                                    {patient.birth_date && patient.sex && " • "}
                                    {patient.birth_date && (
                                      <span>
                                        {formatDate(patient.birth_date)}
                                      </span>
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
                              <Badge
                                variant="outline"
                                className={badgeClassName}
                              >
                                <span className="flex items-center gap-1">
                                  {(() => {
                                    const IconComponent =
                                      getPatientStatusStyles(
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
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  navigateToPatientReminders(patient.id)
                                }
                                className="text-sm"
                              >
                                <Calendar className="h-4 w-4 mr-2" />
                                View Reminders
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {sortedPatients.map((patient) => {
                const { cardClassName, badgeClassName } =
                  getPatientStatusStyles(
                    patient.status as PatientStatus,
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
                            {patient.display_name || "Unknown Patient"}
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
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigateToPatientReminders(patient.id)}
                        className="text-sm"
                      >
                        <Calendar className="h-4 w-4 mr-2" />
                        View Reminders
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <Card className="border-dashed bg-muted/10 shadow-md border-primary/10">
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
              <Calendar className="h-8 w-8 text-primary/70" />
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
                ? "Try adjusting your search or filters to find patients with reminders."
                : patientsWithRemindersData.length === 0
                ? "No patients with active reminders found in the system."
                : "No patients with reminders found."}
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
            ) : null}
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
}

export default PatientSelectionPage;
