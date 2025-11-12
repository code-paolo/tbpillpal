import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/firebase";

/**
 * Base entity type with common fields
 */
export interface BaseEntity {
  id?: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

/**
 * Generic hook for handling Firestore document CRUD operations
 *
 * @param collectionPath - The Firestore collection path
 * @param docId - The document ID (optional for new documents)
 */
export function useFirestoreDocument<T extends BaseEntity>(
  collectionPath: string,
  docId?: string
) {
  const queryClient = useQueryClient();
  const docRef = docId ? doc(db, collectionPath, docId) : undefined;

  // Get a document
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [collectionPath, docId],
    queryFn: async (): Promise<T | null> => {
      if (!docRef) return null;

      const snapshot = await getDoc(docRef);
      if (!snapshot.exists()) return null;

      return { id: snapshot.id, ...snapshot.data() } as T;
    },
    enabled: !!docRef,
  });

  // Create a document
  const createMutation = useMutation({
    mutationFn: async (
      data: Omit<T, "id" | "created_at" | "updated_at">
    ): Promise<string> => {
      const docRef = doc(db, collectionPath);

      await setDoc(docRef, {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      return docRef.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [collectionPath] });
    },
  });

  // Update a document
  const updateMutation = useMutation({
    mutationFn: async (
      data: Partial<Omit<T, "id" | "created_at">>
    ): Promise<void> => {
      if (!docRef) throw new Error("Document reference is required for update");

      await updateDoc(docRef, {
        ...data,
        updated_at: serverTimestamp(),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [collectionPath, docId] });
      queryClient.invalidateQueries({ queryKey: [collectionPath] });
    },
  });

  // Delete a document
  const deleteMutation = useMutation({
    mutationFn: async (): Promise<void> => {
      if (!docRef)
        throw new Error("Document reference is required for deletion");

      await deleteDoc(docRef);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [collectionPath] });
    },
  });

  return {
    data,
    isLoading,
    error,
    refetch,
    create: createMutation.mutate,
    update: updateMutation.mutate,
    remove: deleteMutation.mutate,
    createAsync: createMutation.mutateAsync,
    updateAsync: updateMutation.mutateAsync,
    removeAsync: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}
