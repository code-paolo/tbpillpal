import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { treatmentPlanService } from "./treatment-plan-service";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  MoreHorizontal,
  Plus,
  Search,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { DocumentReference, getDoc, Timestamp } from "firebase/firestore";
import { format, differenceInDays, isValid } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { TreatmentPlan } from "./treatment-plan-service";
import { toJsDate } from "./utils/date-utils";

type DateType = Date | string | Timestamp | any;

type SortField =
  | "patientName"
  | "regimenName"
  | "status"
  | "progress"
  | "start_date"
  | "end_date";
type SortDirection = "asc" | "desc";

interface ExtendedTreatmentPlan extends TreatmentPlan {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  prescribed_by: DocumentReference;
  start_date: DateType;
  end_date: DateType;
  status: "Ongoing" | "Completed" | "Abandoned" | "Failed";
  notes?: string;
  patientName?: string;
  regimenName?: string;
  prescribedByName?: string;
  progress?: number;
  duration_days?: number;
  days_remaining?: number;
  start_date_str?: string;
  end_date_str?: string;
}

// Optimized status badge component
const StatusBadge = React.memo(({ status }: { status: string }) => {
  const statusConfig =
    {
      Ongoing: "bg-blue-500",
      Completed: "bg-green-500",
      Abandoned: "bg-orange-500",
      Failed: "bg-red-500",
    }[status] || "bg-gray-500";

  return <Badge className={statusConfig}>{status}</Badge>;
});

// Optimized progress indicator component
const ProgressIndicator = React.memo(
  ({ plan }: { plan: ExtendedTreatmentPlan }) => {
    const { progress = 0, status, days_remaining } = plan;

    const progressValue = ["Completed", "Failed", "Abandoned"].includes(status)
      ? 100
      : progress;
    const bgColor =
      {
        Failed: "bg-red-500",
        Completed: "bg-green-500",
        Abandoned: "bg-orange-500",
      }[status] || "bg-blue-500";

    return (
      <div>
        <div className="w-full bg-gray-200 rounded-full h-2.5 mb-1">
          <div
            className={`h-2.5 rounded-full ${bgColor}`}
            style={{ width: `${progressValue}%` }}
          />
        </div>
        {status === "Ongoing" && (
          <span className="text-xs text-muted-foreground">
            {days_remaining} days remaining
          </span>
        )}
      </div>
    );
  }
);

// Sortable table header component
const SortableHeader = React.memo(
  ({
    field,
    children,
    sortField,
    sortDirection,
    onSort,
  }: {
    field: SortField;
    children: React.ReactNode;
    sortField: SortField | null;
    sortDirection: SortDirection;
    onSort: (field: SortField) => void;
  }) => (
    <TableHead
      className="cursor-pointer hover:bg-muted/50 select-none"
      onClick={() => onSort(field)}
    >
      <div className="flex items-center gap-2">
        {children}
        <ArrowUpDown
          className={`h-4 w-4 ${
            sortField === field ? "text-primary" : "text-muted-foreground"
          }`}
        />
      </div>
    </TableHead>
  )
);

// Optimized data table skeleton
const DataTableSkeleton = React.memo(() => (
  <div className="space-y-4">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Patient</TableHead>
          <TableHead>Regimen</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Progress</TableHead>
          <TableHead>Start Date</TableHead>
          <TableHead>End Date</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 10 }, (_, i) => (
          <TableRow key={i}>
            <TableCell>
              <Skeleton className="h-5 w-40" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-32" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-6 w-20 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-2.5 w-full mb-2" />
              <Skeleton className="h-3 w-24" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-24" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-24" />
            </TableCell>
            <TableCell className="text-right">
              <Skeleton className="h-8 w-8 rounded-full ml-auto" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>

    {/* Pagination skeleton */}
    <div className="flex items-center justify-between px-2">
      <Skeleton className="h-4 w-32" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-8 w-8" />
      </div>
    </div>
  </div>
));

