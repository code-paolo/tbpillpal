import { useState } from "react";
import { useFacilities } from "../hooks/use-facilities";
import { FacilityForm } from "./facility-form";
import { FacilityDetail } from "./facility-detail";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Building2,
  Plus,
  Edit,
  Trash2,
  Eye,
  Loader2,
  Search,
  MapPin,
  Phone,
} from "lucide-react";
import { Facility } from "@/features/common/types/models";
import { useToast } from "@/components/ui/use-toast";

type DialogMode = "create" | "edit" | "detail" | null;

export function FacilityManagement() {
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [selectedFacility, setSelectedFacility] = useState<
    (Facility & { id: string }) | null
  >(null);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();

  const { getAllFacilities, deleteFacility, getHealthcareWorkersByFacility } =
    useFacilities();

  const { data: facilities = [], isLoading, isError } = getAllFacilities;

  // Filter facilities based on search term
  const filteredFacilities = facilities.filter(
    (facility) =>
      facility.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      facility.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
      facility.province.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleCreateFacility = () => {
    setSelectedFacility(null);
    setDialogMode("create");
  };

  const handleEditFacility = (facility: Facility & { id: string }) => {
    setSelectedFacility(facility);
    setDialogMode("edit");
  };

  const handleViewFacility = (facility: Facility & { id: string }) => {
    setSelectedFacility(facility);
    setDialogMode("detail");
  };

  const handleDeleteFacility = async (id: string, name: string) => {
    if (
      !window.confirm(
        `Are you sure you want to delete "${name}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      await deleteFacility.mutateAsync(id);
    } catch (error) {
      console.error("Error deleting facility:", error);
    }
  };

  const handleCloseDialog = () => {
    setDialogMode(null);
    setSelectedFacility(null);
  };

  const handleSuccess = () => {
    handleCloseDialog();
  };

  if (isError) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center">
          <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold">Error loading facilities</h3>
          <p className="text-muted-foreground">Please try again later.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Facility Management
          </h2>
          <p className="text-muted-foreground">
            Manage healthcare facilities and their information
          </p>
        </div>

        <Dialog
          open={dialogMode === "create"}
          onOpenChange={(open) => !open && handleCloseDialog()}
        >
          <DialogTrigger asChild>
            <Button
              onClick={handleCreateFacility}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Facility
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Create New Facility</DialogTitle>
              <DialogDescription>
                Add a new healthcare facility to the system
              </DialogDescription>
            </DialogHeader>
            <FacilityForm onSuccess={handleSuccess} />
          </DialogContent>
        </Dialog>
      </div>

      {/* Search and filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search facilities..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Badge variant="secondary" className="text-sm">
          {filteredFacilities.length}{" "}
          {filteredFacilities.length === 1 ? "facility" : "facilities"}
        </Badge>
      </div>

      {/* Facilities table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
            <p className="text-muted-foreground">Loading facilities...</p>
          </div>
        </div>
      ) : filteredFacilities.length === 0 ? (
        <div className="text-center py-12">
          <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            {searchTerm ? "No facilities found" : "No facilities yet"}
          </h3>
          <p className="text-muted-foreground mb-4">
            {searchTerm
              ? "Try adjusting your search terms"
              : "Get started by creating your first facility"}
          </p>
          {!searchTerm && (
            <Button
              onClick={handleCreateFacility}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add First Facility
            </Button>
          )}
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Facility Name</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Workers</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFacilities.map((facility) => (
                <FacilityRow
                  key={facility.id}
                  facility={facility}
                  onView={handleViewFacility}
                  onEdit={handleEditFacility}
                  onDelete={handleDeleteFacility}
                  getHealthcareWorkersByFacility={
                    getHealthcareWorkersByFacility
                  }
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog
        open={dialogMode === "edit"}
        onOpenChange={(open) => !open && handleCloseDialog()}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Facility</DialogTitle>
            <DialogDescription>Update facility information</DialogDescription>
          </DialogHeader>
          {selectedFacility && (
            <FacilityForm
              facility={selectedFacility}
              onSuccess={handleSuccess}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog
        open={dialogMode === "detail"}
        onOpenChange={(open) => !open && handleCloseDialog()}
      >
        <DialogContent className="sm:max-w-[800px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              {selectedFacility?.name}
            </DialogTitle>
            <DialogDescription>
              Facility details and assigned healthcare workers
            </DialogDescription>
          </DialogHeader>
          {selectedFacility && (
            <FacilityDetail
              facilityId={selectedFacility.id}
              onEditClick={() => setDialogMode("edit")}
              onClose={handleCloseDialog}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Separate component for facility row to manage healthcare workers count
function FacilityRow({
  facility,
  onView,
  onEdit,
  onDelete,
  getHealthcareWorkersByFacility,
}: {
  facility: Facility & { id: string };
  onView: (facility: Facility & { id: string }) => void;
  onEdit: (facility: Facility & { id: string }) => void;
  onDelete: (id: string, name: string) => void;
  getHealthcareWorkersByFacility: (facilityId: string) => any;
}) {
  const { data: healthcareWorkers = [] } = getHealthcareWorkersByFacility(
    facility.id
  );

  return (
    <TableRow className="hover:bg-muted/50">
      <TableCell className="font-medium">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          {facility.name}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="h-3 w-3" />
          {facility.city}, {facility.province}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <Phone className="h-3 w-3" />
          {facility.contact_number}
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="outline" className="text-xs">
          {healthcareWorkers.length} assigned
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onView(facility)}
            className="h-8 w-8 p-0"
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(facility)}
            className="h-8 w-8 p-0"
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(facility.id, facility.name)}
            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}
