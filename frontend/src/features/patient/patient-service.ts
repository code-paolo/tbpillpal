import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  orderBy,
  limit,
  DocumentData,
  QueryDocumentSnapshot,
  setDoc,
  Timestamp,
  writeBatch,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Patient,
  PatientFormData,
  LabResults,
  AdverseReaction,
} from "./patient-schema";
import { rankService } from "../rank/rank-service";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { ReminderService } from "../reminders/services/reminder-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import { formatISO } from "date-fns";

// Collection references
const patientsCollection = collection(db, COLLECTIONS.PATIENTS);

// Instantiate ReminderService if it's a class
const reminderServiceInstance = new ReminderService();

// Create a new patient (user + patient record)
export const createPatient = async (
  patientData: PatientFormData
): Promise<string> => {
  try {
    console.log("Creating patient with Firebase Auth...");

    if (!patientData.email_address || !patientData.password) {
      throw new Error("Email and password are required");
    }
    // First create the Firebase Authentication user
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      patientData.email_address,
      patientData.password
    );

    // Get the Firebase UID
    const uid = userCredential.user.uid;
    console.log("Firebase Auth user created with UID:", uid);

    // Create the user document with UID as the document ID
    await setDoc(doc(db, COLLECTIONS.USERS, uid), {
      first_name: patientData.first_name,
      middle_name: patientData.middle_name || "",
      last_name: patientData.last_name,
      suffix: patientData.suffix || "",
      sex: patientData.sex,
      birth_date: patientData.birth_date,
      email_address: patientData.email_address,
      contact_number: patientData.contact_number,
      house_no: patientData.house_no || "",
      street: patientData.street || "",
      barangay: patientData.barangay,
      is_password_changed: false,
      city: patientData.city,
      province: patientData.province,
      user_type: "patient",
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    console.log("User document created with UID:", uid);

    // Generate TB code
    const tbCode = `TB${Date.now().toString().slice(-6)}`;

    // Log the rank_ref if it exists
    console.log(
      "Creating patient document with rank_ref:",
      patientData.rank_ref
        ? {
            path: patientData.rank_ref.path,
            id: patientData.rank_ref.id,
            type: patientData.rank_ref.type,
          }
        : "null or undefined"
    );

    // Create the patient document with proper user_ref
    const patientDoc = await addDoc(patientsCollection, {
      user_ref: doc(db, COLLECTIONS.USERS, uid), // Create proper DocumentReference with Firebase UID
      patient_type: "new",
      status: "active",
      tb_code: tbCode,
      streak: patientData.streak || 0, // Use streak from patientData if available, otherwise 0
      experience: patientData.experience || 0, // Use experience from patientData if available, otherwise 0
      rank_ref: patientData.rank_ref, // Ensure rank_ref is included
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    console.log("Patient document created with ID:", patientDoc.id);

    // Create initial treatment progress record
    await addDoc(collection(db, COLLECTIONS.TREATMENT_PROGRESS), {
      patient_ref: doc(db, COLLECTIONS.PATIENTS, patientDoc.id), // Create proper DocumentReference
      tb_code: tbCode,
      current_phase: "Intensive", // Default to Intensive phase
      total_expected_duration: 0,
      days_completed: 0,
      adherence_rate: 0,
      weight_gain: 0,
      lab_conversion: false,
      recovery_percentage: 0,
      last_updated: serverTimestamp(),
    });
    console.log("Treatment progress record created");

    // Add to patient timeline
    try {
      await patientTimelineService.addTimelineEntry({
        patient_ref: doc(db, COLLECTIONS.PATIENTS, patientDoc.id), // Use the created patient document reference
        tb_code: tbCode,
        info: `Patient account created and registered. Patient Type: new, TB Code: ${tbCode}.`,
      });
    } catch (timelineError) {
      console.error(
        "Failed to log patient creation to timeline:",
        timelineError
      );
      // Non-critical, so don't re-throw
    }

    return patientDoc.id;
  } catch (error) {
    console.error("Error creating patient:", error);
    throw error;
  }
};

// Patient interface with user fields for the listing
interface PatientWithUserFields extends Patient {
  first_name: string;
  last_name: string;
}

// Get all patients (without pagination)
export const getPatients = async (): Promise<PatientWithUserFields[]> => {
  try {
    console.log("Fetching patients...");
    const q = query(patientsCollection, orderBy("created_at", "desc"));

    const querySnapshot = await getDocs(q);
    console.log(`Found ${querySnapshot.docs.length} patient documents`);

    const patients = await Promise.all(
      querySnapshot.docs.map(async (patientDoc) => {
        const patientData = patientDoc.data();

        // Handle different formats of user_ref
        let userDocRef;
        const userRef = patientData.user_ref;

        // Check if it's already a DocumentReference
        if (userRef && typeof userRef.path === "string") {
          userDocRef = userRef;
        }
        // Check if it's a string ID
        else if (typeof userRef === "string") {
          userDocRef = doc(db, COLLECTIONS.USERS, userRef);
        }
        // Check if it has a document path stored
        else if (userRef && userRef.path) {
          const pathParts = userRef.path.split("/");
          if (pathParts.length >= 2) {
            const docId = pathParts[pathParts.length - 1];
            userDocRef = doc(db, COLLECTIONS.USERS, docId);
          }
        }
        // Handle firebase uid property
        else if (userRef && userRef.id) {
          userDocRef = doc(db, COLLECTIONS.USERS, userRef.id);
        }

        if (!userDocRef) {
          console.error(
            "Could not determine user reference for patient:",
            patientDoc.id
          );
          return null;
        }

        try {
          const userDocSnap = await getDoc(userDocRef);

          if (!userDocSnap.exists()) {
            console.error(
              `User document does not exist for patient ${patientDoc.id}`
            );
            return null;
          }

          const userData = userDocSnap.data() as Record<string, any>;

          return {
            id: patientDoc.id,
            user_ref: userDocRef.id,
            patient_type: patientData.patient_type || "new",
            tb_code: patientData.tb_code || "",
            experience: patientData.experience || 0,
            created_at: patientData.created_at,
            updated_at: patientData.updated_at,

            // Include all user fields needed for display
            first_name: userData.first_name || "",
            middle_name: userData.middle_name || "",
            last_name: userData.last_name || "",
            suffix: userData.suffix || "",
            sex: userData.sex || "",
            birth_date: userData.birth_date,
            email_address: userData.email_address || "",
            contact_number: userData.contact_number || "",
            house_no: userData.house_no || "",
            street: userData.street || "",
            barangay: userData.barangay || "",
            city: userData.city || "",
            province: userData.province || "",
          };
        } catch (error) {
          console.error(
            `Error fetching user data for patient ${patientDoc.id}:`,
            error
          );
          return null;
        }
      })
    );

    // Filter out null values (failed retrievals)
    const validPatients = patients.filter(
      (patient) => patient !== null
    ) as PatientWithUserFields[];
    console.log(
      `Successfully processed ${validPatients.length} patients with user data`
    );

    return validPatients;
  } catch (error) {
    console.error("Error fetching patients:", error);
    throw error;
  }
};

// Get patient by TB code
export const getPatientByTbCode = async (tbCode: string) => {
  try {
    const q = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("tb_code", "==", tbCode)
    );

    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      return null;
    }

    const patientDoc = snapshot.docs[0];
    const patientData = patientDoc.data();

    // Get user data
    const userSnapshot = await getDoc(patientData.user_ref);

    if (!userSnapshot.exists()) {
      throw new Error("User not found for this patient");
    }

    return {
      id: patientDoc.id,
      ...patientData,
      user: {
        id: userSnapshot.id,
        ...(userSnapshot.data() as Record<string, any>),
      },
    };
  } catch (error) {
    console.error("Error getting patient by TB code:", error);
    throw error;
  }
};

// Record lab results
export const recordLabResults = async (labData: LabResults) => {
  try {
    const labRef = await addDoc(collection(db, COLLECTIONS.LAB_RESULTS), {
      ...labData,
      created_at: serverTimestamp(),
    });

    // If this is a sputum test, update treatment progress lab conversion
    if (labData.test_type === "Sputum") {
      await updateTreatmentProgressLabConversion(
        labData.patient_ref,
        labData.tb_code,
        labData.result
      );
    }

    return labRef.id;
  } catch (error) {
    console.error("Error recording lab results:", error);
    throw error;
  }
};

// Record adverse reaction
export const recordAdverseReaction = async (reactionData: AdverseReaction) => {
  try {
    const reactionRef = await addDoc(
      collection(db, COLLECTIONS.ADVERSE_REACTION),
      {
        ...reactionData,
        created_at: serverTimestamp(),
      }
    );

    // Add to patient timeline
    await addDoc(collection(db, COLLECTIONS.PATIENT_TIMELINE), {
      patient_ref: reactionData.patient_ref,
      tb_code: reactionData.tb_code,
      info: `Adverse reaction to ${reactionData.medication_name}: ${reactionData.reaction_description} (${reactionData.severity})`,
      created_at: serverTimestamp(),
    });

    return reactionRef.id;
  } catch (error) {
    console.error("Error recording adverse reaction:", error);
    throw error;
  }
};

// Convert Firestore data to Patient object
export const convertToPatient = (
  doc: QueryDocumentSnapshot<DocumentData>
): Patient => {
  const data = doc.data();
  return {
    id: doc.id,
    first_name: data.first_name || "",
    last_name: data.last_name || "",
    middle_name: data.middle_name || "",
    tb_code: data.tb_code || "",
    patient_type: data.patient_type || "",
    sex: data.sex || "",
    birth_date: data.birth_date ? data.birth_date.toDate() : null,
    barangay: data.barangay || "",
    city: data.city || "",
    province: data.province || "",
    contact_number: data.contact_number || "",
    email_address: data.email_address || "",
    house_no: data.house_no || "",
    street: data.street || "",
    user_ref: data.user_ref || null,
    experience: data.experience || 0,
    created_at: data.created_at ? data.created_at.toDate() : null,
    updated_at: data.updated_at ? data.updated_at.toDate() : null,
    streak: 0,
  };
};

// Get all patients
export const getAllPatients = async (): Promise<Patient[]> => {
  try {
    const q = query(patientsCollection);
    const querySnapshot = await getDocs(q);

    const patients = querySnapshot.docs.map((doc) => convertToPatient(doc));
    return patients;
  } catch (error) {
    console.error("Error fetching patients:", error);
    return [];
  }
};

// Get a specific patient by ID
export const getPatientById = async (
  patientId: string
): Promise<Patient | null> => {
  try {
    console.log(`[getPatientById] Fetching patient with ID: ${patientId}...`);
    const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const patientDocSnap = await getDoc(patientDocRef);

    if (!patientDocSnap.exists()) {
      console.warn(`[getPatientById] Patient with ID ${patientId} not found.`);
      return null;
    }

    // patientSpecificData contains all fields from the patient document,
    // including its own 'status' and 'date_of_death' if they exist there.
    const patientSpecificData = patientDocSnap.data() as Patient;
    console.log(
      "[getPatientById] Base patient-specific data fetched (from patients collection):",
      JSON.stringify(patientSpecificData, null, 2)
    );
    console.log(
      "[getPatientById] Patient-specific status:",
      patientSpecificData.status
    );
    console.log(
      "[getPatientById] Patient-specific date_of_death:",
      patientSpecificData.date_of_death
    );

    const userRef = patientSpecificData.user_ref as
      | DocumentReference
      | undefined;
    let combinedData: Patient = {
      id: patientDocSnap.id, // Ensure id from patient document is primary
      ...patientSpecificData, // Spread all fields from patient document first
    };

    if (userRef && typeof userRef.path === "string") {
      console.log(
        `[getPatientById] Fetching user data from ref: ${userRef.path}`
      );
      try {
        const userDocSnap = await getDoc(userRef);
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          console.log(
            "[getPatientById] User data fetched (from users collection):",
            JSON.stringify(userData, null, 2)
          );

          // Merge specific fields from userData, potentially overriding if necessary,
          // but status and date_of_death from patientSpecificData should be preserved
          // unless explicitly decided otherwise.
          combinedData = {
            ...combinedData, // Start with what we have (patient data + id)
            first_name: userData.first_name || combinedData.first_name,
            middle_name: userData.middle_name || combinedData.middle_name,
            last_name: userData.last_name || combinedData.last_name,
            suffix: userData.suffix || combinedData.suffix,
            sex: userData.sex || combinedData.sex, // If sex is primarily on user doc
            birth_date: userData.birth_date || combinedData.birth_date, // If birth_date is primarily on user doc
            email_address: userData.email_address || combinedData.email_address,
            contact_number:
              userData.contact_number || combinedData.contact_number,
            house_no: userData.house_no || combinedData.house_no,
            street: userData.street || combinedData.street,
            barangay: userData.barangay || combinedData.barangay,
            city: userData.city || combinedData.city,
            province: userData.province || combinedData.province,
            // DO NOT overwrite status and date_of_death if they are primarily on the patient collection
            // The ...patientSpecificData spread already included them.
            // If users collection *could* have a more up-to-date status (e.g. user account status),
            // then a more complex merging logic would be needed, e.g.:
            // status: userData.status_from_user_account || combinedData.status,
          };
        } else {
          console.warn(
            `[getPatientById] User document not found for user_ref: ${userRef.path}`
          );
        }
      } catch (userFetchError) {
        console.error(
          `[getPatientById] Error fetching user document for ${userRef.path}:`,
          userFetchError
        );
      }
    } else {
      console.warn(
        `[getPatientById] Patient ${patientId} does not have a valid user_ref.`
      );
    }

    console.log(
      "[getPatientById] Final combined patient data before return:",
      JSON.stringify(combinedData, null, 2)
    );
    return combinedData;
  } catch (error) {
    console.error(
      `[getPatientById] Error fetching patient by ID ${patientId}:`,
      error
    );
    throw error;
  }
};

