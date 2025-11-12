import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  DocumentReference,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";

/**
 * Fetches treatment phases for a specific treatment plan
 * @param treatmentPlanId The ID of the treatment plan
 * @returns Promise with an array of treatment phases
 */
export const getTreatmentPhases = async (treatmentPlanId: string) => {
  try {
    const treatmentPlanRef = doc(
      db,
      COLLECTIONS.TREATMENT_PLAN,
      treatmentPlanId
    );

    const q = query(
      collection(db, COLLECTIONS.TREATMENT_PHASES),
      where("treatment_plan_ref", "==", treatmentPlanRef),
      orderBy("phase_number", "asc")
    );

    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      return [];
    }

    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  } catch (error) {
    console.error("Error fetching treatment phases:", error);
    return [];
  }
};
