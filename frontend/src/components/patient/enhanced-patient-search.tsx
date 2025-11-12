import { useState, useMemo, useEffect } from "react";
import { Search, X, ChevronDown, User, Loader2 } from "lucide-react";
// UI components
import { Button } from "@/components/ui/button";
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
import { UserRound } from "lucide-react";
// Updated Firebase imports
import {
  getDoc,
  doc,
  DocumentReference,
  collection,
  query,
  where,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // Assuming db is exported from here
import { COLLECTIONS } from "@/lib/constants/collections"; // Assuming this holds collection names

// Patient data interface
export interface PatientSearchData {
  id: string;
  tb_code: string;
  user_ref: DocumentReference;
  first_name?: string;
  last_name?: string;
  sex?: string;
  barangay?: string;
  contact_number?: string;
  patient_type: string;
  experience: number;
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

// User data interface
interface UserData {
  first_name?: string;
  last_name?: string;
  sex?: string;
  barangay?: string;
  contact_number?: string;
  [key: string]: any;
}

// Extended patient data with resolved user information
interface ResolvedPatientData extends PatientSearchData {
  resolvedUserData?: UserData;
  hasOngoingTreatment?: boolean; // To store the result of the check
}

// Props for the enhanced patient search component
interface EnhancedPatientSearchProps {
  isLoading?: boolean;
  onPatientSelect: (patientId: string) => void;
  selectedPatientId?: string | null;
  showAdvancedFilters?: boolean;
  className?: string;
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
}

export function EnhancedPatientSearch({
  isLoading: parentIsLoading = false,
  onPatientSelect,
  selectedPatientId = null,
  className = "",
  placeholder = "Search patients by name, TB code, or contact number...",
  emptyMessage = "No patients found matching criteria",
  disabled = false,
}: EnhancedPatientSearchProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [patientTypeFilter, setPatientTypeFilter] = useState<string[]>([]);
  const [genderFilter, setGenderFilter] = useState<string[]>([]);
  const [barangayFilter, setBarangayFilter] = useState<string[]>([]);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [processedPatients, setProcessedPatients] = useState<
    ResolvedPatientData[]
  >([]);
  const [internalIsLoading, setInternalIsLoading] = useState(true);

  // Fetch and process all patient data internally on mount
  useEffect(() => {
    const fetchAndProcessPatients = async () => {
      setInternalIsLoading(true);
      console.log(
        "[EnhancedPatientSearch] Starting fetchAndProcessPatients..."
      );
      try {
        // 1. Fetch all patients from the PATIENTS collection
        const patientsSnapshot = await getDocs(
          collection(db, COLLECTIONS.PATIENTS)
        );
        const initialPatientsData = patientsSnapshot.docs.map(
          (docSnap) =>
            ({ ...docSnap.data(), id: docSnap.id } as PatientSearchData)
        );
        console.log(
          "[EnhancedPatientSearch] initialPatientsData:",
          initialPatientsData
        );

        if (initialPatientsData.length === 0) {
          console.log(
            "[EnhancedPatientSearch] No patients fetched from PATIENTS collection."
          );
          setProcessedPatients([]);
          setInternalIsLoading(false);
          return;
        }

        // 2. Resolve user data for each patient
        const patientsWithUserData = await Promise.all(
          initialPatientsData.map(async (patient) => {
            let userData: UserData | undefined;
            if (patient.user_ref) {
              try {
                const userDoc = await getDoc(patient.user_ref);
                if (userDoc.exists()) {
                  userData = userDoc.data() as UserData;
                }
              } catch (error) {
                console.error(
                  `[EnhancedPatientSearch] Error fetching user data for patient ${patient.id}:`,
                  error
                );
              }
            }
            return {
              ...patient,
              resolvedUserData: userData,
              first_name: patient.first_name || userData?.first_name,
              last_name: patient.last_name || userData?.last_name,
              sex: patient.sex || userData?.sex,
              barangay: patient.barangay || userData?.barangay,
              contact_number:
                patient.contact_number || userData?.contact_number,
            };
          })
        );
        console.log(
          "[EnhancedPatientSearch] patientsWithUserData:",
          patientsWithUserData
        );

        // 3. Filter by ongoing treatment plans
        const patientsWithOngoingTreatment = await Promise.all(
          patientsWithUserData.map(async (patient) => {
            if (!patient.id) return { ...patient, hasOngoingTreatment: false };
            try {
              console.log(
                `[EnhancedPatientSearch] Checking treatment plan for patient ID: ${patient.id}`
              );
              const tpQuery = query(
                collection(db, COLLECTIONS.TREATMENT_PLAN),
                where(
                  "patient_ref",
                  "==",
                  doc(db, COLLECTIONS.PATIENTS, patient.id)
                )
              );
              const tpSnapshot = await getDocs(tpQuery);
              console.log(
                `[EnhancedPatientSearch] Patient ID: ${patient.id}, Treatment plans found (using DocumentReference for patient_ref): ${tpSnapshot.docs.length}, Empty: ${tpSnapshot.empty}`
              );
              return {
                ...patient,
                hasOngoingTreatment: !tpSnapshot.empty,
              };
            } catch (error) {
              console.error(
                `[EnhancedPatientSearch] Error fetching treatment plans for patient ${patient.id}:`,
                error
              );
              return { ...patient, hasOngoingTreatment: false };
            }
          })
        );
        console.log(
          "[EnhancedPatientSearch] patientsWithOngoingTreatment check completed:",
          patientsWithOngoingTreatment
        );

        // 4. Set processed patients: those with ongoing treatment and not deceased
        const finalFilteredPatients = patientsWithOngoingTreatment.filter(
          (p) => p.hasOngoingTreatment && p.status !== "deceased"
        );
        console.log(
          "[EnhancedPatientSearch] finalFilteredPatients (after ongoing & not deceased):",
          finalFilteredPatients
        );

        setProcessedPatients(finalFilteredPatients);
      } catch (error) {
        console.error(
          "[EnhancedPatientSearch] Error fetching or processing patient data:",
          error
        );
        setProcessedPatients([]);
      } finally {
        setInternalIsLoading(false);
        console.log(
          "[EnhancedPatientSearch] fetchAndProcessPatients finished."
        );
      }
    };

    if (!disabled) {
      fetchAndProcessPatients();
    } else {
      setInternalIsLoading(false);
      setProcessedPatients([]);
      console.log(
        "[EnhancedPatientSearch] Component is disabled, not fetching."
      );
    }
  }, [disabled]);

  // Filter the PROCESSED patients based on search term and other local filters
  const filteredAndSortedPatients = useMemo(() => {
    if (!processedPatients || processedPatients.length === 0) return [];

    return processedPatients
      .filter((patient) => {
        const firstName =
          patient.first_name || patient.resolvedUserData?.first_name || "";
        const lastName =
          patient.last_name || patient.resolvedUserData?.last_name || "";
        const fullName = `${firstName} ${lastName}`.trim();

        const searchLower = searchTerm.toLowerCase();
        const matchesSearch =
          !searchTerm ||
          firstName.toLowerCase().includes(searchLower) ||
          lastName.toLowerCase().includes(searchLower) ||
          patient.tb_code?.toLowerCase().includes(searchLower) ||
          patient.contact_number?.toLowerCase().includes(searchLower) ||
          fullName.toLowerCase().includes(searchLower);

        const matchesType =
          patientTypeFilter.length === 0 ||
          patientTypeFilter.includes(patient.patient_type || "");

        const matchesGender =
          genderFilter.length === 0 || genderFilter.includes(patient.sex || "");

        const matchesBarangay =
          barangayFilter.length === 0 ||
          barangayFilter.includes(patient.barangay || "");

        // Check if we're on a referral page and hide patients already referred
        const path = window.location.pathname;
        const isReferralPage = path.includes("/refer-");
        const hideReferred = isReferralPage && patient.status === "Referred";

        return (
          matchesSearch &&
          matchesType &&
          matchesGender &&
          matchesBarangay &&
          !hideReferred
        );
      })
      .sort((a, b) => {
        const nameA = `${a.first_name || ""} ${a.last_name || ""}`
          .trim()
          .toLowerCase();
        const nameB = `${b.first_name || ""} ${b.last_name || ""}`
          .trim()
          .toLowerCase();
        if (nameA < nameB) return -1;
        if (nameA > nameB) return 1;
        return 0;
      });
  }, [
    processedPatients,
    searchTerm,
    patientTypeFilter,
    genderFilter,
    barangayFilter,
    // Not including window.location.pathname to avoid excessive rerenders
  ]);

  // Helper to clear all filters
  const clearFilters = () => {
    setSearchTerm("");
    setPatientTypeFilter([]);
    setGenderFilter([]);
    setBarangayFilter([]);
  };

  const formatPatientName = (patient: ResolvedPatientData) => {
    const firstName =
      patient.first_name || patient.resolvedUserData?.first_name || "";
    const lastName =
      patient.last_name || patient.resolvedUserData?.last_name || "";
    const fullName =
      firstName || lastName ? `${firstName} ${lastName}`.trim() : "No Name";
    return `${fullName} (TB Code: ${patient.tb_code || "N/A"})${
      patient.status === "deceased" ? " - DECEASED" : ""
    }`;
  };

  const activeFilterCount =
    patientTypeFilter.length + genderFilter.length + barangayFilter.length;

  const selectedPatientDisplayData = useMemo(() => {
    if (!selectedPatientId) return null;
    return processedPatients.find((p) => p.id === selectedPatientId) || null;
  }, [selectedPatientId, processedPatients]);

  const hasActiveFilters = searchTerm || activeFilterCount > 0;

  const handleSelect = (patientId: string) => {
    if (disabled) return;
    onPatientSelect(patientId);
    setPopoverOpen(false);
  };

  const showLoading = parentIsLoading || internalIsLoading;

  return (
    <div className={`w-full ${className}`}>
      <Popover
        open={popoverOpen && !disabled}
        onOpenChange={(open) => !disabled && setPopoverOpen(open)}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={popoverOpen && !disabled}
            className="w-full justify-between min-h-[40px] h-auto py-2 px-3 text-left font-normal"
            disabled={disabled || showLoading}
          >
            {selectedPatientId && selectedPatientDisplayData ? (
              <div className="flex items-center flex-grow min-w-0">
                <User className="mr-2 h-4 w-4 flex-shrink-0" />
                <span className="truncate">
                  {formatPatientName(selectedPatientDisplayData)}
                </span>
              </div>
            ) : showLoading ? (
              <span className="text-muted-foreground">Loading patients...</span>
            ) : disabled ? (
              <span className="text-muted-foreground">
                Patient selection disabled
              </span>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
          <Command shouldFilter={false} /* We do custom filtering */>
            <div className="flex items-center border-b px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
              <input
                type="text"
                placeholder="Search by name, TB code..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={
                  disabled || showLoading || processedPatients.length === 0
                }
              />
              {searchTerm && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-2 p-1 h-auto"
                  onClick={() => !disabled && setSearchTerm("")}
                  disabled={disabled}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <CommandList>
              {showLoading ? (
                <div className="p-4 text-center text-sm text-muted-foreground flex items-center justify-center">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading patients...
                </div>
              ) : filteredAndSortedPatients.length === 0 ? (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  {emptyMessage}
                </div>
              ) : (
                <CommandGroup>
                  {filteredAndSortedPatients.map((patient) => (
                    <CommandItem
                      key={patient.id}
                      value={`${patient.first_name || ""} ${
                        patient.last_name || ""
                      } ${patient.tb_code}`}
                      onSelect={() => handleSelect(patient.id)}
                      className="flex justify-between items-center cursor-pointer"
                    >
                      <div className="flex items-center">
                        <UserRound className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>{formatPatientName(patient)}</span>
                      </div>
                      {patient.id === selectedPatientId && (
                        <CheckIcon className="ml-auto h-4 w-4 text-primary" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
            {hasActiveFilters && (
              <div className="p-2 border-t">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="w-full text-xs"
                >
                  Clear all filters
                </Button>
              </div>
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// Helper CheckIcon component if not already available globally
const CheckIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
);