// Search patients by name or TB code
export const searchPatients = async (
  searchTerm: string
): Promise<Patient[]> => {
  try {
    // Search by first name
    const firstNameQuery = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("first_name", ">=", searchTerm),
      where("first_name", "<=", searchTerm + "\uf8ff"),
      limit(5)
    );

    // Search by last name
    const lastNameQuery = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("last_name", ">=", searchTerm),
      where("last_name", "<=", searchTerm + "\uf8ff"),
      limit(5)
    );

    // Search by TB code
    const tbCodeQuery = query(
      collection(db, COLLECTIONS.PATIENTS),
      where("tb_code", ">=", searchTerm),
      where("tb_code", "<=", searchTerm + "\uf8ff"),
      limit(5)
    );

    const [firstNameSnapshot, lastNameSnapshot, tbCodeSnapshot] =
      await Promise.all([
        getDocs(firstNameQuery),
        getDocs(lastNameQuery),
        getDocs(tbCodeQuery),
      ]);

    // Combine results and remove duplicates
    const patientsMap = new Map<string, Patient>();

    [
      ...firstNameSnapshot.docs,
      ...lastNameSnapshot.docs,
      ...tbCodeSnapshot.docs,
    ].forEach((doc) => {
      const patient = doc.data() as Patient;
      patientsMap.set(patient.id, patient);
    });

    return Array.from(patientsMap.values());
  } catch (error) {
    console.error("Error searching patients:", error);
    throw error;
  }
};

