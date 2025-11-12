import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, TestTube, CheckCircle, XCircle, Info } from "lucide-react";
import {
  doc,
  collection,
  query,
  where,
  getDocs,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { intensivePhaseExtensionService } from "../services/intensive-phase-extension-service";
import { reminderCleanupService } from "../../reminders/services/reminder-cleanup-service";
import { useAuth } from "@/features/auth/auth-provider";
import { addDays } from "date-fns";

interface Patient {
  id: string;
  first_name: string;
  last_name: string;
  tb_code: string;
  user_ref?: any;
}

interface TreatmentPlan {
  id: string;
  patient_ref: any;
  tb_code: string;
  start_date: any;
  end_date: any;
  status: string;
  healthcare_worker_ref: any;
}

export function IntensivePhaseExtensionTest() {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [treatmentPlan, setTreatmentPlan] = useState<TreatmentPlan | null>(
    null
  );
  const [checkupDate, setCheckupDate] = useState<string>("");
  const [sputumResult, setSputumResult] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string>("");
  const [cleanupResult, setCleanupResult] = useState<any>(null);
  const [cleanupLoading, setCleanupLoading] = useState(false);

  // Load patients with active treatment plans
  useEffect(() => {
    loadPatientsWithActiveTreatment();
  }, []);

  const loadPatientsWithActiveTreatment = async () => {
    try {
      setLoadingPatients(true);

      // Get active treatment plans
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("status", "==", "Ongoing")
      );
      const treatmentPlansSnap = await getDocs(treatmentPlansQuery);

      const patientsWithPlans: Patient[] = [];

      for (const planDoc of treatmentPlansSnap.docs) {
        const planData = planDoc.data();
        const patientRef = planData.patient_ref;

        // Get patient data
        const patientDoc = await getDoc(patientRef);
        if (patientDoc.exists()) {
          const patientData = patientDoc.data() as any; // Type assertion for Firebase data
          patientsWithPlans.push({
            id: patientDoc.id,
            first_name: patientData.first_name || "Unknown",
            last_name: patientData.last_name || "Unknown",
            tb_code: planData.tb_code,
            user_ref: patientData.user_ref,
          });
        }
      }

      setPatients(patientsWithPlans);
    } catch (error) {
      console.error("Error loading patients:", error);
      setError("Failed to load patients with active treatment plans");
    } finally {
      setLoadingPatients(false);
    }
  };

  const loadTreatmentPlan = async (patient: Patient) => {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patient.id);

      // Get active treatment plan for this patient
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing")
      );
      const treatmentPlansSnap = await getDocs(treatmentPlansQuery);

      if (!treatmentPlansSnap.empty) {
        const planDoc = treatmentPlansSnap.docs[0];
        const planData = planDoc.data();

        setTreatmentPlan({
          id: planDoc.id,
          patient_ref: planData.patient_ref,
          tb_code: planData.tb_code,
          start_date: planData.start_date,
          end_date: planData.end_date,
          status: planData.status,
          healthcare_worker_ref: planData.healthcare_worker_ref,
        });

        // Set default checkup date to 2 months after start
        if (planData.start_date) {
          const startDate = planData.start_date.toDate();
          const month2Date = addDays(startDate, 60); // 2 months
          setCheckupDate(month2Date.toISOString().split("T")[0]);
        }
      } else {
        setTreatmentPlan(null);
        setError("No active treatment plan found for this patient");
      }
    } catch (error) {
      console.error("Error loading treatment plan:", error);
      setError("Failed to load treatment plan");
    }
  };

  const handlePatientSelect = async (patientId: string) => {
    const patient = patients.find((p) => p.id === patientId);
    if (patient) {
      setSelectedPatient(patient);
      setError("");
      setResult(null);
      await loadTreatmentPlan(patient);
    }
  };

  const handleExtensionTest = async () => {
    if (!selectedPatient || !treatmentPlan || !checkupDate || !sputumResult) {
      setError("Please fill in all required fields");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setResult(null);

      // Get healthcare worker reference
      let healthcareWorkerRef = null;
      if (user?.uid) {
        // Find healthcare worker document for current user
        const hwQuery = query(
          collection(db, COLLECTIONS.HEALTHCARE_WORKER),
          where("user_ref", "==", doc(db, COLLECTIONS.USERS, user.uid))
        );
        const hwSnap = await getDocs(hwQuery);
        if (!hwSnap.empty) {
          healthcareWorkerRef = hwSnap.docs[0].ref;
        }
      }

      const extensionRequest = {
        treatment_plan_ref: treatmentPlan.id,
        patient_ref: treatmentPlan.patient_ref,
        tbCode: treatmentPlan.tb_code,
        currentCheckupDate: new Date(checkupDate),
        sputumResult: sputumResult,
        healthcare_worker_ref: healthcareWorkerRef,
        reason: reason || "positive sputum test result at Month 2",
      };

      console.log(
        "🧪 Testing intensive phase extension with:",
        extensionRequest
      );

      const extensionResult =
        await intensivePhaseExtensionService.extendIntensivePhase(
          extensionRequest
        );

      setResult(extensionResult);

      if (extensionResult.success) {
        // Reload treatment plan to show updated data
        await loadTreatmentPlan(selectedPatient);
      }
    } catch (error: any) {
      console.error("Extension test error:", error);
      setError(`Extension failed: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCleanupTest = async () => {
    if (!selectedPatient || !treatmentPlan) {
      setError("Please select a patient first for cleanup test");
      return;
    }

    try {
      setCleanupLoading(true);
      setCleanupResult(null);
      setError("");

      const fromDate = new Date(); // Clean up from today onwards
      const cleanupResult =
        await reminderCleanupService.deleteFutureRemindersWithReferences({
          patientRef: treatmentPlan.patient_ref,
          tbCode: treatmentPlan.tb_code,
          fromDate,
          dryRun: true, // Start with dry run to preview
        });

      setCleanupResult(cleanupResult);
    } catch (error: any) {
      console.error("Cleanup test error:", error);
      setError(`Cleanup failed: ${error.message}`);
    } finally {
      setCleanupLoading(false);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center gap-2">
        <TestTube className="h-6 w-6" />
        <h1 className="text-2xl font-bold">Intensive Phase Extension Test</h1>
      </div>

      {/* Patient Selection */}
      <Card>
        <CardHeader>
          <CardTitle>1. Select Patient with Active Treatment Plan</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingPatients ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading patients...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <Label htmlFor="patient">Patient</Label>
                <Select onValueChange={handlePatientSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a patient with active treatment" />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.map((patient) => (
                      <SelectItem key={patient.id} value={patient.id}>
                        {patient.first_name} {patient.last_name} (TB:{" "}
                        {patient.tb_code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedPatient && treatmentPlan && (
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    Selected: {selectedPatient.first_name}{" "}
                    {selectedPatient.last_name}
                    <br />
                    TB Code: {treatmentPlan.tb_code}
                    <br />
                    Treatment Plan ID: {treatmentPlan.id}
                    <br />
                    Status: {treatmentPlan.status}
                    <br />
                    Start Date:{" "}
                    {treatmentPlan.start_date?.toDate().toLocaleDateString()}
                    <br />
                    End Date:{" "}
                    {treatmentPlan.end_date?.toDate().toLocaleDateString()}
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Extension Parameters */}
      {selectedPatient && treatmentPlan && (
        <Card>
          <CardHeader>
            <CardTitle>2. Configure Extension Parameters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <Label htmlFor="checkupDate">Month 2 Checkup Date</Label>
                <Input
                  id="checkupDate"
                  type="date"
                  value={checkupDate}
                  onChange={(e) => setCheckupDate(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="sputumResult">Sputum Result</Label>
                <Select value={sputumResult} onValueChange={setSputumResult}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select sputum result" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Positive">Positive</SelectItem>
                    <SelectItem value="Scanty (1-9 AFB/100 fields)">
                      Scanty (1-9 AFB/100 fields)
                    </SelectItem>
                    <SelectItem value="1+ (10-99 AFB/100 fields)">
                      1+ (10-99 AFB/100 fields)
                    </SelectItem>
                    <SelectItem value="2+ (1-10 AFB/field in 50 fields)">
                      2+ (1-10 AFB/field in 50 fields)
                    </SelectItem>
                    <SelectItem value="3+ (&gt;10 AFB/field in 20 fields)">
                      3+ (&gt;10 AFB/field in 20 fields)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="reason">Reason (Optional)</Label>
                <Textarea
                  id="reason"
                  placeholder="Additional reason for extension..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Test Button */}
      {selectedPatient && treatmentPlan && (
        <Card>
          <CardHeader>
            <CardTitle>3. Execute Extension Test</CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              onClick={handleExtensionTest}
              disabled={loading || !checkupDate || !sputumResult}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Executing Extension...
                </>
              ) : (
                <>
                  <TestTube className="mr-2 h-4 w-4" />
                  Test Intensive Phase Extension
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Cleanup Button */}
      <Card>
        <CardHeader>
          <CardTitle>4. Execute Cleanup Test</CardTitle>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleCleanupTest}
            disabled={cleanupLoading}
            className="w-full"
          >
            {cleanupLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Cleaning up reminders...
              </>
            ) : (
              <>Clean Up Reminders</>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Results */}
      {error && (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              Extension Test Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <strong>Status:</strong> {result.success ? "Success" : "Failed"}
              </div>
              <div>
                <strong>Message:</strong> {result.message}
              </div>
              {result.newEndDate && (
                <div>
                  <strong>New Treatment End Date:</strong>{" "}
                  {result.newEndDate.toLocaleDateString()}
                </div>
              )}
              {result.extensionStartDate && (
                <div>
                  <strong>Extension Start Date:</strong>{" "}
                  {result.extensionStartDate.toLocaleDateString()}
                </div>
              )}
              {result.smsStatus && (
                <div>
                  <strong>SMS Status:</strong> {result.smsStatus}
                </div>
              )}
              {result.notificationId && (
                <div>
                  <strong>Notification ID:</strong> {result.notificationId}
                </div>
              )}

              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <strong>Full Result Object:</strong>
                <pre className="mt-2 text-sm overflow-auto">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {cleanupResult && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {cleanupResult.success ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
              Cleanup Test Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <strong>Status:</strong>{" "}
                {cleanupResult.success ? "Success" : "Failed"}
              </div>
              <div>
                <strong>Message:</strong> {cleanupResult.message}
              </div>

              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <strong>Full Result Object:</strong>
                <pre className="mt-2 text-sm overflow-auto">
                  {JSON.stringify(cleanupResult, null, 2)}
                </pre>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Instructions */}
      <Card>
        <CardHeader>
          <CardTitle>Testing Instructions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm text-gray-600">
            <p>
              1. Select a patient with an active treatment plan from the
              dropdown
            </p>
            <p>
              2. Set the Month 2 checkup date (defaults to 2 months after
              treatment start)
            </p>
            <p>
              3. Choose a positive sputum result that would trigger extension
            </p>
            <p>4. Optionally add a custom reason</p>
            <p>5. Click "Test Intensive Phase Extension" to execute</p>
            <p className="font-medium text-yellow-600">
              ⚠️ This will actually modify the database - use test data only!
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
