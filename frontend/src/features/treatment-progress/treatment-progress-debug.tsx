import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { treatmentProgressService } from "../treatment-plan/treatment-progress-service";
import { collection, getDocs, query, where } from "firebase/firestore";

export function TreatmentProgressDebug() {
  const { tbCode } = useParams<{ tbCode: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [rawFirestoreData, setRawFirestoreData] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      if (!tbCode) {
        setError("No TB code provided");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        console.log("Treatment Progress Service:", treatmentProgressService);
        console.log("Fetching data for TB code:", tbCode);

        // First try using the service
        const progressData =
          await treatmentProgressService.getTreatmentProgressByTbCode(tbCode);
        console.log("Progress data from service:", progressData);
        setData(progressData);

        // Then try a direct Firestore query to see if there's any difference
        try {
          console.log(
            "Attempting direct Firestore query for treatment_progress collection"
          );
          const treatmentProgressCollection = collection(
            db,
            "treatment_progress"
          );
          const q = query(
            treatmentProgressCollection,
            where("tb_code", "==", tbCode)
          );

          const querySnapshot = await getDocs(q);
          console.log(
            "Direct Firestore query snapshot size:",
            querySnapshot.size
          );

          const rawResults = querySnapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          }));

          console.log("Raw Firestore results:", rawResults);
          setRawFirestoreData(rawResults);
        } catch (firestoreError) {
          console.error("Error in direct Firestore query:", firestoreError);
        }
      } catch (err) {
        console.error("Error fetching treatment progress:", err);
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tbCode]);

  return (
    <div className="container mx-auto py-8 px-4">
      <Button variant="ghost" onClick={() => navigate(-1)} className="mb-4">
        Back
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Treatment Progress Debug</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p>Loading...</p>
          ) : error ? (
            <div className="text-red-500">
              <h2>Error:</h2>
              <p>{error}</p>
            </div>
          ) : (
            <div>
              <h2>TB Code: {tbCode}</h2>
              <h3 className="mt-4">Service Results:</h3>
              <pre className="bg-gray-100 p-4 rounded mt-2 overflow-auto max-h-[300px]">
                {JSON.stringify(data, null, 2)}
              </pre>

              <h3 className="mt-6">Direct Firestore Query Results:</h3>
              <pre className="bg-gray-100 p-4 rounded mt-2 overflow-auto max-h-[300px]">
                {JSON.stringify(rawFirestoreData, null, 2)}
              </pre>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
