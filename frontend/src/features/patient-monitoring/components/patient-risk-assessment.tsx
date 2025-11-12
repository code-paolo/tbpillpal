import React, { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Check, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  RiskLevel,
  MonitoringStatus,
  PatientRiskAssessment,
} from "../patient-monitoring-types";
import { monitoringService } from "../services/monitoring-service";

// Define the form schema
const riskAssessmentSchema = z.object({
  risk_level: z.enum(["low", "medium", "high", "critical"] as const),
  monitoring_status: z.enum([
    "stable",
    "needs_attention",
    "critical",
    "lost_to_followup",
    "non_adherent",
    "adverse_reaction",
    "delayed_conversion",
    "treatment_failure_risk",
  ] as const),
  assessment_notes: z
    .string()
    .min(10, "Assessment notes should be at least 10 characters long"),
  recommended_interventions: z.string().optional(),
});

type RiskAssessmentFormValues = z.infer<typeof riskAssessmentSchema>;

interface PatientRiskAssessmentProps {
  patientId: string;
  tbCode: string;
  currentAssessment?: PatientRiskAssessment;
  onAssessmentComplete?: (assessment: PatientRiskAssessment) => void;
}

export function PatientRiskAssessmentForm({
  patientId,
  tbCode,
  currentAssessment,
  onAssessmentComplete,
}: PatientRiskAssessmentProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Set up the form with default values from current assessment if available
  const form = useForm<RiskAssessmentFormValues>({
    resolver: zodResolver(riskAssessmentSchema),
    defaultValues: currentAssessment
      ? {
          risk_level: currentAssessment.risk_level,
          monitoring_status: currentAssessment.monitoring_status,
          assessment_notes: currentAssessment.assessment_notes,
          recommended_interventions:
            currentAssessment.recommended_interventions || "",
        }
      : {
          risk_level: "low",
          monitoring_status: "stable",
          assessment_notes: "",
          recommended_interventions: "",
        },
  });

  // Handle form submission
  const onSubmit = async (data: RiskAssessmentFormValues) => {
    setIsSubmitting(true);
    try {
      // Create or update the risk assessment
      const assessment = await monitoringService.createOrUpdateRiskAssessment({
        id: currentAssessment?.id, // If existing, update it
        patient_id: patientId,
        tb_code: tbCode,
        risk_level: data.risk_level,
        monitoring_status: data.monitoring_status,
        assessment_notes: data.assessment_notes,
        recommended_interventions: data.recommended_interventions || undefined,
        assessed_by: "current-user-id", // This should be the actual logged-in user ID
        assessed_at: new Date(),
      });

      // Show success message
      toast.success(
        currentAssessment
          ? "Risk assessment updated"
          : "New risk assessment created"
      );

      // Call the callback function if provided
      if (onAssessmentComplete) {
        onAssessmentComplete(assessment);
      }
    } catch (error) {
      console.error("Error saving risk assessment:", error);
      toast.error("Failed to save risk assessment");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper function to render risk level description
  const getRiskLevelDescription = (level: RiskLevel) => {
    switch (level) {
      case "low":
        return "Patient is adherent to treatment, has minimal symptoms, and attends check-ups regularly.";
      case "medium":
        return "Patient shows minor adherence issues or mild symptoms requiring additional monitoring.";
      case "high":
        return "Patient has missed multiple doses, exhibits concerning symptoms, or has delayed conversion.";
      case "critical":
        return "Patient has severe adherence issues, serious health complications, or is at risk of treatment failure.";
      default:
        return "";
    }
  };

  // Helper function to render monitoring status description
  const getMonitoringStatusDescription = (status: MonitoringStatus) => {
    switch (status) {
      case "stable":
        return "Patient is following treatment plan without significant issues.";
      case "needs_attention":
        return "Patient requires additional support or monitoring.";
      case "critical":
        return "Patient needs immediate intervention due to serious health or adherence issues.";
      case "lost_to_followup":
        return "Patient has missed multiple appointments and cannot be reached.";
      case "non_adherent":
        return "Patient is not taking medication as prescribed.";
      case "adverse_reaction":
        return "Patient is experiencing significant side effects from medication.";
      case "delayed_conversion":
        return "Patient's lab results are not converting as expected.";
      case "treatment_failure_risk":
        return "Patient shows signs of potential treatment failure.";
      default:
        return "";
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl">
          {currentAssessment ? "Update Risk Assessment" : "New Risk Assessment"}
        </CardTitle>
        <CardDescription>
          Evaluate the patient's risk level and monitoring status
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Risk Level Selection */}
              <FormField
                control={form.control}
                name="risk_level"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Risk Level</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a risk level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="low">Low Risk</SelectItem>
                        <SelectItem value="medium">Medium Risk</SelectItem>
                        <SelectItem value="high">High Risk</SelectItem>
                        <SelectItem value="critical">Critical Risk</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {getRiskLevelDescription(
                        form.watch("risk_level") as RiskLevel
                      )}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Monitoring Status Selection */}
              <FormField
                control={form.control}
                name="monitoring_status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monitoring Status</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a monitoring status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="stable">Stable</SelectItem>
                        <SelectItem value="needs_attention">
                          Needs Attention
                        </SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                        <SelectItem value="lost_to_followup">
                          Lost to Follow-up
                        </SelectItem>
                        <SelectItem value="non_adherent">
                          Non-adherent
                        </SelectItem>
                        <SelectItem value="adverse_reaction">
                          Adverse Reaction
                        </SelectItem>
                        <SelectItem value="delayed_conversion">
                          Delayed Conversion
                        </SelectItem>
                        <SelectItem value="treatment_failure_risk">
                          Treatment Failure Risk
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {getMonitoringStatusDescription(
                        form.watch("monitoring_status") as MonitoringStatus
                      )}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Assessment Notes */}
            <FormField
              control={form.control}
              name="assessment_notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Assessment Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Provide detailed notes about the patient's current status, adherence history, and reasons for the assigned risk level..."
                      className="min-h-24"
                      {...field}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormDescription>
                    Include information about adherence patterns, symptoms, lab
                    results, and any other relevant factors.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Recommended Interventions */}
            <FormField
              control={form.control}
              name="recommended_interventions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Recommended Interventions</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Suggest specific interventions to address the identified risks..."
                      className="min-h-24"
                      {...field}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormDescription>
                    Specify actions that should be taken to mitigate risks
                    (e.g., increase monitoring frequency, counseling, adherence
                    support).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Warning for high/critical risk */}
            {(form.watch("risk_level") === "high" ||
              form.watch("risk_level") === "critical") && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 flex items-start">
                <AlertTriangle className="h-5 w-5 text-yellow-500 mr-2 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium text-yellow-800">
                    High Risk Alert
                  </h4>
                  <p className="text-sm text-yellow-700 mt-1">
                    You've identified this patient as{" "}
                    {form.watch("risk_level") === "critical"
                      ? "critical"
                      : "high"}{" "}
                    risk. This will trigger automatic alerts and may require
                    immediate intervention.
                  </p>
                </div>
              </div>
            )}

            <Button
              type="submit"
              className="w-full md:w-auto"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving Assessment
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  {currentAssessment ? "Update Assessment" : "Save Assessment"}
                </>
              )}
            </Button>
          </form>
        </Form>
      </CardContent>
      <CardFooter className="bg-gray-50 border-t flex flex-col items-start text-sm text-muted-foreground">
        <div className="flex items-start">
          <Info className="h-4 w-4 mr-2 mt-0.5 flex-shrink-0" />
          <p>
            Risk assessments should be updated after significant events such as
            missed doses, adverse reactions, or changes in the patient's health
            status.
          </p>
        </div>
      </CardFooter>
    </Card>
  );
}

