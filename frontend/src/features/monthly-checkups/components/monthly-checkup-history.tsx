import { useState, useEffect } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Scale,
  AlertTriangle,
  Info,
  Search,
  Filter,
  X,
  Download,
  ArrowDownUp,
} from "lucide-react";

interface CheckupHistoryProps {
  checkups: any[]; // Consider defining a specific type for checkups
  isLoading: boolean;
  patientName?: string;
  patientTbCode?: string;
  onViewCheckup: (checkup: any) => void;
}

export function MonthlyCheckupHistory({
  checkups,
  isLoading,
  patientName,
  patientTbCode,
  onViewCheckup,
}: CheckupHistoryProps) {
  const [dateFilter, setDateFilter] = useState<
    "all" | "3months" | "6months" | "year"
  >("3months");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [showFilters, setShowFilters] = useState(false);
  const [filteredCheckups, setFilteredCheckups] = useState<any[]>([]);

  // Apply filters and sorting
  useEffect(() => {
    if (!checkups) {
      setFilteredCheckups([]);
      return;
    }

    let filtered = [...checkups];

    // Date filtering
    if (dateFilter !== "all") {
      const cutoffDate = new Date();
      if (dateFilter === "3months")
        cutoffDate.setMonth(cutoffDate.getMonth() - 3);
      else if (dateFilter === "6months")
        cutoffDate.setMonth(cutoffDate.getMonth() - 6);
      else if (dateFilter === "year")
        cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
      filtered = filtered.filter(
        (checkup) => new Date(checkup.checkup_date) >= cutoffDate
      );
    }

    // Text search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((checkup) => {
        return (
          (checkup.symptom_review &&
            checkup.symptom_review.toLowerCase().includes(query)) ||
          (checkup.side_effects &&
            checkup.side_effects.toLowerCase().includes(query)) ||
          (checkup.labs_requested &&
            checkup.labs_requested.toLowerCase().includes(query)) ||
          (checkup.followup_plan &&
            checkup.followup_plan.toLowerCase().includes(query)) ||
          (checkup.notes && checkup.notes.toLowerCase().includes(query))
        );
      });
    }

    // Sort by date
    filtered.sort((a, b) => {
      const dateA = new Date(a.checkup_date).getTime();
      const dateB = new Date(b.checkup_date).getTime();
      return sortOrder === "asc" ? dateA - dateB : dateB - dateA;
    });

    setFilteredCheckups(filtered);
  }, [checkups, dateFilter, searchQuery, sortOrder]);

  // Export to CSV function
  const exportToCsv = () => {
    if (!filteredCheckups.length) return;
    const headers = [
      "Date",
      "Weight (kg)",
      "Status",
      "Symptoms",
      "Side Effects",
      "Adherence",
      "Labs Requested",
      "Follow-up Plan",
    ].join(",");
    const rows = filteredCheckups.map((checkup) =>
      [
        format(checkup.checkup_date, "yyyy-MM-dd"),
        checkup.weight,
        checkup.status || "Pending",
        `"${checkup.symptom_review || ""}"`,
        `"${checkup.side_effects || ""}"`,
        `"${checkup.adherence_check || ""}"`,
        `"${checkup.labs_requested || ""}"`,
        `"${checkup.followup_plan || ""}"`,
      ].join(",")
    );
    const csv = [headers, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.setAttribute("hidden", "");
    a.setAttribute("href", url);
    a.setAttribute(
      "download",
      `checkup-history-${patientTbCode || "patient"}-${format(
        new Date(),
        "yyyy-MM-dd"
      )}.csv`
    );
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
          <div>
            <CardTitle>Checkup History</CardTitle>
            <CardDescription>
              {patientName
                ? `View checkup history for ${patientName} (${
                    patientTbCode || ""
                  })`
                : "Select a patient in the 'Record Checkup' tab to view their history"}
            </CardDescription>
          </div>

          {patientName && checkups && checkups.length > 0 && (
            <div className="flex items-center space-x-2 mt-4 md:mt-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter className="h-4 w-4 mr-2" /> Filter{" "}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                }
              >
                <ArrowDownUp className="h-4 w-4 mr-2" /> Sort (
                {sortOrder === "asc" ? "Oldest First" : "Newest First"})
              </Button>
              <Button variant="outline" size="sm" onClick={exportToCsv}>
                <Download className="h-4 w-4 mr-2" /> Export
              </Button>
            </div>
          )}
        </div>

        {/* Filter Panel */}
        {showFilters && patientName && (
          <div className="mt-4 p-4 border rounded-lg bg-gray-50">
            <div className="flex flex-col space-y-4 md:flex-row md:items-center md:space-y-0 md:space-x-4">
              <div className="flex-1">
                <Label className="text-sm mb-1.5 block">Time Period</Label>
                <Select
                  value={dateFilter}
                  onValueChange={(
                    value: "all" | "3months" | "6months" | "year"
                  ) => setDateFilter(value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select time period" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="3months">Last 3 Months</SelectItem>
                    <SelectItem value="6months">Last 6 Months</SelectItem>
                    <SelectItem value="year">Last Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <Label className="text-sm mb-1.5 block">Search Records</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
                  <Input
                    type="text"
                    placeholder="Search symptoms, side effects, etc."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-2.5 text-gray-500 hover:text-gray-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <div className="md:self-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFilter("3months");
                    setSearchQuery("");
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent>
        {!patientName ? (
          <div className="text-center p-4">
            <Info className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
            <p>
              Select a patient in the 'Record Checkup' tab to view their
              history.
            </p>
          </div>
        ) : isLoading ? (
          <div className="text-center p-4">
            <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
            <p>Loading checkup history...</p>
          </div>
        ) : filteredCheckups.length === 0 ? (
          <div className="text-center p-8 border rounded-lg bg-gray-50">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500 mb-2" />
            <h3 className="font-medium text-lg">No checkup records found</h3>
            <p className="text-muted-foreground mt-1">
              {checkups && checkups.length > 0
                ? "No records match your current filters."
                : "This patient doesn't have any checkup records yet."}
            </p>
            {checkups && checkups.length > 0 && (
              <Button
                variant="outline"
                onClick={() => {
                  setDateFilter("all");
                  setSearchQuery("");
                }}
                className="mt-4"
              >
                Show All Records
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCheckups.map((checkup) => (
              <div
                key={checkup.id}
                className="p-5 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => onViewCheckup(checkup)}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-4">
                  <div className="flex items-center mb-2 md:mb-0">
                    <Calendar className="h-5 w-5 text-primary mr-2" />
                    <h3 className="font-medium text-lg">
                      {format(checkup.checkup_date, "MMMM d, yyyy")}
                    </h3>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Badge
                      className={`${
                        checkup.status === "Pending"
                          ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          : checkup.status === "Completed"
                          ? "bg-green-100 text-green-800 hover:bg-green-200"
                          : "bg-blue-100 text-blue-800 hover:bg-blue-200"
                      }`}
                      variant="outline"
                    >
                      {checkup.status || "Pending"}
                    </Badge>
                    <div className="flex items-center px-3 py-1 bg-gray-100 rounded-full">
                      <Scale className="h-4 w-4 mr-1 text-muted-foreground" />
                      <span className="font-medium">{checkup.weight} kg</span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  {checkup.symptom_review && (
                    <div className="flex space-x-2">
                      <div className="flex-shrink-0 w-24 font-medium">
                        Symptoms:
                      </div>
                      <div className="text-muted-foreground flex-1">
                        {checkup.symptom_review}
                      </div>
                    </div>
                  )}
                  {checkup.side_effects && (
                    <div className="flex space-x-2">
                      <div className="flex-shrink-0 w-24 font-medium">
                        Side Effects:
                      </div>
                      <div className="text-muted-foreground flex-1">
                        {checkup.side_effects}
                      </div>
                    </div>
                  )}
                  {checkup.adherence_check && (
                    <div className="flex space-x-2">
                      <div className="flex-shrink-0 w-24 font-medium">
                        Adherence:
                      </div>
                      <div className="text-muted-foreground flex-1">
                        {checkup.adherence_check}
                      </div>
                    </div>
                  )}
                  {checkup.labs_requested && (
                    <div className="flex space-x-2">
                      <div className="flex-shrink-0 w-24 font-medium">
                        Labs:
                      </div>
                      <div className="text-muted-foreground flex-1">
                        {checkup.labs_requested}
                      </div>
                    </div>
                  )}
                </div>
                {checkup.followup_plan && (
                  <div className="mt-4 pt-4 border-t">
                    <div className="flex space-x-2">
                      <div className="flex-shrink-0 w-24 font-medium">
                        Follow-up:
                      </div>
                      <div className="text-muted-foreground flex-1">
                        {checkup.followup_plan}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <CardFooter className="flex justify-between border-t pt-6">
        <div className="text-sm text-muted-foreground">
          {filteredCheckups.length > 0 ? (
            <span>
              {filteredCheckups.length} of {checkups?.length || 0} checkups{" "}
              {(dateFilter !== "all" || searchQuery) && " (filtered)"}
            </span>
          ) : (
            ""
          )}
        </div>
        {checkups && checkups.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDateFilter("all");
              setSearchQuery("");
            }}
            disabled={dateFilter === "all" && !searchQuery}
          >
            Clear Filters
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