// Update a patient
export const updatePatient = async (
  patientId: string,
  patientData: Partial<PatientFormData> & { status?: Patient["status"] } // Allow optional status matching Patient schema
): Promise<void> => {
  try {
    const patientDoc = await getDoc(doc(db, COLLECTIONS.PATIENTS, patientId));

    if (!patientDoc.exists()) {
      throw new Error("Patient not found");
    }

    const patient = patientDoc.data() as Patient;

    // Update the user document
    const userDocId =
      typeof patient.user_ref === "string"
        ? patient.user_ref
        : // @ts-ignore
          patient.user_ref?.id || patient.user_ref?.path?.split("/").pop();

    if (userDocId) {
      const userDataToUpdate: Partial<any> = {}; // Replace 'any' with your User schema type if available
      if (patientData.first_name)
        userDataToUpdate.first_name = patientData.first_name;
      if (patientData.middle_name)
        userDataToUpdate.middle_name = patientData.middle_name;
      if (patientData.last_name)
        userDataToUpdate.last_name = patientData.last_name;
      if (patientData.suffix) userDataToUpdate.suffix = patientData.suffix;
      if (patientData.sex) userDataToUpdate.sex = patientData.sex;
      if (patientData.birth_date)
        userDataToUpdate.birth_date = Timestamp.fromDate(
          new Date(patientData.birth_date as any)
        ); // Ensure birth_date is Timestamp
      if (patientData.email_address)
        userDataToUpdate.email_address = patientData.email_address;
      if (patientData.contact_number)
        userDataToUpdate.contact_number = patientData.contact_number;
      if (patientData.house_no)
        userDataToUpdate.house_no = patientData.house_no;
      if (patientData.street) userDataToUpdate.street = patientData.street;
      if (patientData.barangay)
        userDataToUpdate.barangay = patientData.barangay;
      if (patientData.city) userDataToUpdate.city = patientData.city;
      if (patientData.province)
        userDataToUpdate.province = patientData.province;

      if (Object.keys(userDataToUpdate).length > 0) {
        userDataToUpdate.updated_at = serverTimestamp() as Timestamp;
        await updateDoc(
          doc(db, COLLECTIONS.USERS, userDocId),
          userDataToUpdate
        );
      }
    } else {
      console.error(
        "Cannot update user document: Invalid user reference",
        patient.user_ref
      );
    }

    const patientSpecificDataToUpdate: Partial<Patient> = {};
    if (patientData.patient_type)
      patientSpecificDataToUpdate.patient_type = patientData.patient_type;
    if (patientData.status)
      // Now status is explicitly allowed if passed matching Patient['status']
      patientSpecificDataToUpdate.status = patientData.status;
    if (patientData.experience !== undefined)
      // If experience is being updated
      patientSpecificDataToUpdate.experience = patientData.experience;

    patientSpecificDataToUpdate.updated_at = serverTimestamp() as Timestamp; // Cast to Timestamp
    await updateDoc(
      doc(db, COLLECTIONS.PATIENTS, patientId),
      patientSpecificDataToUpdate
    );

    // Log to patient timeline
    try {
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const updatedPatientSnap = await getDoc(patientDocRef);
      let tbCode = "N/A";
      if (updatedPatientSnap.exists()) {
        tbCode = updatedPatientSnap.data()?.tb_code || "N/A";
      }
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientDocRef,
        tb_code: tbCode,
        info: "Patient profile updated.",
      });
    } catch (timelineError) {
      console.error("Failed to log patient update to timeline:", timelineError);
    }
  } catch (error) {
    console.error("Error updating patient:", error);
    throw error;
  }
};

