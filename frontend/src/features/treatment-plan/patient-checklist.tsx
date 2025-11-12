import React from "react";
import { AlertTriangle, CheckCircle, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

/**
 * Interface defining the prerequisite status for a patient
 */
interface PrerequisiteStatus {
  isValid: boolean;
  patientData?: any;
  latestWeight?: number;
  hasScreening?: boolean;
  hasNotificationForm?: boolean;
  hasValidGeneXpert?: boolean;
  isRifampicinResistant?: boolean;
  hasExistingActivePlan?: boolean;
  message?: string;
}

interface PatientChecklistProps {
  prerequisiteStatus: PrerequisiteStatus;
  patientId: string;
}

/**
 * Component that displays a visual checklist of prerequisites required before
 * creating a treatment plan for a patient.
 */
export function PatientChecklist({
  prerequisiteStatus,
  patientId,
}: PatientChecklistProps) {
  const navigate = useNavigate();

  const goToScreen = (path: string) => {
    navigate(path);
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-lg font-medium">
          Treatment Plan Prerequisites
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Patient registration check */}
          <div className="flex items-start gap-3">
            {prerequisiteStatus.patientData ? (
              <CheckCircle className="h-5 w-5 mt-0.5 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            )}
            <div>
              <h3 className="font-medium">Patient Registration</h3>
              <p className="text-sm text-muted-foreground">
                The patient must be registered in the system.
              </p>
              {!prerequisiteStatus.patientData && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => goToScreen("/dashboard/patients")}
                >
                  Register Patient
                </Button>
              )}
            </div>
          </div>

          {/* TB Screening check */}
          <div className="flex items-start gap-3">
            {prerequisiteStatus.hasScreening ? (
              <CheckCircle className="h-5 w-5 mt-0.5 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            )}
            <div>
              <h3 className="font-medium">TB Screening</h3>
              <p className="text-sm text-muted-foreground">
                Patient must complete TB screening before treatment.
              </p>
              {prerequisiteStatus.patientData &&
                !prerequisiteStatus.hasScreening && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() =>
                      goToScreen(`/dashboard/screening/${patientId}`)
                    }
                  >
                    Complete Screening
                  </Button>
                )}
            </div>
          </div>

          {/* TB Notification Form check */}
          <div className="flex items-start gap-3">
            {prerequisiteStatus.hasNotificationForm ? (
              <CheckCircle className="h-5 w-5 mt-0.5 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            )}
            <div>
              <h3 className="font-medium">TB Notification Form</h3>
              <p className="text-sm text-muted-foreground">
                A TB notification form must be completed.
              </p>
              {prerequisiteStatus.hasScreening &&
                !prerequisiteStatus.hasNotificationForm && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() =>
                      goToScreen(`/dashboard/notifications-form/${patientId}`)
                    }
                  >
                    Complete TB Form
                  </Button>
                )}
            </div>
          </div>

          {/* Weight Record check */}
          <div className="flex items-start gap-3">
            {prerequisiteStatus.latestWeight ? (
              <CheckCircle className="h-5 w-5 mt-0.5 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            )}
            <div>
              <h3 className="font-medium">Weight Record</h3>
              <p className="text-sm text-muted-foreground">
                Patient weight must be recorded to determine dosing.
                {prerequisiteStatus.latestWeight && (
                  <span className="ml-2 font-medium">
                    Current: {prerequisiteStatus.latestWeight} kg
                  </span>
                )}
              </p>
              {prerequisiteStatus.hasNotificationForm &&
                !prerequisiteStatus.latestWeight && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() =>
                      goToScreen(`/dashboard/patient-weight/${patientId}`)
                    }
                  >
                    Record Weight
                  </Button>
                )}
            </div>
          </div>

          {/* GeneXpert Result check */}
          <div className="flex items-start gap-3">
            {prerequisiteStatus.isRifampicinResistant ? (
              <AlertTriangle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            ) : prerequisiteStatus.hasValidGeneXpert ? (
              <CheckCircle className="h-5 w-5 mt-0.5 text-green-600 flex-shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 mt-0.5 text-red-600 flex-shrink-0" />
            )}
            <div>
              <h3 className="font-medium">GeneXpert Test Result</h3>
              <p className="text-sm text-muted-foreground">
                {prerequisiteStatus.isRifampicinResistant
                  ? "Patient has Rifampicin resistance. Must be referred to DR-TB center."
                  : "GeneXpert test with 'MTB Detected, Rifampicin Resistance Not Detected' is required."}
              </p>
              {!prerequisiteStatus.hasValidGeneXpert && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() =>
                    goToScreen(
                      `/dashboard/lab-results/${patientId}?test=GeneXpert`
                    )
                  }
                >
                  {prerequisiteStatus.isRifampicinResistant
                    ? "View GeneXpert Results"
                    : "Add GeneXpert Test"}
                </Button>
              )}
              {prerequisiteStatus.isRifampicinResistant && (
                <Button
                  variant="destructive"
                  size="sm"
                  className="mt-2 ml-2"
                  onClick={() =>
                    goToScreen(`/dashboard/refer-patient/${patientId}`)
                  }
                >
                  Refer to DR-TB Center
                </Button>
              )}
            </div>
          </div>

          {/* Existing Treatment Plan check - use the new flag */}
          {prerequisiteStatus.hasExistingActivePlan && (
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 mt-0.5 text-amber-500 flex-shrink-0" />
              <div>
                <h3 className="font-medium">Existing Treatment Plan</h3>
                <p className="text-sm text-muted-foreground">
                  This patient already has an ongoing or pending treatment plan.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() =>
                    // Navigate to a list of plans filtered for the patient, or direct to view if only one active
                    goToScreen(
                      `/dashboard/treatment-plans?patientId=${patientId}`
                    )
                  }
                >
                  View Existing Plan(s)
                </Button>
              </div>
            </div>
          )}

          {/* Summary status message */}
          {!prerequisiteStatus.isValid && prerequisiteStatus.message && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-md">
              <div className="flex gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />
                <p className="text-sm text-amber-800">
                  {prerequisiteStatus.message}
                </p>
              </div>
            </div>
          )}

          {prerequisiteStatus.isValid && (
            <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-md">
              <div className="flex gap-2">
                <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0" />
                <p className="text-sm text-green-800">
                  All prerequisites are met! You can now create a treatment
                  plan.
                </p>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
