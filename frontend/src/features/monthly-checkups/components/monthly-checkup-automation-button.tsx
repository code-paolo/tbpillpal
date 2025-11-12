import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { monthlyCheckupAutomationService } from "../monthly-checkup-automation";
import { DocumentReference, Timestamp, getDoc } from "firebase/firestore";

interface AutomationButtonProps {
  checkupId: string;
  patientRef: DocumentReference;
  tbCode: string;
  healthcareWorkerRef?: DocumentReference;
  weight?: number;
  checkupDate: Date | Timestamp;
  className?: string;
  variant?:
    | "default"
    | "outline"
    | "secondary"
    | "destructive"
    | "ghost"
    | "link";
}

/**
 * Button component to manually trigger post-checkup automations
 */
export function MonthlyCheckupAutomationButton({
  checkupId,
  patientRef,
  tbCode,
  healthcareWorkerRef,
  weight,
  checkupDate,
  className,
  variant = "default",
}: AutomationButtonProps) {
  const [loading, setLoading] = useState(false);

  const runAutomation = async () => {
    try {
      setLoading(true);

      // Verify the checkup exists and get more data if needed
      toast.info("Starting post-checkup automations...");

      const automationResult =
        await monthlyCheckupAutomationService.processCompletedCheckup(
          checkupId,
          {
            patient_ref: patientRef,
            tb_code: tbCode,
            healthcare_worker_ref: healthcareWorkerRef,
            weight: weight,
            checkup_date: checkupDate,
          }
        );

      if (automationResult.success) {
        // Handle success with details
        const results = automationResult.results;

        // Check if medication dosage was updated
        const weightTaskResult = results.task1;
        if (weightTaskResult?.dosageChanged) {
          toast.success(
            `Medication dosage updated based on new weight of ${weight}kg.`
          );
        }

        // Check if a lab test was scheduled
        const phaseTaskResult = results.task3;
        if (phaseTaskResult?.scheduledLabTest) {
          toast.success(
            "Scheduled sputum re-examination for phase transition assessment."
          );
        }

        // Check if next checkup was scheduled
        const checkupTaskResult = results.task4;
        if (checkupTaskResult?.scheduled) {
          toast.success("Next monthly checkup reminder scheduled.");
        }

        // If no specific actions were taken
        if (
          !weightTaskResult?.dosageChanged &&
          !phaseTaskResult?.scheduledLabTest
        ) {
          toast.success("Automations completed with no major changes needed.");
        }
      } else {
        toast.error(`Automation failed: ${automationResult.error}`);
      }
    } catch (error) {
      console.error("Error running automation:", error);
      toast.error("Failed to run automations. Check console for details.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={runAutomation}
      disabled={loading}
      className={className}
      variant={variant}
    >
      {loading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Processing...
        </>
      ) : (
        "Run Automations"
      )}
    </Button>
  );
}

export default MonthlyCheckupAutomationButton;
