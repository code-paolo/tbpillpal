import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Timestamp, DocumentReference, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  labResultsService,
  LabResult,
  LabTestType,
} from "../lab-results-service";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  Eye,
  Search,
  Filter,
  PlusCircle,
  Calendar,
  AlertCircle,
} from "lucide-react";

interface LabResultsListProps {
  patientId?: string;
  tbCode?: string;
  testType?: LabTestType;
  showCreateButton?: boolean;
  onCreateClick?: () => void;
  onRowClick?: (labResult: LabResult & { id: string }) => void;
}

export function LabResultsList({
  patientId,
  tbCode,
  testType,
  showCreateButton = true,
  onCreateClick,
  onRowClick,
}: LabResultsListProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Fetch lab results based on provided props
  const fetchLabResults = async () => {
    try {
      if (patientId) {
        if (testType && typeFilter === "all") {
          const patientRef = doc(db, "patients", patientId);
          return await labResultsService.getLabResultsByTestType(
            patientId,
            testType
          );
        } else {
          return await labResultsService.getLabResultsByPatient(patientId);
        }
      } else if (tbCode) {
        return await labResultsService.getLabResultsByTbCode(tbCode);
      }
      return [];
    } catch (error) {
      console.error("Error fetching lab results:", error);
      throw error;
    }
  };

  const {
    data: labResults = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["labResults", patientId, tbCode, testType, typeFilter],
    queryFn: fetchLabResults,
  });

  // Filter and sort lab results
  const filteredResults = labResults
    .filter((result: any) => {
      // Apply test type filter
      if (typeFilter !== "all" && result.test_type !== typeFilter) {
        return false;
      }

      // Apply search filter (search in result or tested_by)
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return (
          result.result?.toLowerCase().includes(query) ||
          result.tested_by?.toLowerCase().includes(query)
        );
      }

      return true;
    })
    .sort((a: any, b: any) => {
      // Sort by test date
      const dateA =
        a.test_date instanceof Timestamp ? a.test_date.toDate().getTime() : 0;
      const dateB =
        b.test_date instanceof Timestamp ? b.test_date.toDate().getTime() : 0;
      return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
    });

  // Function to render test type badge
  const renderTestTypeBadge = (type: LabTestType) => {
    switch (type) {
      case "Sputum":
        return <Badge variant="default">Sputum</Badge>;
      case "GeneXpert":
        return <Badge variant="secondary">GeneXpert</Badge>;
      case "LFT":
        return <Badge variant="outline">LFT</Badge>;
      case "CBC":
        return (
          <Badge className="bg-blue-100 text-blue-700 border-blue-200">
            CBC
          </Badge>
        );
      case "HIV":
        return (
          <Badge className="bg-purple-100 text-purple-700 border-purple-200">
            HIV
          </Badge>
        );
      default:
        return <Badge variant="outline">{type}</Badge>;
    }
  };

  // Function to render result with highlighting for critical values
  const renderResult = (result: string) => {
    const isCritical = isCriticalResult(result);

    if (isCritical) {
      return (
        <div className="flex items-center">
          <AlertCircle className="h-4 w-4 text-destructive mr-1.5" />
          <span className="font-medium text-destructive">{result}</span>
        </div>
      );
    }

    return <span>{result}</span>;
  };

  // Helper function to check if a result is critical
  const isCriticalResult = (result: string) => {
    const criticalKeywords = ["positive", "abnormal", "critical", "detected"];
    return criticalKeywords.some((kw) => result?.toLowerCase().includes(kw));
  };

  // Function to render date
  const formatDate = (date: Timestamp | Date | undefined) => {
    if (!date) return "Unknown date";
    const dateObj = date instanceof Timestamp ? date.toDate() : date;
    return format(dateObj, "MMM d, yyyy");
  };

  // Handle row click
  const handleRowClick = (labResult: LabResult & { id: string }) => {
    if (onRowClick) {
      onRowClick(labResult);
    } else if (labResult.id) {
      navigate(`/dashboard/lab-results/${labResult.id}`);
    }
  };

  // Handle create button click
  const handleCreateClick = () => {
    if (onCreateClick) {
      onCreateClick();
    } else {
      navigate("/dashboard/lab-results/new");
    }
  };

  // Toggle sort order
  const toggleSortOrder = () => {
    setSortOrder(sortOrder === "asc" ? "desc" : "asc");
  };

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Lab Results</span>
          {showCreateButton && (
            <Button onClick={handleCreateClick} size="sm">
              <PlusCircle className="h-4 w-4 mr-2" />
              Add Lab Result
            </Button>
          )}
        </CardTitle>
        <CardDescription>
          View laboratory test results and diagnostics
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search results..."
                className="pl-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select
                value={typeFilter}
                onValueChange={(value) => setTypeFilter(value)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by test type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Tests</SelectItem>
                  <SelectItem value="Sputum">Sputum</SelectItem>
                  <SelectItem value="GeneXpert">GeneXpert</SelectItem>
                  <SelectItem value="LFT">LFT</SelectItem>
                  <SelectItem value="CBC">CBC</SelectItem>
                  <SelectItem value="HIV">HIV</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, index) => (
                <div key={index} className="flex flex-col gap-1">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-4 text-center text-destructive">
              Error loading lab results. Please try again.
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No lab results found.
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Test Type</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead
                      className="cursor-pointer hover:text-primary"
                      onClick={toggleSortOrder}
                    >
                      Test Date {sortOrder === "asc" ? "↑" : "↓"}
                    </TableHead>
                    <TableHead>Tested By</TableHead>
                    <TableHead>Medical Technologist</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredResults.map((result) => (
                    <TableRow
                      key={result.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleRowClick(result)}
                    >
                      <TableCell>
                        {renderTestTypeBadge(result.test_type as LabTestType)}
                      </TableCell>
                      <TableCell>{renderResult(result.result)}</TableCell>
                      <TableCell>{formatDate(result.test_date)}</TableCell>
                      <TableCell>{result.tested_by}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="font-medium">
                            {(result as any).medical_technologist_name ||
                              "Not specified"}
                          </div>
                          <div className="text-muted-foreground text-xs">
                            License:{" "}
                            {(result as any).medical_technologist_license ||
                              "N/A"}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowClick(result);
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-between">
        <div className="text-sm text-muted-foreground">
          {filteredResults.length}{" "}
          {filteredResults.length === 1 ? "result" : "results"} found
        </div>
      </CardFooter>
    </Card>
  );
}