// Delete a patient
export const deletePatient = async (patientId: string): Promise<void> => {
  try {
    const patientDoc = await getDoc(doc(db, COLLECTIONS.PATIENTS, patientId));

    if (!patientDoc.exists()) {
      throw new Error("Patient not found");
    }

    const patient = patientDoc.data() as Patient;

    // Delete the user document
    const userDocId =
      typeof patient.user_ref === "string"
        ? patient.user_ref
        : patient.user_ref?.id || patient.user_ref?.path?.split("/").pop();

    if (userDocId) {
      await deleteDoc(doc(db, COLLECTIONS.USERS, userDocId));
    } else {
      console.error(
        "Cannot delete user document: Invalid user reference",
        patient.user_ref
      );
    }

    // Delete the patient document
    await deleteDoc(doc(db, COLLECTIONS.PATIENTS, patientId));
  } catch (error) {
    console.error("Error deleting patient:", error);
    throw error;
  }
};

export const updatePatientExperience = async (
  patientRef: any,
  tbCode: string,
  previousExperience: number,
  newExperience: number,
  userRef: any
) => {
  const patientDocRef = doc(db, "patients", patientRef.id);

  try {
    await updateDoc(patientDocRef, {
      experience: newExperience,
      updated_at: serverTimestamp(),
    });

    // Log experience update to timeline
    try {
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientDocRef, // patientDocRef is already a DocumentReference
        tb_code: tbCode,
        info: `Patient experience points awarded: ${
          newExperience - previousExperience
        }. New total: ${newExperience}.`,
      });
    } catch (timelineError) {
      console.error(
        "Failed to log experience update to timeline:",
        timelineError
      );
    }

    // Check for rank update
    const newRank = await rankService.getRankByExperience(newExperience);
    const oldRank = await rankService.getRankByExperience(previousExperience);

    if (newRank && (!oldRank || newRank.id !== oldRank.id)) {
      await updateDoc(patientDocRef, {
        rank_ref: doc(db, "ranks", newRank.id),
      });
      console.log(`Patient ${tbCode} promoted to rank: ${newRank.name}`);

      // Log rank update to timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientDocRef,
          tb_code: tbCode,
          info: `Patient Rank achieved: ${newRank.name}.`,
        });
      } catch (timelineError) {
        console.error("Failed to log rank update to timeline:", timelineError);
      }

      // Issue voucher for new rank
      // TODO: Fix voucher issuance - await rankService.issueVoucherForNewRank(patientDocRef, newRank.id, userRef);
      // Ensure rankService.issueVoucherForNewRank has the correct signature or use the intended function.
    }
  } catch (error) {
    console.error("Error updating patient experience:", error);
    throw error;
  }
};

