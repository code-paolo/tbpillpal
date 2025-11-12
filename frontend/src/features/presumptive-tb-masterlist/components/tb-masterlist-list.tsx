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
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import {
  PresumptiveTbMasterlistEntry,
  presumptiveTbMasterlistService,
} from "../services/presumptive-tb-masterlist-service";
import { saveAs } from "file-saver";

export function TbMasterlistList() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<PresumptiveTbMasterlistEntry[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<
    PresumptiveTbMasterlistEntry[]
  >([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filters
  const [nameFilter, setNameFilter] = useState("");
  const [diagnosisFilter, setDiagnosisFilter] = useState("");
  const [fromDateFilter, setFromDateFilter] = useState<Date | undefined>(
    undefined
  );
  const [toDateFilter, setToDateFilter] = useState<Date | undefined>(undefined);

  // Load records on component mount
  useEffect(() => {
    loadRecords();
  }, []);

  // Filter records when filter values change
  useEffect(() => {
    applyFilters();
  }, [records, nameFilter, diagnosisFilter, fromDateFilter, toDateFilter]);

  // Update pagination when filtered records change
  useEffect(() => {
    setTotalPages(Math.ceil(filteredRecords.length / pageSize));
    setPage(1); // Reset to first page when filters change
  }, [filteredRecords, pageSize]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const data =
        await presumptiveTbMasterlistService.getAllPresumptiveTBRecords();
      setRecords(data);
      setFilteredRecords(data);
    } catch (error) {
      console.error("Error loading TB masterlist records:", error);
      toast({
        title: "Error",
        description: "Failed to load TB masterlist records",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...records];

    // Apply name filter
    if (nameFilter) {
      filtered = filtered.filter((record) =>
        record.patient_name.toLowerCase().includes(nameFilter.toLowerCase())
      );
    }

    // Apply diagnosis filter
    if (diagnosisFilter && diagnosisFilter !== "all") {
      filtered = filtered.filter(
        (record) => record.final_diagnosis === diagnosisFilter
      );
    }

    // Apply date range filter
    if (fromDateFilter) {
      filtered = filtered.filter(
        (record) => record.screening_date >= fromDateFilter
      );
    }

    if (toDateFilter) {
      const nextDay = new Date(toDateFilter);
      nextDay.setDate(nextDay.getDate() + 1);
      filtered = filtered.filter((record) => record.screening_date < nextDay);
    }

    setFilteredRecords(filtered);
  };

  const resetFilters = () => {
    setNameFilter("");
    setDiagnosisFilter("all");
    setFromDateFilter(undefined);
    setToDateFilter(undefined);
  };

  const handleNewRecord = () => {
    navigate("/presumptive-tb-masterlist/new");
  };

  const handleEditRecord = (id: string) => {
    navigate(`/presumptive-tb-masterlist/edit/${id}`);
  };

  const handleViewRecord = (id: string) => {
    navigate(`/presumptive-tb-masterlist/view/${id}`);
  };

  const confirmDelete = (id: string) => {
    setRecordToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleDeleteRecord = async () => {
    if (!recordToDelete) return;

    setIsDeleting(true);
    try {
      await presumptiveTbMasterlistService.deletePresumptiveTBRecord(
        recordToDelete
      );
      setRecords(records.filter((record) => record.id !== recordToDelete));
      toast({
        title: "Record deleted",
        description: "The record has been successfully deleted",
      });
    } catch (error) {
      console.error("Error deleting record:", error);
      toast({
        title: "Error",
        description: "Failed to delete the record",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setRecordToDelete(null);
    }
  };

  const exportToCSV = async () => {
    try {
      // Format the filtered records into CSV
      const headers = [
        "Patient Name",
        "Age",
        "Sex",
        "Screening Date",
        "Symptoms",
        "Diagnostic Tests",
        "Final Diagnosis",
        "Follow-up Date",
      ].join(",");

      const rows = filteredRecords.map((record) => {
        // Format symptoms
        const symptoms = [
          record.symptoms.cough
            ? `Cough (${record.symptoms.cough_duration_weeks || 0} weeks)`
            : "",
          record.symptoms.fever ? "Fever" : "",
          record.symptoms.weight_loss ? "Weight Loss" : "",
          record.symptoms.night_sweats ? "Night Sweats" : "",
          record.symptoms.tb_contact ? "TB Contact" : "",
          record.symptoms.other || "",
        ]
          .filter(Boolean)
          .join("; ");

        // Format diagnostic tests
        const tests = [
          record.chest_xray_done
            ? `Chest X-Ray: ${record.chest_xray_result || "Done"}`
            : "",
          record.genexpert_done
            ? `GeneXpert: ${record.genexpert_result || "Done"}`
            : "",
          record.smear_microscopy_done
            ? `Smear: ${record.smear_microscopy_result || "Done"}`
            : "",
          record.tst_done ? `TST: ${record.tst_result || "Done"}` : "",
        ]
          .filter(Boolean)
          .join("; ");

        // Format row
        return [
          `"${record.patient_name}"`,
          record.age,
          record.sex,
          record.screening_date.toISOString().split("T")[0],
          `"${symptoms}"`,
          `"${tests}"`,
          record.final_diagnosis,
          record.follow_up_date
            ? record.follow_up_date.toISOString().split("T")[0]
            : "",
        ].join(",");
      });

      // Combine headers and rows
      const csvContent = [headers, ...rows].join("\n");

      // Create blob and download
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
      saveAs(
        blob,
        `presumptive-tb-masterlist-${
          new Date().toISOString().split("T")[0]
        }.csv`
      );

      toast({
        title: "Export successful",
        description: "The data has been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export failed",
        description: "Failed to export data to CSV",
        variant: "destructive",
      });
    }
  };

  // Calculate records for the current page
  const getCurrentPageRecords = () => {
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredRecords.slice(startIndex, endIndex);
  };

  const getDiagnosisStatusBadge = (status: string) => {
    switch (status) {
      case "TB Confirmed":
        return <Badge className="bg-red-500">TB Confirmed</Badge>;
      case "TB Ruled Out":
        return <Badge className="bg-green-500">TB Ruled Out</Badge>;
      case "Pending":
      default:
        return <Badge className="bg-yellow-500">Pending</Badge>;
    }
  };

  return (
    <div className="container mx-auto py-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Presumptive TB Masterlist</CardTitle>
          <Button onClick={handleNewRecord}>
            <PlusCircle className="mr-2 h-4 w-4" />
            New Record
          </Button>
        </CardHeader>

        <CardContent>
          {/* Filters */}
          <div className="mb-6 space-y-4">
            <h3 className="text-lg font-medium">Filters</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                <Label htmlFor="diagnosisFilter">Diagnosis</Label>
                <Select
                  value={diagnosisFilter}
                  onValueChange={setDiagnosisFilter}
                >
                  <SelectTrigger id="diagnosisFilter">
                    <SelectValue placeholder="All diagnoses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All diagnoses</SelectItem>
                    <SelectItem value="TB Confirmed">TB Confirmed</SelectItem>
                    <SelectItem value="TB Ruled Out">TB Ruled Out</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>From Date</Label>
                <DatePicker
                  date={fromDateFilter}
                  setDate={setFromDateFilter}
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <Label>To Date</Label>
                <DatePicker
                  date={toDateFilter}
                  setDate={setToDateFilter}
                  className="w-full"
                />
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
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <span className="ml-2">Loading records...</span>
            </div>
          ) : (
            <>
              {/* Results table */}
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Patient Name</TableHead>
                      <TableHead>Age/Sex</TableHead>
                      <TableHead>Screening Date</TableHead>
                      <TableHead>Diagnosis</TableHead>
                      <TableHead>Follow-up Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getCurrentPageRecords().length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-6 text-muted-foreground"
                        >
                          No records found
                        </TableCell>
                      </TableRow>
                    ) : (
                      getCurrentPageRecords().map((record) => (
                        <TableRow key={record.id}>
                          <TableCell className="font-medium">
                            {record.patient_name}
                          </TableCell>
                          <TableCell>
                            {record.age} / {record.sex}
                          </TableCell>
                          <TableCell>
                            {record.screening_date.toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            {getDiagnosisStatusBadge(record.final_diagnosis)}
                          </TableCell>
                          <TableCell>
                            {record.follow_up_date
                              ? record.follow_up_date.toLocaleDateString()
                              : "Not scheduled"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleViewRecord(record.id!)}
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEditRecord(record.id!)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => confirmDelete(record.id!)}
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
            Are you sure you want to delete this record? This action cannot be
            undone.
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
              onClick={handleDeleteRecord}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Delete"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
