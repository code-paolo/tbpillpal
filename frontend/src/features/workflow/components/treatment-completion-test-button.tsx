import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trophy, TestTube } from "lucide-react";
import { TreatmentCompletionModal } from "./treatment-completion-modal";
import { useTreatmentCompletionModal } from "../hooks/use-treatment-completion-modal";
import { completeTreatmentByTbCode } from "../manual-treatment-completion";
import { useToast } from "@/components/ui/use-toast";

export function TreatmentCompletionTestButton() {
  const [tbCode, setTbCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [showTestData, setShowTestData] = useState(false);
  const { toast } = useToast();

  const {
    isOpen,
    patientData,
    showCompletionModal,
    hideCompletionModal,
    handleViewPatientRecord,
    handleCreateFollowUpPlan,
  } = useTreatmentCompletionModal();

  const handleTestModal = () => {
    // Show test modal with sample data
    const testPatientData = {
      tbCode: tbCode || "TEST-001",
      patientName: "John Doe",
      treatmentStartDate: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000), // 180 days ago
      treatmentEndDate: new Date(),
      finalSputumResult: "Negative - No AFB seen",
      treatmentDuration: 180,
    };

    showCompletionModal(testPatientData);
  };

  const handleCompleteTreatment = async () => {
    if (!tbCode.trim()) {
      toast({
        variant: "destructive",
        title: "TB Code Required",
        description: "Please enter a TB code to complete treatment for.",
      });
      return;
    }

    setLoading(true);
    try {
      const result = await completeTreatmentByTbCode(
        tbCode,
        "Manual completion via test button",
        (patientData) => {
          console.log(
            "Treatment completed, showing modal with data:",
            patientData
          );
          showCompletionModal(patientData);
        }
      );

      if (result.success) {
        toast({
          title: "Treatment Completed!",
          description: result.message,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Completion Failed",
          description: result.message,
        });
      }
    } catch (error) {
      console.error("Error completing treatment:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to complete treatment. Check console for details.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Trophy className="w-5 h-5 text-yellow-600" />
            <span>Treatment Completion Test</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="tbCode">TB Code</Label>
            <Input
              id="tbCode"
              placeholder="Enter TB code (e.g., TB001)"
              value={tbCode}
              onChange={(e) => setTbCode(e.target.value)}
            />
          </div>

          <div className="flex flex-col space-y-2">
            <Button
              onClick={handleTestModal}
              variant="outline"
              className="w-full"
              disabled={loading}
            >
              <TestTube className="w-4 h-4 mr-2" />
              Test Modal with Sample Data
            </Button>

            <Button
              onClick={handleCompleteTreatment}
              disabled={loading || !tbCode.trim()}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Trophy className="w-4 h-4 mr-2" />
                  Complete Treatment
                </>
              )}
            </Button>
          </div>

          <div className="text-xs text-gray-500 space-y-1">
            <p>
              • Test with sample data: Click "Test Modal" to see the completion
              modal
            </p>
            <p>
              • Complete actual treatment: Enter a valid TB code and click
              "Complete Treatment"
            </p>
            <p>
              • The modal will automatically appear when treatment completion is
              successful
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Treatment Completion Modal */}
      {patientData && (
        <TreatmentCompletionModal
          isOpen={isOpen}
          onOpenChange={hideCompletionModal}
          patientData={patientData}
          onViewPatientRecord={handleViewPatientRecord}
          onCreateFollowUpPlan={handleCreateFollowUpPlan}
        />
      )}
    </>
  );
}