// Pagination component
const DataTablePagination = React.memo(
  ({
    currentPage,
    totalPages,
    totalItems,
    itemsPerPage,
    onPageChange,
    onItemsPerPageChange,
  }: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (itemsPerPage: number) => void;
  }) => {
    const startItem = (currentPage - 1) * itemsPerPage + 1;
    const endItem = Math.min(currentPage * itemsPerPage, totalItems);

    // Generate page size options based on total items
    const pageSizeOptions = [5, 10, 20, 50, 100].filter(
      (size) => size < totalItems
    );

    // Always include the exact total as the last option (unless it's already included)
    if (totalItems > 0 && !pageSizeOptions.includes(totalItems)) {
      pageSizeOptions.push(totalItems);
    }

    // Always include current itemsPerPage if it's not in the list
    if (!pageSizeOptions.includes(itemsPerPage) && itemsPerPage <= totalItems) {
      pageSizeOptions.push(itemsPerPage);
    }

    // Sort the options
    pageSizeOptions.sort((a, b) => a - b);

    return (
      <div className="flex items-center justify-between px-2 py-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Show</span>
          <Select
            value={itemsPerPage.toString()}
            onValueChange={(value) => onItemsPerPageChange(Number(value))}
          >
            <SelectTrigger className="h-8 w-16">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={size.toString()}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span>of {totalItems} results</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-sm text-muted-foreground">
            {startItem}-{endItem} of {totalItems}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onPageChange(1)}
              disabled={currentPage === 1}
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }

                return (
                  <Button
                    key={pageNum}
                    variant={pageNum === currentPage ? "default" : "outline"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onPageChange(pageNum)}
                  >
                    {pageNum}
                  </Button>
                );
              })}
            </div>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onPageChange(totalPages)}
              disabled={currentPage === totalPages}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }
);

// Optimized data enrichment function
const enrichTreatmentPlan = async (
  plan: TreatmentPlan,
  index: number
): Promise<ExtendedTreatmentPlan> => {
  const [patientData, regimenData, prescriberData] = await Promise.allSettled([
    plan.patient_ref
      ? getDoc(plan.patient_ref).then((doc) =>
          doc.exists() ? doc.data() : null
        )
      : Promise.resolve(null),
    plan.regimen_ref
      ? getDoc(plan.regimen_ref).then((doc) =>
          doc.exists() ? doc.data() : null
        )
      : Promise.resolve(null),
    plan.healthcare_worker_ref
      ? getDoc(plan.healthcare_worker_ref).then((doc) =>
          doc.exists() ? doc.data() : null
        )
      : Promise.resolve(null),
  ]);

  // Extract patient name
  let patientName = "N/A";
  if (patientData.status === "fulfilled" && patientData.value) {
    const patient = patientData.value;
    if (patient.user_ref) {
      try {
        const userDoc = await getDoc(patient.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as {
            first_name?: string;
            last_name?: string;
          };
          patientName =
            `${userData.first_name || ""} ${userData.last_name || ""}`.trim() ||
            "Unnamed Patient";
        }
      } catch {
        const typedPatient = patient as {
          first_name?: string;
          last_name?: string;
        };
        patientName =
          `${typedPatient.first_name || ""} ${
            typedPatient.last_name || ""
          }`.trim() || "Unnamed Patient";
      }
    } else {
      const typedPatient = patient as {
        first_name?: string;
        last_name?: string;
      };
      patientName =
        `${typedPatient.first_name || ""} ${
          typedPatient.last_name || ""
        }`.trim() || "Unnamed Patient";
    }
  }

  // Extract regimen name
  const regimenName =
    (regimenData.status === "fulfilled" && regimenData.value?.name) || "N/A";

  // Extract prescriber name
  let prescribedByName = "N/A";
  if (prescriberData.status === "fulfilled" && prescriberData.value?.user_ref) {
    try {
      const userDoc = await getDoc(prescriberData.value.user_ref);
      if (userDoc.exists()) {
        const userData = userDoc.data() as {
          first_name?: string;
          last_name?: string;
        };
        prescribedByName =
          `${userData.first_name || ""} ${userData.last_name || ""}`.trim() ||
          "Unnamed Prescriber";
      }
    } catch {
      // Silent fail
    }
  }

  // Parse dates and calculate progress
  const start_date_obj = toJsDate(plan.start_date);
  const end_date_obj = toJsDate(plan.end_date);

  let duration_days = 0;
  let days_remaining = 0;
  let progress = 0;

  if (
    start_date_obj &&
    end_date_obj &&
    isValid(start_date_obj) &&
    isValid(end_date_obj)
  ) {
    duration_days = differenceInDays(end_date_obj, start_date_obj);
    const days_passed = differenceInDays(new Date(), start_date_obj);
    days_remaining = Math.max(0, differenceInDays(end_date_obj, new Date()));

    if (duration_days > 0) {
      progress = Math.min(
        100,
        Math.max(0, (days_passed / duration_days) * 100)
      );
    }

    if (["Completed", "Failed", "Abandoned"].includes(plan.status)) {
      progress = 100;
    }
  }

  return {
    ...plan,
    id: plan.id || `temp-id-${index}`,
    patientName,
    regimenName,
    prescribedByName,
    duration_days,
    days_remaining,
    progress,
    start_date_str:
      start_date_obj && isValid(start_date_obj)
        ? format(start_date_obj, "MMM d, yyyy")
        : "N/A",
    end_date_str:
      end_date_obj && isValid(end_date_obj)
        ? format(end_date_obj, "MMM d, yyyy")
        : "N/A",
    prescribed_by: plan.healthcare_worker_ref,
  };
};

function TreatmentPlanListPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Sorting state
  const [sortField, setSortField] = useState<SortField | null>("start_date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  // Ultra-optimized query with smart caching
  const {
    data: treatmentPlans,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["treatmentPlans"],
    queryFn: treatmentPlanService.getAllTreatmentPlans,
    staleTime: 60000, // 1 minute - fresh data without being stale
    gcTime: 300000, // 5 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
    retryDelay: 300,
    networkMode: "online",
  });

  // Enriched plans query with smart dependency
  const { data: enrichedPlans = [], isLoading: isEnriching } = useQuery({
    queryKey: ["enrichedTreatmentPlans", treatmentPlans?.length],
    queryFn: async () => {
      if (!treatmentPlans?.length) return [];

      // Ultra-fast concurrent processing with smaller batches
      const batchSize = 3; // Smaller batches for faster perceived loading
      const batches = [];
      for (let i = 0; i < treatmentPlans.length; i += batchSize) {
        batches.push(treatmentPlans.slice(i, i + batchSize));
      }

      // Process batches concurrently for maximum speed
      const enrichedBatches = await Promise.allSettled(
        batches.map(async (batch, batchIndex) =>
          Promise.all(
            batch.map((plan, index) =>
              enrichTreatmentPlan(plan, batchIndex * batchSize + index)
            )
          )
        )
      );

      // Filter out failed batches and flatten successful ones
      return enrichedBatches
        .filter(
          (result): result is PromiseFulfilledResult<ExtendedTreatmentPlan[]> =>
            result.status === "fulfilled"
        )
        .flatMap((result) => result.value);
    },
    enabled: !!treatmentPlans?.length,
    staleTime: 120000, // 2 minutes
    gcTime: 600000, // 10 minutes
    refetchOnWindowFocus: false,
    retry: 1,
  });

  // Optimized filtered and sorted data with memoization
  const { filteredData, paginatedData, totalPages } = useMemo(() => {
    if (!enrichedPlans.length)
      return { filteredData: [], paginatedData: [], totalPages: 0 };

    // Filter data
    let filtered = enrichedPlans.filter((plan) => {
      const matchesStatus =
        statusFilter === "all" || plan.status === statusFilter;
      const matchesSearch =
        !searchQuery ||
        plan.patientName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        plan.tb_code?.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesStatus && matchesSearch;
    });

    // Sort data
    if (sortField) {
      filtered.sort((a, b) => {
        let aValue = a[sortField];
        let bValue = b[sortField];

        // Handle different data types
        if (sortField === "progress") {
          aValue = a.progress || 0;
          bValue = b.progress || 0;
        } else if (sortField === "start_date" || sortField === "end_date") {
          aValue = toJsDate(a[sortField])?.getTime() || 0;
          bValue = toJsDate(b[sortField])?.getTime() || 0;
        } else {
          aValue = String(aValue || "").toLowerCase();
          bValue = String(bValue || "").toLowerCase();
        }

        if (aValue < bValue) return sortDirection === "asc" ? -1 : 1;
        if (aValue > bValue) return sortDirection === "asc" ? 1 : -1;
        return 0;
      });
    }

    // Calculate pagination
    const totalPages = Math.ceil(filtered.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedData = filtered.slice(startIndex, startIndex + itemsPerPage);

    return { filteredData: filtered, paginatedData, totalPages };
  }, [
    enrichedPlans,
    statusFilter,
    searchQuery,
    sortField,
    sortDirection,
    currentPage,
    itemsPerPage,
  ]);

  // Optimized handlers with useCallback
  const handleViewDetails = useCallback(
    (id: string) => {
      navigate(`/dashboard/treatment-plans/view/${id}`);
    },
    [navigate]
  );

  const handleDeleteConfirm = useCallback(() => {
    if (confirmDeleteId) {
      toast({
        title: "Treatment plan deleted",
        description: "The treatment plan has been successfully deleted.",
      });
      setConfirmDeleteId(null);
      refetch();
    }
  }, [confirmDeleteId, toast, refetch]);

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      React.startTransition(() => {
        setSearchQuery(e.target.value);
        setCurrentPage(1); // Reset to first page when searching
      });
    },
    []
  );

  const handleStatusFilterChange = useCallback((value: string) => {
    React.startTransition(() => {
      setStatusFilter(value);
      setCurrentPage(1); // Reset to first page when filtering
    });
  }, []);

  const handleSort = useCallback(
    (field: SortField) => {
      React.startTransition(() => {
        if (sortField === field) {
          setSortDirection(sortDirection === "asc" ? "desc" : "asc");
        } else {
          setSortField(field);
          setSortDirection("asc");
        }
      });
    },
    [sortField, sortDirection]
  );

  const handlePageChange = useCallback((page: number) => {
    React.startTransition(() => {
      setCurrentPage(page);
    });
  }, []);

  const handleItemsPerPageChange = useCallback((newItemsPerPage: number) => {
    React.startTransition(() => {
      setItemsPerPage(newItemsPerPage);
      setCurrentPage(1); // Reset to first page when changing items per page
    });
  }, []);

  const isLoadingData = isLoading || isEnriching;

  return (
    <div className="container p-4 mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary">
            Treatment Plans
          </h1>
          <p className="text-muted-foreground">
            Manage and monitor patient treatment plans
          </p>
        </div>
        <Button
          onClick={() => navigate("/dashboard/treatment-plans/new")}
          className="mt-4 md:mt-0"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Treatment Plan
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by patient name or TB code..."
            className="pl-9"
            value={searchQuery}
            onChange={handleSearchChange}
          />
        </div>
        <Select value={statusFilter} onValueChange={handleStatusFilterChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="Ongoing">Ongoing</SelectItem>
            <SelectItem value="Completed">Completed</SelectItem>
            <SelectItem value="Abandoned">Abandoned</SelectItem>
            <SelectItem value="Failed">Failed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Data Table */}
      <Card>
        <CardContent className="p-0">
          {isLoadingData ? (
            <DataTableSkeleton />
          ) : error ? (
            <div className="p-6">
              <div className="bg-destructive/10 text-destructive p-4 rounded-md flex items-start">
                <AlertCircle className="h-5 w-5 mr-2 mt-0.5" />
                <div>
                  <p className="font-semibold">Error loading treatment plans</p>
                  <p>
                    Please try again or contact support if the problem persists.
                  </p>
                </div>
              </div>
            </div>
          ) : filteredData.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-muted-foreground">
                <h3 className="text-lg font-medium">
                  No treatment plans found
                </h3>
                <p className="mb-6">
                  {enrichedPlans.length === 0
                    ? "Get started by creating a new treatment plan"
                    : "Try adjusting your search or filter criteria"}
                </p>
                {enrichedPlans.length === 0 && (
                  <Button
                    onClick={() => navigate("/dashboard/treatment-plans/new")}
                    variant="outline"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Create Treatment Plan
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHeader
                      field="patientName"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      Patient
                    </SortableHeader>
                    <SortableHeader
                      field="regimenName"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      Regimen
                    </SortableHeader>
                    <SortableHeader
                      field="status"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      Status
                    </SortableHeader>
                    <SortableHeader
                      field="progress"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      Progress
                    </SortableHeader>
                    <SortableHeader
                      field="start_date"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      Start Date
                    </SortableHeader>
                    <SortableHeader
                      field="end_date"
                      sortField={sortField}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                    >
                      End Date
                    </SortableHeader>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedData.map((plan) => (
                    <TableRow key={plan.id} className="hover:bg-muted/50">
                      <TableCell className="font-medium">
                        {plan.patientName}
                      </TableCell>
                      <TableCell>{plan.regimenName}</TableCell>
                      <TableCell>
                        <StatusBadge status={plan.status} />
                      </TableCell>
                      <TableCell>
                        <ProgressIndicator plan={plan} />
                      </TableCell>
                      <TableCell>{plan.start_date_str}</TableCell>
                      <TableCell>{plan.end_date_str}</TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuPortal>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuItem
                                onClick={() => handleViewDetails(plan.id)}
                              >
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenuPortal>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <DataTablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredData.length}
                itemsPerPage={itemsPerPage}
                onPageChange={handlePageChange}
                onItemsPerPageChange={handleItemsPerPageChange}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!confirmDeleteId}
        onOpenChange={() => setConfirmDeleteId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. This will permanently delete the
              treatment plan and all associated data.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteConfirm}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default TreatmentPlanListPage;
