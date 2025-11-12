import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  getDocs,
  query,
  where,
  getDoc,
  doc,
  orderBy,
  limit,
  DocumentData,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Search,
  Filter,
  Edit,
  Calendar,
  X,
  AlertCircle,
  Loader2,
  ArrowDownAZ,
  ArrowUpAZ,
  CalendarIcon,
  Printer,
  RefreshCw,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";

interface ScreeningListItem {
  id: string;
  patient_ref: DocumentReference;
  healthcare_worker_ref: DocumentReference;
  tb_code: string;
  patientName: string;
  has_cough?: boolean;
  has_unexplained_fever?: boolean;
  has_unexplained_weightloss?: boolean;
  has_nightsweats?: boolean;
  // Keep the symptoms field for backward compatibility with existing data
  symptoms?: {
    cough: boolean;
    unexplained_fever: boolean;
    weight_loss: boolean;
    night_sweats: boolean;
  };
  additional_info: string;
  tb_classification?: string;
  is_presumptive_tb?: boolean;
  created_at: Date;
  updated_at: Date;
}

// New interface for multi-select filters
interface MultiSelectFilters {
  selectedSymptoms: string[];
  timeFrame: string;
  sortBy: string;
  sortDirection: "asc" | "desc";
  dateRange: {
    from: Date | undefined;
    to: Date | undefined;
  };
}

