import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  query,
  where,
  addDoc,
  serverTimestamp,
} from "firebase/firestore";

// Standard TB regimen: 2HRZE/4HR
// 2 months of HRZE (Intensive phase) followed by 4 months of HR (Continuation phase)

// Medications in the regimen
export const REGIMEN_MEDICATIONS = {
  // Intensive phase medications (HRZE)
  INTENSIVE: [
    {
      name: "Isoniazid (H)",
      dosage: "300mg daily",
      description: "Bactericidal against actively growing tubercle bacilli",
    },
    {
      name: "Rifampicin (R)",
      dosage: "600mg daily",
      description: "Bactericidal agent that inhibits RNA synthesis",
    },
    {
      name: "Pyrazinamide (Z)",
      dosage: "1500mg daily",
      description: "Active against semidormant tubercle bacilli",
    },
    {
      name: "Ethambutol (E)",
      dosage: "800mg daily",
      description: "Bacteriostatic agent that prevents cell wall synthesis",
    },
  ],

  // Continuation phase medications (HR) - corrected to include both H and R
  CONTINUATION: [
    {
      name: "Isoniazid (H)",
      dosage: "300mg daily",
      description: "Bactericidal against actively growing tubercle bacilli",
    },
    {
      name: "Rifampicin (R)",
      dosage: "600mg daily",
      description: "Bactericidal agent that inhibits RNA synthesis",
    },
  ],
};

export const DEFAULT_REGIMEN = {
  name: "2HRZE/4HR",
  description:
    "2 months Isoniazid, Rifampicin, Pyrazinamide, Ethambutol + 4 months Isoniazid, Rifampicin",
  recommended_duration_days: 180, // 2 months (60 days) + 4 months (120 days)
};

/**
 * Ensures the default 2HRZE/4HR regimen exists in the database
 * If not found, it will be created
 * Returns the regimen ID
 */
export const ensureDefaultRegimenExists = async (): Promise<string> => {
  try {
    // Check if the default regimen already exists
    const regimensCollection = collection(db, "regimens");
    const q = query(
      regimensCollection,
      where("name", "==", DEFAULT_REGIMEN.name)
    );
    const querySnapshot = await getDocs(q);

    // If it exists, return its ID
    if (!querySnapshot.empty) {
      return querySnapshot.docs[0].id;
    }

    // If not, create it
    const docRef = await addDoc(regimensCollection, {
      ...DEFAULT_REGIMEN,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    console.log(`Created default 2HRZE/4HR regimen with ID: ${docRef.id}`);
    return docRef.id;
  } catch (error) {
    console.error("Error ensuring default regimen exists:", error);
    throw new Error("Failed to ensure default regimen exists");
  }
};

/**
 * Calculate treatment phase end dates based on start date
 * @param startDate The treatment start date
 * @returns Object containing intensive and continuation phase end dates
 */
export const calculateTreatmentPhaseDates = (startDate: Date) => {
  const intensivePhaseEndDate = new Date(startDate);
  intensivePhaseEndDate.setDate(startDate.getDate() + 60); // 2 months (60 days)

  const continuationPhaseStartDate = new Date(intensivePhaseEndDate);
  continuationPhaseStartDate.setDate(intensivePhaseEndDate.getDate() + 1);

  const continuationPhaseEndDate = new Date(startDate);
  continuationPhaseEndDate.setDate(startDate.getDate() + 180); // 6 months (180 days) total

  return {
    intensivePhaseEndDate,
    continuationPhaseStartDate,
    continuationPhaseEndDate,
  };
};
