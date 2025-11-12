import {
  collection,
  query,
  where,
  getDocs,
  DocumentReference,
  orderBy,
  limit,
  Timestamp,
  doc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// Define checkup type
export interface Checkup {
  id: string;
  checkup_date: Date;
  weight: number;
  symptom_review?: string;
  side_effects?: string;
  adherence_check?: string;
  [key: string]: any;
}

interface CheckupResult {
  checkups: Checkup[];
  latestCheckup: Checkup | null;
  previousCheckup: Checkup | null;
  isImproving: boolean;
}

/**
 * Attempts to fetch monthly checkups using multiple query strategies
 */
export const fetchMonthlyCheckups = async (
  patient: any,
  patientRef: DocumentReference
): Promise<CheckupResult> => {
  console.log("Attempting to fetch monthly checkups with multiple strategies");
  let checkupSnapshot = null;

  // Strategy 1: Try with patient reference and tb_code
  try {
    console.log("Strategy 1: Trying with patient_ref and tb_code");
    const checkupsQuery = query(
      collection(db, "monthly_checkup"),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", patient.tb_code),
      orderBy("checkup_date", "desc"),
      limit(2)
    );

    const result = await getDocs(checkupsQuery);
    console.log(`Strategy 1: Found ${result.docs.length} checkups`);

    if (!result.empty) {
      checkupSnapshot = result;
    }
  } catch (error) {
    console.warn("Strategy 1 failed:", error);
  }

  // Strategy 2: Try with just tb_code if strategy 1 failed
  if (!checkupSnapshot) {
    try {
      console.log("Strategy 2: Trying with just tb_code");
      const checkupsQuery = query(
        collection(db, "monthly_checkup"),
        where("tb_code", "==", patient.tb_code),
        orderBy("checkup_date", "desc"),
        limit(2)
      );

      const result = await getDocs(checkupsQuery);
      console.log(`Strategy 2: Found ${result.docs.length} checkups`);

      if (!result.empty) {
        checkupSnapshot = result;
      }
    } catch (error) {
      console.warn("Strategy 2 failed:", error);
    }
  }

  // Strategy 3: Try with just patient_ref if strategy 2 failed
  if (!checkupSnapshot) {
    try {
      console.log("Strategy 3: Trying with just patient_ref");
      const checkupsQuery = query(
        collection(db, "monthly_checkup"),
        where("patient_ref", "==", patientRef),
        orderBy("checkup_date", "desc"),
        limit(2)
      );

      const result = await getDocs(checkupsQuery);
      console.log(`Strategy 3: Found ${result.docs.length} checkups`);

      if (!result.empty) {
        checkupSnapshot = result;
      }
    } catch (error) {
      console.warn("Strategy 3 failed:", error);
    }
  }

  // Strategy 4: Try the collection name without underscore if strategy 3 failed
  if (!checkupSnapshot) {
    try {
      console.log("Strategy 4: Trying with collection name without underscore");
      const checkupsQuery = query(
        collection(db, "monthlycheckup"),
        where("tb_code", "==", patient.tb_code),
        orderBy("checkup_date", "desc"),
        limit(2)
      );

      const result = await getDocs(checkupsQuery);
      console.log(`Strategy 4: Found ${result.docs.length} checkups`);

      if (!result.empty) {
        checkupSnapshot = result;
      }
    } catch (error) {
      console.warn("Strategy 4 failed:", error);
    }
  }

  // Strategy 5: Try with patient ID if all other strategies failed
  if (!checkupSnapshot) {
    try {
      console.log("Strategy 5: Trying with patient ID");
      const checkupsQuery = query(
        collection(db, "monthly_checkup"),
        where("patient_id", "==", patient.id),
        orderBy("checkup_date", "desc"),
        limit(2)
      );

      const result = await getDocs(checkupsQuery);
      console.log(`Strategy 5: Found ${result.docs.length} checkups`);

      if (!result.empty) {
        checkupSnapshot = result;
      }
    } catch (error) {
      console.warn("Strategy 5 failed:", error);
    }
  }

  // If all strategies failed, return empty result
  if (!checkupSnapshot) {
    console.log("All monthly checkup fetch strategies failed");
    return {
      checkups: [],
      latestCheckup: null,
      previousCheckup: null,
      isImproving: true,
    };
  }

  // Process the checkups
  return processCheckups(checkupSnapshot);
};

/**
 * Process checkup data from firestore into usable format
 */
const processCheckups = (checkupsSnapshot: any): CheckupResult => {
  const checkups = checkupsSnapshot.docs.map((doc: any) => {
    const data = doc.data();

    // Handle dates from Firestore
    let checkupDate;
    try {
      if (data.checkup_date instanceof Timestamp) {
        checkupDate = data.checkup_date.toDate();
      } else if (data.checkup_date?.toDate) {
        checkupDate = data.checkup_date.toDate();
      } else if (data.checkup_date instanceof Date) {
        checkupDate = data.checkup_date;
      } else if (typeof data.checkup_date === "string") {
        checkupDate = new Date(data.checkup_date);
      } else {
        checkupDate = new Date();
        console.warn(
          "Using default date; checkup_date format not recognized:",
          data.checkup_date
        );
      }
    } catch (error) {
      console.error("Error parsing checkup date:", error);
      checkupDate = new Date();
    }

    // Handle weight parsing
    let weight = 0;
    try {
      weight =
        typeof data.weight === "number"
          ? data.weight
          : parseFloat(data.weight) || 0;
    } catch (error) {
      console.warn("Error parsing weight:", error);
    }

    return {
      id: doc.id,
      ...data,
      checkup_date: checkupDate,
      weight: weight,
      symptom_review: data.symptom_review || "",
      side_effects: data.side_effects || "",
      adherence_check: data.adherence_check || "",
    };
  }) as Checkup[];

  let isImproving = true;
  let latestCheckup: Checkup | null = null;
  let previousCheckup: Checkup | null = null;

  if (checkups.length >= 2) {
    latestCheckup = checkups[0];
    previousCheckup = checkups[1];

    // Determine if patient is improving based on symptoms, weight, etc.
    const hasSymptomImprovement =
      (!latestCheckup.symptom_review ||
        (latestCheckup.symptom_review &&
          !latestCheckup.symptom_review.toLowerCase().includes("worse"))) &&
      (!latestCheckup.side_effects ||
        (latestCheckup.side_effects &&
          !latestCheckup.side_effects.toLowerCase().includes("severe")));

    const hasWeightImprovement =
      latestCheckup.weight >= (previousCheckup.weight || 0);

    // Check adherence - "Fair" or "Good" are positive
    const hasGoodAdherence =
      !latestCheckup.adherence_check ||
      (latestCheckup.adherence_check &&
        (latestCheckup.adherence_check.toLowerCase().includes("good") ||
          latestCheckup.adherence_check.toLowerCase().includes("fair")));

    // Overall improvement status (2 out of 3 criteria)
    const improvementCriteria = [
      hasSymptomImprovement,
      hasWeightImprovement,
      hasGoodAdherence,
    ];
    const improvementCount = improvementCriteria.filter(Boolean).length;

    isImproving = improvementCount >= 2;

    console.log("Improvement analysis:", {
      hasSymptomImprovement,
      hasWeightImprovement,
      hasGoodAdherence,
      improvementCount,
      isImproving,
    });
  } else if (checkups.length === 1) {
    latestCheckup = checkups[0];
  }

  return {
    checkups,
    latestCheckup,
    previousCheckup,
    isImproving,
  };
};
