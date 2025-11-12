import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { facilityService } from "../facility-service";
import { Facility } from "@/features/common/types/models";
import { useToast } from "@/components/ui/use-toast";

export function useFacilities() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Get all facilities
  const getAllFacilities = useQuery({
    queryKey: ["facilities"],
    queryFn: () => facilityService.getAllFacilities(),
  });

  // Get facility by ID
  const getFacilityById = (id: string) => {
    return useQuery({
      queryKey: ["facilities", id],
      queryFn: () => facilityService.getFacilityById(id),
      enabled: !!id,
    });
  };

  // Create facility
  const createFacility = useMutation({
    mutationFn: (data: Omit<Facility, "id" | "created_at" | "updated_at">) =>
      facilityService.createFacility(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["facilities"] });
      toast({
        title: "Facility created",
        description: "The facility has been created successfully.",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error creating facility",
        description: error.message || "An error occurred. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Update facility
  const updateFacility = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Omit<Facility, "id" | "created_at" | "updated_at">>;
    }) => facilityService.updateFacility(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["facilities"] });
      queryClient.invalidateQueries({ queryKey: ["facilities", variables.id] });
      toast({
        title: "Facility updated",
        description: "The facility has been updated successfully.",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error updating facility",
        description: error.message || "An error occurred. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Delete facility
  const deleteFacility = useMutation({
    mutationFn: (id: string) => facilityService.deleteFacility(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["facilities"] });
      toast({
        title: "Facility deleted",
        description: "The facility has been deleted successfully.",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error deleting facility",
        description: error.message || "An error occurred. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Get healthcare workers by facility
  const getHealthcareWorkersByFacility = (facilityId: string) => {
    return useQuery({
      queryKey: ["facilities", facilityId, "healthcare-workers"],
      queryFn: () => facilityService.getHealthcareWorkersByFacility(facilityId),
      enabled: !!facilityId,
    });
  };

  return {
    getAllFacilities,
    getFacilityById,
    createFacility,
    updateFacility,
    deleteFacility,
    getHealthcareWorkersByFacility,
  };
}
