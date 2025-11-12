import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { healthcareWorkerService } from "../healthcare-worker-service";

/**
 * Hook for managing healthcare workers
 */
export function useHealthcareWorkers() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  /**
   * Get all healthcare workers
   */
  const getAllHealthcareWorkers = useQuery({
    queryKey: ["healthcare-workers"],
    queryFn: () => healthcareWorkerService.getHealthcareWorkers(),
  });

  /**
   * Get healthcare worker by ID
   */
  const getHealthcareWorkerById = (id: string) => {
    return useQuery({
      queryKey: ["healthcare-workers", id],
      queryFn: () => healthcareWorkerService.getHealthcareWorkerById(id),
      enabled: !!id,
    });
  };

  /**
   * Get healthcare worker by user ID
   */
  const getHealthcareWorkerByUserId = (userId: string) => {
    return useQuery({
      queryKey: ["healthcare-workers", "user", userId],
      queryFn: () =>
        healthcareWorkerService.getHealthcareWorkerByUserId(userId),
      enabled: !!userId,
    });
  };

  /**
   * Get healthcare workers by facility
   */
  const getHealthcareWorkersByFacility = (facilityId: string) => {
    return useQuery({
      queryKey: ["healthcare-workers", "facility", facilityId],
      queryFn: () =>
        healthcareWorkerService.getHealthcareWorkersByFacility(facilityId),
      enabled: !!facilityId,
    });
  };

  /**
   * Create healthcare worker
   */
  const createHealthcareWorker = useMutation({
    mutationFn: ({
      userId,
      facilityId,
    }: {
      userId: string;
      facilityId: string;
    }) => healthcareWorkerService.createHealthcareWorker(userId, facilityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["healthcare-workers"] });
      toast({
        title: "Success",
        description: "Healthcare worker was created successfully",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create healthcare worker",
        variant: "destructive",
      });
    },
  });

  /**
   * Update healthcare worker facility
   */
  const updateHealthcareWorkerFacility = useMutation({
    mutationFn: ({ id, facilityId }: { id: string; facilityId: string }) =>
      healthcareWorkerService.updateHealthcareWorkerFacility(id, facilityId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["healthcare-workers"] });
      queryClient.invalidateQueries({
        queryKey: ["healthcare-workers", variables.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["healthcare-workers", "facility", variables.facilityId],
      });
      toast({
        title: "Success",
        description: "Healthcare worker facility was updated successfully",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description:
          error.message || "Failed to update healthcare worker facility",
        variant: "destructive",
      });
    },
  });

  /**
   * Delete healthcare worker
   */
  const deleteHealthcareWorker = useMutation({
    mutationFn: (id: string) =>
      healthcareWorkerService.deleteHealthcareWorker(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["healthcare-workers"] });
      toast({
        title: "Success",
        description: "Healthcare worker was deleted successfully",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete healthcare worker",
        variant: "destructive",
      });
    },
  });

  /**
   * Assign healthcare worker to facility
   */
  const assignHealthcareWorkerToFacility = useMutation({
    mutationFn: ({
      userId,
      facilityId,
    }: {
      userId: string;
      facilityId: string;
    }) =>
      healthcareWorkerService.assignHealthcareWorkerToFacility(
        userId,
        facilityId
      ),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["healthcare-workers"] });
      queryClient.invalidateQueries({
        queryKey: ["healthcare-workers", "user", variables.userId],
      });
      queryClient.invalidateQueries({
        queryKey: ["healthcare-workers", "facility", variables.facilityId],
      });
      toast({
        title: "Success",
        description: "Healthcare worker was assigned to facility successfully",
        variant: "default",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description:
          error.message || "Failed to assign healthcare worker to facility",
        variant: "destructive",
      });
    },
  });

  return {
    getAllHealthcareWorkers,
    getHealthcareWorkerById,
    getHealthcareWorkerByUserId,
    getHealthcareWorkersByFacility,
    createHealthcareWorker,
    updateHealthcareWorkerFacility,
    deleteHealthcareWorker,
    assignHealthcareWorkerToFacility,
  };
}
