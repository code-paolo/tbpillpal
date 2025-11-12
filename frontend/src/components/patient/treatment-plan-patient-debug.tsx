import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  DocumentReference,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

// Define interfaces for our data
interface PatientData extends DocumentData {
  id: string;
  tb_code?: string;
  status?: string;
  user_ref?: DocumentReference;
  [key: string]: any;
}

interface UserData {
  first_name?: string;
  last_name?: string;
  [key: string]: any;
}

/**
 * Debug component to diagnose issues with finding patients who have ongoing treatment plans
 */
export function TreatmentPlanPatientDebug() {
  const [loading, setLoading] = useState(false);
  const [patients, setPatients] = useState<PatientData[]>([]);
  const [patientsWithTreatmentPlans, setPatientsWithTreatmentPlans] = useState<
    PatientData[]
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<any[]>([]);

  // Function to run the diagnostic
  const runDiagnostic = async () => {
    setLoading(true);
    setError(null);
    setDebugInfo([]);
    const debugLog: any[] = [];

    try {
      // 1. Fetch all patients
      debugLog.push({
        step: "Fetching all patients",
        timestamp: new Date().toISOString(),
      });
      const patientsSnapshot = await getDocs(
        collection(db, COLLECTIONS.PATIENTS)
      );
      const allPatients = patientsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as PatientData[];

      setPatients(allPatients);
      debugLog.push({
        step: "Patients fetched",
        count: allPatients.length,
        timestamp: new Date().toISOString(),
      });

      // 2. For each patient, check if they have an ongoing treatment plan
      debugLog.push({
        step: "Checking for ongoing treatment plans",
        timestamp: new Date().toISOString(),
      });
      const patientsWithPlans: PatientData[] = [];
      const detailedResults = [];

      for (const patient of allPatients) {
        // Skip deceased patients
        if (patient.status === "deceased") {
          debugLog.push({
            step: "Skipping deceased patient",
            patientId: patient.id,
            timestamp: new Date().toISOString(),
          });
          continue;
        }

        // Create a document reference for the patient
        const patientRef = doc(db, COLLECTIONS.PATIENTS, patient.id);

        // Query for ongoing treatment plans
        const plansQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PLAN),
          where("patient_ref", "==", patientRef),
          where("status", "==", "Ongoing")
        );

        try {
          const plansSnapshot = await getDocs(plansQuery);

          detailedResults.push({
            patientId: patient.id,
            tb_code: patient.tb_code || "N/A",
            hasOngoingPlans: !plansSnapshot.empty,
            planCount: plansSnapshot.size,
            planIds: plansSnapshot.docs.map((d) => d.id),
            timestamp: new Date().toISOString(),
          });

          if (!plansSnapshot.empty) {
            // Get user data for this patient
            let userData: UserData = { first_name: "Unknown", last_name: "" };
            if (patient.user_ref) {
              try {
                const userSnap = await getDoc(patient.user_ref);
                if (userSnap.exists()) {
                  userData = userSnap.data() as UserData;
                }
              } catch (userError) {
                debugLog.push({
                  step: "Error fetching user data",
                  patientId: patient.id,
                  error: (userError as Error).message,
                  timestamp: new Date().toISOString(),
                });
              }
            }

            patientsWithPlans.push({
              ...patient,
              first_name: userData.first_name || "Unknown",
              last_name: userData.last_name || "",
              name:
                `${userData.first_name || ""} ${
                  userData.last_name || ""
                }`.trim() || "Unknown",
              planIds: plansSnapshot.docs.map((d) => d.id),
            });
          }
        } catch (queryError) {
          // This is critical - if there's an index error, it will show here
          debugLog.push({
            step: "Error querying treatment plans",
            patientId: patient.id,
            error: (queryError as Error).message,
            stack: (queryError as Error).stack,
            timestamp: new Date().toISOString(),
          });
          setError(
            `Error querying treatment plans: ${(queryError as Error).message}`
          );
        }
      }

      setPatientsWithTreatmentPlans(patientsWithPlans);
      debugLog.push({
        step: "Completed patient treatment plan checks",
        patientsWithPlansCount: patientsWithPlans.length,
        timestamp: new Date().toISOString(),
        detailedResults,
      });
    } catch (err) {
      setError(`Diagnostic failed: ${(err as Error).message}`);
      debugLog.push({
        step: "Diagnostic failed",
        error: (err as Error).message,
        stack: (err as Error).stack,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
      setDebugInfo(debugLog);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Treatment Plan Patient Diagnostic</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Button onClick={runDiagnostic} disabled={loading} className="mb-4">
            {loading ? "Running Diagnostic..." : "Run Diagnostic"}
          </Button>

          {error && (
            <div className="p-4 mb-4 border border-red-500 rounded bg-red-50 text-red-800">
              <h3 className="font-bold">Error</h3>
              <p className="whitespace-pre-wrap">{error}</p>
            </div>
          )}

          <div className="mb-4">
            <h3 className="text-lg font-semibold mb-2">Summary</h3>
            <p>Total patients: {patients.length}</p>
            <p>
              Patients with ongoing treatment plans:{" "}
              {patientsWithTreatmentPlans.length}
            </p>
          </div>

          {patientsWithTreatmentPlans.length > 0 && (
            <div className="mb-4">
              <h3 className="text-lg font-semibold mb-2">
                Patients with Ongoing Treatment Plans
              </h3>
              <div className="border rounded overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Name
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        TB Code
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Plan IDs
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {patientsWithTreatmentPlans.map((patient) => (
                      <tr key={patient.id}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {patient.name}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {patient.tb_code || "N/A"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {patient.status || "N/A"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {patient.planIds?.join(", ") || "N/A"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <h3 className="text-lg font-semibold mb-2">Debug Log</h3>
            <pre className="p-4 bg-gray-100 rounded overflow-auto max-h-96 text-xs">
              {JSON.stringify(debugInfo, null, 2)}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
