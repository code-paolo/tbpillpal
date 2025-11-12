import {
  doc,
  collection,
  DocumentReference,
  DocumentData,
  CollectionReference,
  getDoc,
  query,
  where,
  limit,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Creates a document reference from a collection name and document ID
 *
 * @param collectionName - The Firestore collection name
 * @param docId - The document ID
 * @returns A Firestore DocumentReference
 */
export function createDocRef(
  collectionName: string,
  docId: string
): DocumentReference<DocumentData> {
  return doc(db, collectionName, docId);
}

/**
 * Creates a collection reference from a collection name
 *
 * @param collectionName - The Firestore collection name
 * @returns A Firestore CollectionReference
 */
export function createCollectionRef(
  collectionName: string
): CollectionReference<DocumentData> {
  return collection(db, collectionName);
}

/**
 * Normalizes a value to a document reference
 * Handles various formats: string ID, document path, existing reference
 *
 * @param value - The value to normalize
 * @param defaultCollection - The default collection path if only an ID is provided
 * @returns A Firestore DocumentReference or null
 */
export function normalizeRef(
  value: string | DocumentReference<DocumentData> | null | undefined,
  defaultCollection: string
): DocumentReference<DocumentData> | null {
  if (!value) return null;

  // Already a document reference
  if (typeof value === "object" && "path" in value) {
    return value as DocumentReference<DocumentData>;
  }

  // String ID
  if (typeof value === "string") {
    // Check if it contains a path structure
    if (value.includes("/")) {
      const parts = value.split("/");
      // Must have collection/docId format
      if (parts.length >= 2) {
        const collection = parts[parts.length - 2];
        const docId = parts[parts.length - 1];
        return doc(db, collection, docId);
      }
    }

    // Just an ID, use default collection
    return doc(db, defaultCollection, value);
  }

  return null;
}

/**
 * Gets a document ID from a reference
 *
 * @param ref - The document reference
 * @returns The document ID or null
 */
export function getIdFromRef(
  ref: DocumentReference<DocumentData> | null | undefined
): string | null {
  if (!ref) return null;
  return ref.id;
}

/**
 * Extracts a patient's TB code from a patient reference
 *
 * @param patientRef - The patient document reference
 * @returns Promise with the TB code or null
 */
export async function getTbCodeFromPatientRef(
  patientRef: DocumentReference<DocumentData>
): Promise<string | null> {
  try {
    const patientDoc = await getDoc(patientRef);
    if (patientDoc.exists()) {
      return patientDoc.data().tb_code || null;
    }
    return null;
  } catch (error) {
    console.error("Error getting TB code from patient reference:", error);
    return null;
  }
}

/**
 * Gets a patient reference from a TB code
 *
 * @param tbCode - The TB code
 * @param patientsCollection - The patients collection name
 * @returns Promise with the patient reference or null
 */
export async function getPatientRefFromTbCode(
  tbCode: string,
  patientsCollection: string
): Promise<DocumentReference<DocumentData> | null> {
  try {
    const patientsRef = collection(db, patientsCollection);
    const q = query(patientsRef, where("tb_code", "==", tbCode), limit(1));
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      const patientDoc = querySnapshot.docs[0];
      return doc(db, patientsCollection, patientDoc.id);
    }

    return null;
  } catch (error) {
    console.error("Error getting patient reference from TB code:", error);
    return null;
  }
}
