import React from "react";
import { usePatientAssessment } from "../hooks/usePatientAssessment";
import AIHealthAssessment from "./ai-health-assessment";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, RefreshCcw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface PatientHealthAssessmentProps {
  patientId: string;
}

const PatientHealthAssessment: React.FC<PatientHealthAssessmentProps> = ({
  patientId,
}) => {
  const { loading, error, assessmentData, refreshAssessment } =
    usePatientAssessment(patientId);

  if (loading && !assessmentData) {
    return <AssessmentSkeleton />;
  }

  if (error && !assessmentData) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>
          Failed to load health assessment. {error}
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={refreshAssessment}
          >
            <RefreshCcw className="h-4 w-4 mr-2" /> Try Again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!assessmentData) {
    return (
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>No assessment data</AlertTitle>
        <AlertDescription>
          No health assessment data is available for this patient.
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={refreshAssessment}
          >
            <RefreshCcw className="h-4 w-4 mr-2" /> Generate Assessment
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="relative">
      <AIHealthAssessment
        patientName={assessmentData.patientName}
        treatmentStartDate={assessmentData.treatmentStartDate}
        summaryData={assessmentData.summaryData}
        timelineEvents={assessmentData.timelineEvents}
        latestWeight={assessmentData.latestWeight}
        checkupsCompleted={assessmentData.checkupsCompleted}
      />

      {loading && (
        <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
          <div className="flex flex-col items-center">
            <Skeleton className="h-8 w-8 rounded-full animate-spin" />
            <span className="mt-2 text-sm text-muted-foreground">
              Updating assessment...
            </span>
          </div>
        </div>
      )}

      <div className="mt-2 flex justify-end">
        <Button
          size="sm"
          variant="outline"
          onClick={refreshAssessment}
          disabled={loading}
        >
          <RefreshCcw className="h-4 w-4 mr-2" /> Refresh Analysis
        </Button>
      </div>
    </div>
  );
};

const AssessmentSkeleton = () => (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-6 w-32" />
    </div>

    <Skeleton className="h-4 w-32 mt-4" />

    <div className="space-y-2">
      <Skeleton className="h-24 w-full" />
    </div>

    <div className="mt-4">
      <Skeleton className="h-6 w-40" />
      <div className="space-y-2 mt-2">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>

    <div className="grid grid-cols-2 gap-4 mt-4">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  </div>
);

export default PatientHealthAssessment;
