import { useState } from "react";
import { useFacilities } from "../hooks/use-facilities";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Separator } from "@/components/ui/separator";
import {
  Edit,
  Loader2,
  MapPin,
  Phone,
  Building,
  Building2,
  Users,
} from "lucide-react";
import { DialogFooter } from "@/components/ui/dialog";

interface FacilityDetailProps {
  facilityId: string;
  onEditClick?: () => void;
  onClose?: () => void;
}

export function FacilityDetail({
  facilityId,
  onEditClick,
  onClose,
}: FacilityDetailProps) {
  const { getFacilityById, getHealthcareWorkersByFacility } = useFacilities();

  const {
    data: facility,
    isLoading: isLoadingFacility,
    isError: isErrorFacility,
  } = getFacilityById(facilityId);

  const {
    data: healthcareWorkers = [],
    isLoading: isLoadingWorkers,
    isError: isErrorWorkers,
  } = getHealthcareWorkersByFacility(facilityId);

  if (isLoadingFacility) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (isErrorFacility || !facility) {
    return (
      <div className="py-6 text-center text-destructive">
        Error loading facility details. Please try again.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-6">
        <div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-muted-foreground">
              Facility Name
            </h3>
            <p className="text-lg font-semibold">{facility.name}</p>
          </div>

          <div className="mt-4 space-y-1">
            <h3 className="flex items-center text-sm font-medium text-muted-foreground">
              <MapPin className="mr-1 h-4 w-4" />
              Address
            </h3>
            <p>{facility.address}</p>
            <p>
              {facility.city}, {facility.province}
            </p>
          </div>
        </div>

        <div>
          <div className="space-y-1">
            <h3 className="flex items-center text-sm font-medium text-muted-foreground">
              <Phone className="mr-1 h-4 w-4" />
              Contact Number
            </h3>
            <p>{facility.contact_number}</p>
          </div>

          <div className="mt-4 space-y-1">
            <h3 className="flex items-center text-sm font-medium text-muted-foreground">
              <Building2 className="mr-1 h-4 w-4" />
              Additional Details
            </h3>
            <p className="text-muted-foreground">
              {facility.created_at && (
                <span>
                  Added on{" "}
                  {new Date(
                    facility.created_at.seconds * 1000
                  ).toLocaleDateString()}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="flex items-center text-base font-medium">
            <Users className="mr-2 h-4 w-4" />
            Healthcare Workers Assigned to This Facility
          </h3>
          {/* Future feature: Add button to assign healthcare workers */}
        </div>

        {isLoadingWorkers ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : isErrorWorkers ? (
          <div className="py-4 text-center text-destructive">
            Error loading healthcare workers. Please try again.
          </div>
        ) : healthcareWorkers.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground border rounded-md">
            No healthcare workers are currently assigned to this facility.
          </div>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Email</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {healthcareWorkers.map((worker) => (
                  <TableRow key={worker.id}>
                    <TableCell className="font-medium">
                      {worker.user.first_name} {worker.user.last_name}
                    </TableCell>
                    <TableCell>{worker.user.contact_number || "N/A"}</TableCell>
                    <TableCell>{worker.user.email_address}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <DialogFooter className="flex justify-between items-center">
        <div>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
        <div>
          <Button onClick={onEditClick} className="flex items-center">
            <Edit className="mr-2 h-4 w-4" />
            Edit Facility
          </Button>
        </div>
      </DialogFooter>
    </div>
  );
}
