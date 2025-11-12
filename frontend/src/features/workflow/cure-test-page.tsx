import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle, XCircle, Clock, PlayCircle } from "lucide-react";
import { CureTestingHelper, quickTests } from "./cure-testing-helper";
import { workflowOrchestrator } from "./workflow-orchestrator";

export function CureTestPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<any>(null);
  const [existingPatientId, setExistingPatientId] = useState("");
  const [testOutput, setTestOutput] = useState<string[]>([]);

  // Add console logging capture
  const captureConsoleOutput = (fn: () => Promise<any>) => {
    const originalLog = console.log;
    const originalError = console.error;
    const logs: string[] = [];

    console.log = (...args) => {
      logs.push(`[LOG] ${args.join(" ")}`);
      originalLog(...args);
    };

    console.error = (...args) => {
      logs.push(`[ERROR] ${args.join(" ")}`);
      originalError(...args);
    };

    return fn().finally(() => {
      console.log = originalLog;
      console.error = originalError;
      setTestOutput(logs);
    });
  };

  const runAllTests = async () => {
    setIsLoading(true);
    setResults(null);
    setTestOutput([]);

    try {
      const testResults = await captureConsoleOutput(() =>
        CureTestingHelper.runAllTests()
      );
      setResults(testResults);
    } catch (error) {
      console.error("Test execution failed:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const testExistingPatient = async () => {
    if (!existingPatientId.trim()) {
      alert("Please enter a patient ID");
      return;
    }

    setIsLoading(true);
    try {
      const result = await captureConsoleOutput(() =>
        workflowOrchestrator.evaluatePatientForCure(existingPatientId)
      );
      setResults({ singlePatientTest: result });
    } catch (error) {
      console.error("Test failed:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const runQuickTest = async (testType: string) => {
    setIsLoading(true);
    try {
      let result;
      switch (testType) {
        case "cure":
          result = await captureConsoleOutput(() =>
            quickTests.testCureEligible()
          );
          break;
        case "completed":
          result = await captureConsoleOutput(() =>
            quickTests.testTreatmentCompleted()
          );
          break;
        case "legacy":
          result = await captureConsoleOutput(() => quickTests.testLegacy());
          break;
      }
      setResults({ quickTest: result, testType });
    } catch (error) {
      console.error("Quick test failed:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusIcon = (status: boolean | undefined) => {
    if (status === true)
      return <CheckCircle className="h-4 w-4 text-green-500" />;
    if (status === false) return <XCircle className="h-4 w-4 text-red-500" />;
    return <Clock className="h-4 w-4 text-gray-400" />;
  };

  const getOutcomeBadge = (outcome: string) => {
    const color =
      outcome === "cured"
        ? "bg-green-100 text-green-800"
        : "bg-blue-100 text-blue-800";
    return <Badge className={color}>{outcome}</Badge>;
  };

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900">
          Cure Determination Testing
        </h1>
        <p className="text-gray-600 mt-2">
          Test the cure determination functionality with different patient
          scenarios
        </p>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Run All Tests</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={runAllTests}
              disabled={isLoading}
              className="w-full"
            >
              <PlayCircle className="h-4 w-4 mr-2" />
              Complete Test Suite
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Test Cure Eligible</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => runQuickTest("cure")}
              disabled={isLoading}
              variant="outline"
              className="w-full"
            >
              Test "Cured" Case
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Test Treatment Completed</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => runQuickTest("completed")}
              disabled={isLoading}
              variant="outline"
              className="w-full"
            >
              Test "Completed" Case
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Test Legacy Patient</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => runQuickTest("legacy")}
              disabled={isLoading}
              variant="outline"
              className="w-full"
            >
              Test Legacy Case
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Test Existing Patient */}
      <Card>
        <CardHeader>
          <CardTitle>Test Existing Patient</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="patientId">Patient ID</Label>
            <Input
              id="patientId"
              value={existingPatientId}
              onChange={(e) => setExistingPatientId(e.target.value)}
              placeholder="Enter patient ID to test..."
            />
          </div>
          <Button
            onClick={testExistingPatient}
            disabled={isLoading || !existingPatientId.trim()}
          >
            Test Patient
          </Button>
        </CardContent>
      </Card>

      {/* Test Results */}
      {results && (
        <Card>
          <CardHeader>
            <CardTitle>Test Results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Summary for all tests */}
            {results.summary && (
              <div>
                <h3 className="text-lg font-semibold mb-3">Test Summary</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="flex items-center gap-2">
                    {getStatusIcon(results.summary.cureWorking)}
                    <span className="text-sm">Cure Logic</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusIcon(results.summary.treatmentCompletedWorking)}
                    <span className="text-sm">Treatment Completed</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusIcon(results.summary.legacyFallbackWorking)}
                    <span className="text-sm">Legacy Fallback</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusIcon(results.summary.workflowWorking)}
                    <span className="text-sm">Complete Workflow</span>
                  </div>
                </div>
              </div>
            )}

            {/* Individual test results */}
            {results.cureTest && (
              <div>
                <h4 className="font-medium text-green-700">
                  Cure Eligible Test
                </h4>
                <p className="text-sm text-gray-600">
                  Outcome: {getOutcomeBadge(results.cureTest.outcome)} | Can be
                  declared cured:{" "}
                  {results.cureTest.canBeDeclaredCured ? "✅ Yes" : "❌ No"}
                </p>
                <p className="text-xs text-gray-500">
                  {results.cureTest.message}
                </p>
              </div>
            )}

            {results.completedTest && (
              <div>
                <h4 className="font-medium text-blue-700">
                  Treatment Completed Test
                </h4>
                <p className="text-sm text-gray-600">
                  Outcome: {getOutcomeBadge(results.completedTest.outcome)} |
                  Can be declared cured:{" "}
                  {results.completedTest.canBeDeclaredCured
                    ? "✅ Yes"
                    : "❌ No"}
                </p>
                <p className="text-xs text-gray-500">
                  {results.completedTest.message}
                </p>
              </div>
            )}

            {results.legacyTest && (
              <div>
                <h4 className="font-medium text-purple-700">
                  Legacy Patient Test
                </h4>
                <p className="text-sm text-gray-600">
                  Outcome: {getOutcomeBadge(results.legacyTest.outcome)} |
                  Evaluation method:{" "}
                  {results.legacyTest.evidence?.evaluationMethod}
                </p>
                <p className="text-xs text-gray-500">
                  {results.legacyTest.message}
                </p>
              </div>
            )}

            {/* Single patient test result */}
            {results.singlePatientTest && (
              <div>
                <h4 className="font-medium text-indigo-700">
                  Existing Patient Test
                </h4>
                <p className="text-sm text-gray-600">
                  Outcome: {getOutcomeBadge(results.singlePatientTest.outcome)}{" "}
                  | Can be declared cured:{" "}
                  {results.singlePatientTest.canBeDeclaredCured
                    ? "✅ Yes"
                    : "❌ No"}
                </p>
                <p className="text-xs text-gray-500">
                  {results.singlePatientTest.message}
                </p>
              </div>
            )}

            {/* Quick test result */}
            {results.quickTest && (
              <div>
                <h4 className="font-medium text-teal-700">
                  Quick Test: {results.testType}
                </h4>
                <p className="text-sm text-gray-600">
                  Outcome: {getOutcomeBadge(results.quickTest.outcome)} | Can be
                  declared cured:{" "}
                  {results.quickTest.canBeDeclaredCured ? "✅ Yes" : "❌ No"}
                </p>
                <p className="text-xs text-gray-500">
                  {results.quickTest.message}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Console Output */}
      {testOutput.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Console Output</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={testOutput.join("\n")}
              readOnly
              rows={10}
              className="font-mono text-xs"
            />
          </CardContent>
        </Card>
      )}

      {/* Instructions */}
      <Alert>
        <AlertDescription>
          <strong>How to use:</strong>
          <br />
          1. <strong>Run All Tests</strong> - Creates test patients and runs
          complete test suite
          <br />
          2. <strong>Quick Tests</strong> - Test individual scenarios (cure
          eligible, treatment completed, legacy)
          <br />
          3. <strong>Test Existing Patient</strong> - Enter a real patient ID to
          test cure evaluation
          <br />
          4. Check the console output and results for detailed information
        </AlertDescription>
      </Alert>
    </div>
  );
}
