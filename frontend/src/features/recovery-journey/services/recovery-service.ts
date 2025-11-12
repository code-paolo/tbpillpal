import {
  collection,
  query,
  where,
  getDocs,
  doc,
  addDoc,
  serverTimestamp,
  DocumentReference,
  updateDoc,
  orderBy,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface RecoveryEntry {
  id: string;
  recovery_score: number;
  recovery_subject: string;
  recovery_description: string;
  created_at: Date;
  [key: string]: any;
}

export interface RecoveryFormData {
  patient_id: string;
  tb_code: string;
  recovery_score: number;
  recovery_subject: string;
  recovery_description: string;
}

/**
 * Fetch recovery journey entries for a patient
 */
export const fetchRecoveryEntries = async (
  patient: any,
  patientRef: DocumentReference
): Promise<RecoveryEntry[]> => {
  console.log("Fetching recovery entries for patient:", patient.id);
  let querySnapshot;

  // Strategy 1: Try with both patient_ref and tb_code
  try {
    console.log("Strategy 1: Trying with patient_ref and tb_code");
    const entriesQuery = query(
      collection(db, "patient_recovery_journey"),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", patient.tb_code),
      orderBy("created_at", "desc")
    );

    querySnapshot = await getDocs(entriesQuery);
    console.log(`Strategy 1: Found ${querySnapshot.docs.length} entries`);

    if (querySnapshot.empty) {
      // Strategy 2: Try with just tb_code
      console.log("Strategy 2: Trying with just tb_code");
      const tbCodeQuery = query(
        collection(db, "patient_recovery_journey"),
        where("tb_code", "==", patient.tb_code),
        orderBy("created_at", "desc")
      );
      querySnapshot = await getDocs(tbCodeQuery);
      console.log(`Strategy 2: Found ${querySnapshot.docs.length} entries`);
    }

    if (querySnapshot.empty) {
      // Strategy 3: Try with just patient_ref
      console.log("Strategy 3: Trying with just patient_ref");
      const patientRefQuery = query(
        collection(db, "patient_recovery_journey"),
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc")
      );
      querySnapshot = await getDocs(patientRefQuery);
      console.log(`Strategy 3: Found ${querySnapshot.docs.length} entries`);
    }

    if (querySnapshot.empty) {
      // Strategy 4: Try with patient_id
      console.log("Strategy 4: Trying with patient_id");
      const patientIdQuery = query(
        collection(db, "patient_recovery_journey"),
        where("patient_id", "==", patient.id),
        orderBy("created_at", "desc")
      );
      querySnapshot = await getDocs(patientIdQuery);
      console.log(`Strategy 4: Found ${querySnapshot.docs.length} entries`);
    }
  } catch (error) {
    console.error("Error fetching recovery entries:", error);
    throw error;
  }

  const entryData = querySnapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      ...data,
      created_at: data.created_at?.toDate() || new Date(),
    };
  }) as RecoveryEntry[];

  // Sort by date (most recent first)
  entryData.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

  console.log(`Returning ${entryData.length} sorted recovery entries`);
  return entryData;
};

/**
 * Add a new recovery journey entry
 */
export const addRecoveryEntry = async (
  data: RecoveryFormData,
  isImproving: boolean
) => {
  console.log("Adding new recovery entry:", {
    patient_id: data.patient_id,
    tb_code: data.tb_code,
    recovery_score: data.recovery_score,
    subject: data.recovery_subject,
  });

  // Create proper document reference
  const patientRef = doc(db, "patients", data.patient_id);

  try {
    // Create new recovery journey entry
    const recoveryEntryRef = await addDoc(
      collection(db, "patient_recovery_journey"),
      {
        patient_ref: patientRef,
        patient_id: data.patient_id, // Add patient_id for easier querying
        tb_code: data.tb_code,
        recovery_score: data.recovery_score,
        recovery_subject: data.recovery_subject,
        recovery_description: data.recovery_description,
        created_at: serverTimestamp(),
      }
    );

    console.log("Successfully created recovery entry:", recoveryEntryRef.id);

    // Also add to patient timeline
    const timelineEntryRef = await addDoc(collection(db, "patient_timeline"), {
      patient_ref: patientRef,
      patient_id: data.patient_id, // Add patient_id for easier querying
      tb_code: data.tb_code,
      info: `Recovery milestone recorded: ${data.recovery_subject} (Score: ${data.recovery_score}/10)`,
      created_at: serverTimestamp(),
    });

    console.log("Successfully created timeline entry:", timelineEntryRef.id);

    // Update treatment progress - increase or decrease recovery percentage based on improvement
    await updateTreatmentProgress(data, patientRef, isImproving);

    return recoveryEntryRef;
  } catch (error) {
    console.error("Error adding recovery entry:", error);
    throw error;
  }
};

