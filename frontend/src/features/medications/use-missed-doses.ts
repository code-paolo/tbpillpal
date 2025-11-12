import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { missedDoseService } from "./missed-dose-service";
import { useToast } from "@/components/ui/use-toast";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * React hook for managing missed doses and related functionality
 */
export function useMissedDoses() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  /**
   * Find missed doses for a specific timeframe
   */
  const findMissedDoses = (startTime?: Date, endTime?: Date) => {
    return useQuery({
      queryKey: [
        "missedDoses",
        startTime?.toISOString(),
        endTime?.toISOString(),
      ],
      queryFn: async () => {
        if (!startTime || !endTime) return [];
        return await missedDoseService.findMissedDoses(startTime, endTime);
      },
      enabled: !!startTime && !!endTime,
    });
  };

  /**
   * Process missed doses for a specific timeframe
   */
  const processMissedDoses = useMutation({
    mutationFn: async (timeframeHours: number = 2) => {
      return await missedDoseService.processMissedDoses(timeframeHours);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["missedDoses"] });
      queryClient.invalidateQueries({ queryKey: ["medicationIntakes"] });
      queryClient.invalidateQueries({ queryKey: ["treatmentProgress"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });

      toast({
        title: "Missed doses processed",
        description: `Processed ${result.processed} missed doses from the last ${result.timeframe}.`,
      });
    },
    onError: (error) => {
      console.error("Error processing missed doses:", error);
      toast({
        title: "Error",
        description: "Failed to process missed doses. Please try again.",
        variant: "destructive",
      });
    },
  });

  /**
   * Mark a single dose as missed and create critical alerts
   */
  const markDoseAsMissed = useMutation({
    mutationFn: async ({
      intakeId,
      patientId,
      tbCode,
      medicationName,
    }: {
      intakeId: string;
      patientId: string;
      tbCode: string;
      medicationName: string;
    }) => {
      // First mark the dose as missed
      await missedDoseService.markAsMissed(intakeId);

      // Then create critical alerts
      await missedDoseService.createMissedDoseCriticalAlerts(
        doc(db, "patients", patientId),
        tbCode,
        doc(db, "medication_intakes", intakeId),
        medicationName
      );

      return { intakeId, patientId, tbCode };
    },
    onSuccess: (result) => {
      // Invalidate relevant queries
      queryClient.invalidateQueries({
        queryKey: ["medicationIntakes", result.patientId],
      });
      queryClient.invalidateQueries({
        queryKey: ["medicationIntakes", "tbCode", result.tbCode],
      });
      queryClient.invalidateQueries({
        queryKey: ["treatmentProgress", result.tbCode],
      });
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      });

      toast({
        title: "Dose marked as missed",
        description:
          "The medication dose has been marked as missed and alerts have been sent.",
      });
    },
    onError: (error) => {
      console.error("Error marking dose as missed:", error);
      toast({
        title: "Error",
        description: "Failed to mark dose as missed. Please try again.",
        variant: "destructive",
      });
    },
  });

  return {
    findMissedDoses,
    processMissedDoses,
    markDoseAsMissed,
  };
}