// Helper function to update treatment progress lab conversion status
const updateTreatmentProgressLabConversion = async (
  patientRef: any,
  tbCode: string,
  result: string
) => {
  try {
    // Check if result includes lab conversion
    if (!result.toLowerCase().includes("negative")) {
      return; // Only update if result shows conversion to negative
    }

    // Query for the treatment progress document
    const q = query(
      collection(db, COLLECTIONS.TREATMENT_PROGRESS),
      where("tb_code", "==", tbCode)
    );

    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
      console.log("No treatment progress found for TB code:", tbCode);
      return;
    }

    // Update the lab_conversion field to true
    const progressDoc = querySnapshot.docs[0];
    await updateDoc(doc(db, COLLECTIONS.TREATMENT_PROGRESS, progressDoc.id), {
      lab_conversion: true,
      last_updated: serverTimestamp(),
    });

    console.log("Updated lab conversion status for TB code:", tbCode);
  } catch (error) {
    console.error("Error updating lab conversion status:", error);
  }
};

export const patientService = {
  async markPatientAsDeceased(
    patientId: string,
    dateOfDeath: Date,
    recordedByUserId: string,
    remarks?: string,
    deceasedRecordId?: string
  ): Promise<void> {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    const deceasedTimestamp = Timestamp.fromDate(dateOfDeath);

    // Fetch patient data for tb_code
    let tbCode = "N/A";
    try {
      const patientSnap = await getDoc(patientRef);
      if (patientSnap.exists()) {
        tbCode = patientSnap.data()?.tb_code || "N/A";
      }
    } catch (fetchError) {
      console.error(
        "Error fetching patient tb_code for timeline log:",
        fetchError
      );
    }

    // 1. Update patient status - individual update instead of batch
    await updateDoc(patientRef, {
      status: "deceased",
      date_of_death: deceasedTimestamp,
      updated_at: serverTimestamp(),
      marked_deceased_by: doc(db, COLLECTIONS.USERS, recordedByUserId),
      deceased_record_id: deceasedRecordId || null, // Add the deceased record ID reference
    });
    console.log(`Patient ${patientId} marked as deceased`);

    // 2. Update Treatment Plan and its Phases - individual updates
    try {
      console.log(`Fetching treatment plans for patient ${patientId}...`);
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("patient_ref", "==", patientRef)
      );
      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);
      console.log(
        `Found ${treatmentPlansSnapshot.docs.length} treatment plans`
      );

      for (const planDoc of treatmentPlansSnapshot.docs) {
        const planData = planDoc.data();
        const currentPlanStatus = planData.status;

        // Only update active plans
        if (
          currentPlanStatus !== "Completed" &&
          currentPlanStatus !== "Failed"
        ) {
          console.log(
            `Updating treatment plan ${planDoc.id} from status "${currentPlanStatus}" to "Failed"`
          );
          // Update each treatment plan individually
          await updateDoc(planDoc.ref, {
            status: "Failed",
            end_date: deceasedTimestamp,
            updated_at: serverTimestamp(),
          });
          console.log(`Treatment plan ${planDoc.id} marked as Failed`);
        } else {
          console.log(
            `Skipping treatment plan ${planDoc.id} with status "${currentPlanStatus}"`
          );
        }

        // Update Treatment Phases within this plan - regardless of plan status
        console.log(`Fetching treatment phases for plan ${planDoc.id}...`);
        const phasesQuery = query(
          collection(db, COLLECTIONS.TREATMENT_PHASES),
          where("treatment_plan_ref", "==", planDoc.ref)
        );
        const phasesSnapshot = await getDocs(phasesQuery);
        console.log(
          `Found ${phasesSnapshot.docs.length} treatment phases for plan ${planDoc.id}`
        );

        // Log all phases for debugging
        phasesSnapshot.docs.forEach((phaseDoc, index) => {
          const phaseData = phaseDoc.data();
          console.log(
            `Phase ${index + 1}: ID=${phaseDoc.id}, Status=${
              phaseData.treatment_status || "unknown"
            }`
          );
        });

        for (const phaseDoc of phasesSnapshot.docs) {
          const phaseData = phaseDoc.data();
          const currentStatus = phaseData.treatment_status;

          // Skip completed phases
          if (currentStatus === "Completed") {
            console.log(`Skipping completed phase ${phaseDoc.id}`);
            continue;
          }

          // Determine the new status based on current status
          let newPhaseStatus = "Cancelled"; // Default for most statuses
          if (currentStatus === "Ongoing") {
            newPhaseStatus = "Failed";
          }

          console.log(
            `Updating treatment phase ${phaseDoc.id} from status "${
              currentStatus || "unknown"
            }" to "${newPhaseStatus}"`
          );

          // Update each phase individually
          await updateDoc(phaseDoc.ref, {
            treatment_status: newPhaseStatus,
            updated_at: serverTimestamp(),
          });
          console.log(
            `Treatment phase ${phaseDoc.id} marked as ${newPhaseStatus}`
          );
        }
      }
    } catch (error) {
      console.error("Error updating treatment plans and phases:", error);
    }

    // 3. Update Monthly Checkups
    try {
      const monthlyCheckupsQuery = query(
        collection(db, COLLECTIONS.MONTHLY_CHECKUP),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Pending")
      );
      const monthlyCheckupsSnapshot = await getDocs(monthlyCheckupsQuery);

      for (const checkupDoc of monthlyCheckupsSnapshot.docs) {
        await updateDoc(checkupDoc.ref, {
          status: "Cancelled",
          updated_at: serverTimestamp(),
        });
        console.log(`Monthly checkup ${checkupDoc.id} marked as Cancelled`);
      }
    } catch (error) {
      console.error("Error updating monthly checkups:", error);
    }

    // 4. Update Reminders
    try {
      const remindersQuery = query(
        collection(db, COLLECTIONS.REMINDERS),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Pending")
      );
      const remindersSnapshot = await getDocs(remindersQuery);

      for (const reminderDoc of remindersSnapshot.docs) {
        await updateDoc(reminderDoc.ref, {
          status: "Cancelled",
          updated_at: serverTimestamp(),
        });
        console.log(`Reminder ${reminderDoc.id} marked as Cancelled`);
      }
    } catch (error) {
      console.error("Error updating reminders:", error);
    }

    // 5. Update Medication Intakes
    try {
      const medicationIntakesQuery = query(
        collection(db, COLLECTIONS.MEDICATION_INTAKES),
        where("patient_ref", "==", patientRef),
        where("adherence_status", "==", "Pending")
      );
      const medicationIntakesSnapshot = await getDocs(medicationIntakesQuery);

      for (const intakeDoc of medicationIntakesSnapshot.docs) {
        await updateDoc(intakeDoc.ref, {
          adherence_status: "Cancelled",
          updated_at: serverTimestamp(),
          review_notes: "Patient deceased. Intake automatically cancelled.",
        });
        console.log(`Medication intake ${intakeDoc.id} marked as Cancelled`);
      }
    } catch (error) {
      console.error("Error updating medication intakes:", error);
    }

    console.log(
      `Patient ${patientId} marked as deceased and related records updated.`
    );

    // Log to patient timeline
    try {
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: tbCode,
        info: `Patient status updated to: Deceased. Date of Death: ${formatISO(
          dateOfDeath,
          { representation: "date" }
        )}. Remarks: ${
          remarks || "N/A"
        }. Related records (treatment plans, checkups, reminders, intakes) have been updated/cancelled. Recorded by User ID: ${recordedByUserId}.`,
      });
    } catch (timelineError) {
      console.error(
        "Failed to log patient deceased status to timeline:",
        timelineError
      );
    }
  },
};