// Compact version for viewing a risk assessment (read-only)
interface PatientRiskAssessmentViewProps {
  assessment: PatientRiskAssessment;
}

export function PatientRiskAssessmentView({
  assessment,
}: PatientRiskAssessmentViewProps) {
  // Format the assessment date
  const formattedDate =
    assessment.assessed_at instanceof Date
      ? assessment.assessed_at.toLocaleDateString() +
        " " +
        assessment.assessed_at.toLocaleTimeString()
      : "Unknown date";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Risk Assessment</CardTitle>
        <CardDescription>Last updated: {formattedDate}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h4 className="text-sm font-medium text-muted-foreground">
              Risk Level
            </h4>
            <div
              className={`
              mt-1 px-2 py-1 rounded-md inline-block font-medium
              ${
                assessment.risk_level === "low"
                  ? "bg-green-100 text-green-800"
                  : assessment.risk_level === "medium"
                  ? "bg-yellow-100 text-yellow-800"
                  : assessment.risk_level === "high"
                  ? "bg-orange-100 text-orange-800"
                  : "bg-red-100 text-red-800"
              }
            `}
            >
              {assessment.risk_level.charAt(0).toUpperCase() +
                assessment.risk_level.slice(1)}
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium text-muted-foreground">
              Monitoring Status
            </h4>
            <div className="mt-1 text-sm">
              {assessment.monitoring_status
                .replace(/_/g, " ")
                .replace(/\b\w/g, (char) => char.toUpperCase())}
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-medium text-muted-foreground">
            Assessment Notes
          </h4>
          <p className="mt-1 text-sm">{assessment.assessment_notes}</p>
        </div>

        {assessment.recommended_interventions && (
          <div>
            <h4 className="text-sm font-medium text-muted-foreground">
              Recommended Interventions
            </h4>
            <p className="mt-1 text-sm">
              {assessment.recommended_interventions}
            </p>
          </div>
        )}

        <div>
          <h4 className="text-sm font-medium text-muted-foreground">
            Assessed By
          </h4>
          <p className="mt-1 text-sm">{assessment.assessed_by || "Unknown"}</p>
        </div>
      </CardContent>
    </Card>
  );
}
