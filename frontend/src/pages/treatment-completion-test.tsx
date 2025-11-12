import { TreatmentCompletionTestButton } from "@/features/workflow/components/treatment-completion-test-button";
import { FixPhaseInconsistencyButton } from "@/features/workflow/components/fix-phase-inconsistency-button";
import { useTreatmentCompletionModal } from "@/features/workflow/hooks/use-treatment-completion-modal";
import { Button } from "@/components/ui/button";
import { TreatmentCompletionModal } from "@/features/workflow/components/treatment-completion-modal";

export default function TreatmentCompletionTestPage() {
  const {
    isOpen,
    patientData,
    showCompletionModal,
    hideCompletionModal,
    handleViewPatientRecord,
    handleCreateFollowUpPlan,
  } = useTreatmentCompletionModal();

  const testTreatmentCompleted = () => {
    showCompletionModal({
      tbCode: "TB123456",
      patientName: "Test Patient - Treatment Completed",
      treatmentStartDate: new Date("2024-01-01"),
      treatmentEndDate: new Date(),
      finalSputumResult: "Negative",
      treatmentDuration: undefined, // Will be calculated automatically
    });
  };

  const testPatientCured = () => {
    showCompletionModal({
      tbCode: "TB789012",
      patientName: "Test Patient - Cured",
      treatmentStartDate: new Date("2023-12-01"),
      treatmentEndDate: new Date(),
      finalSputumResult: "Negative",
      treatmentDuration: undefined, // Will be calculated automatically
    });
  };

  const testPhaseTransition = () => {
    // For phase transition, we'll show the completion modal as if it's treatment completion
    showCompletionModal({
      tbCode: "TB345678",
      patientName: "Test Patient - Phase Transition to Completion",
      treatmentStartDate: new Date("2024-02-01"),
      treatmentEndDate: new Date(),
      finalSputumResult: "Negative",
      treatmentDuration: undefined, // Will be calculated automatically
    });
  };

  return (
    <div className="container mx-auto py-8 max-w-4xl">
      <div className="space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Treatment System Diagnostic Tools
          </h1>
          <p className="text-gray-600">
            Test treatment completion modal and diagnose phase inconsistencies.
          </p>
        </div>

        <div className="grid md:grid-cols-1 gap-8">
          <div className="flex justify-center">
            <TreatmentCompletionTestButton />
          </div>

          <div className="flex justify-center">
            <FixPhaseInconsistencyButton />
          </div>
        </div>

        {/* Three Modal Test Scenarios */}
        <div className="bg-gradient-to-r from-blue-50 to-green-50 border border-blue-200 rounded-lg p-6">
          <h3 className="font-semibold text-gray-800 mb-4 text-center">
            🎯 Test Modal for All Three Scenarios
          </h3>
          <div className="grid md:grid-cols-3 gap-4">
            <Button
              onClick={testPhaseTransition}
              className="bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2"
            >
              🔄 Transition to Continuation
            </Button>
            <Button
              onClick={testTreatmentCompleted}
              className="bg-green-600 hover:bg-green-700 text-white flex items-center justify-center gap-2"
            >
              ✅ Treatment Completed
            </Button>
            <Button
              onClick={testPatientCured}
              className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2"
            >
              🏆 Patient Cured
            </Button>
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="font-semibold text-blue-800 mb-2">How to test:</h3>
          <ol className="text-sm text-blue-700 space-y-1">
            <li>
              <strong>1. Test with sample data:</strong> Click "Test Modal with
              Sample Data" to see how the modal looks
            </li>
            <li>
              <strong>2. Test with real patient:</strong> Enter a valid TB code
              and click "Complete Treatment"
            </li>
            <li>
              <strong>3. Automatic trigger:</strong> Complete a monthly checkup
              with negative sputum result to see automatic trigger
            </li>
          </ol>
        </div>

        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <h3 className="font-semibold text-green-800 mb-2">
            🎯 Three Modal Scenarios Supported:
          </h3>
          <div className="grid md:grid-cols-3 gap-4 text-sm text-green-700">
            <div>
              <h4 className="font-medium mb-1">
                🔄 Transition to Continuation
              </h4>
              <p>
                Phase transition modal shows when moving from Intensive to
                Continuation phase
              </p>
            </div>
            <div>
              <h4 className="font-medium mb-1">✅ Treatment Completed</h4>
              <p>
                Completion modal shows when treatment plan reaches completion
                status
              </p>
            </div>
            <div>
              <h4 className="font-medium mb-1">🏆 Patient Cured</h4>
              <p>
                Celebration modal shows when patient achieves cured status with
                negative sputum
              </p>
            </div>
          </div>
        </div>
      </div>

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
    </div>
  );
}
