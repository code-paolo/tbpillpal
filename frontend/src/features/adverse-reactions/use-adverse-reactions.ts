import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DocumentReference, doc } from "firebase/firestore";
import { useToast } from "@/components/ui/use-toast";
import { AdverseReactionServiceRBAC } from "./adverse-reaction-service-rbac";
import { AdverseReaction } from "./adverse-reaction-service";
import { useAuth } from "@/hooks/use-auth";
import { db } from "@/lib/firebase";

/**
 * React hook for managing adverse reactions with role-based access control
 */
export function useAdverseReactions() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Initialize the RBAC service with the current user
  const adverseReactionService = new AdverseReactionServiceRBAC(user);

  /**
   * Get adverse reactions by patient reference
   */
  const getByPatient = (patientId: string | undefined) => {
    return useQuery({
      queryKey: ["adverseReactions", patientId],
      queryFn: async () => {
        if (!patientId) return [];
        const patientRef = doc(db, "patients", patientId);
        return await adverseReactionService.getByPatient(patientRef);
      },
      enabled: !!patientId,
    });
  };

  /**
   * Get adverse reactions by TB code
   */
  const getByTbCode = (tbCode: string | undefined) => {
    return useQuery({
      queryKey: ["adverseReactions", "tbCode", tbCode],
      queryFn: async () => {
        if (!tbCode) return [];
        return await adverseReactionService.getByTbCode(tbCode);
      },
      enabled: !!tbCode,
    });
  };

  /**
   * Get a single adverse reaction by ID
   */
  const getById = (id: string | undefined) => {
    return useQuery({
      queryKey: ["adverseReaction", id],
      queryFn: async () => {
        if (!id) return null;
        return await adverseReactionService.getById(id);
      },
      enabled: !!id,
    });
  };

  /**
   * Create a new adverse reaction
   */
  const createAdverseReaction = useMutation({
    mutationFn: async (
      data: Omit<AdverseReaction, "id" | "created_at" | "updated_at">
    ) => {
      return await adverseReactionService.createAdverseReaction(data);
    },
    onSuccess: (_, variables) => {
      // Invalidate relevant queries
      queryClient.invalidateQueries({
        queryKey: ["adverseReactions", variables.patient_ref.id],
      });
      if (variables.tb_code) {
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", "tbCode", variables.tb_code],
        });
      }

      toast({
        title: "Adverse reaction recorded",
        description: "The adverse reaction has been recorded successfully.",
      });
    },
    onError: (error) => {
      console.error("Error creating adverse reaction:", error);
      toast({
        title: "Error",
        description: "Failed to record adverse reaction. Please try again.",
        variant: "destructive",
      });
    },
  });

  /**
   * Update an existing adverse reaction
   */
  const updateAdverseReaction = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<AdverseReaction>;
    }) => {
      return await adverseReactionService.updateAdverseReaction(id, data);
    },
    onSuccess: async (_, variables) => {
      // Get the updated reaction to know which queries to invalidate
      const reaction = await adverseReactionService.getById(variables.id);
      if (reaction) {
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", reaction.patient_ref.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", "tbCode", reaction.tb_code],
        });
        queryClient.invalidateQueries({
          queryKey: ["adverseReaction", variables.id],
        });
      }

      toast({
        title: "Adverse reaction updated",
        description: "The adverse reaction has been updated successfully.",
      });
    },
    onError: (error) => {
      console.error("Error updating adverse reaction:", error);
      toast({
        title: "Error",
        description: "Failed to update adverse reaction. Please try again.",
        variant: "destructive",
      });
    },
  });

  /**
   * Resolve an adverse reaction
   */
  const resolveAdverseReaction = useMutation({
    mutationFn: async ({
      id,
      resolutionNotes,
    }: {
      id: string;
      resolutionNotes: string;
    }) => {
      return await adverseReactionService.resolveAdverseReaction(
        id,
        resolutionNotes
      );
    },
    onSuccess: async (_, variables) => {
      // Get the updated reaction to know which queries to invalidate
      const reaction = await adverseReactionService.getById(variables.id);
      if (reaction) {
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", reaction.patient_ref.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", "tbCode", reaction.tb_code],
        });
        queryClient.invalidateQueries({
          queryKey: ["adverseReaction", variables.id],
        });
      }

      toast({
        title: "Adverse reaction resolved",
        description: "The adverse reaction has been marked as resolved.",
      });
    },
    onError: (error) => {
      console.error("Error resolving adverse reaction:", error);
      toast({
        title: "Error",
        description: "Failed to resolve adverse reaction. Please try again.",
        variant: "destructive",
      });
    },
  });

  /**
   * Delete an adverse reaction
   */
  const deleteAdverseReaction = useMutation({
    mutationFn: async (id: string) => {
      // Get the reaction first to know which queries to invalidate later
      const reaction = await adverseReactionService.getById(id);
      const result = {
        patientId: reaction?.patient_ref.id,
        tbCode: reaction?.tb_code,
      };

      await adverseReactionService.deleteAdverseReaction(id);
      return result;
    },
    onSuccess: (result) => {
      if (result.patientId) {
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", result.patientId],
        });
      }
      if (result.tbCode) {
        queryClient.invalidateQueries({
          queryKey: ["adverseReactions", "tbCode", result.tbCode],
        });
      }

      toast({
        title: "Adverse reaction deleted",
        description: "The adverse reaction has been deleted successfully.",
      });
    },
    onError: (error) => {
      console.error("Error deleting adverse reaction:", error);
      toast({
        title: "Error",
        description: "Failed to delete adverse reaction. Please try again.",
        variant: "destructive",
      });
    },
  });

  /**
   * Get unresolved adverse reactions for a patient
   */
  const getUnresolvedReactions = (patientId: string | undefined) => {
    return useQuery({
      queryKey: ["adverseReactions", "unresolved", patientId],
      queryFn: async () => {
        if (!patientId) return [];
        const patientRef = doc(db, "patients", patientId);
        return await adverseReactionService.getUnresolvedReactions(patientRef);
      },
      enabled: !!patientId,
    });
  };

  /**
   * Check if a patient has any severe unresolved adverse reactions
   */
  const hasSevereUnresolvedReactions = (patientId: string | undefined) => {
    return useQuery({
      queryKey: ["adverseReactions", "severe", "unresolved", patientId],
      queryFn: async () => {
        if (!patientId) return false;
        const patientRef = doc(db, "patients", patientId);
        return await adverseReactionService.hasSevereUnresolvedReactions(
          patientRef
        );
      },
      enabled: !!patientId,
    });
  };

  return {
    getByPatient,
    getByTbCode,
    getById,
    createAdverseReaction,
    updateAdverseReaction,
    resolveAdverseReaction,
    deleteAdverseReaction,
    getUnresolvedReactions,
    hasSevereUnresolvedReactions,
  };
}
