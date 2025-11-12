import { useState, useEffect, Component, ReactNode, ErrorInfo } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { DocumentReference } from "firebase/firestore";

import { getDeceasedRecords } from "@/services/deceased-service";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Search,
  Eye,
  AlertTriangle,
  RefreshCw,
  Skull,
  ArrowUpDown,
  FileText,
  LayoutGrid,
  X,
  Calendar,
  User,
  MapPin,
  Clock,
  FileIcon,
} from "lucide-react";
import { HeadTitle } from "@/components/head-title";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";

// Updated interface to match the new service format
interface DeceasedRecord {
  id: string;
  patient_ref: DocumentReference;
  patientName: string;
  dateOfDeath: Date;
  causeOfDeath: string;
  proofType: string;
  documents: string[];
  recorded_by_ref: DocumentReference;
  recordedAt: Date;
  patientId?: string;
  recordedBy?: string;
  notes?: string;
}

// Error Boundary Component
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

class DeceasedRecordsErrorBoundary extends Component<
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
    console.error("DeceasedRecordsPage Error Boundary caught an error:", error);
    console.error("Error Info:", errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container mx-auto py-6 space-y-6">
          <Card className="max-w-2xl mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Something went wrong
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Application Error</AlertTitle>
                <AlertDescription>
                  An unexpected error occurred while loading the deceased
                  records page. This might be due to missing Firestore
                  collections or permission issues.
                </AlertDescription>
              </Alert>

              <div className="bg-muted p-4 rounded-lg">
                <h4 className="font-medium mb-2">Error Details:</h4>
                <p className="text-sm text-muted-foreground font-mono">
                  {this.state.error?.message || "Unknown error"}
                </p>
                {this.state.error?.stack && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-medium">
                      Technical Details
                    </summary>
                    <pre className="mt-2 text-xs bg-background p-2 rounded overflow-auto max-h-40">
                      {this.state.error.stack}
                    </pre>
                  </details>
                )}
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
                  <RefreshCw className="h-4 w-4 mr-2" />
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

// Utility functions
const formatDate = (date: Date | any): string => {
  if (!date) return "Unknown";
  try {
    if (date instanceof Date) {
      return format(date, "MMM d, yyyy");
    } else if (date.toDate && typeof date.toDate === "function") {
      return format(date.toDate(), "MMM d, yyyy");
    } else if (date.seconds) {
      return format(new Date(date.seconds * 1000), "MMM d, yyyy");
    }
    return format(new Date(date), "MMM d, yyyy");
  } catch {
    return "Invalid date";
  }
};

const formatDateTime = (date: Date | any): string => {
  if (!date) return "Unknown";
  try {
    if (date instanceof Date) {
      return format(date, "MMM d, yyyy 'at' h:mm a");
    } else if (date.toDate && typeof date.toDate === "function") {
      return format(date.toDate(), "MMM d, yyyy 'at' h:mm a");
    } else if (date.seconds) {
      return format(new Date(date.seconds * 1000), "MMM d, yyyy 'at' h:mm a");
    }
    return format(new Date(date), "MMM d, yyyy 'at' h:mm a");
  } catch {
    return "Invalid date";
  }
};

