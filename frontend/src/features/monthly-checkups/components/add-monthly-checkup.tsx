import React, { useState, useEffect } from "react";
import {
  doc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
} from "firebase/firestore";
import { useParams } from "react-router-dom";
import { db } from "@/lib/firebase";

// Just display the previous weight in the UI
const AddMonthlyCheckup: React.FC = () => {
  const { patientId, tbCode } = useParams<{
    patientId: string;
    tbCode: string;
  }>();
  const [previousWeight, setPreviousWeight] = useState<number | undefined>(
    undefined
  );
  const [isLoading, setIsLoading] = useState(true);

  // Fetch the patient's previous weight
  useEffect(() => {
    const fetchPreviousWeight = async () => {
      if (patientId && tbCode) {
        try {
          setIsLoading(true);
          const patientRef = doc(db, "patients", patientId);

          // Query the patient_weights collection to get the most recent weight
          const weightsQuery = query(
            collection(db, "patient_weights"),
            where("patient_ref", "==", patientRef),
            where("tb_code", "==", tbCode),
            orderBy("created_at", "desc"),
            limit(1)
          );

          const weightsSnapshot = await getDocs(weightsQuery);

          if (!weightsSnapshot.empty) {
            const weightRecord = weightsSnapshot.docs[0].data();
            setPreviousWeight(weightRecord.weight);
            console.log(`Found previous weight: ${weightRecord.weight}kg`);
          } else {
            setPreviousWeight(undefined);
            console.log("No previous weight records found");
          }
        } catch (error) {
          console.error("Error fetching previous weight:", error);
          setPreviousWeight(undefined);
        } finally {
          setIsLoading(false);
        }
      } else {
        setIsLoading(false);
      }
    };

    fetchPreviousWeight();
  }, [patientId, tbCode]);

  // Instead of trying to import and use the form directly, just show info about the previous weight
  return (
    <div className="p-4">
      <h1 className="text-2xl font-semibold mb-4">Monthly Checkup</h1>

      {isLoading ? (
        <p>Loading previous weight data...</p>
      ) : (
        <div className="bg-white p-4 rounded shadow">
          <h2 className="text-lg font-medium mb-2">
            Previous Weight Information
          </h2>
          {previousWeight ? (
            <p className="text-gray-800">
              Patient's previous recorded weight:{" "}
              <span className="font-bold">{previousWeight} kg</span>
            </p>
          ) : (
            <p className="text-gray-600">
              No previous weight records found for this patient.
            </p>
          )}
          <p className="mt-4 text-sm text-gray-500">
            Note: This component has been simplified to show the weight
            information. The full form can be accessed through the reminder
            scheduler or monthly checkups page.
          </p>
        </div>
      )}
    </div>
  );
};

export default AddMonthlyCheckup;
