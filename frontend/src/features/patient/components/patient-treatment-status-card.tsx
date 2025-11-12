import { Patient } from "../../common/types/models";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertCircle, CheckCircle, Clock, AlertTriangle } from "lucide-react";

interface PatientTreatmentStatusCardProps {
  patient: Patient;
  treatmentProgress?: {
    adherenceRate: number;
    daysCompleted: number;
    totalDuration: number;
    recoveryPercentage: number;
  };
}

export function PatientTreatmentStatusCard({
  patient,
  treatmentProgress,
}: PatientTreatmentStatusCardProps) {
  // Render appropriate status badge
  const renderDsTbStatusBadge = () => {
    switch (patient.ds_tb_status) {
      case "presumptive":
        return (
          <Badge className="bg-amber-100 text-amber-800">Presumptive TB</Badge>
        );
      case "confirmed":
        return (
          <Badge className="bg-red-100 text-red-800">Confirmed DS-TB</Badge>
        );
      case "ruled_out":
        return (
          <Badge className="bg-green-100 text-green-800">TB Ruled Out</Badge>
        );
      case "dr_tb_detected":
        return (
          <Badge className="bg-purple-100 text-purple-800">
            DR-TB Detected
          </Badge>
        );
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  // Render treatment phase badge
  const renderTreatmentPhaseBadge = () => {
    switch (patient.treatment_phase_status) {
      case "not_started":
        return <Badge variant="outline">Not Started</Badge>;
      case "2HRZE":
        return (
          <Badge className="bg-blue-100 text-blue-800">Intensive (2HRZE)</Badge>
        );
      case "4HR":
        return (
          <Badge className="bg-green-100 text-green-800">
            Continuation (4R)
          </Badge>
        );
      case "modified":
        return (
          <Badge className="bg-amber-100 text-amber-800">
            Modified Regimen
          </Badge>
        );
      case "paused":
        return (
          <Badge className="bg-red-100 text-red-800">Treatment Paused</Badge>
        );
      case "completed":
        return <Badge className="bg-green-100 text-green-800">Completed</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  // Render monitoring status icon
  const renderMonitoringStatusIcon = () => {
    switch (patient.monitoring_status) {
      case "stable":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "non_adherent":
        return <AlertCircle className="h-5 w-5 text-red-500" />;
      case "adr_monitoring":
        return <AlertTriangle className="h-5 w-5 text-amber-500" />;
      case "follow_up_missed":
        return <Clock className="h-5 w-5 text-blue-500" />;
      default:
        return null;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Treatment Status</span>
          {renderMonitoringStatusIcon()}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium">TB Status:</span>
          {renderDsTbStatusBadge()}
        </div>

        <div className="flex justify-between items-center">
          <span className="text-sm font-medium">Treatment Phase:</span>
          {renderTreatmentPhaseBadge()}
        </div>

        {patient.referral_status === "referred_to_dr_tb_center" && (
          <div className="bg-purple-50 border border-purple-200 rounded p-2 text-sm">
            <span className="font-medium text-purple-800">
              Referred to DR-TB Center
            </span>
          </div>
        )}

        {treatmentProgress && (
          <div className="space-y-2 mt-3">
            <div className="flex justify-between text-sm">
              <span>Treatment Progress:</span>
              <span className="font-medium">
                {treatmentProgress.daysCompleted}/
                {treatmentProgress.totalDuration} days
              </span>
            </div>
            <Progress
              value={
                (treatmentProgress.daysCompleted /
                  treatmentProgress.totalDuration) *
                100
              }
              className="h-2"
            />

            <div className="flex justify-between text-sm mt-2">
              <span>Adherence Rate:</span>
              <span
                className={
                  treatmentProgress.adherenceRate >= 90
                    ? "text-green-600 font-medium"
                    : treatmentProgress.adherenceRate >= 75
                    ? "text-amber-600 font-medium"
                    : "text-red-600 font-medium"
                }
              >
                {treatmentProgress.adherenceRate.toFixed(1)}%
              </span>
            </div>
          </div>
        )}

        {patient.special_population_flag && (
          <div className="bg-blue-50 border border-blue-200 rounded p-2 text-sm mt-3">
            <span className="font-medium text-blue-800">
              Special Population: {patient.special_population_flag}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