export function ScreeningListPage() {
  const [screenings, setScreenings] = useState<ScreeningListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSymptom, setFilterSymptom] = useState("all");
  const [selectedScreeningForPrint, setSelectedScreeningForPrint] = useState<
    string | null
  >(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Advanced multi-select filters
  const [multiFilters, setMultiFilters] = useState<MultiSelectFilters>({
    selectedSymptoms: [],
    timeFrame: "all",
    sortBy: "created_at",
    sortDirection: "desc",
    dateRange: {
      from: undefined,
      to: undefined,
    },
  });

  // Count of applied filters for UI indication
  const [appliedFiltersCount, setAppliedFiltersCount] = useState<number>(0);

  // Extract fetchScreenings to a reusable function
  const fetchScreenings = async (showRefreshToast: boolean = false) => {
    try {
      if (showRefreshToast) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      const screeningQuery = query(
        collection(db, "screening"),
        orderBy("created_at", "desc"),
        limit(100)
      );
      const querySnapshot = await getDocs(screeningQuery);

      // Batch fetch patient data
      const screeningList: ScreeningListItem[] = [];
      const patientPromises: Promise<void>[] = [];
      const patientMap = new Map<string, DocumentData>();

      // First pass: Get all screening data and collect patient refs
      querySnapshot.docs.forEach((doc) => {
        const data = doc.data();
        const patientRef = data.patient_ref;

        // Handle both new and legacy data formats
        if (data.symptoms && typeof data.symptoms === "object") {
          // Copy symptoms data to the top-level fields if they don't exist
          if (!data.has_cough && data.symptoms.cough !== undefined) {
            data.has_cough = Boolean(data.symptoms.cough);
          }
          if (
            !data.has_unexplained_fever &&
            data.symptoms.unexplained_fever !== undefined
          ) {
            data.has_unexplained_fever = Boolean(
              data.symptoms.unexplained_fever
            );
          }
          if (
            !data.has_unexplained_weightloss &&
            data.symptoms.weight_loss !== undefined
          ) {
            data.has_unexplained_weightloss = Boolean(
              data.symptoms.weight_loss
            );
          }
          if (
            !data.has_nightsweats &&
            data.symptoms.night_sweats !== undefined
          ) {
            data.has_nightsweats = Boolean(data.symptoms.night_sweats);
          }
        }

        if (patientRef && patientRef.id) {
          patientPromises.push(
            getDoc(patientRef)
              .then((patientDoc) => {
                if (patientDoc.exists()) {
                  const patientData = patientDoc.data() as DocumentData;
                  patientMap.set(patientRef.id, patientData);

                  // If user_ref exists, fetch user data
                  if (patientData.user_ref) {
                    return getDoc(patientData.user_ref).then((userDoc) => {
                      if (userDoc.exists()) {
                        const userData = userDoc.data() as DocumentData;
                        patientMap.set(`user_${patientRef.id}`, userData);
                      }
                    });
                  }
                }
              })
              .catch((error) => {
                console.error("Error fetching patient data:", error);
              })
          );
        }

        screeningList.push({
          id: doc.id,
          ...data,
          patientName: "Loading...",
          created_at:
            data.created_at instanceof Timestamp
              ? data.created_at.toDate()
              : new Date(),
          updated_at:
            data.updated_at instanceof Timestamp
              ? data.updated_at.toDate()
              : new Date(),
        } as ScreeningListItem);
      });

      // Wait for all patient data to be fetched
      await Promise.all(patientPromises);

      // Second pass: Update screening list with patient names
      const populatedScreenings = screeningList.map((screening) => {
        if (screening.patient_ref && screening.patient_ref.id) {
          const patientData = patientMap.get(screening.patient_ref.id);
          const userData = patientMap.get(`user_${screening.patient_ref.id}`);

          if (patientData && userData) {
            screening.patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            } (${patientData.tb_code || ""})`;
          } else if (patientData) {
            screening.patientName = patientData.tb_code || "Unknown";
          }
        }

        return screening;
      });

      setScreenings(populatedScreenings);

      if (showRefreshToast) {
        toast({
          title: "Refreshed",
          description: `Loaded ${populatedScreenings.length} screening records.`,
          variant: "default",
        });
      }
    } catch (error) {
      console.error("Error fetching screenings:", error);
      toast({
        title: "Error",
        description: "Failed to load screening records",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  // Fetch all screenings on mount
  useEffect(() => {
    fetchScreenings(false);
  }, [toast]);

  // Manual refresh function
  const handleRefresh = () => {
    fetchScreenings(true);
  };

  // Handle navigating to edit page
  const handleEditScreening = (screeningId: string) => {
    navigate(`/dashboard/screening/edit/${screeningId}`);
  };

  // Get filtered and sorted screenings
  const getFilteredScreenings = () => {
    // First, filter the screenings
    const filtered = screenings.filter((screening) => {
      // Text search filter
      const matchesSearch =
        searchTerm === "" ||
        screening.patientName
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        screening.tb_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (screening.additional_info &&
          screening.additional_info
            .toLowerCase()
            .includes(searchTerm.toLowerCase()));

      if (!matchesSearch) return false;

      // If no symptom filters selected, include all screenings
      if (multiFilters.selectedSymptoms.length === 0) {
        // Only apply symptom filter if none selected
      } else {
        // Check if the screening has any of the selected symptoms
        const hasCough = screening.has_cough || screening.symptoms?.cough;
        const hasFever =
          screening.has_unexplained_fever ||
          screening.symptoms?.unexplained_fever;
        const hasWeightLoss =
          screening.has_unexplained_weightloss ||
          screening.symptoms?.weight_loss;
        const hasNightSweats =
          screening.has_nightsweats || screening.symptoms?.night_sweats;

        // Match screening to selected symptom filters
        const matchesSymptoms = multiFilters.selectedSymptoms.some(
          (symptom) => {
            switch (symptom) {
              case "cough":
                return hasCough;
              case "fever":
                return hasFever;
              case "weight_loss":
                return hasWeightLoss;
              case "night_sweats":
                return hasNightSweats;
              case "none":
                return (
                  !hasCough && !hasFever && !hasWeightLoss && !hasNightSweats
                );
              default:
                return false;
            }
          }
        );

        if (!matchesSymptoms) return false;
      }

      // Time frame filtering logic
      if (multiFilters.timeFrame !== "all") {
        const now = new Date();
        const screeningDate = screening.created_at;

        switch (multiFilters.timeFrame) {
          case "7days": {
            const sevenDaysAgo = new Date(now);
            sevenDaysAgo.setDate(now.getDate() - 7);
            if (screeningDate < sevenDaysAgo) return false;
            break;
          }
          case "30days": {
            const thirtyDaysAgo = new Date(now);
            thirtyDaysAgo.setDate(now.getDate() - 30);
            if (screeningDate < thirtyDaysAgo) return false;
            break;
          }
          case "90days": {
            const ninetyDaysAgo = new Date(now);
            ninetyDaysAgo.setDate(now.getDate() - 90);
            if (screeningDate < ninetyDaysAgo) return false;
            break;
          }
        }
      }

      // Date range filtering
      if (multiFilters.dateRange.from || multiFilters.dateRange.to) {
        const screeningDate = screening.created_at;

        if (
          multiFilters.dateRange.from &&
          screeningDate < multiFilters.dateRange.from
        ) {
          return false;
        }

        if (multiFilters.dateRange.to) {
          // Add one day to the end date to include the entire day
          const endDate = new Date(multiFilters.dateRange.to);
          endDate.setDate(endDate.getDate() + 1);

          if (screeningDate > endDate) {
            return false;
          }
        }
      }

      return true;
    });

    // Then, sort the filtered results
    return filtered.sort((a, b) => {
      switch (multiFilters.sortBy) {
        case "name": {
          const nameA = a.patientName.toLowerCase();
          const nameB = b.patientName.toLowerCase();
          if (multiFilters.sortDirection === "asc") {
            return nameA.localeCompare(nameB);
          } else {
            return nameB.localeCompare(nameA);
          }
        }
        case "tb_code": {
          const codeA = a.tb_code.toLowerCase();
          const codeB = b.tb_code.toLowerCase();
          if (multiFilters.sortDirection === "asc") {
            return codeA.localeCompare(codeB);
          } else {
            return codeB.localeCompare(codeA);
          }
        }
        case "created_at":
        default: {
          if (multiFilters.sortDirection === "asc") {
            return a.created_at.getTime() - b.created_at.getTime();
          } else {
            return b.created_at.getTime() - a.created_at.getTime();
          }
        }
      }
    });
  };

  // Calculate filtered screenings
  const filteredScreenings = getFilteredScreenings();

  // Reset all filters
  const resetFilters = () => {
    setSearchTerm("");
    setMultiFilters({
      selectedSymptoms: [],
      timeFrame: "all",
      sortBy: "created_at",
      sortDirection: "desc",
      dateRange: {
        from: undefined,
        to: undefined,
      },
    });
  };

  // Update applied filters count for UI indication
  useEffect(() => {
    let count = 0;
    // Only count filters in the popover
    count += multiFilters.selectedSymptoms.length;
    if (multiFilters.timeFrame !== "all") count++;
    setAppliedFiltersCount(count);
  }, [multiFilters.selectedSymptoms, multiFilters.timeFrame]);

  // Toggle a symptom in the multi-select filter
  const toggleSymptomFilter = (symptom: string) => {
    setMultiFilters((prev) => {
      const current = [...prev.selectedSymptoms];
      const index = current.indexOf(symptom);

      if (index === -1) {
        // Add the symptom
        current.push(symptom);
      } else {
        // Remove the symptom
        current.splice(index, 1);
      }

      return {
        ...prev,
        selectedSymptoms: current,
      };
    });
  };

  // Add print function
  const handlePrintScreening = (screeningId: string) => {
    setSelectedScreeningForPrint(screeningId);

    // Add print class to body
    document.body.classList.add("print-screening-list-active");

    // Timeout to allow state to update and classes to apply before print dialog
    setTimeout(() => {
      window.print();
      // Reset after print
      setTimeout(() => {
        document.body.classList.remove("print-screening-list-active");
        setSelectedScreeningForPrint(null);
      }, 500);
    }, 100);
  };

  // Find the specific screenings in the list based on the screeningId
  const getScreeningForPrint = () => {
    if (!selectedScreeningForPrint) return null;
    return screenings.find((s) => s.id === selectedScreeningForPrint) || null;
  };

  return (
    <div className="container mx-auto py-10">
      <div className="flex flex-col space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold">Screening Records</h1>
            <p className="text-muted-foreground">
              Manage and review TB screening records
            </p>
          </div>

          <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
            {/* Search Input */}
            <div className="relative w-full md:w-64">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <Search className="h-4 w-4 text-gray-400" />
              </div>
              <Input
                placeholder="Search by name, TB code or notes"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 w-full md:w-64"
              />
            </div>

            {/* Advanced Multi-Select Filter */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full md:w-auto">
                  <Filter className="h-4 w-4 mr-2" />
                  Filters
                  {appliedFiltersCount > 0 && (
                    <Badge className="ml-2" variant="secondary">
                      {appliedFiltersCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72">
                <div className="space-y-4 p-2">
                  <h4 className="font-medium">Filter Options</h4>
                  <Separator />

                  <div>
                    <h5 className="text-sm font-medium mb-2">Symptoms</h5>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="filter-cough"
                          checked={multiFilters.selectedSymptoms.includes(
                            "cough"
                          )}
                          onCheckedChange={() => toggleSymptomFilter("cough")}
                        />
                        <label
                          htmlFor="filter-cough"
                          className="text-sm cursor-pointer"
                        >
                          Cough
                        </label>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="filter-fever"
                          checked={multiFilters.selectedSymptoms.includes(
                            "fever"
                          )}
                          onCheckedChange={() => toggleSymptomFilter("fever")}
                        />
                        <label
                          htmlFor="filter-fever"
                          className="text-sm cursor-pointer"
                        >
                          Unexplained Fever
                        </label>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="filter-weightloss"
                          checked={multiFilters.selectedSymptoms.includes(
                            "weight_loss"
                          )}
                          onCheckedChange={() =>
                            toggleSymptomFilter("weight_loss")
                          }
                        />
                        <label
                          htmlFor="filter-weightloss"
                          className="text-sm cursor-pointer"
                        >
                          Weight Loss
                        </label>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="filter-nightsweats"
                          checked={multiFilters.selectedSymptoms.includes(
                            "night_sweats"
                          )}
                          onCheckedChange={() =>
                            toggleSymptomFilter("night_sweats")
                          }
                        />
                        <label
                          htmlFor="filter-nightsweats"
                          className="text-sm cursor-pointer"
                        >
                          Night Sweats
                        </label>
                      </div>

                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="filter-none"
                          checked={multiFilters.selectedSymptoms.includes(
                            "none"
                          )}
                          onCheckedChange={() => toggleSymptomFilter("none")}
                        />
                        <label
                          htmlFor="filter-none"
                          className="text-sm cursor-pointer"
                        >
                          No Symptoms
                        </label>
                      </div>
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <h5 className="text-sm font-medium mb-2">Time Frame</h5>
                    <Select
                      value={multiFilters.timeFrame}
                      onValueChange={(value) =>
                        setMultiFilters({ ...multiFilters, timeFrame: value })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select time frame" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Time</SelectItem>
                        <SelectItem value="7days">Last 7 Days</SelectItem>
                        <SelectItem value="30days">Last 30 Days</SelectItem>
                        <SelectItem value="90days">Last 90 Days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex justify-between pt-2">
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Reset
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            <div className="flex gap-2">
              {" "}
              <Button
                variant="outline"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="flex items-center gap-2"
              >
                {" "}
                <RefreshCw
                  className={cn("h-4 w-4", isRefreshing && "animate-spin")}
                />{" "}
                {isRefreshing ? "Refreshing..." : "Refresh"}{" "}
              </Button>{" "}
              <Button onClick={() => navigate("/dashboard/screening/new")}>
                {" "}
                New Screening{" "}
              </Button>{" "}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2">Loading screening records...</span>
          </div>
        ) : screenings.length === 0 ? (
          <Card className="w-full">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold mb-2">
                No Screening Records Found
              </h3>
              <p className="text-muted-foreground text-center max-w-md">
                There are no screening records in the system yet. Add new
                screening records by clicking the "New Screening" button.
              </p>
            </CardContent>
          </Card>
        ) : filteredScreenings.length === 0 ? (
          <Card className="w-full">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Filter className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold mb-2">
                No Matching Records
              </h3>
              <p className="text-muted-foreground text-center max-w-md">
                No screening records match your current filters. Try adjusting
                your search or filter criteria.
              </p>
              <Button variant="outline" className="mt-4" onClick={resetFilters}>
                Clear All Filters
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {/* Table filtering controls */}
            <Card className="p-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
                {/* Date Range Picker */}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        Filter by date:
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant={"outline"}
                            size="sm"
                            className={cn(
                              "min-w-[120px] justify-start text-left font-normal",
                              !multiFilters.dateRange.from &&
                                "text-muted-foreground"
                            )}
                          >
                            {multiFilters.dateRange.from ? (
                              format(multiFilters.dateRange.from, "PP")
                            ) : (
                              <span>From date</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={multiFilters.dateRange.from}
                            onSelect={(date) =>
                              setMultiFilters({
                                ...multiFilters,
                                dateRange: {
                                  ...multiFilters.dateRange,
                                  from: date,
                                },
                              })
                            }
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>

                      <span className="text-sm text-muted-foreground self-center">
                        to
                      </span>

                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant={"outline"}
                            size="sm"
                            className={cn(
                              "min-w-[120px] justify-start text-left font-normal",
                              !multiFilters.dateRange.to &&
                                "text-muted-foreground"
                            )}
                          >
                            {multiFilters.dateRange.to ? (
                              format(multiFilters.dateRange.to, "PP")
                            ) : (
                              <span>To date</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={multiFilters.dateRange.to}
                            onSelect={(date) =>
                              setMultiFilters({
                                ...multiFilters,
                                dateRange: {
                                  ...multiFilters.dateRange,
                                  to: date,
                                },
                              })
                            }
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    {(multiFilters.dateRange.from ||
                      multiFilters.dateRange.to) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        onClick={() =>
                          setMultiFilters({
                            ...multiFilters,
                            dateRange: { from: undefined, to: undefined },
                          })
                        }
                      >
                        <X className="h-4 w-4 mr-1" />
                        Clear
                      </Button>
                    )}
                  </div>

                  {/* Show active filters summary */}
                  {(multiFilters.selectedSymptoms.length > 0 ||
                    multiFilters.timeFrame !== "all") && (
                    <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                      <span className="text-xs text-muted-foreground">
                        Active filters:
                      </span>
                      {multiFilters.selectedSymptoms.map((symptom) => (
                        <Badge
                          key={symptom}
                          variant="secondary"
                          className="text-xs py-0"
                        >
                          {symptom === "cough" && "Cough"}
                          {symptom === "fever" && "Fever"}
                          {symptom === "weight_loss" && "Weight Loss"}
                          {symptom === "night_sweats" && "Night Sweats"}
                          {symptom === "none" && "No Symptoms"}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-4 w-4 p-0 ml-1"
                            onClick={() => toggleSymptomFilter(symptom)}
                          >
                            <X className="h-3 w-3" />
                            <span className="sr-only">
                              Remove {symptom} filter
                            </span>
                          </Button>
                        </Badge>
                      ))}
                      {multiFilters.timeFrame !== "all" && (
                        <Badge variant="secondary" className="text-xs py-0">
                          {multiFilters.timeFrame === "7days" && "Last 7 Days"}
                          {multiFilters.timeFrame === "30days" &&
                            "Last 30 Days"}
                          {multiFilters.timeFrame === "90days" &&
                            "Last 90 Days"}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-4 w-4 p-0 ml-1"
                            onClick={() =>
                              setMultiFilters({
                                ...multiFilters,
                                timeFrame: "all",
                              })
                            }
                          >
                            <X className="h-3 w-3" />
                            <span className="sr-only">
                              Remove time frame filter
                            </span>
                          </Button>
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                {/* Results count */}
                <div className="text-sm text-muted-foreground">
                  Showing{" "}
                  <span className="font-medium">
                    {filteredScreenings.length}
                  </span>{" "}
                  of {screenings.length} records
                </div>
              </div>
            </Card>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableCaption>
                    {filteredScreenings.length === 0
                      ? "No screening records match your filters"
                      : `${filteredScreenings.length} screening records found`}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        className={cn(
                          "cursor-pointer transition-colors",
                          multiFilters.sortBy === "name"
                            ? "bg-muted"
                            : "hover:bg-muted/50"
                        )}
                        onClick={() =>
                          setMultiFilters({
                            ...multiFilters,
                            sortBy: "name",
                            sortDirection:
                              multiFilters.sortBy === "name" &&
                              multiFilters.sortDirection === "asc"
                                ? "desc"
                                : "asc",
                          })
                        }
                        role="button"
                        tabIndex={0}
                        aria-sort={
                          multiFilters.sortBy === "name"
                            ? multiFilters.sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setMultiFilters({
                              ...multiFilters,
                              sortBy: "name",
                              sortDirection:
                                multiFilters.sortBy === "name" &&
                                multiFilters.sortDirection === "asc"
                                  ? "desc"
                                  : "asc",
                            });
                          }
                        }}
                      >
                        <div className="flex items-center gap-1">
                          Patient
                          {multiFilters.sortBy === "name" ? (
                            multiFilters.sortDirection === "asc" ? (
                              <ArrowUpAZ className="h-3.5 w-3.5 text-primary" />
                            ) : (
                              <ArrowDownAZ className="h-3.5 w-3.5 text-primary" />
                            )
                          ) : (
                            <ArrowDownAZ className="h-3.5 w-3.5 text-muted-foreground/30" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead
                        className={cn(
                          "cursor-pointer transition-colors",
                          multiFilters.sortBy === "tb_code"
                            ? "bg-muted"
                            : "hover:bg-muted/50"
                        )}
                        onClick={() =>
                          setMultiFilters({
                            ...multiFilters,
                            sortBy: "tb_code",
                            sortDirection:
                              multiFilters.sortBy === "tb_code" &&
                              multiFilters.sortDirection === "asc"
                                ? "desc"
                                : "asc",
                          })
                        }
                        role="button"
                        tabIndex={0}
                        aria-sort={
                          multiFilters.sortBy === "tb_code"
                            ? multiFilters.sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setMultiFilters({
                              ...multiFilters,
                              sortBy: "tb_code",
                              sortDirection:
                                multiFilters.sortBy === "tb_code" &&
                                multiFilters.sortDirection === "asc"
                                  ? "desc"
                                  : "asc",
                            });
                          }
                        }}
                      >
                        <div className="flex items-center gap-1">
                          TB Code
                          {multiFilters.sortBy === "tb_code" ? (
                            multiFilters.sortDirection === "asc" ? (
                              <ArrowUpAZ className="h-3.5 w-3.5 text-primary" />
                            ) : (
                              <ArrowDownAZ className="h-3.5 w-3.5 text-primary" />
                            )
                          ) : (
                            <ArrowDownAZ className="h-3.5 w-3.5 text-muted-foreground/30" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead>Symptoms</TableHead>
                      <TableHead>Classification</TableHead>
                      <TableHead
                        className={cn(
                          "cursor-pointer transition-colors",
                          multiFilters.sortBy === "created_at"
                            ? "bg-muted"
                            : "hover:bg-muted/50"
                        )}
                        onClick={() =>
                          setMultiFilters({
                            ...multiFilters,
                            sortBy: "created_at",
                            sortDirection:
                              multiFilters.sortBy === "created_at" &&
                              multiFilters.sortDirection === "asc"
                                ? "desc"
                                : "asc",
                          })
                        }
                        role="button"
                        tabIndex={0}
                        aria-sort={
                          multiFilters.sortBy === "created_at"
                            ? multiFilters.sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : "none"
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setMultiFilters({
                              ...multiFilters,
                              sortBy: "created_at",
                              sortDirection:
                                multiFilters.sortBy === "created_at" &&
                                multiFilters.sortDirection === "asc"
                                  ? "desc"
                                  : "asc",
                            });
                          }
                        }}
                      >
                        <div className="flex items-center gap-1">
                          Date Created
                          {multiFilters.sortBy === "created_at" ? (
                            multiFilters.sortDirection === "asc" ? (
                              <ArrowUpAZ className="h-3.5 w-3.5 text-primary" />
                            ) : (
                              <ArrowDownAZ className="h-3.5 w-3.5 text-primary" />
                            )
                          ) : (
                            <ArrowDownAZ className="h-3.5 w-3.5 text-muted-foreground/30" />
                          )}
                        </div>
                      </TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredScreenings.map((screening) => (
                      <TableRow
                        key={screening.id}
                        className="hover:bg-muted/50"
                      >
                        <TableCell>
                          <div className="font-medium">
                            {screening.patientName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            TB Code: {screening.tb_code}
                          </div>
                          {screening.created_at && (
                            <div className="text-xs text-muted-foreground">
                              Date:{" "}
                              {format(screening.created_at, "MMM d, yyyy")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            {(screening.has_cough ||
                              screening.symptoms?.cough) && (
                              <Badge
                                variant="outline"
                                className="bg-red-50 text-red-700 border-red-200"
                              >
                                Cough
                              </Badge>
                            )}
                            {(screening.has_unexplained_fever ||
                              screening.symptoms?.unexplained_fever) && (
                              <Badge
                                variant="outline"
                                className="bg-yellow-50 text-yellow-700 border-yellow-200"
                              >
                                Fever
                              </Badge>
                            )}
                            {(screening.has_unexplained_weightloss ||
                              screening.symptoms?.weight_loss) && (
                              <Badge
                                variant="outline"
                                className="bg-orange-50 text-orange-700 border-orange-200"
                              >
                                Weight Loss
                              </Badge>
                            )}
                            {(screening.has_nightsweats ||
                              screening.symptoms?.night_sweats) && (
                              <Badge
                                variant="outline"
                                className="bg-blue-50 text-blue-700 border-blue-200"
                              >
                                Night Sweats
                              </Badge>
                            )}
                            {!screening.has_cough &&
                              !screening.has_unexplained_fever &&
                              !screening.has_unexplained_weightloss &&
                              !screening.has_nightsweats &&
                              (!screening.symptoms ||
                                (!screening.symptoms.cough &&
                                  !screening.symptoms.unexplained_fever &&
                                  !screening.symptoms.weight_loss &&
                                  !screening.symptoms.night_sweats)) && (
                                <Badge
                                  variant="outline"
                                  className="bg-gray-50 text-gray-700 border-gray-200"
                                >
                                  None
                                </Badge>
                              )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {screening.is_presumptive_tb ||
                          screening.tb_classification === "Presumptive TB" ? (
                            <Badge variant="warning">Presumptive TB</Badge>
                          ) : (
                            <Badge variant="outline">Needs Evaluation</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center">
                            <Calendar className="mr-1 h-3 w-3 text-muted-foreground" />
                            {format(screening.created_at, "PPP")}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handlePrintScreening(screening.id)}
                              className="h-8 w-8 p-0"
                            >
                              <Printer className="h-4 w-4" />
                              <span className="sr-only">Print</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEditScreening(screening.id)}
                              className="h-8 w-8 p-0"
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>

              <CardFooter className="flex justify-between p-4 border-t">
                <div className="text-sm text-muted-foreground">
                  Showing {filteredScreenings.length} of {screenings.length}{" "}
                  records
                </div>

                {appliedFiltersCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={resetFilters}>
                    Clear All Filters
                  </Button>
                )}
              </CardFooter>
            </Card>
          </div>
        )}
      </div>

      {/* Add the print view below the main content */}
      <div className="hidden">
        {selectedScreeningForPrint && getScreeningForPrint() && (
          <div className="print-only-screening">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold">TB Screening Record</h1>
              <p className="text-muted-foreground mt-2">
                Patient: {getScreeningForPrint()?.patientName}
              </p>
              <p className="text-muted-foreground">
                Screening Date:{" "}
                {getScreeningForPrint()?.created_at
                  ? format(getScreeningForPrint()!.created_at, "MMMM d, yyyy")
                  : "N/A"}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <div className="border p-4 rounded-md">
                <h2 className="font-semibold text-lg mb-3">TB Symptoms</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-4 h-4 rounded-sm border ${
                        getScreeningForPrint()?.has_cough ? "bg-primary" : ""
                      }`}
                    ></div>
                    <span>Cough</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-4 h-4 rounded-sm border ${
                        getScreeningForPrint()?.has_unexplained_fever
                          ? "bg-primary"
                          : ""
                      }`}
                    ></div>
                    <span>Unexplained Fever</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-4 h-4 rounded-sm border ${
                        getScreeningForPrint()?.has_unexplained_weightloss
                          ? "bg-primary"
                          : ""
                      }`}
                    ></div>
                    <span>Unexplained Weight Loss</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-4 h-4 rounded-sm border ${
                        getScreeningForPrint()?.has_nightsweats
                          ? "bg-primary"
                          : ""
                      }`}
                    ></div>
                    <span>Night Sweats</span>
                  </div>
                </div>
              </div>

              <div className="border p-4 rounded-md">
                <h2 className="font-semibold text-lg mb-3">
                  Additional Information
                </h2>
                <p className="whitespace-pre-line">
                  {getScreeningForPrint()?.additional_info ||
                    "No additional information recorded"}
                </p>
              </div>

              <div className="border p-4 rounded-md">
                <h2 className="font-semibold text-lg mb-3">
                  TB Classification
                </h2>
                <p>
                  {getScreeningForPrint()?.tb_classification ||
                    "Not classified"}
                </p>
                {getScreeningForPrint()?.is_presumptive_tb && (
                  <div className="mt-2 p-2 bg-amber-50 border border-amber-200 rounded-md">
                    <p className="font-medium">Presumptive TB Detected</p>
                    <p className="text-sm mt-1">
                      Patient exhibits one or more symptoms suggestive of TB.
                      Further testing is typically required.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add print styles */}
      <style>{`
        @media print {
          body {
            margin: 0;
            padding: 0;
            background: white;
          }
          
          .print-screening-list-active * {
            visibility: hidden;
          }
          
          .print-screening-list-active .print-only-screening,
          .print-screening-list-active .print-only-screening * {
            visibility: visible;
            color: black;
          }
          
          .print-screening-list-active .print-only-screening {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 20mm;
          }
          
          .no-print {
            display: none !important;
          }
          
          .hidden {
            display: block !important;
          }
        }
      `}</style>
    </div>
  );
}
