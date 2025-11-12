import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useWorkflow } from "./workflow-context";
import { PatientChecklistResult } from "./workflow-orchestrator";

interface PatientChecklistComponentProps {
  patientId: string;
  onComplete?: () => void;
}

export function PatientChecklistComponent({
  patientId,
  onComplete,
}: PatientChecklistComponentProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checklistData, setChecklistData] =
    useState<PatientChecklistResult | null>(null);
  const { orchestrator } = useWorkflow();
  const navigate = useNavigate();

  useEffect(() => {
    async function loadPrerequisites() {
      if (!patientId) {
        setError("No patient ID provided");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const checklist = await orchestrator.getPatientChecklist(patientId);
        setChecklistData(checklist);
      } catch (error) {
        console.error("Error loading patient checklist:", error);
        setError("Failed to load patient prerequisites");
      } finally {
        setIsLoading(false);
      }
    }

    loadPrerequisites();
  }, [patientId, orchestrator]);

  function navigateToRoute(route: string) {
    navigate(route);
  }

  function createTreatmentPlan() {
    navigate(`/dashboard/treatment-plans/create/${patientId}`);
    if (onComplete) {
      onComplete();
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Loading Prerequisites</CardTitle>
          <CardDescription>Checking patient workflow status...</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center py-6">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  if (error || !checklistData) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Error</CardTitle>
          <CardDescription>
            Could not load patient prerequisites
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>
              {error || "Unknown error occurred"}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  const {
    isRegistered,
    hasScreening,
    hasNotificationForm,
    hasWeightRecord,
    canCreateTreatmentPlan,
    patientData,
    message,
  } = checklistData;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Treatment Plan Prerequisites</CardTitle>
        <CardDescription>
          {patientData
            ? `Checklist for ${patientData.first_name} ${patientData.last_name}`
            : "Verify all requirements before creating a treatment plan"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center space-x-2">
              {isRegistered ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <span>Patient Registration</span>
            </div>
            {!isRegistered && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigateToRoute("/dashboard/patients/register")}
              >
                Register Patient
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center space-x-2">
              {hasScreening ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <span>TB Screening</span>
            </div>
            {isRegistered && !hasScreening && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigateToRoute(`/dashboard/screening/${patientId}`)
                }
              >
                Complete Screening
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center space-x-2">
              {hasNotificationForm ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <span>TB Notification Form</span>
            </div>
            {isRegistered && !hasNotificationForm && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigateToRoute(`/dashboard/tb-notification/${patientId}`)
                }
              >
                Complete Form
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center space-x-2">
              {hasWeightRecord ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              <span>Weight Record</span>
            </div>
            {isRegistered && !hasWeightRecord && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigateToRoute(`/dashboard/patient-weight/${patientId}`)
                }
              >
                Record Weight
              </Button>
            )}
          </div>
        </div>

        <Alert variant={canCreateTreatmentPlan ? "default" : "warning"}>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>
            {canCreateTreatmentPlan ? "Ready to proceed" : "Action Required"}
          </AlertTitle>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      </CardContent>
      <CardFooter>
        <Button
          onClick={createTreatmentPlan}
          disabled={!canCreateTreatmentPlan}
          className="w-full"
        >
          Create Treatment Plan
        </Button>
      </CardFooter>
    </Card>
  );
}