// Main component
function DeceasedRecordsPageContent() {
  const navigate = useNavigate();
  const [records, setRecords] = useState<DeceasedRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<DeceasedRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [causeOfDeathFilter, setCauseOfDeathFilter] = useState<string>("all");
  const [proofTypeFilter, setProofTypeFilter] = useState<string>("all");
  const [recordedByFilter, setRecordedByFilter] = useState<string[]>([]);
  const [dateRangeFilter, setDateRangeFilter] = useState<{
    start?: string;
    end?: string;
    error?: string;
  }>({});
  const [sortBy, setSortBy] = useState<string>("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRecords = async () => {
      try {
        console.log("🔄 Starting to fetch deceased records...");
        setIsLoading(true);
        setError(null);

        const fetchedRecords = await getDeceasedRecords();
        console.log(
          "✅ Successfully fetched deceased records:",
          fetchedRecords.length
        );

        setRecords(fetchedRecords);
        setFilteredRecords(fetchedRecords);
      } catch (err) {
        console.error("❌ Error fetching deceased records:", err);
        const errorMessage =
          err instanceof Error
            ? err.message
            : "Failed to load deceased records. This might be due to missing Firestore collections or permission issues.";
        setError(errorMessage);
      } finally {
        setIsLoading(false);
      }
    };

    fetchRecords();
  }, []);

  // Get unique values for filters
  const getUniqueValues = (field: keyof DeceasedRecord) => {
    if (!records) return [];
    const values = new Set<string>();
    records.forEach((record: any) => {
      if (record[field] && typeof record[field] === "string") {
        values.add(record[field] as string);
      }
    });
    return Array.from(values).sort();
  };

  const uniqueCausesOfDeath = getUniqueValues("causeOfDeath");
  const uniqueProofTypes = getUniqueValues("proofType");
  const uniqueRecordedBy = getUniqueValues("recordedBy");

  // Comprehensive filtering logic
  useEffect(() => {
    if (!records || records.length === 0) {
      setFilteredRecords([]);
      return;
    }

    let filtered = [...records];

    // Search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((record) => {
        const patientName = record.patientName?.toLowerCase() || "";
        const patientId = record.patientId?.toLowerCase() || "";
        const causeOfDeath = record.causeOfDeath?.toLowerCase() || "";
        const proofType = record.proofType?.toLowerCase() || "";
        const recordedBy = record.recordedBy?.toLowerCase() || "";
        const notes = record.notes?.toLowerCase() || "";

        return (
          patientName.includes(searchLower) ||
          patientId.includes(searchLower) ||
          causeOfDeath.includes(searchLower) ||
          proofType.includes(searchLower) ||
          recordedBy.includes(searchLower) ||
          notes.includes(searchLower)
        );
      });
    }

    // Cause of death filter
    if (causeOfDeathFilter && causeOfDeathFilter !== "all") {
      filtered = filtered.filter((record) => {
        return record.causeOfDeath === causeOfDeathFilter;
      });
    }

    // Proof type filter
    if (proofTypeFilter && proofTypeFilter !== "all") {
      filtered = filtered.filter((record) => {
        return record.proofType === proofTypeFilter;
      });
    }

    // Recorded by filter (multi-select)
    if (recordedByFilter.length > 0) {
      filtered = filtered.filter((record) => {
        return (
          record.recordedBy && recordedByFilter.includes(record.recordedBy)
        );
      });
    }

    // Date range filter
    if (!dateRangeFilter.error) {
      if (dateRangeFilter.start || dateRangeFilter.end) {
        filtered = filtered.filter((record) => {
          if (!record.dateOfDeath) return false;

          let deathDate: Date;
          try {
            if (record.dateOfDeath instanceof Date) {
              deathDate = record.dateOfDeath;
            } else if (
              typeof record.dateOfDeath === "object" &&
              (record.dateOfDeath as any).seconds
            ) {
              deathDate = new Date((record.dateOfDeath as any).seconds * 1000);
            } else if (
              typeof record.dateOfDeath === "object" &&
              (record.dateOfDeath as any).toDate
            ) {
              deathDate = (record.dateOfDeath as any).toDate();
            } else {
              deathDate = new Date(record.dateOfDeath as any);
            }

            if (isNaN(deathDate.getTime())) return false;

            if (dateRangeFilter.start) {
              const startDate = new Date(dateRangeFilter.start);
              if (deathDate < startDate) return false;
            }

            if (dateRangeFilter.end) {
              const endDate = new Date(dateRangeFilter.end);
              if (deathDate > endDate) return false;
            }

            return true;
          } catch (error) {
            console.warn(
              "Error parsing death date for record:",
              record.id,
              error
            );
            return false;
          }
        });
      }
    }

    setFilteredRecords(filtered);
  }, [
    searchTerm,
    causeOfDeathFilter,
    proofTypeFilter,
    recordedByFilter,
    dateRangeFilter,
    records,
  ]);

  // Sorting logic
  const sortedRecords = [...filteredRecords].sort((a, b) => {
    let comparison = 0;

    switch (sortBy) {
      case "name":
        comparison = (a.patientName || "").localeCompare(b.patientName || "");
        break;
      case "patientId":
        comparison = (a.patientId || "").localeCompare(b.patientId || "");
        break;
      case "cause":
        comparison = (a.causeOfDeath || "").localeCompare(b.causeOfDeath || "");
        break;
      case "proof":
        comparison = (a.proofType || "").localeCompare(b.proofType || "");
        break;
      case "recordedBy":
        comparison = (a.recordedBy || "").localeCompare(b.recordedBy || "");
        break;
      case "date":
      default:
        const dateA =
          a.dateOfDeath instanceof Date ? a.dateOfDeath : new Date(0);
        const dateB =
          b.dateOfDeath instanceof Date ? b.dateOfDeath : new Date(0);
        comparison = dateA.getTime() - dateB.getTime();
        break;
    }

    return sortOrder === "asc" ? comparison : -comparison;
  });

  // Helper functions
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
    setCauseOfDeathFilter("all");
    setProofTypeFilter("all");
    setRecordedByFilter([]);
    setDateRangeFilter({});
  };

  const handleRecordedByFilterChange = (recordedBy: string) => {
    setRecordedByFilter((prev) =>
      prev.includes(recordedBy)
        ? prev.filter((r) => r !== recordedBy)
        : [...prev, recordedBy]
    );
  };

  const handleViewDetails = (recordId: string) => {
    navigate(`/dashboard/deceased-records/${recordId}`);
  };

  const handleRetry = () => {
    setError(null);
    setIsLoading(true);
    window.location.reload();
  };

  const renderSkeletonRows = () => {
    return Array(5)
      .fill(0)
      .map((_, index) => (
        <TableRow key={`skeleton-${index}`}>
          <TableCell>
            <Skeleton className="h-4 w-[150px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[100px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[120px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[100px]" />
          </TableCell>
          <TableCell className="text-right">
            <Skeleton className="h-9 w-[80px]" />
          </TableCell>
        </TableRow>
      ));
  };

  return (
    <>
      <HeadTitle title="Deceased Records | TB Treatment Management" />

      <div className="container mx-auto py-4 sm:py-6 px-4 sm:px-6 max-w-7xl">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-destructive/10 rounded-lg">
              <Skull className="h-6 w-6 text-destructive" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                Deceased Records
              </h1>
              <p className="text-muted-foreground">
                View and manage records of deceased TB patients
              </p>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Failed to Load Deceased Records</AlertTitle>
            <AlertDescription className="mt-2">
              <p>{error}</p>
              <div className="mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetry}
                  className="mr-2"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Try Again
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/dashboard")}
                >
                  Go to Dashboard
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Enhanced filter section */}
        <Card className="mb-6 bg-muted/10 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col gap-4">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="search"
                  className="text-sm font-medium text-primary"
                >
                  Search Deceased Records
                </label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="search"
                    placeholder="Search by patient name, ID, cause of death, or notes..."
                    className="pl-8 bg-background border-primary/20"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="cause-filter"
                      className="text-sm font-medium text-primary"
                    >
                      Cause of Death
                    </label>
                    <Select
                      value={causeOfDeathFilter}
                      onValueChange={setCauseOfDeathFilter}
                    >
                      <SelectTrigger
                        id="cause-filter"
                        className="bg-background border-primary/20"
                      >
                        <SelectValue placeholder="Any cause" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any cause</SelectItem>
                        {uniqueCausesOfDeath.map((cause) => (
                          <SelectItem key={cause} value={cause}>
                            {cause}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="proof-filter"
                      className="text-sm font-medium text-primary"
                    >
                      Proof Type
                    </label>
                    <Select
                      value={proofTypeFilter}
                      onValueChange={setProofTypeFilter}
                    >
                      <SelectTrigger
                        id="proof-filter"
                        className="bg-background border-primary/20"
                      >
                        <SelectValue placeholder="Any proof type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Any proof type</SelectItem>
                        {uniqueProofTypes.map((proof) => (
                          <SelectItem key={proof} value={proof}>
                            {proof}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="recorded-by-filter"
                      className="text-sm font-medium text-primary"
                    >
                      Recorded By
                    </label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-between bg-background border-primary/20 min-h-[40px] items-center"
                        >
                          <span className="truncate">
                            {recordedByFilter.length === 0
                              ? "Any recorder"
                              : recordedByFilter.length === 1
                              ? recordedByFilter[0]
                              : `${recordedByFilter.length} selected`}
                          </span>
                          <ArrowUpDown className="ml-2 h-4 w-4 opacity-50 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-56">
                        <DropdownMenuLabel>
                          Filter by Recorder
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuCheckboxItem
                          checked={recordedByFilter.length === 0}
                          onCheckedChange={() => setRecordedByFilter([])}
                        >
                          Any recorder
                        </DropdownMenuCheckboxItem>
                        {uniqueRecordedBy.map((recorder) => (
                          <DropdownMenuCheckboxItem
                            key={recorder}
                            checked={recordedByFilter.includes(recorder)}
                            onCheckedChange={() =>
                              handleRecordedByFilterChange(recorder)
                            }
                          >
                            {recorder}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="date-start"
                      className="text-sm font-medium text-primary"
                    >
                      Death Date From
                    </label>
                    <Input
                      id="date-start"
                      type="date"
                      className={`bg-background border-primary/20 ${
                        dateRangeFilter.error ? "border-red-500" : ""
                      }`}
                      value={dateRangeFilter.start || ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDateRangeFilter((prev) => {
                          const newFilter = {
                            ...prev,
                            start: value || undefined,
                            error: undefined,
                          };

                          if (value && prev.end) {
                            const startDate = new Date(value);
                            const endDate = new Date(prev.end);
                            if (startDate > endDate) {
                              newFilter.error =
                                "Start date cannot be after end date";
                            }
                          }

                          return newFilter;
                        });
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="date-end"
                      className="text-sm font-medium text-primary"
                    >
                      Death Date To
                    </label>
                    <Input
                      id="date-end"
                      type="date"
                      className={`bg-background border-primary/20 ${
                        dateRangeFilter.error ? "border-red-500" : ""
                      }`}
                      value={dateRangeFilter.end || ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDateRangeFilter((prev) => {
                          const newFilter = {
                            ...prev,
                            end: value || undefined,
                            error: undefined,
                          };

                          if (value && prev.start) {
                            const startDate = new Date(prev.start);
                            const endDate = new Date(value);
                            if (startDate > endDate) {
                              newFilter.error =
                                "End date cannot be before start date";
                            }
                          }

                          return newFilter;
                        });
                      }}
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
                        causeOfDeathFilter === "all" &&
                        proofTypeFilter === "all" &&
                        recordedByFilter.length === 0 &&
                        !dateRangeFilter.start &&
                        !dateRangeFilter.end
                      }
                    >
                      <X className="mr-1 h-4 w-4" />
                      Clear Filters
                    </Button>
                    {dateRangeFilter.error && (
                      <p className="text-xs text-red-500 mt-1">
                        {dateRangeFilter.error}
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
        {isLoading ? (
          <div className="flex justify-center items-center p-8 h-[50vh]">
            <div className="text-center">
              <div className="relative w-16 h-16 mx-auto mb-6">
                <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
                <Loader2 className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
              </div>
              <h3 className="text-lg font-medium mb-2">
                Loading deceased records
              </h3>
              <p className="text-muted-foreground">
                Please wait while we retrieve the data...
              </p>
            </div>
          </div>
        ) : error ? (
          <div className="text-center py-12">
            <AlertTriangle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-4">
              Unable to load deceased records
            </p>
            <Button variant="outline" onClick={handleRetry}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        ) : sortedRecords.length > 0 ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm text-muted-foreground">
                Showing {sortedRecords.length} of {records.length} records
              </div>
            </div>

            {viewMode === "table" ? (
              <div className="rounded-md border shadow-sm bg-background overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[200px]">
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("name")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Patient Name
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead className="w-[120px]">
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("patientId")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Patient ID
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead className="w-[120px]">
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("date")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Date of Death
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead>
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("cause")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Cause of Death
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("proof")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Proof Type
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        Documents
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        <Button
                          variant="ghost"
                          onClick={() => handleSort("recordedBy")}
                          className="flex items-center px-0 font-medium hover:bg-transparent"
                        >
                          Recorded By
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </Button>
                      </TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading
                      ? renderSkeletonRows()
                      : sortedRecords.map((record) => (
                          <TableRow
                            key={record.id}
                            className="group hover:bg-muted/50"
                          >
                            <TableCell className="font-medium">
                              <div className="flex items-center space-x-3">
                                <div className="h-9 w-9 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0">
                                  <Skull className="h-5 w-5 text-destructive" />
                                </div>
                                <div>
                                  <div className="font-medium">
                                    {record.patientName}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {record.patientId || "N/A"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {formatDate(record.dateOfDeath)}
                            </TableCell>
                            <TableCell>
                              <span className="max-w-48 truncate block">
                                {record.causeOfDeath}
                              </span>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              <Badge variant="outline">
                                {record.proofType}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              <Badge variant="secondary">
                                {record.documents.length}{" "}
                                {record.documents.length === 1
                                  ? "file"
                                  : "files"}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden md:table-cell text-sm">
                              {record.recordedBy || "Unknown"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleViewDetails(record.id)}
                              >
                                <Eye className="h-4 w-4 mr-1" />
                                View
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                {sortedRecords.map((record) => (
                  <Card
                    key={record.id}
                    className="overflow-hidden hover:shadow-md transition-all duration-300 border-l-4 border-destructive/50 h-full flex flex-col"
                  >
                    <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-destructive/5 to-transparent">
                      <div className="flex items-center">
                        <div className="p-2 rounded-full bg-destructive/10 text-destructive mr-3">
                          <Skull className="h-6 w-6" />
                        </div>
                        <div>
                          <h3 className="font-medium text-primary">
                            {record.patientName}
                          </h3>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <User className="h-3 w-3" />
                            Patient ID:{" "}
                            <span className="font-medium text-primary">
                              {record.patientId || "N/A"}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <CardContent className="p-4 flex-1">
                      <div className="space-y-3 text-sm">
                        <div className="flex items-start gap-2">
                          <Calendar className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                          <div>
                            <span className="text-muted-foreground">
                              Date of Death:{" "}
                            </span>
                            <span className="font-medium">
                              {formatDate(record.dateOfDeath)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                          <div>
                            <span className="text-muted-foreground">
                              Cause:{" "}
                            </span>
                            <span className="font-medium">
                              {record.causeOfDeath}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <FileIcon className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <div>
                            <span className="text-muted-foreground">
                              Proof:{" "}
                            </span>
                            <span className="font-medium">
                              {record.proofType}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-primary" />
                          <span className="text-muted-foreground">
                            Recorded: {formatDateTime(record.recordedAt)}
                          </span>
                        </div>
                      </div>
                    </CardContent>

                    <CardFooter className="bg-muted/30 px-4 py-3 flex justify-between items-center mt-auto flex-wrap gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="secondary">
                          {record.documents.length} document
                          {record.documents.length !== 1 ? "s" : ""}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {record.recordedBy || "Unknown"}
                        </Badge>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleViewDetails(record.id)}
                        className="text-sm"
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        View Details
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </>
        ) : (
          <Card className="border-dashed bg-muted/10 shadow-md border-primary/10">
            <div className="flex flex-col items-center justify-center py-12">
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-5">
                <Skull className="h-8 w-8 text-destructive/70" />
              </div>
              <h3 className="text-xl font-medium mb-2 text-primary">
                No deceased records found
              </h3>
              <p className="text-muted-foreground text-center max-w-md mb-6">
                {searchTerm ||
                causeOfDeathFilter !== "all" ||
                proofTypeFilter !== "all" ||
                recordedByFilter.length > 0 ||
                dateRangeFilter.start ||
                dateRangeFilter.end
                  ? "Try adjusting your search or filters to find deceased records."
                  : "No deceased patient records found in the system."}
              </p>
              {searchTerm ||
              causeOfDeathFilter !== "all" ||
              proofTypeFilter !== "all" ||
              recordedByFilter.length > 0 ||
              dateRangeFilter.start ||
              dateRangeFilter.end ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear all filters
                </Button>
              ) : null}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}

// Export the component wrapped with error boundary
export function DeceasedRecordsPage() {
  return (
    <DeceasedRecordsErrorBoundary>
      <DeceasedRecordsPageContent />
    </DeceasedRecordsErrorBoundary>
  );
}
