import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Timestamp } from "firebase/firestore";
import { useAdverseReactions } from "../use-adverse-reactions";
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
import { AdverseReaction } from "../adverse-reaction-service";
import { AlertTriangle, Eye, Search, Filter, PlusCircle } from "lucide-react";

interface AdverseReactionListProps {
  patientId?: string;
  tbCode?: string;
  showCreateButton?: boolean;
  onCreateClick?: () => void;
  onRowClick?: (reaction: AdverseReaction) => void;
}

export function AdverseReactionList({
  patientId,
  tbCode,
  showCreateButton = true,
  onCreateClick,
  onRowClick,
}: AdverseReactionListProps) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [sortField, setSortField] = useState<"reported_at" | "severity">(
    "reported_at"
  );

  const { getByPatient, getByTbCode } = useAdverseReactions();

  const {
    data: reactions,
    isLoading,
    error,
  } = patientId
    ? getByPatient(patientId)
    : tbCode
    ? getByTbCode(tbCode)
    : { data: [], isLoading: false, error: null };

  // Filter and sort reactions
  const filteredReactions = reactions
    ? reactions
        .filter((reaction) => {
          // Apply severity filter
          if (
            severityFilter !== "all" &&
            reaction.severity !== severityFilter
          ) {
            return false;
          }

          // Apply search filter (search in medication name and description)
          if (searchQuery) {
            const query = searchQuery.toLowerCase();
            return (
              reaction.medication_name?.toLowerCase().includes(query) ||
              reaction.reaction_description?.toLowerCase().includes(query)
            );
          }

          return true;
        })
        .sort((a, b) => {
          // Sort by selected field
          if (sortField === "severity") {
            const severityOrder = { Severe: 3, Moderate: 2, Mild: 1 };
            const valueA =
              severityOrder[a.severity as keyof typeof severityOrder] || 0;
            const valueB =
              severityOrder[b.severity as keyof typeof severityOrder] || 0;
            return sortOrder === "asc" ? valueA - valueB : valueB - valueA;
          } else {
            // Sort by date
            const dateA =
              a.reported_at instanceof Timestamp
                ? a.reported_at.toDate().getTime()
                : 0;
            const dateB =
              b.reported_at instanceof Timestamp
                ? b.reported_at.toDate().getTime()
                : 0;
            return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
          }
        })
    : [];

  // Function to render severity badge
  const renderSeverityBadge = (severity: string) => {
    switch (severity) {
      case "Severe":
        return (
          <Badge variant="destructive" className="flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" />
            Severe
          </Badge>
        );
      case "Moderate":
        return <Badge variant="warning">Moderate</Badge>;
      case "Mild":
        return <Badge variant="outline">Mild</Badge>;
      default:
        return <Badge variant="secondary">{severity}</Badge>;
    }
  };

  // Function to render date
  const formatDate = (date: Timestamp | Date | undefined) => {
    if (!date) return "Unknown date";
    const dateObj = date instanceof Timestamp ? date.toDate() : date;
    return format(dateObj, "MMM d, yyyy");
  };

  // Handle row click
  const handleRowClick = (reaction: AdverseReaction) => {
    if (onRowClick) {
      onRowClick(reaction);
    } else if (reaction.id) {
      navigate(`/dashboard/adverse-reactions/${reaction.id}`);
    }
  };

  // Handle create button click
  const handleCreateClick = () => {
    if (onCreateClick) {
      onCreateClick();
    } else {
      navigate("/dashboard/adverse-reactions/new");
    }
  };

  // Toggle sort order
  const toggleSortOrder = (field: "reported_at" | "severity") => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Adverse Reactions</span>
          {showCreateButton && (
            <Button onClick={handleCreateClick} size="sm">
              <PlusCircle className="h-4 w-4 mr-2" />
              Add Reaction
            </Button>
          )}
        </CardTitle>
        <CardDescription>
          Track and manage medication adverse reactions
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search reactions..."
                className="pl-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select
                value={severityFilter}
                onValueChange={(value) => setSeverityFilter(value)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by severity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Severities</SelectItem>
                  <SelectItem value="Severe">Severe</SelectItem>
                  <SelectItem value="Moderate">Moderate</SelectItem>
                  <SelectItem value="Mild">Mild</SelectItem>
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
              Error loading adverse reactions. Please try again.
            </div>
          ) : filteredReactions.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              No adverse reactions found.
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Medication</TableHead>
                    <TableHead>Reaction</TableHead>
                    <TableHead
                      className="cursor-pointer hover:text-primary"
                      onClick={() => toggleSortOrder("severity")}
                    >
                      Severity{" "}
                      {sortField === "severity" &&
                        (sortOrder === "asc" ? "↑" : "↓")}
                    </TableHead>
                    <TableHead
                      className="cursor-pointer hover:text-primary"
                      onClick={() => toggleSortOrder("reported_at")}
                    >
                      Reported Date{" "}
                      {sortField === "reported_at" &&
                        (sortOrder === "asc" ? "↑" : "↓")}
                    </TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReactions.map((reaction) => (
                    <TableRow
                      key={reaction.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleRowClick(reaction)}
                    >
                      <TableCell className="font-medium">
                        {reaction.medication_name}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">
                        {reaction.reaction_description}
                      </TableCell>
                      <TableCell>
                        {renderSeverityBadge(reaction.severity)}
                      </TableCell>
                      <TableCell>{formatDate(reaction.reported_at)}</TableCell>
                      <TableCell>
                        {reaction.resolved ? (
                          <Badge
                            variant="outline"
                            className="bg-green-50 text-green-600 border-green-200"
                          >
                            Resolved
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Active</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowClick(reaction);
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
          {filteredReactions.length}{" "}
          {filteredReactions.length === 1 ? "reaction" : "reactions"} found
        </div>
      </CardFooter>
    </Card>
  );
}
