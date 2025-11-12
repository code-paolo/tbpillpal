import React, { useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search, Eye, Edit, FileDown } from "lucide-react";
import { PresumptiveTbMasterlistEntry } from "../services/presumptive-tb-masterlist-service";

interface TbMasterlistTableProps {
  entries: PresumptiveTbMasterlistEntry[];
  isLoading: boolean;
  onExportToCsv: () => void;
}

export function TbMasterlistTable({
  entries,
  isLoading,
  onExportToCsv,
}: TbMasterlistTableProps) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");

  // Filter entries based on search term
  const filteredEntries = entries.filter((entry) => {
    if (!searchTerm) return true;

    const searchLower = searchTerm.toLowerCase();
    return (
      entry.patient_name?.toLowerCase().includes(searchLower) ||
      entry.tb_case_number?.toLowerCase().includes(searchLower) ||
      entry.address?.toLowerCase().includes(searchLower) ||
      entry.final_diagnosis?.toLowerCase().includes(searchLower)
    );
  });

  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case "new":
        return <Badge variant="outline">New</Badge>;
      case "pending_diagnosis":
        return (
          <Badge className="bg-amber-100 text-amber-800">
            Pending Diagnosis
          </Badge>
        );
      case "diagnosed":
        return (
          <Badge className="bg-blue-100 text-blue-800">TB Confirmed</Badge>
        );
      case "notified":
        return <Badge className="bg-green-100 text-green-800">Notified</Badge>;
      case "ruled_out":
        return <Badge variant="secondary">TB Ruled Out</Badge>;
      case "treatment_started":
        return (
          <Badge className="bg-purple-100 text-purple-800">
            Treatment Started
          </Badge>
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
        <Button variant="outline" size="sm" onClick={onExportToCsv}>
          <FileDown className="mr-2 h-4 w-4" />
          Export to CSV
        </Button>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Patient Name</TableHead>
              <TableHead>Age / Sex</TableHead>
              <TableHead>Screening Date</TableHead>
              <TableHead>Diagnostic Tests</TableHead>
              <TableHead>Final Diagnosis</TableHead>
              <TableHead>Status</TableHead>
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
                    {entry.patient_name}
                  </TableCell>
                  <TableCell>
                    {entry.age} / {entry.sex}
                  </TableCell>
                  <TableCell>{formatDate(entry.screening_date)}</TableCell>
                  <TableCell>
                    {entry.genexpert_done ? (
                      <Badge variant="outline" className="mr-1">
                        GeneXpert
                      </Badge>
                    ) : null}
                    {entry.smear_microscopy_done ? (
                      <Badge variant="outline" className="mr-1">
                        Smear
                      </Badge>
                    ) : null}
                    {entry.chest_xray_done ? (
                      <Badge variant="outline">X-ray</Badge>
                    ) : null}
                    {!entry.genexpert_done &&
                    !entry.smear_microscopy_done &&
                    !entry.chest_xray_done
                      ? "None"
                      : null}
                  </TableCell>
                  <TableCell>{entry.final_diagnosis || "Pending"}</TableCell>
                  <TableCell>{getStatusBadge(entry.workflow_status)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          navigate(`/dashboard/masterlist/${entry.id}`)
                        }
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          navigate(`/dashboard/masterlist/${entry.id}/edit`)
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
  );
}
