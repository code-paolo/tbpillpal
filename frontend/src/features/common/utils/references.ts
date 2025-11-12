import { doc, DocumentReference, DocumentData } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Creates a document reference from a collection path and document ID
 *
 * @param collectionPath - The Firestore collection path
 * @param docId - The document ID
 * @returns A Firestore DocumentReference
 */
export function createRef(
  collectionPath: string,
  docId: string
): DocumentReference<DocumentData> {
  return doc(db, collectionPath, docId);
}

/**
 * Extracts a document ID from a document reference
 *
 * @param ref - The document reference
 * @returns The document ID
 */
export function getIdFromRef(
  ref: DocumentReference<DocumentData> | null | undefined
): string | null {
  if (!ref) return null;
  return ref.id;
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
 * Type guard to check if a value is a document reference
 *
 * @param value - The value to check
 * @returns True if the value is a document reference
 */
export function isDocumentRef(
  value: unknown
): value is DocumentReference<DocumentData> {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    "id" in value &&
    "type" in value
  );
}
