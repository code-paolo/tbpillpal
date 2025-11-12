import { useState } from "react";
import { useFacilities } from "../hooks/use-facilities";
import { useHealthcareWorkers } from "../hooks/use-healthcare-workers";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Search,
  Building2,
  User,
  Loader2,
  MapPin,
  Phone,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

interface UserFacilityAssignmentProps {
  onSuccess?: () => void;
}

const assignmentSchema = z.object({
  userId: z.string().min(1, "Please select a healthcare worker"),
  facilityId: z.string().min(1, "Please select a facility"),
});

type AssignmentFormData = z.infer<typeof assignmentSchema>;

export function UserFacilityAssignment({
  onSuccess,
}: UserFacilityAssignmentProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const { getAllFacilities, getHealthcareWorkersByFacility } = useFacilities();

  const { getAllHealthcareWorkers, assignHealthcareWorkerToFacility } =
    useHealthcareWorkers();

  const { data: facilities = [], isLoading: isLoadingFacilities } =
    getAllFacilities;

  const {
    data: healthcareWorkers = [],
    isLoading: isLoadingHealthcareWorkers,
  } = getAllHealthcareWorkers;

  const form = useForm<AssignmentFormData>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      userId: "",
      facilityId: "",
    },
  });

  // Filter healthcare workers who are not assigned to any facility
  const unassignedHealthcareWorkers = healthcareWorkers.filter(
    (worker) => !worker.facility_ref
  );

  // Filter facilities based on search term
  const filteredFacilities = facilities.filter(
    (facility) =>
      facility.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      facility.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
      facility.province.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleAssignment = async (data: AssignmentFormData) => {
    try {
      await assignHealthcareWorkerToFacility.mutateAsync({
        userId: data.userId,
        facilityId: data.facilityId,
      });

      form.reset();
      setIsDialogOpen(false);

      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error("Error assigning healthcare worker to facility:", error);
    }
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    form.reset();
  };

  if (isLoadingFacilities || isLoadingHealthcareWorkers) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading assignments...</p>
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
            Facility Assignment
          </h2>
          <p className="text-muted-foreground">
            Assign healthcare workers to facilities
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              New Assignment
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Assign Healthcare Worker to Facility</DialogTitle>
              <DialogDescription>
                Select a healthcare worker and facility to create a new
                assignment
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(handleAssignment)}
                className="space-y-6"
              >
                <FormField
                  control={form.control}
                  name="userId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Healthcare Worker</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select healthcare worker" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {unassignedHealthcareWorkers.length === 0 ? (
                            <SelectItem value="none" disabled>
                              No unassigned healthcare workers
                            </SelectItem>
                          ) : (
                            unassignedHealthcareWorkers.map((worker) => (
                              <SelectItem key={worker.id} value={worker.id}>
                                {worker.user?.first_name}{" "}
                                {worker.user?.last_name}
                                {worker.user?.email_address && (
                                  <span className="text-muted-foreground ml-2">
                                    ({worker.user.email_address})
                                  </span>
                                )}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="facilityId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Facility</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select facility" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {facilities.length === 0 ? (
                            <SelectItem value="none" disabled>
                              No facilities available
                            </SelectItem>
                          ) : (
                            facilities.map((facility) => (
                              <SelectItem key={facility.id} value={facility.id}>
                                {facility.name}
                                <span className="text-muted-foreground ml-2">
                                  ({facility.city}, {facility.province})
                                </span>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCloseDialog}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={assignHealthcareWorkerToFacility.isPending}
                    className="flex items-center gap-2"
                  >
                    {assignHealthcareWorkerToFacility.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Assign
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Search and summary */}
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
        <div className="flex gap-2">
          <Badge variant="secondary" className="text-sm">
            {filteredFacilities.length} facilities
          </Badge>
          <Badge variant="outline" className="text-sm">
            {unassignedHealthcareWorkers.length} unassigned workers
          </Badge>
        </div>
      </div>

      {/* Assignments table */}
      {filteredFacilities.length === 0 ? (
        <div className="text-center py-12">
          <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            {searchTerm ? "No facilities found" : "No facilities available"}
          </h3>
          <p className="text-muted-foreground">
            {searchTerm
              ? "Try adjusting your search terms"
              : "Create facilities first to manage assignments"}
          </p>
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Facility</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Assigned Workers</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFacilities.map((facility) => (
                <FacilityAssignmentRow
                  key={facility.id}
                  facility={facility}
                  getHealthcareWorkersByFacility={
                    getHealthcareWorkersByFacility
                  }
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Summary of unassigned healthcare workers */}
      {unassignedHealthcareWorkers.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <User className="h-5 w-5" />
            Unassigned Healthcare Workers ({unassignedHealthcareWorkers.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {unassignedHealthcareWorkers.map((worker) => (
              <div key={worker.id} className="border rounded-lg p-4 space-y-2">
                <div className="font-medium">
                  {worker.user?.first_name} {worker.user?.last_name}
                </div>
                <div className="text-sm text-muted-foreground">
                  {worker.user?.email_address}
                </div>
                {worker.user?.contact_number && (
                  <div className="text-sm text-muted-foreground flex items-center gap-1">
                    <Phone className="h-3 w-3" />
                    {worker.user.contact_number}
                  </div>
                )}
                <Badge variant="outline" className="text-xs">
                  Unassigned
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Separate component for facility assignment row
function FacilityAssignmentRow({
  facility,
  getHealthcareWorkersByFacility,
}: {
  facility: any;
  getHealthcareWorkersByFacility: (facilityId: string) => any;
}) {
  const { data: healthcareWorkers = [], isLoading } =
    getHealthcareWorkersByFacility(facility.id);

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
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <div className="space-y-1">
            <Badge variant="outline" className="text-xs mb-2">
              {healthcareWorkers.length} assigned
            </Badge>
            {healthcareWorkers.length > 0 && (
              <div className="space-y-1">
                {healthcareWorkers.slice(0, 3).map((worker: any) => (
                  <div
                    key={worker.id}
                    className="text-sm text-muted-foreground"
                  >
                    {worker.user?.first_name} {worker.user?.last_name}
                  </div>
                ))}
                {healthcareWorkers.length > 3 && (
                  <div className="text-xs text-muted-foreground">
                    +{healthcareWorkers.length - 3} more
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}
