import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle, Wrench, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { debugPatientPhaseStatus } from "../tb-treatment-automation";
import { doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface PhaseInconsistency {
  type:
    | "multiple_intensive"
    | "multiple_continuation"
    | "both_ongoing"
    | "none";
  message: string;
  canFix: boolean;
}

export function FixPhaseInconsistencyButton() {
  const [tbCode, setTbCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [diagnosisResult, setDiagnosisResult] = useState<any>(null);
  const [inconsistency, setInconsistency] = useState<PhaseInconsistency | null>(
    null
  );
  const { toast } = useToast();

  const diagnosePhaseStatus = async () => {
    if (!tbCode.trim()) {
      toast({
        title: "Error",
        description: "Please enter a TB code",
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      setDiagnosisResult(null);
      setInconsistency(null);

      // First, find the patient by TB code
      const { collection, query, where, getDocs } = await import(
        "firebase/firestore"
      );
      const { COLLECTIONS } = await import("@/lib/constants/collections");

      const patientsQuery = query(
        collection(db, COLLECTIONS.PATIENTS),
        where("tb_code", "==", tbCode.trim())
      );

      const patientsSnapshot = await getDocs(patientsQuery);

      if (patientsSnapshot.empty) {
        toast({
          title: "Patient Not Found",
          description: `No patient found with TB code: ${tbCode}`,
          variant: "destructive",
        });
        return;
      }

      const patientDoc = patientsSnapshot.docs[0];
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientDoc.id);

      // Get phase diagnosis
      const result = await debugPatientPhaseStatus(patientRef, tbCode.trim());
      setDiagnosisResult(result);

      // Analyze for inconsistencies
      const analysis = analyzePhaseInconsistency(result);
      setInconsistency(analysis);

      toast({
        title: "Diagnosis Complete",
        description: `Found ${result.allPhases.length} phases for patient ${tbCode}`,
      });
    } catch (error) {
      console.error("Error diagnosing phase status:", error);
      toast({
        title: "Error",
        description: "Failed to diagnose phase status",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const analyzePhaseInconsistency = (result: any): PhaseInconsistency => {
    const ongoingPhases = result.allPhases.filter(
      (phase: any) => phase.treatment_status === "Ongoing"
    );

    if (ongoingPhases.length === 0) {
      return {
        type: "none",
        message: "No ongoing phases found",
        canFix: false,
      };
    }

    if (ongoingPhases.length === 1) {
      return {
        type: "none",
        message: "Single ongoing phase - no inconsistency detected",
        canFix: false,
      };
    }

    const intensiveOngoing = ongoingPhases.filter(
      (phase: any) => phase.phase_name === "Intensive"
    );
    const continuationOngoing = ongoingPhases.filter(
      (phase: any) => phase.phase_name === "Continuation"
    );

    if (intensiveOngoing.length > 0 && continuationOngoing.length > 0) {
      return {
        type: "both_ongoing",
        message: `Found ${intensiveOngoing.length} intensive and ${continuationOngoing.length} continuation phases both marked as ongoing`,
        canFix: true,
      };
    }

    if (intensiveOngoing.length > 1) {
      return {
        type: "multiple_intensive",
        message: `Found ${intensiveOngoing.length} intensive phases marked as ongoing`,
        canFix: true,
      };
    }

    if (continuationOngoing.length > 1) {
      return {
        type: "multiple_continuation",
        message: `Found ${continuationOngoing.length} continuation phases marked as ongoing`,
        canFix: true,
      };
    }

    return {
      type: "none",
      message: "No inconsistency detected",
      canFix: false,
    };
  };

  const fixInconsistency = async () => {
    if (!inconsistency?.canFix || !diagnosisResult) {
      return;
    }

    try {
      setLoading(true);

      // Run the phase transition evaluation which now includes auto-fix logic
      const { evaluatePhaseTransition } = await import(
        "../tb-treatment-automation"
      );
      const patientRef = doc(
        db,
        "patients",
        diagnosisResult.allPhases[0]?.patient_ref?.id
      );

      await evaluatePhaseTransition(patientRef, tbCode.trim());

      // Re-diagnose to see if the issue was fixed
      await diagnosePhaseStatus();

      toast({
        title: "Fix Applied",
        description: "Phase inconsistency has been resolved",
      });
    } catch (error) {
      console.error("Error fixing inconsistency:", error);
      toast({
        title: "Error",
        description: "Failed to fix phase inconsistency",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wrench className="h-5 w-5" />
          Phase Inconsistency Diagnostic Tool
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="tbCode">TB Code</Label>
          <div className="flex gap-2">
            <Input
              id="tbCode"
              placeholder="Enter TB code (e.g., TB427028)"
              value={tbCode}
              onChange={(e) => setTbCode(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && diagnosePhaseStatus()}
            />
            <Button
              onClick={diagnosePhaseStatus}
              disabled={loading}
              className="shrink-0"
            >
              {loading ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                "Diagnose"
              )}
            </Button>
          </div>
        </div>

        {inconsistency && (
          <div
            className={`p-4 rounded-lg border ${
              inconsistency.type === "none"
                ? "bg-green-50 border-green-200"
                : "bg-amber-50 border-amber-200"
            }`}
          >
            <div className="flex items-start gap-3">
              {inconsistency.type === "none" ? (
                <CheckCircle className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
              )}
              <div className="flex-1">
                <p className="font-medium text-sm">
                  {inconsistency.type === "none"
                    ? "No Issues Found"
                    : "Phase Inconsistency Detected"}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {inconsistency.message}
                </p>
                {inconsistency.canFix && (
                  <Button
                    onClick={fixInconsistency}
                    disabled={loading}
                    size="sm"
                    className="mt-3"
                  >
                    Fix Inconsistency
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {diagnosisResult && (
          <div className="space-y-3">
            <h3 className="font-medium">Diagnosis Results</h3>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm">Current Phase</Label>
                <Badge variant="outline" className="w-fit">
                  {diagnosisResult.currentPhase}
                </Badge>
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Treatment Plan Status</Label>
                <Badge variant="outline" className="w-fit">
                  {diagnosisResult.treatmentPlanStatus}
                </Badge>
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Latest Sputum</Label>
                <Badge
                  variant="outline"
                  className={`w-fit ${
                    diagnosisResult.sputumResult.isNegative
                      ? "text-green-700 border-green-300"
                      : "text-red-700 border-red-300"
                  }`}
                >
                  {diagnosisResult.sputumResult.isNegative
                    ? "Negative"
                    : "Positive"}
                </Badge>
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Phase Duration Met</Label>
                <Badge
                  variant="outline"
                  className={`w-fit ${
                    diagnosisResult.phaseDurationMet
                      ? "text-green-700 border-green-300"
                      : "text-amber-700 border-amber-300"
                  }`}
                >
                  {diagnosisResult.phaseDurationMet ? "Yes" : "No"}
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm">All Treatment Phases</Label>
              <div className="space-y-2">
                {diagnosisResult.allPhases.map((phase: any, index: number) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-2 bg-gray-50 rounded"
                  >
                    <span className="text-sm">{phase.phase_name} Phase</span>
                    <Badge
                      variant="outline"
                      className={`text-xs ${
                        phase.treatment_status === "Ongoing"
                          ? "bg-green-100 text-green-700"
                          : phase.treatment_status === "Completed"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {phase.treatment_status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
