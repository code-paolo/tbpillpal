import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  FilePlus,
  RefreshCcw,
  Search,
  Eye,
  Edit,
  FileDown,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { saveAs } from "file-saver";
import {
  tbNotificationService,
  TbNotificationDocument,
} from "../services/tb-notification-service";

export function NotificationFormListPage() {
  const [notifications, setNotifications] = useState<TbNotificationDocument[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();

  // Load notifications on component mount
  useEffect(() => {
    fetchNotifications();
  }, []);

  // Fetch notifications from service
  const fetchNotifications = async () => {
    setIsLoading(true);
    try {
      const recentNotifications =
        await tbNotificationService.getRecentTbNotifications(100);
      setNotifications(recentNotifications);
    } catch (error) {
      console.error("Error fetching TB notifications:", error);
      toast({
        title: "Error",
        description: "Failed to load TB notifications",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Export notifications to CSV
  const handleExportToCsv = async () => {
    try {
      const csvData = await tbNotificationService.exportToCSV();
      const blob = new Blob([csvData], { type: "text/csv;charset=utf-8" });
      saveAs(
        blob,
        `tb-notifications-${new Date().toISOString().split("T")[0]}.csv`
      );

      toast({
        title: "Export Successful",
        description: "TB notifications have been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export Failed",
        description: "Failed to export TB notifications",
        variant: "destructive",
      });
    }
  };

  // Filter notifications based on search term
  const filteredNotifications = notifications.filter((notification) => {
    if (!searchTerm) return true;

    const searchLower = searchTerm.toLowerCase();
    return (
      notification.patient_name?.toLowerCase().includes(searchLower) ||
      notification.tb_code?.toLowerCase().includes(searchLower) ||
      notification.patient_address?.toLowerCase().includes(searchLower)
    );
  });

  // Get status badge
  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case "submitted":
        return <Badge variant="outline">Submitted</Badge>;
      case "acknowledged":
        return (
          <Badge className="bg-blue-100 text-blue-800">Acknowledged</Badge>
        );
      case "registered":
        return (
          <Badge className="bg-green-100 text-green-800">Registered</Badge>
        );
      default:
        return <Badge variant="outline">Pending</Badge>;
    }
  };

  // Format date
  const formatDate = (date: Date | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            TB Notification Forms
          </h1>
          <p className="text-muted-foreground">
            Manage and track TB notification forms submitted to the National TB
            Program
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchNotifications}>
            <RefreshCcw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button asChild>
            <Link to="/notification-form/new">
              <FilePlus className="h-4 w-4 mr-2" />
              New Form
            </Link>
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row justify-between gap-2">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search patients, TB case numbers..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
          <Button variant="outline" size="sm" onClick={handleExportToCsv}>
            <FileDown className="mr-2 h-4 w-4" />
            Export to CSV
          </Button>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>TB Case Number</TableHead>
                <TableHead>Patient Name</TableHead>
                <TableHead>Date Reported</TableHead>
                <TableHead>Facility</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10">
                    Loading notifications...
                  </TableCell>
                </TableRow>
              ) : filteredNotifications.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10">
                    {searchTerm
                      ? "No matching notifications found"
                      : "No notifications available"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredNotifications.map((notification) => (
                  <TableRow key={notification.id}>
                    <TableCell className="font-medium">
                      {notification.tb_code || "N/A"}
                    </TableCell>
                    <TableCell>{notification.patient_name}</TableCell>
                    <TableCell>
                      {formatDate(notification.date_reported)}
                    </TableCell>
                    <TableCell>{notification.facility_name || "N/A"}</TableCell>
                    <TableCell>
                      {getStatusBadge(notification.workflow_status)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            navigate(`/notification-form/${notification.id}`)
                          }
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            navigate(
                              `/notification-form/${notification.id}/edit`
                            )
                          }
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
