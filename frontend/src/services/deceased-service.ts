import { db, storage } from "@/lib/firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  doc,
  query,
  where,
  serverTimestamp,
  Timestamp,
  DocumentReference,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { v4 as uuidv4 } from "uuid";
import { getAuth } from "firebase/auth";
import { COLLECTIONS } from "@/lib/constants/collections";

const COLLECTION_NAME = COLLECTIONS.DECEASED_RECORDS;

export interface DeceasedRecord {
  id: string;
  patient_ref: DocumentReference;
  patientName: string;
  dateOfDeath: Date;
  causeOfDeath: string;
  proofType: string;
  documents: string[];
  notes?: string;
  recorded_by_ref: DocumentReference;
  recordedAt: Date;
  patientId?: string;
  recordedBy?: string; // Full name of healthcare worker (first_name middle_name last_name suffix)
}

export interface CreateDeceasedRecordDto {
  patientId: string;
  patientName: string;
  dateOfDeath: Date;
  causeOfDeath: string;
  proofType: string;
  notes?: string;
  files?: File[];
}

export const addDeceasedRecord = async (
  record: CreateDeceasedRecordDto
): Promise<string> => {
  try {
    const auth = getAuth();
    const currentUser = auth.currentUser;

    if (!currentUser) {
      throw new Error("User not authenticated");
    }

    if (
      !record.patientId ||
      !record.patientName ||
      !record.dateOfDeath ||
      !record.causeOfDeath ||
      !record.proofType
    ) {
      throw new Error("Missing required fields for deceased record");
    }

    const patientRef = doc(db, COLLECTIONS.PATIENTS, record.patientId);

    // Get UID from useAuth and query healthcare_worker collection
    const userRef = doc(db, COLLECTIONS.USERS, currentUser.uid);
    const healthcareWorkerQuery = query(
      collection(db, COLLECTIONS.HEALTHCARE_WORKER),
      where("user_ref", "==", userRef)
    );
    const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);

    if (healthcareWorkerSnapshot.empty) {
      throw new Error(
        `No healthcare worker document found for user ${currentUser.email}. Only healthcare workers can create deceased records.`
      );
    }

    // Get the healthcare worker document ID and create reference using that ID
    const healthcareWorkerDoc = healthcareWorkerSnapshot.docs[0];
    const healthcareWorkerRef = doc(
      db,
      COLLECTIONS.HEALTHCARE_WORKER,
      healthcareWorkerDoc.id
    );

    console.log("Found healthcare worker document ID:", healthcareWorkerDoc.id);
    console.log("Healthcare worker reference:", healthcareWorkerRef.path);

    // Get the healthcare worker's name from their user document
    let healthcareWorkerName = "Unknown User";
    try {
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const firstName = userData.first_name || "";
        const middleName = userData.middle_name || "";
        const lastName = userData.last_name || "";
        const suffix = userData.suffix || "";

        // Build full name: "FirstName MiddleName LastName Suffix"
        healthcareWorkerName = [firstName, middleName, lastName, suffix]
          .filter((name) => name && name.trim()) // Remove empty parts
          .join(" ")
          .trim();

        if (!healthcareWorkerName) {
          healthcareWorkerName = currentUser.email || "Unknown User";
        }

        console.log("Healthcare worker name:", healthcareWorkerName);
      }
    } catch (nameError) {
      console.error("Error fetching healthcare worker name:", nameError);
      healthcareWorkerName = currentUser.email || "Unknown User";
    }

    try {
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error(`Patient with ID ${record.patientId} not found`);
      }
    } catch (error) {
      console.error("Error verifying patient existence:", error);
      throw new Error(
        `Failed to verify patient existence: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }

    let documentUrls: string[] = [];

    if (record.files && record.files.length > 0) {
      try {
        documentUrls = await Promise.all(
          record.files.map(async (file) => {
            const fileId = uuidv4();
            const fileExtension = file.name.split(".").pop() || "unknown";
            const filePath = `deceased_records/${record.patientId}/${fileId}.${fileExtension}`;
            const storageRef = ref(storage, filePath);

            await uploadBytes(storageRef, file);
            const downloadUrl = await getDownloadURL(storageRef);
            return downloadUrl;
          })
        );
      } catch (error) {
        console.error("Error uploading files:", error);
        throw new Error(
          `Failed to upload documents: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    }

    const deceasedRecord = {
      patient_ref: patientRef,
      patientId: record.patientId,
      patientName: record.patientName,
      dateOfDeath: Timestamp.fromDate(record.dateOfDeath),
      causeOfDeath: record.causeOfDeath,
      proofType: record.proofType,
      documents: documentUrls,
      notes: record.notes || "",
      recorded_by_ref: healthcareWorkerRef,
      recordedBy: healthcareWorkerName,
      recordedAt: serverTimestamp(),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };

    console.log("Creating deceased record with data:", {
      ...deceasedRecord,
      patient_ref: deceasedRecord.patient_ref.path,
      recorded_by_ref: deceasedRecord.recorded_by_ref.path,
    });

    const docRef = await addDoc(
      collection(db, COLLECTION_NAME),
      deceasedRecord
    );

    console.log("Deceased record created with ID:", docRef.id);
    return docRef.id;
  } catch (error) {
    console.error("Error adding deceased record:", error);
    throw error;
  }
};