/**
 * Update treatment progress for a patient based on a new milestone
 */
export const updateTreatmentProgress = async (
  data: RecoveryFormData,
  patientRef: DocumentReference,
  isImproving: boolean
) => {
  console.log("Updating treatment progress for patient:", data.patient_id);

  // Try multiple strategies to find the progress document
  let progressSnapshot;

  // Strategy 1: Try with both patient_ref and tb_code
  try {
    console.log("Strategy 1: Trying with patient_ref and tb_code");
    const progressQuery = query(
      collection(db, "treatment_progress"),
      where("patient_ref", "==", patientRef),
      where("tb_code", "==", data.tb_code)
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
      console.log("Strategy 2: Trying with just patient_ref");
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
      console.log("Strategy 3: Trying with just tb_code");
      const progressQuery = query(
        collection(db, "treatment_progress"),
        where("tb_code", "==", data.tb_code)
      );
      progressSnapshot = await getDocs(progressQuery);
      console.log(
        `Strategy 3: Found ${progressSnapshot.docs.length} progress records`
      );
    } catch (error) {
      console.error("Error in query strategy 3:", error);
    }
  }

  if (!progressSnapshot.empty) {
    const progressDoc = progressSnapshot.docs[0];
    const progressData = progressDoc.data();

    // Calculate new recovery percentage
    const currentRecovery = progressData.recovery_percentage || 0;

    // Adjust recovery score based on milestone score and patient improvement status
    let recoveryIncrease = 0;

    if (isImproving) {
      // Milestone contributes 1-5% based on score (1-10 scale) if improving
      recoveryIncrease = (data.recovery_score / 10) * 5;
    } else {
      // If not improving, milestone contributes less (0.5-2.5%)
      recoveryIncrease = (data.recovery_score / 10) * 2.5;

      // If significant negative milestone (score > 7), consider decreasing
      if (
        data.recovery_subject.toLowerCase().includes("complication") ||
        data.recovery_subject.toLowerCase().includes("deteriorat") ||
        data.recovery_subject.toLowerCase().includes("worsen")
      ) {
        recoveryIncrease = -recoveryIncrease; // Make it negative
      }
    }

    // Ensure recovery stays between 0-100%
    const newRecoveryPercentage = Math.min(
      Math.max(currentRecovery + recoveryIncrease, 0),
      100
    );

    console.log("Updating recovery percentage:", {
      currentRecovery,
      recoveryIncrease,
      newRecoveryPercentage,
    });

    // Update the document
    await updateDoc(progressDoc.ref, {
      recovery_percentage: newRecoveryPercentage,
      last_updated: serverTimestamp(),
    });

    return {
      updated: true,
      newRecoveryPercentage,
      progressRef: progressDoc.ref,
    };
  } else {
    console.log("No progress document found, creating new one");
    // If no progress document exists, create one
    const newProgressRef = await addDoc(collection(db, "treatment_progress"), {
      patient_ref: patientRef,
      patient_id: data.patient_id, // Add patient_id for easier querying
      tb_code: data.tb_code,
      recovery_percentage: Math.min((data.recovery_score / 10) * 5, 100),
      adherence_streak: 0,
      adherence_rate: 0,
      last_updated: serverTimestamp(),
    });

    return {
      created: true,
      newRecoveryPercentage: Math.min((data.recovery_score / 10) * 5, 100),
      progressRef: newProgressRef,
    };
  }
};

