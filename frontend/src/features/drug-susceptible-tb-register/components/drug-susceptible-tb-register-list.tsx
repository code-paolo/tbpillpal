import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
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
import { DatePicker } from "@/components/ui/date-picker";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  FileText,
  Pencil,
  Search,
  Download,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { tbRegisterService } from "../services/tb-register-service";
import { DrugSusceptibleTbRegisterData } from "../drug-susceptible-tb-register-schema";
import { saveAs } from "file-saver";
import { format, parseISO } from "date-fns";

export function DrugSusceptibleTbRegisterList() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [registers, setRegisters] = useState<DrugSusceptibleTbRegisterData[]>(
    []
  );
  const [filteredRegisters, setFilteredRegisters] = useState<
    DrugSusceptibleTbRegisterData[]
  >([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [registerToDelete, setRegisterToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filters
  const [nameFilter, setNameFilter] = useState("");
  const [tbCaseFilter, setTbCaseFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("");
  const [fromDateFilter, setFromDateFilter] = useState<Date | undefined>(
    undefined
  );
  const [toDateFilter, setToDateFilter] = useState<Date | undefined>(undefined);

  // Load registers on component mount
  useEffect(() => {
    loadRegisters();
  }, []);

  // Filter registers when filter values change
  useEffect(() => {
    applyFilters();
  }, [
    registers,
    nameFilter,
    tbCaseFilter,
    outcomeFilter,
    fromDateFilter,
    toDateFilter,
  ]);

  // Update pagination when filtered registers change
  useEffect(() => {
    setTotalPages(Math.ceil(filteredRegisters.length / pageSize));
    setPage(1); // Reset to first page when filters change
  }, [filteredRegisters, pageSize]);

  const loadRegisters = async () => {
    setLoading(true);
    try {
      const data = await tbRegisterService.getAllTbRegisters();
      setRegisters(data);
      setFilteredRegisters(data);
    } catch (error) {
      console.error("Error loading TB registers:", error);
      toast({
        title: "Error",
        description: "Failed to load TB registers",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...registers];

    // Apply name filter
    if (nameFilter) {
      filtered = filtered.filter((register) => {
        const fullName = `${register.demographics?.first_name || ""} ${
          register.demographics?.last_name || ""
        }`.toLowerCase();
        return fullName.includes(nameFilter.toLowerCase());
      });
    }

    // Apply TB case number filter
    if (tbCaseFilter) {
      filtered = filtered.filter((register) =>
        (register.tb_case_number || "")
          .toLowerCase()
          .includes(tbCaseFilter.toLowerCase())
      );
    }

    // Apply outcome filter
    if (outcomeFilter) {
      filtered = filtered.filter(
        (register) => register.treatment_outcome?.outcome === outcomeFilter
      );
    }

    // Apply date range filter
    if (fromDateFilter) {
      filtered = filtered.filter(
        (register) =>
          register.treatment_details?.treatment_start_date &&
          new Date(register.treatment_details.treatment_start_date) >=
            fromDateFilter
      );
    }

    if (toDateFilter) {
      const nextDay = new Date(toDateFilter);
      nextDay.setDate(nextDay.getDate() + 1);
      filtered = filtered.filter(
        (register) =>
          register.treatment_details?.treatment_start_date &&
          new Date(register.treatment_details.treatment_start_date) < nextDay
      );
    }

    setFilteredRegisters(filtered);
  };

  const resetFilters = () => {
    setNameFilter("");
    setTbCaseFilter("");
    setOutcomeFilter("");
    setFromDateFilter(undefined);
    setToDateFilter(undefined);
  };

  const handleNewRegister = () => {
    navigate("/drug-susceptible-tb-register/new");
  };

  const handleEditRegister = (id: string) => {
    navigate(`/drug-susceptible-tb-register/edit/${id}`);
  };

  const handleViewRegister = (id: string) => {
    navigate(`/drug-susceptible-tb-register/view/${id}`);
  };

  const confirmDelete = (id: string) => {
    setRegisterToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleDeleteRegister = async () => {
    if (!registerToDelete) return;

    setIsDeleting(true);
    try {
      await tbRegisterService.deleteTbRegister(registerToDelete);
      setRegisters(
        registers.filter((register) => register.id !== registerToDelete)
      );
      toast({
        title: "Register deleted",
        description: "The TB register entry has been successfully deleted",
      });
    } catch (error) {
      console.error("Error deleting TB register:", error);
      toast({
        title: "Error",
        description: "Failed to delete the TB register entry",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setRegisterToDelete(null);
    }
  };

  const exportToCSV = async () => {
    try {
      // Format the filtered registers into CSV
      const headers = [
        "TB Case Number",
        "Patient Name",
        "Age",
        "Sex",
        "Registration Date",
        "Type of Patient",
        "Site of Disease",
        "Treatment Regimen",
        "Treatment Start Date",
        "Treatment Outcome",
        "Outcome Date",
      ].join(",");

      const rows = filteredRegisters.map((register) => {
        const fullName = `${register.demographics?.first_name || ""} ${
          register.demographics?.last_name || ""
        }`;

        return [
          `"${register.tb_case_number || ""}"`,
          `"${fullName}"`,
          register.demographics?.age || "",
          register.demographics?.sex || "",
          register.notification_date
            ? format(new Date(register.notification_date), "yyyy-MM-dd")
            : "",
          register.classification?.patient_type || "",
          register.classification?.site_of_disease || "",
          register.treatment_details?.regimen || "",
          register.treatment_details?.treatment_start_date
            ? format(
                new Date(register.treatment_details.treatment_start_date),
                "yyyy-MM-dd"
              )
            : "",
          register.treatment_outcome?.outcome || "",
          register.treatment_outcome?.outcome_date
            ? format(
                new Date(register.treatment_outcome.outcome_date),
                "yyyy-MM-dd"
              )
            : "",
        ].join(",");
      });

      // Combine headers and rows
      const csvContent = [headers, ...rows].join("\n");

      // Create blob and download
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
      saveAs(
        blob,
        `drug-susceptible-tb-register-${format(new Date(), "yyyy-MM-dd")}.csv`
      );

      toast({
        title: "Export successful",
        description: "The TB register data has been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export failed",
        description: "Failed to export TB register data to CSV",
        variant: "destructive",
      });
    }
  };

  // Calculate registers for the current page
  const getCurrentPageRegisters = () => {
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredRegisters.slice(startIndex, endIndex);
  };

  const getOutcomeBadge = (outcome?: string) => {
    if (!outcome) return <Badge className="bg-gray-500">Ongoing</Badge>;

    switch (outcome) {
      case "Cured":
      case "Completed":
        return <Badge className="bg-green-500">{outcome}</Badge>;
      case "Failed":
      case "Died":
        return <Badge className="bg-red-500">{outcome}</Badge>;
      case "Lost to Follow-up":
        return <Badge className="bg-yellow-500">Lost to Follow-up</Badge>;
      case "Not Evaluated":
        return <Badge className="bg-gray-500">Not Evaluated</Badge>;
      default:
        return <Badge className="bg-blue-500">{outcome}</Badge>;
    }
  };

  const getPatientName = (register: DrugSusceptibleTbRegisterData) => {
    return `${register.demographics?.first_name || ""} ${
      register.demographics?.middle_name
        ? register.demographics.middle_name[0] + ". "
        : ""
    }${register.demographics?.last_name || ""}`;
  };

  return (
    <div className="container mx-auto py-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Drug-Susceptible TB Register</CardTitle>
          <Button onClick={handleNewRegister}>
            <PlusCircle className="mr-2 h-4 w-4" />
            New Register Entry
          </Button>
        </CardHeader>

        <CardContent>
          {/* Filters */}
          <div className="mb-6 space-y-4">
            <h3 className="text-lg font-medium">Filters</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nameFilter">Patient Name</Label>
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="nameFilter"
                    placeholder="Search by name"
                    className="pl-8"
                    value={nameFilter}
                    onChange={(e) => setNameFilter(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tbCaseFilter">TB Case Number</Label>
                <Input
                  id="tbCaseFilter"
                  placeholder="Search by case #"
                  value={tbCaseFilter}
                  onChange={(e) => setTbCaseFilter(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="outcomeFilter">Treatment Outcome</Label>
                <Select value={outcomeFilter} onValueChange={setOutcomeFilter}>
                  <SelectTrigger id="outcomeFilter">
                    <SelectValue placeholder="All outcomes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All outcomes</SelectItem>
                    <SelectItem value="Cured">Cured</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Failed">Failed</SelectItem>
                    <SelectItem value="Died">Died</SelectItem>
                    <SelectItem value="Lost to Follow-up">
                      Lost to Follow-up
                    </SelectItem>
                    <SelectItem value="Not Evaluated">Not Evaluated</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>From Date</Label>
                <DatePicker date={fromDateFilter} setDate={setFromDateFilter} />
              </div>

              <div className="space-y-2">
                <Label>To Date</Label>
                <DatePicker date={toDateFilter} setDate={setToDateFilter} />
              </div>
            </div>

            <div className="flex justify-between items-center">
              <Button variant="outline" onClick={resetFilters}>
                Reset Filters
              </Button>

              <Button variant="outline" onClick={exportToCSV}>
                <Download className="mr-2 h-4 w-4" />
                Export to CSV
              </Button>
            </div>
          </div>

          {/* Loading state */}
          {loading ? (
            <div className="flex justify-center items-center p-12">
              <AlertCircle className="h-8 w-8 animate-pulse text-blue-500" />
              <span className="ml-2">Loading register entries...</span>
            </div>
          ) : (
            <>
              {/* Results table */}
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>TB Case Number</TableHead>
                      <TableHead>Patient Name</TableHead>
                      <TableHead>Registration Date</TableHead>
                      <TableHead>Type of Patient</TableHead>
                      <TableHead>Treatment Outcome</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getCurrentPageRegisters().length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-6 text-muted-foreground"
                        >
                          No register entries found
                        </TableCell>
                      </TableRow>
                    ) : (
                      getCurrentPageRegisters().map((register) => (
                        <TableRow key={register.id}>
                          <TableCell className="font-medium">
                            {register.tb_case_number || "N/A"}
                          </TableCell>
                          <TableCell>{getPatientName(register)}</TableCell>
                          <TableCell>
                            {register.notification_date
                              ? format(
                                  new Date(register.notification_date),
                                  "MMM d, yyyy"
                                )
                              : "N/A"}
                          </TableCell>
                          <TableCell>
                            {register.classification?.patient_type || "N/A"}
                          </TableCell>
                          <TableCell>
                            {getOutcomeBadge(
                              register.treatment_outcome?.outcome
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleViewRegister(register.id!)}
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEditRegister(register.id!)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => confirmDelete(register.id!)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-end space-x-2 py-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page > 1 ? page - 1 : 1)}
                    disabled={page === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="sr-only">Previous Page</span>
                  </Button>
                  <div className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPage(page < totalPages ? page + 1 : totalPages)
                    }
                    disabled={page === totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span className="sr-only">Next Page</span>
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <p className="py-4">
            Are you sure you want to delete this TB register entry? This action
            cannot be undone.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteRegister}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
