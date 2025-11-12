import {
  collection,
  query,
  where,
  getDocs,
  doc,
  DocumentReference,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Fetches all patients with their user data
 */
export const fetchPatients = async () => {
  const patientsQuery = query(collection(db, "patients"));
  const querySnapshot = await getDocs(patientsQuery);

  const patientData = await Promise.all(
    querySnapshot.docs.map(async (patientDoc) => {
      const data = patientDoc.data();
      // Get user data - ensure we're using document reference properly
      let userData: {
        first_name?: string;
        last_name?: string;
        [key: string]: any;
      } = {};

      // Check if user_ref exists and handle different potential formats
      if (data.user_ref) {
        try {
          let userRef;

          // Handle different ways user_ref might be stored
          if (typeof data.user_ref === "string") {
            // If it's a string, create a doc reference from it
            userRef = doc(db, "users", data.user_ref);
          } else if (
            data.user_ref.path &&
            typeof data.user_ref.path === "string"
          ) {
            // If it has a path property, use it as a DocumentReference directly
            userRef = data.user_ref as DocumentReference;
          } else if (data.user_ref.id && typeof data.user_ref.id === "string") {
            // If it has an ID but no path, create a reference from the ID
            userRef = doc(db, "users", data.user_ref.id);
          }

          if (userRef) {
            const userDoc = await getDoc(userRef);
            if (userDoc.exists()) {
              userData = userDoc.data();
            } else {
              console.warn(`User document not found for ID: ${userRef.id}`);
            }
          } else {
            console.warn(
              "Could not create a valid user reference",
              data.user_ref
            );
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
        }
      }

      // Create a safe name that won't cause type errors
      const firstName = userData.first_name || "";
      const lastName = userData.last_name || "";
      const tbCode = data.tb_code || "Unknown";

      return {
        id: patientDoc.id,
        docRef: patientDoc.ref, // Store document reference
        tb_code: tbCode,
        name: `${firstName} ${lastName} (${tbCode})`.trim(),
        ...data,
        userData, // Include the userData for additional access if needed
      };
    })
  );

  return patientData;
};

/**
 * Fetches a patient's progress data from the treatment_progress collection
 */
export const fetchPatientProgress = async (
  patientRef: DocumentReference,
  tbCode: string
) => {
  console.log("Querying treatment_progress with:", {
    patientRef: patientRef?.path || "invalid ref",
    tbCode,
  });

  // Try multiple strategies to find the progress data
  let progressSnapshot;

  // Strategy 1: Try with both patient_ref and tb_code
  try {
    const progressQuery = query(
      collection(db, "treatment_progress"),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", tbCode)
    );
    progressSnapshot = await getDocs(progressQuery);
    console.log(
      `Strategy 1: Found ${progressSnapshot.docs.length} progress records`
    );
  } catch (error) {
    console.error("Error in query strategy 1:", error);
    progressSnapshot = { empty: true, docs: [] };
  }

  // Strategy 2: If no results, try with just patient_ref
  if (progressSnapshot.empty) {
    try {
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("patient_ref", "==", patientRef)
      );
      progressSnapshot = await getDocs(progressQuery);
      console.log(
        `Strategy 2: Found ${progressSnapshot.docs.length} progress records`
      );
    } catch (error) {
      console.error("Error in query strategy 2:", error);
    }
  }

  // Strategy 3: If still no results, try with just tb_code
  if (progressSnapshot.empty) {
    try {
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("tb_code", "==", tbCode)
      );
      progressSnapshot = await getDocs(progressQuery);
      console.log(
        `Strategy 3: Found ${progressSnapshot.docs.length} progress records`
      );
    } catch (error) {
      console.error("Error in query strategy 3:", error);
    }
  }

  let recoveryPercentage = 0;
  let streak = 0;

  if (!progressSnapshot.empty) {
    const progressData = progressSnapshot.docs[0].data();
    // Make sure we convert values to proper type
    recoveryPercentage =
      typeof progressData.recovery_percentage === "number"
        ? progressData.recovery_percentage
        : parseFloat(progressData.recovery_percentage) || 0;

    streak =
      typeof progressData.adherence_streak === "number"
        ? progressData.adherence_streak
        : parseInt(progressData.adherence_streak) || 0;

    console.log("Found progress data:", { recoveryPercentage, streak });
  } else {
    console.warn("No progress data found for patient with any query strategy");
  }

  return {
    recoveryPercentage,
    streak,
    progressDoc: progressSnapshot.empty ? null : progressSnapshot.docs[0],
  };
};