/**
 * Check if treatment plan should be completed (recovery at 100%)
 */
export const checkTreatmentCompletion = async (
  patientRef: DocumentReference,
  tbCode: string
) => {
  console.log("Checking treatment completion for patient:", patientRef.id);

  // Try multiple strategies to find the treatment plan
  let plansSnapshot;

  // Strategy 1: Try with both patient_ref and status
  try {
    console.log("Strategy 1: Trying with patient_ref and status");
    const plansQuery = query(
      collection(db, "treatment_plans"),
      where("patient_ref", "==", patientRef),
      where("status", "==", "Ongoing")
    );
    plansSnapshot = await getDocs(plansQuery);
    console.log(
      `Strategy 1: Found ${plansSnapshot.docs.length} treatment plans`
    );
  } catch (error) {
    console.error("Error in query strategy 1:", error);
    plansSnapshot = { empty: true, docs: [] };
  }

  // Strategy 2: If no results, try with just patient_ref
  if (plansSnapshot.empty) {
    try {
      console.log("Strategy 2: Trying with just patient_ref");
      const plansQuery = query(
        collection(db, "treatment_plans"),
        where("patient_ref", "==", patientRef)
      );
      plansSnapshot = await getDocs(plansQuery);
      console.log(
        `Strategy 2: Found ${plansSnapshot.docs.length} treatment plans`
      );
    } catch (error) {
      console.error("Error in query strategy 2:", error);
    }
  }

  // Strategy 3: If still no results, try with just tb_code
  if (plansSnapshot.empty) {
    try {
      console.log("Strategy 3: Trying with just tb_code");
      const plansQuery = query(
        collection(db, "treatment_plans"),
        where("tb_code", "==", tbCode)
      );
      plansSnapshot = await getDocs(plansQuery);
      console.log(
        `Strategy 3: Found ${plansSnapshot.docs.length} treatment plans`
      );
    } catch (error) {
      console.error("Error in query strategy 3:", error);
    }
  }

  return !plansSnapshot.empty;
};

/**
 * Update an existing recovery journey entry
 */
export const updateRecoveryEntry = async (
  entryId: string,
  data: Partial<RecoveryEntry>
): Promise<void> => {
  console.log("Updating recovery entry:", { entryId, data });

  try {
    // First check if the entry exists
    const entryRef = doc(db, "patient_recovery_journey", entryId);
    const entrySnap = await getDoc(entryRef);

    if (!entrySnap.exists()) {
      console.error("Recovery entry not found:", entryId);
      throw new Error(`Recovery entry with ID ${entryId} not found`);
    }

    // Validate required fields aren't being removed
    const updateData: Partial<RecoveryEntry> = {
      ...data,
      updated_at: serverTimestamp(),
    };

    // Ensure critical fields aren't being nullified
    if ("recovery_score" in updateData && updateData.recovery_score === null) {
      delete updateData.recovery_score;
    }
    if (
      "recovery_subject" in updateData &&
      updateData.recovery_subject === null
    ) {
      delete updateData.recovery_subject;
    }

    // Prevent modification of creation metadata
    delete updateData.created_at;
    delete updateData.id;

    // Attempt update with retry logic
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts) {
      try {
        await updateDoc(entryRef, updateData);
        console.log("Successfully updated recovery entry:", entryId);
        return;
      } catch (updateError) {
        attempts++;
        if (attempts === maxAttempts) {
          throw updateError;
        }
        // Wait before retry (exponential backoff)
        await new Promise((resolve) =>
          setTimeout(resolve, Math.pow(2, attempts) * 1000)
        );
      }
    }
  } catch (error) {
    console.error("Error updating recovery entry:", error);
    throw error;
  }
};
