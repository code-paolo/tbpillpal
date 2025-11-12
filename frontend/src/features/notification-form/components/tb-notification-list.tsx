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
import {
  TbNotificationFormDataExtended,
  tbNotificationService,
} from "../services/tb-notification-service";
import { format } from "date-fns";

export function TbNotificationList() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<
    TbNotificationFormDataExtended[]
  >([]);
  const [filteredNotifications, setFilteredNotifications] = useState<
    TbNotificationFormDataExtended[]
  >([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [notificationToDelete, setNotificationToDelete] = useState<
    string | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filters
  const [nameFilter, setNameFilter] = useState("");
  const [tbCaseFilter, setTbCaseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDateFilter, setFromDateFilter] = useState<Date | undefined>(
    undefined
  );
  const [toDateFilter, setToDateFilter] = useState<Date | undefined>(undefined);

  // Load notifications on component mount
  useEffect(() => {
    loadNotifications();
  }, []);

  // Filter notifications when filter values change
  useEffect(() => {
    applyFilters();
  }, [
    notifications,
    nameFilter,
    tbCaseFilter,
    statusFilter,
    fromDateFilter,
    toDateFilter,
  ]);

  // Update pagination when filtered notifications change
  useEffect(() => {
    setTotalPages(Math.ceil(filteredNotifications.length / pageSize));
    setPage(1); // Reset to first page when filters change
  }, [filteredNotifications, pageSize]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const data = await tbNotificationService.getAllTbNotifications();
      setNotifications(data);
      setFilteredNotifications(data);
    } catch (error) {
      console.error("Error loading TB notifications:", error);
      toast({
        title: "Error",
        description: "Failed to load TB notifications",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...notifications];

    // Apply name filter
    if (nameFilter) {
      filtered = filtered.filter((notification) =>
        notification.patient_name
          .toLowerCase()
          .includes(nameFilter.toLowerCase())
      );
    }

    // Apply TB case number filter
    if (tbCaseFilter) {
      filtered = filtered.filter((notification) =>
        notification.tb_case_number
          .toLowerCase()
          .includes(tbCaseFilter.toLowerCase())
      );
    }

    // Apply status filter
    if (statusFilter && statusFilter !== "all") {
      filtered = filtered.filter(
        (notification) =>
          notification.notification_status === statusFilter ||
          notification.workflow_status === statusFilter
      );
    }

    // Apply date range filter
    if (fromDateFilter) {
      filtered = filtered.filter(
        (notification) => notification.date_reported >= fromDateFilter
      );
    }

    if (toDateFilter) {
      const nextDay = new Date(toDateFilter);
      nextDay.setDate(nextDay.getDate() + 1);
      filtered = filtered.filter(
        (notification) => notification.date_reported < nextDay
      );
    }

    setFilteredNotifications(filtered);
  };

  const resetFilters = () => {
    setNameFilter("");
    setTbCaseFilter("");
    setStatusFilter("all");
    setFromDateFilter(undefined);
    setToDateFilter(undefined);
  };

  const handleNewNotification = () => {
    navigate("/dashboard/notifications-form/new");
  };

  const handleEditNotification = (id: string) => {
    navigate(`/dashboard/notifications-form/${id}/edit`);
  };

  const handleViewNotification = (id: string) => {
    navigate(`/dashboard/notifications-form/${id}`);
  };

  const confirmDelete = (id: string) => {
    setNotificationToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleDeleteNotification = async () => {
    if (!notificationToDelete) return;

    setIsDeleting(true);
    try {
      await tbNotificationService.deleteTbNotification(notificationToDelete);
      setNotifications(
        notifications.filter(
          (notification) => notification.id !== notificationToDelete
        )
      );
      toast({
        title: "Notification deleted",
        description: "The TB notification has been successfully deleted",
      });
    } catch (error) {
      console.error("Error deleting notification:", error);
      toast({
        title: "Error",
        description: "Failed to delete the TB notification",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setNotificationToDelete(null);
    }
  };

  const exportToCSV = async () => {
    try {
      // Format the filtered notifications into CSV
      const headers = [
        "TB Case Number",
        "Patient Name",
        "Sex",
        "Age",
        "Date Reported",
        "Facility",
        "Province",
        "City",
        "Classification",
        "Site of Disease",
        "Notification Status",
        "Treatment Started",
        "Treatment Outcome",
      ].join(",");

      const rows = filteredNotifications.map((notification) => {
        return [
          `"${notification.tb_case_number}"`,
          `"${notification.patient_name}"`,
          notification.sex,
          notification.age,
          notification.date_reported
            ? format(notification.date_reported, "yyyy-MM-dd")
            : "",
          `"${notification.facility_name}"`,
          `"${notification.province}"`,
          `"${notification.city}"`,
          notification.classification,
          notification.site_of_disease,
          notification.notification_status || "submitted",
          notification.treatment_started ? "Yes" : "No",
          notification.treatment_outcome || "Not Recorded",
        ].join(",");
      });

      // Combine headers and rows
      const csvContent = [headers, ...rows].join("\n");

      // Create blob and download using browser API instead of file-saver
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `tb-notifications-${format(new Date(), "yyyy-MM-dd")}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast({
        title: "Export successful",
        description: "The notifications have been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export failed",
        description: "Failed to export notifications to CSV",
        variant: "destructive",
      });
    }
  };

  // Calculate notifications for the current page
  const getCurrentPageNotifications = () => {
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredNotifications.slice(startIndex, endIndex);
  };

  const getStatusBadge = (notification: TbNotificationFormDataExtended) => {
    // First check workflow status
    const status = notification.workflow_status || "notified";

    switch (status) {
      case "completed":
        return <Badge className="bg-green-500">Completed</Badge>;
      case "treatment_started":
        return <Badge className="bg-blue-500">Treatment Started</Badge>;
      case "notified":
        return <Badge className="bg-yellow-500">Notified</Badge>;
      default:
        return <Badge className="bg-gray-500">Submitted</Badge>;
    }
  };

  return (
    <div className="container mx-auto py-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>TB Notifications</CardTitle>
          <Button onClick={handleNewNotification}>
            <PlusCircle className="mr-2 h-4 w-4" />
            New Notification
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
                <Label htmlFor="statusFilter">Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger id="statusFilter">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="notified">Notified</SelectItem>
                    <SelectItem value="treatment_started">
                      Treatment Started
                    </SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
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
              <span className="ml-2">Loading notifications...</span>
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
                      <TableHead>Date Reported</TableHead>
                      <TableHead>Classification</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {getCurrentPageNotifications().length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-6 text-muted-foreground"
                        >
                          No notifications found
                        </TableCell>
                      </TableRow>
                    ) : (
                      getCurrentPageNotifications().map((notification) => (
                        <TableRow key={notification.id}>
                          <TableCell className="font-medium">
                            {notification.tb_case_number}
                          </TableCell>
                          <TableCell>{notification.patient_name}</TableCell>
                          <TableCell>
                            {notification.date_reported
                              ? format(
                                  notification.date_reported,
                                  "MMM d, yyyy"
                                )
                              : "N/A"}
                          </TableCell>
                          <TableCell>
                            {notification.classification === "new_case"
                              ? "New Case"
                              : notification.classification === "relapse"
                              ? "Relapse"
                              : notification.classification}
                          </TableCell>
                          <TableCell>{getStatusBadge(notification)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  handleViewNotification(notification.id!)
                                }
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  handleEditNotification(notification.id!)
                                }
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => confirmDelete(notification.id!)}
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
            Are you sure you want to delete this TB notification? This action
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
              onClick={handleDeleteNotification}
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
