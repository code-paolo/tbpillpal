import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  QueryConstraint,
  DocumentReference,
  serverTimestamp,
  CollectionReference,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Base service providing common CRUD operations for all entities
 * @template T - Entity type
 */
export class BaseService<T extends { id?: string }> {
  protected collectionName: string;
  protected collectionRef: CollectionReference;

  constructor(collectionName: string) {
    this.collectionName = collectionName;
    this.collectionRef = collection(db, collectionName);
  }

  /**
   * Create a new entity
   * @param data - The entity data to create
   * @returns The ID of the created entity
   */
  async create(data: Omit<T, "id">): Promise<string> {
    try {
      const docRef = await addDoc(this.collectionRef, {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      return docRef.id;
    } catch (error) {
      console.error(`Error creating ${this.collectionName}:`, error);
      throw new Error(`Failed to create ${this.collectionName}`);
    }
  }

  /**
   * Get an entity by ID
   * @param id - The entity ID
   * @returns The entity data or null if not found
   */
  async getById(id: string): Promise<T | null> {
    try {
      const docRef = doc(db, this.collectionName, id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        return null;
      }

      return {
        id: docSnap.id,
        ...docSnap.data(),
      } as T;
    } catch (error) {
      console.error(`Error getting ${this.collectionName} by ID:`, error);
      throw new Error(`Failed to get ${this.collectionName}`);
    }
  }

  /**
   * Get all entities with optional filtering, ordering, and pagination
   * @param constraints - Query constraints for filtering and ordering
   * @param pageSize - Number of entities to retrieve
   * @param lastVisible - Last document from previous query for pagination
   * @returns List of entities
   */
  async getAll(
    constraints: QueryConstraint[] = [],
    pageSize: number = 20,
    lastVisible?: QueryDocumentSnapshot<DocumentData>
  ): Promise<{
    data: T[];
    lastVisible: QueryDocumentSnapshot<DocumentData> | null;
  }> {
    try {
      let q = query(this.collectionRef, ...constraints, limit(pageSize));

      if (lastVisible) {
        q = query(q, startAfter(lastVisible));
      }

      const querySnapshot = await getDocs(q);
      const lastVisibleDoc =
        querySnapshot.docs[querySnapshot.docs.length - 1] || null;

      const entities = querySnapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as T)
      );

      return { data: entities, lastVisible: lastVisibleDoc };
    } catch (error) {
      console.error(`Error getting all ${this.collectionName}:`, error);
      throw new Error(`Failed to get ${this.collectionName} list`);
    }
  }

  /**
   * Update an entity
   * @param id - The entity ID
   * @param data - The data to update
   */
  async update(id: string, data: Partial<Omit<T, "id">>): Promise<void> {
    try {
      const docRef = doc(db, this.collectionName, id);
      await updateDoc(docRef, {
        ...data,
        updated_at: serverTimestamp(),
      });
    } catch (error) {
      console.error(`Error updating ${this.collectionName}:`, error);
      throw new Error(`Failed to update ${this.collectionName}`);
    }
  }

  /**
   * Delete an entity
   * @param id - The entity ID
   */
  async delete(id: string): Promise<void> {
    try {
      const docRef = doc(db, this.collectionName, id);
      await deleteDoc(docRef);
    } catch (error) {
      console.error(`Error deleting ${this.collectionName}:`, error);
      throw new Error(`Failed to delete ${this.collectionName}`);
    }
  }

  /**
   * Get entities by a specific field value
   * @param field - The field to filter by
   * @param value - The value to filter for
   * @returns List of entities
   */
  async getByField(field: string, value: any): Promise<T[]> {
    try {
      const q = query(this.collectionRef, where(field, "==", value));

      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as T)
      );
    } catch (error) {
      console.error(`Error getting ${this.collectionName} by ${field}:`, error);
      throw new Error(`Failed to get ${this.collectionName} by ${field}`);
    }
  }

  /**
   * Create a document reference
   * @param id - The entity ID
   * @returns Document reference
   */
  createRef(id: string): DocumentReference {
    return doc(db, this.collectionName, id);
  }
}