export const initiateRelapseAssessment = async (
  patientId: string,
  tbCode: string,
  hcwName?: string // Optional: name of HCW initiating
): Promise<void> => {
  try {
    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
    // Ensure tbCode is valid if needed for other operations, here primarily for logging consistency.

    let logMessage = `Relapse assessment protocol initiated for TB Code: ${tbCode}.`;
    if (hcwName) {
      logMessage += ` Initiated by ${hcwName}.`;
    }
    logMessage += " Awaiting new GeneXpert results.";

    await patientTimelineService.addTimelineEntry({
      patient_ref: patientRef,
      tb_code: tbCode,
      info: logMessage,
      // Consider adding event_type: "relapse_assessment_start" if you implement event types
    });

    console.log(
      `Relapse assessment initiated for patient ${patientId} (TB Code: ${tbCode}) and logged to timeline.`
    );

    // Future enhancement: Update a specific status on the patient document itself,
    // e.g., patient.assessment_status = "relapse_pending_genexpert"
    // This would require schema updates to Patient model and database.mdc.
    // For now, the timeline entry serves as the record of initiation.
  } catch (error) {
    console.error(
      `Error initiating relapse assessment for patient ${patientId}:`,
      error
    );
    // Depending on policy, you might want to throw the error
    // or handle it (e.g., if timeline logging fails, is it critical?)
    throw error; // Re-throwing for now
  }
};
