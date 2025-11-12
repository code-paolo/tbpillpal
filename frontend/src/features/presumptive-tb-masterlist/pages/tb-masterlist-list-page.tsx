import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { FilePlus, RefreshCcw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { TbMasterlistTable } from "../components/tb-masterlist-table";
import {
  presumptiveTbMasterlistService,
  PresumptiveTbMasterlistEntry,
} from "../services/presumptive-tb-masterlist-service";

export function TbMasterlistListPage() {
  const [entries, setEntries] = useState<PresumptiveTbMasterlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  // Load entries on component mount
  useEffect(() => {
    fetchEntries();
  }, []);

  // Fetch entries from service
  const fetchEntries = async () => {
    setIsLoading(true);
    try {
      const recentEntries =
        await presumptiveTbMasterlistService.getRecentPresumptiveTBRecords(100);
      setEntries(recentEntries);
    } catch (error) {
      console.error("Error fetching presumptive TB masterlist entries:", error);
      toast({
        title: "Error",
        description: "Failed to load presumptive TB masterlist entries",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Export entries to CSV
  const handleExportToCsv = async () => {
    try {
      // Export function doesn't exist in service, so we'll create CSV data manually
      const entries =
        await presumptiveTbMasterlistService.getAllPresumptiveTBRecords();

      // Create CSV headers based on data structure
      const headers = [
        "ID",
        "Patient Name",
        "Age",
        "Sex",
        "Screening Date",
        "Final Diagnosis",
        "Follow Up Date",
        "Workflow Status",
      ];

      // Map entries to CSV rows
      const rows = entries.map((entry) => [
        entry.id || "",
        entry.patient_name || "",
        entry.age?.toString() || "",
        entry.sex || "",
        entry.screening_date ? entry.screening_date.toLocaleDateString() : "",
        entry.final_diagnosis || "",
        entry.follow_up_date ? entry.follow_up_date.toLocaleDateString() : "",
        entry.workflow_status || "",
      ]);

      // Combine headers and rows
      const csvContent = [
        headers.join(","),
        ...rows.map((row) => row.join(",")),
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });

      // Create a download link using data URL instead of file-saver
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `presumptive-tb-masterlist-${
          new Date().toISOString().split("T")[0]
        }.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast({
        title: "Export Successful",
        description: "The presumptive TB masterlist has been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export Failed",
        description: "Failed to export the presumptive TB masterlist",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Presumptive TB Masterlist
          </h1>
          <p className="text-muted-foreground">
            Manage and track TB screening and diagnostic results
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchEntries}>
            <RefreshCcw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button asChild>
            <Link to="/dashboard/masterlist/new">
              <FilePlus className="h-4 w-4 mr-2" />
              New Entry
            </Link>
          </Button>
        </div>
      </div>

      <TbMasterlistTable
        entries={entries}
        isLoading={isLoading}
        onExportToCsv={handleExportToCsv}
      />
    </div>
  );
}
