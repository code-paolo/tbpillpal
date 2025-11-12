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
import {
  tbRegisterService,
  TbRegisterEntry,
} from "../services/tb-register-service";

export function TbRegisterListPage() {
  const [entries, setEntries] = useState<TbRegisterEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();

  // Load entries on component mount
  useEffect(() => {
    fetchEntries();
  }, []);

  // Fetch entries from service
  const fetchEntries = async () => {
    setIsLoading(true);
    try {
      const activeCases = await tbRegisterService.getActiveTreatmentCases(100);
      setEntries(activeCases);
    } catch (error) {
      console.error("Error fetching TB register entries:", error);
      toast({
        title: "Error",
        description: "Failed to load TB register entries",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Export entries to CSV
  const handleExportToCsv = async () => {
    try {
      const csvData = await tbRegisterService.exportToCSV();
      const blob = new Blob([csvData], { type: "text/csv;charset=utf-8" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `tb-register-${new Date().toISOString().split("T")[0]}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast({
        title: "Export Successful",
        description: "TB register has been exported to CSV",
      });
    } catch (error) {
      console.error("Error exporting to CSV:", error);
      toast({
        title: "Export Failed",
        description: "Failed to export TB register",
        variant: "destructive",
      });
    }
  };

  // Filter entries based on search term
  const filteredEntries = entries.filter((entry) => {
    if (!searchTerm) return true;

    const searchLower = searchTerm.toLowerCase();
    return (
      entry.patient_name?.toLowerCase().includes(searchLower) ||
      entry.tb_case_number?.toLowerCase().includes(searchLower) ||
      entry.address?.toLowerCase().includes(searchLower) ||
      entry.treatment_facility?.toLowerCase().includes(searchLower)
    );
  });

  // Get phase badge
  const getPhaseBadge = (phase: string | undefined) => {
    switch (phase) {
      case "intensive":
        return (
          <Badge className="bg-amber-100 text-amber-800">Intensive Phase</Badge>
        );
      case "continuation":
        return (
          <Badge className="bg-blue-100 text-blue-800">
            Continuation Phase
          </Badge>
        );
      case "completed":
        return <Badge className="bg-green-100 text-green-800">Completed</Badge>;
      default:
        return <Badge variant="outline">Not Started</Badge>;
    }
  };

  // Get outcome badge
  const getOutcomeBadge = (outcome: string | undefined) => {
    if (!outcome) return null;

    switch (outcome) {
      case "cured":
        return <Badge className="bg-green-100 text-green-800">Cured</Badge>;
      case "completed":
        return <Badge className="bg-blue-100 text-blue-800">Completed</Badge>;
      case "failed":
        return <Badge className="bg-red-100 text-red-800">Failed</Badge>;
      case "died":
        return <Badge className="bg-gray-200 text-gray-800">Died</Badge>;
      case "lost_to_followup":
        return (
          <Badge className="bg-orange-100 text-orange-800">
            Lost to Follow-up
          </Badge>
        );
      case "not_evaluated":
        return <Badge variant="outline">Not Evaluated</Badge>;
      default:
        return null;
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
            Drug-Susceptible TB Register
          </h1>
          <p className="text-muted-foreground">
            Manage and track TB patients on treatment
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchEntries}>
            <RefreshCcw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button asChild>
            <Link to="/drug-susceptible-tb-register/new">
              <FilePlus className="h-4 w-4 mr-2" />
              New Entry
            </Link>
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row justify-between gap-2">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search patients, TB case numbers, facilities..."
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
                <TableHead>Treatment Started</TableHead>
                <TableHead>Current Phase</TableHead>
                <TableHead>Regimen</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10">
                    Loading entries...
                  </TableCell>
                </TableRow>
              ) : filteredEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10">
                    {searchTerm
                      ? "No matching entries found"
                      : "No entries available"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredEntries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-medium">
                      {entry.tb_case_number}
                    </TableCell>
                    <TableCell>{entry.patient_name}</TableCell>
                    <TableCell>
                      {formatDate(entry.date_treatment_started)}
                    </TableCell>
                    <TableCell>{getPhaseBadge(entry.current_phase)}</TableCell>
                    <TableCell>{entry.treatment_regimen}</TableCell>
                    <TableCell>
                      {getOutcomeBadge(entry.treatment_outcome)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            navigate(
                              `/drug-susceptible-tb-register/${entry.id}`
                            )
                          }
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            navigate(
                              `/drug-susceptible-tb-register/${entry.id}/edit`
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
