import { useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  Search,
  Loader2,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { assessPatientRisk } from "../services/monitoring-service";
import { RiskLevel, RiskFactor } from "../types/patient-monitoring-types";

// Form schema for risk assessment
const riskAssessmentSchema = z.object({
  tb_code: z.string().min(1, "TB code is required"),
  notes: z.string().optional(),
});

type RiskAssessmentFormValues = z.infer<typeof riskAssessmentSchema>;

export function PatientRiskAssessment() {
  const [isAssessing, setIsAssessing] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<{
    success: boolean;
    monitoringId?: string;
    newRiskLevel?: RiskLevel;
    newRiskFactors?: RiskFactor[];
    error?: string;
  } | null>(null);
  const navigate = useNavigate();

  // Initialize the form
  const form = useForm<RiskAssessmentFormValues>({
    resolver: zodResolver(riskAssessmentSchema),
    defaultValues: {
      tb_code: "",
      notes: "",
    },
  });

  // Handle form submission
  const onSubmit = async (data: RiskAssessmentFormValues) => {
    try {
      setIsAssessing(true);
      setAssessmentResult(null);

      // Get the current user as the assessor (in a real app, this would come from auth)
      // For demo purposes, we'll use a placeholder healthcare worker reference
      const assessedByRef = doc(
        db,
        "healthcare_worker",
        "demo_healthcare_worker_id"
      );

      // Perform the risk assessment
      const result = await assessPatientRisk(data.tb_code, assessedByRef);

      // Set the result
      setAssessmentResult({
        success: true,
        monitoringId: result.monitoringId,
        newRiskLevel: result.newRiskLevel,
        newRiskFactors: result.newRiskFactors,
      });
    } catch (error) {
      console.error("Error performing risk assessment:", error);
      setAssessmentResult({
        success: false,
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
      });
    } finally {
      setIsAssessing(false);
    }
  };

  // Get risk level badge color
  const getRiskLevelColor = (riskLevel?: RiskLevel) => {
    if (!riskLevel) return "";

    switch (riskLevel) {
      case "critical":
        return "text-red-800 bg-red-50 border-red-200";
      case "high":
        return "text-orange-800 bg-orange-50 border-orange-200";
      case "medium":
        return "text-yellow-800 bg-yellow-50 border-yellow-200";
      case "low":
        return "text-green-800 bg-green-50 border-green-200";
      default:
        return "";
    }
  };

  // Get risk level icon
  const getRiskLevelIcon = (riskLevel?: RiskLevel) => {
    if (!riskLevel) return null;

    switch (riskLevel) {
      case "critical":
        return <AlertTriangle className="h-5 w-5 text-red-600" />;
      case "high":
        return <AlertCircle className="h-5 w-5 text-orange-600" />;
      case "medium":
        return <AlertCircle className="h-5 w-5 text-yellow-600" />;
      case "low":
        return <CheckCircle className="h-5 w-5 text-green-600" />;
      default:
        return null;
    }
  };

  // View patient monitoring details
  const viewMonitoringDetails = () => {
    if (assessmentResult?.monitoringId) {
      navigate(`/dashboard/monitoring/${assessmentResult.monitoringId}`);
    }
  };

  // Run another assessment
  const runAnotherAssessment = () => {
    form.reset();
    setAssessmentResult(null);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold tracking-tight mb-6">
        Patient Risk Assessment
      </h2>

      <Card>
        <CardHeader>
          <CardTitle>TB Patient Risk Assessment</CardTitle>
          <CardDescription>
            Enter a patient's TB code to perform a comprehensive risk assessment
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!assessmentResult ? (
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-6"
              >
                <FormField
                  control={form.control}
                  name="tb_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Patient TB Code</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder="Enter TB code"
                            className="pl-9"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormDescription>
                        Enter the TB code assigned to the patient
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assessment Notes</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Add any relevant notes for this assessment"
                          className="min-h-[100px]"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        Optional notes to include with the risk assessment
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" className="w-full" disabled={isAssessing}>
                  {isAssessing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Assessing Risk...
                    </>
                  ) : (
                    "Perform Risk Assessment"
                  )}
                </Button>
              </form>
            </Form>
          ) : (
            <div className="space-y-6">
              {assessmentResult.success ? (
                <>
                  <div className="flex items-center justify-center p-6">
                    <div
                      className={`w-24 h-24 rounded-full flex items-center justify-center ${
                        assessmentResult.newRiskLevel === "critical"
                          ? "bg-red-100"
                          : assessmentResult.newRiskLevel === "high"
                          ? "bg-orange-100"
                          : assessmentResult.newRiskLevel === "medium"
                          ? "bg-yellow-100"
                          : "bg-green-100"
                      }`}
                    >
                      {getRiskLevelIcon(assessmentResult.newRiskLevel)}
                    </div>
                  </div>

                  <div className="text-center space-y-2">
                    <h3 className="text-lg font-medium">
                      Risk Assessment Complete
                    </h3>
                    <div
                      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium border ${getRiskLevelColor(
                        assessmentResult.newRiskLevel
                      )}`}
                    >
                      {assessmentResult.newRiskLevel?.toUpperCase()}
                    </div>
                    <p className="text-muted-foreground">
                      TB Code:{" "}
                      <span className="font-medium">
                        {form.getValues().tb_code}
                      </span>
                    </p>
                  </div>

                  {assessmentResult.newRiskFactors &&
                  assessmentResult.newRiskFactors.length > 0 ? (
                    <div className="mt-6">
                      <h4 className="text-sm font-medium mb-2">
                        Newly Detected Risk Factors:
                      </h4>
                      <div className="space-y-3">
                        {assessmentResult.newRiskFactors.map(
                          (factor, index) => (
                            <div
                              key={index}
                              className="p-3 rounded-lg border bg-muted/40"
                            >
                              <div className="flex justify-between mb-1">
                                <div className="font-medium capitalize text-sm">
                                  {factor.category.replace(/_/g, " ")}
                                </div>
                                <div className="text-sm">
                                  Severity: {factor.severity}/10
                                </div>
                              </div>
                              <p className="text-sm text-muted-foreground">
                                {factor.description}
                              </p>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                      <CheckCircle className="h-5 w-5 text-green-600 mx-auto mb-2" />
                      <p className="text-green-800 font-medium">
                        No new risk factors detected
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-6">
                  <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">
                    Assessment Failed
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    {assessmentResult.error || "An unknown error occurred."}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          {assessmentResult && (
            <>
              {assessmentResult.success && (
                <Button className="w-full" onClick={viewMonitoringDetails}>
                  View Monitoring Details
                </Button>
              )}
              <Button
                variant="outline"
                className="w-full"
                onClick={runAnotherAssessment}
              >
                Run Another Assessment
              </Button>
            </>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