export const getDeceasedRecords = async (): Promise<DeceasedRecord[]> => {
  try {
    console.log("Fetching deceased records...");
    const querySnapshot = await getDocs(collection(db, COLLECTION_NAME));

    const records: DeceasedRecord[] = [];

    for (const docSnapshot of querySnapshot.docs) {
      try {
        const data = docSnapshot.data();

        const record: DeceasedRecord = {
          id: docSnapshot.id,
          patient_ref:
            data.patient_ref ||
            doc(db, COLLECTIONS.PATIENTS, data.patientId || ""),
          patientName: data.patientName || "Unknown Patient",
          dateOfDeath: data.dateOfDeath?.toDate() || new Date(),
          causeOfDeath: data.causeOfDeath || "Unknown",
          proofType: data.proofType || "Unknown",
          documents: Array.isArray(data.documents) ? data.documents : [],
          notes: data.notes || "",
          recorded_by_ref:
            data.recorded_by_ref ||
            doc(db, COLLECTIONS.HEALTHCARE_WORKER, "unknown"),
          recordedAt:
            data.recordedAt?.toDate() ||
            data.created_at?.toDate() ||
            new Date(),
          patientId: data.patientId || data.patient_ref?.id || "",
          recordedBy: data.recordedBy || "Unknown User",
        };

        records.push(record);
      } catch (error) {
        console.error(
          `Error processing deceased record ${docSnapshot.id}:`,
          error
        );
        continue;
      }
    }

    console.log(`Successfully fetched ${records.length} deceased records`);
    return records;
  } catch (error) {
    console.error("Error getting deceased records:", error);
    throw new Error(
      `Failed to fetch deceased records: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

export const getDeceasedRecordById = async (
  id: string
): Promise<DeceasedRecord | null> => {
  try {
    if (!id || id.trim() === "") {
      throw new Error("Invalid deceased record ID");
    }

    const docRef = doc(db, COLLECTION_NAME, id);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      console.log(`Deceased record with ID ${id} not found`);
      return null;
    }

    const data = docSnap.data();

    const record: DeceasedRecord = {
      id: docSnap.id,
      patient_ref:
        data.patient_ref || doc(db, COLLECTIONS.PATIENTS, data.patientId || ""),
      patientName: data.patientName || "Unknown Patient",
      dateOfDeath: data.dateOfDeath?.toDate() || new Date(),
      causeOfDeath: data.causeOfDeath || "Unknown",
      proofType: data.proofType || "Unknown",
      documents: Array.isArray(data.documents) ? data.documents : [],
      notes: data.notes || "",
      recorded_by_ref:
        data.recorded_by_ref ||
        doc(db, COLLECTIONS.HEALTHCARE_WORKER, "unknown"),
      recordedAt:
        data.recordedAt?.toDate() || data.created_at?.toDate() || new Date(),
      patientId: data.patientId || data.patient_ref?.id || "",
      recordedBy: data.recordedBy || "Unknown User",
    };

    return record;
  } catch (error) {
    console.error("Error getting deceased record:", error);
    throw new Error(
      `Failed to fetch deceased record: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

export const getDeceasedRecordByPatientId = async (
  patientId: string
): Promise<DeceasedRecord | null> => {
  try {
    if (!patientId || patientId.trim() === "") {
      throw new Error("Invalid patient ID");
    }

    const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);

    let querySnapshot;
    try {
      const refQuery = query(
        collection(db, COLLECTION_NAME),
        where("patient_ref", "==", patientRef)
      );
      querySnapshot = await getDocs(refQuery);

      if (querySnapshot.empty) {
        const idQuery = query(
          collection(db, COLLECTION_NAME),
          where("patientId", "==", patientId)
        );
        querySnapshot = await getDocs(idQuery);
      }
    } catch (error) {
      console.error("Error querying deceased records:", error);
      throw new Error(
        `Failed to query deceased records: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }

    if (querySnapshot.empty) {
      console.log(`No deceased record found for patient ID: ${patientId}`);
      return null;
    }

    const docSnapshot = querySnapshot.docs[0];
    const data = docSnapshot.data();

    const record: DeceasedRecord = {
      id: docSnapshot.id,
      patient_ref:
        data.patient_ref ||
        doc(db, COLLECTIONS.PATIENTS, data.patientId || patientId),
      patientName: data.patientName || "Unknown Patient",
      dateOfDeath: data.dateOfDeath?.toDate() || new Date(),
      causeOfDeath: data.causeOfDeath || "Unknown",
      proofType: data.proofType || "Unknown",
      documents: Array.isArray(data.documents) ? data.documents : [],
      notes: data.notes || "",
      recorded_by_ref:
        data.recorded_by_ref ||
        doc(db, COLLECTIONS.HEALTHCARE_WORKER, "unknown"),
      recordedAt:
        data.recordedAt?.toDate() || data.created_at?.toDate() || new Date(),
      patientId: data.patientId || patientId,
      recordedBy: data.recordedBy || "Unknown User",
    };

    return record;
  } catch (error) {
    console.error("Error getting deceased record by patient ID:", error);
    throw new Error(
      `Failed to fetch deceased record by patient ID: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

export const isPatientDeceased = async (
  patientId: string
): Promise<boolean> => {
  try {
    const record = await getDeceasedRecordByPatientId(patientId);
    return record !== null;
  } catch (error) {
    console.error("Error checking if patient is deceased:", error);
    return false;
  }
};

export const getPatientDeathInfo = async (
  patientId: string
): Promise<{
  isDeceased: boolean;
  dateOfDeath?: Date;
  causeOfDeath?: string;
} | null> => {
  try {
    const record = await getDeceasedRecordByPatientId(patientId);
    if (!record) {
      return { isDeceased: false };
    }

    return {
      isDeceased: true,
      dateOfDeath: record.dateOfDeath,
      causeOfDeath: record.causeOfDeath,
    };
  } catch (error) {
    console.error("Error getting patient death info:", error);
    return null;
  }
};
