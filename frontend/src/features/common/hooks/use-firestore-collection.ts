import {
  collection,
  query,
  getDocs,
  where,
  orderBy,
  limit,
  startAfter,
  DocumentData,
  QueryConstraint,
  WhereFilterOp,
  OrderByDirection,
  DocumentSnapshot,
  serverTimestamp,
  addDoc,
} from "firebase/firestore";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/lib/firebase";
import { BaseEntity } from "./use-firestore-document";

export type OrderByField<T> = {
  field: keyof T & string;
  direction: OrderByDirection;
};

export type WhereCondition<T> = {
  field: keyof T & string;
  operator: WhereFilterOp;
  value: unknown;
};

export type PaginationOptions = {
  pageSize?: number;
  lastDoc?: DocumentSnapshot;
};

/**
 * Generic hook for handling Firestore collection queries
 *
 * @param collectionPath - The Firestore collection path
 * @param whereConditions - Optional where conditions for filtering
 * @param orderByFields - Optional fields to order by
 * @param paginationOptions - Optional pagination options
 */
export function useFirestoreCollection<T extends BaseEntity>(
  collectionPath: string,
  whereConditions: WhereCondition<T>[] = [],
  orderByFields: OrderByField<T>[] = [],
  paginationOptions: PaginationOptions = {}
) {
  const queryClient = useQueryClient();
  const { pageSize = 10, lastDoc } = paginationOptions;

  // Generate a query key based on the parameters
  const queryKey = [
    collectionPath,
    ...whereConditions.map(
      (c) => `${String(c.field)}_${c.operator}_${c.value}`
    ),
    ...orderByFields.map((o) => `${String(o.field)}_${o.direction}`),
    pageSize,
    lastDoc?.id,
  ];

  // Build query constraints
  const buildQueryConstraints = (): QueryConstraint[] => {
    const constraints: QueryConstraint[] = [];

    // Add where conditions
    whereConditions.forEach((condition) => {
      constraints.push(
        where(condition.field, condition.operator, condition.value)
      );
    });

    // Add order by fields
    orderByFields.forEach((field) => {
      constraints.push(orderBy(field.field, field.direction));
    });

    // Add pagination
    if (pageSize > 0) {
      constraints.push(limit(pageSize));
    }

    // Add start after for pagination
    if (lastDoc) {
      constraints.push(startAfter(lastDoc));
    }

    return constraints;
  };

  // Get collection data
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async (): Promise<T[]> => {
      const collectionRef = collection(db, collectionPath);
      const constraints = buildQueryConstraints();
      const q =
        constraints.length > 0
          ? query(collectionRef, ...constraints)
          : query(collectionRef);

      const snapshot = await getDocs(q);

      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as T[];
    },
  });

  // Add document to collection
  const addMutation = useMutation({
    mutationFn: async (
      data: Omit<T, "id" | "created_at" | "updated_at">
    ): Promise<string> => {
      const collectionRef = collection(db, collectionPath);

      const docRef = await addDoc(collectionRef, {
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

  return {
    data: data || [],
    isLoading,
    error,
    refetch,
    add: addMutation.mutate,
    addAsync: addMutation.mutateAsync,
    isAdding: addMutation.isPending,
  };
}
