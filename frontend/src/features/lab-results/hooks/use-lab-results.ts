import {
  collection,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  QueryConstraint,
  DocumentReference,
  Timestamp,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";
import {
  useQuery,
  useMutation,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { db } from "@/lib/firebase";
import {
  LabResult,
  TestType,
  PatientTimeline,
  Notification,
  NotificationType,
} from "@/features/common/types/models";
import {
  createRef,
  normalizeRef,
  getIdFromRef,
} from "@/features/common/utils/references";
import { useFirestoreCollection } from "@/features/common/hooks/use-firestore-collection";
import { useFirestoreDocument } from "@/features/common/hooks/use-firestore-document";
import { useToast } from "@/components/ui/use-toast";
import { WhereCondition } from "@/features/common/hooks/use-firestore-collection";

// Collection paths
const LAB_RESULTS_COLLECTION = "lab_results";
const TIMELINE_COLLECTION = "patient_timeline";
const NOTIFICATIONS_COLLECTION = "notifications";

/**
 * Hook for working with lab results
 * @returns Methods and state for lab results management
 */
export function useLabResults() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  /**
   * Get a lab result by ID
   * @param id - Lab result ID
   */
  const useLabResult = (id: string): UseQueryResult<LabResult | null> => {
    return useQuery({
      queryKey: [LAB_RESULTS_COLLECTION, id],
      queryFn: async () => {
        if (!id) return null;

        const docRef = doc(db, LAB_RESULTS_COLLECTION, id);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) return null;

        return {
          id: docSnap.id,
          ...docSnap.data(),
        } as LabResult;
      },
      enabled: !!id,
    });
  };

  /**
   * Get lab results by patient reference
   * @param patientRef - Patient document reference
   */
  const useLabResultsByPatient = (
    patientRef: DocumentReference | string | null
  ) => {
    const normalizedRef = patientRef
      ? normalizeRef(patientRef, "patients")
      : null;

    return useFirestoreCollection<LabResult>(
      LAB_RESULTS_COLLECTION,
      normalizedRef
        ? [
            {
              field: "patient_ref" as keyof LabResult,
              operator: "==",
              value: normalizedRef,
            },
          ]
        : [],
      [{ field: "test_date" as keyof LabResult, direction: "desc" }]
    );
  };

  /**
   * Get lab results by TB code
   * @param tbCode - TB code
   */
  const useLabResultsByTbCode = (tbCode: string) => {
    return useFirestoreCollection<LabResult>(
      LAB_RESULTS_COLLECTION,
      tbCode
        ? [
            {
              field: "tb_code" as keyof LabResult,
              operator: "==",
              value: tbCode,
            },
          ]
        : [],
      [{ field: "test_date" as keyof LabResult, direction: "desc" }]
    );
  };

  /**
   * Get lab results by test type
   * @param testType - Test type
   * @param patientRef - Optional patient reference
   * @param tbCode - Optional TB code
   */
  const useLabResultsByTestType = (
    testType: TestType,
    patientRef: DocumentReference | string | null = null,
    tbCode: string | null = null
  ) => {
    const normalizedRef = patientRef
      ? normalizeRef(patientRef, "patients")
      : null;

    const conditions: WhereCondition<LabResult>[] = [
      {
        field: "test_type" as keyof LabResult,
        operator: "==",
        value: testType,
      },
    ];

    if (normalizedRef) {
      conditions.push({
        field: "patient_ref" as keyof LabResult,
        operator: "==",
        value: normalizedRef,
      });
    } else if (tbCode) {
      conditions.push({
        field: "tb_code" as keyof LabResult,
        operator: "==",
        value: tbCode,
      });
    }

    return useFirestoreCollection<LabResult>(
      LAB_RESULTS_COLLECTION,
      conditions,
      [{ field: "test_date" as keyof LabResult, direction: "desc" }]
    );
  };

  /**
   * Get the latest lab result by test type
   * @param testType - Test type
   * @param tbCode - TB code
   */
  const useLatestLabResultByTestType = (testType: TestType, tbCode: string) => {
    return useQuery({
      queryKey: [LAB_RESULTS_COLLECTION, "latest", testType, tbCode],
      queryFn: async () => {
        if (!tbCode || !testType) return null;

        // Create query
        const constraints: QueryConstraint[] = [
          where("tb_code", "==", tbCode),
          where("test_type", "==", testType),
          orderBy("test_date", "desc"),
          limit(1),
        ];

        const q = query(collection(db, LAB_RESULTS_COLLECTION), ...constraints);
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) return null;

        const doc = querySnapshot.docs[0];
        return {
          id: doc.id,
          ...doc.data(),
        } as LabResult;
      },
      enabled: !!tbCode && !!testType,
    });
  };

  /**
   * Create a new lab result
   */
  const useCreateLabResult = () => {
    return useMutation({
      mutationFn: async (
        data: Omit<LabResult, "id" | "created_at" | "updated_at">
      ) => {
        // Create the lab result document
        const docRef = await addDoc(collection(db, LAB_RESULTS_COLLECTION), {
          ...data,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });

        // Add to patient timeline
        await addDoc(collection(db, TIMELINE_COLLECTION), {
          patient_ref: data.patient_ref,
          tb_code: data.tb_code,
          info: `${data.test_type} lab test recorded with result: ${data.result}`,
          created_at: serverTimestamp(),
        });

        // Check if result is critical and create notification if necessary
        if (isCriticalResult(data.test_type, data.result)) {
          await createCriticalResultNotification(
            data.patient_ref,
            data.tb_code,
            data.test_type,
            data.result
          );
        }

        // Get the complete lab result document
        const snapshot = await getDoc(docRef);
        return {
          id: snapshot.id,
          ...snapshot.data(),
        } as LabResult;
      },
      onSuccess: (data) => {
        // Invalidate queries
        queryClient.invalidateQueries({ queryKey: [LAB_RESULTS_COLLECTION] });

        toast({
          title: "Success",
          description: `Lab result for ${data.test_type} was created successfully.`,
        });
      },
      onError: (error) => {
        console.error("Error creating lab result:", error);
        toast({
          title: "Error",
          description: "Failed to create lab result. Please try again.",
          variant: "destructive",
        });
      },
    });
  };

  /**
   * Update an existing lab result
   */
  const useUpdateLabResult = () => {
    return useMutation({
      mutationFn: async ({
        id,
        data,
      }: {
        id: string;
        data: Partial<Omit<LabResult, "id" | "created_at">>;
      }) => {
        const docRef = doc(db, LAB_RESULTS_COLLECTION, id);

        // Get existing lab result
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) {
          throw new Error(`Lab result with ID ${id} not found`);
        }

        const existingData = docSnap.data() as LabResult;

        // Update the lab result
        await updateDoc(docRef, {
          ...data,
          updated_at: serverTimestamp(),
        });

        // Add to patient timeline if test result changed
        if (data.result && data.result !== existingData.result) {
          await addDoc(collection(db, TIMELINE_COLLECTION), {
            patient_ref: existingData.patient_ref,
            tb_code: existingData.tb_code,
            info: `${existingData.test_type} lab test result updated from ${existingData.result} to ${data.result}`,
            created_at: serverTimestamp(),
          });

          // Check if new result is critical
          if (isCriticalResult(existingData.test_type, data.result)) {
            await createCriticalResultNotification(
              existingData.patient_ref,
              existingData.tb_code,
              existingData.test_type,
              data.result
            );
          }
        }
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [LAB_RESULTS_COLLECTION] });

        toast({
          title: "Success",
          description: "Lab result was updated successfully.",
        });
      },
      onError: (error) => {
        console.error("Error updating lab result:", error);
        toast({
          title: "Error",
          description: "Failed to update lab result. Please try again.",
          variant: "destructive",
        });
      },
    });
  };

  /**
   * Delete a lab result
   */
  const useDeleteLabResult = () => {
    return useMutation({
      mutationFn: async (id: string) => {
        const docRef = doc(db, LAB_RESULTS_COLLECTION, id);

        // Get existing lab result
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) {
          throw new Error(`Lab result with ID ${id} not found`);
        }

        const data = docSnap.data() as LabResult;

        // Add to patient timeline
        await addDoc(collection(db, TIMELINE_COLLECTION), {
          patient_ref: data.patient_ref,
          tb_code: data.tb_code,
          info: `${data.test_type} lab test record deleted`,
          created_at: serverTimestamp(),
        });

        // Delete the lab result
        await deleteDoc(docRef);
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [LAB_RESULTS_COLLECTION] });

        toast({
          title: "Success",
          description: "Lab result was deleted successfully.",
        });
      },
      onError: (error) => {
        console.error("Error deleting lab result:", error);
        toast({
          title: "Error",
          description: "Failed to delete lab result. Please try again.",
          variant: "destructive",
        });
      },
    });
  };

  /**
   * Check if a test result is critical
   * @param testType - Test type
   * @param result - Test result
   * @returns True if the result is critical
   */
  const isCriticalResult = (testType: TestType, result: string): boolean => {
    // Adjust these thresholds based on your clinical guidelines
    switch (testType) {
      case "LFT":
        // Check for elevated liver enzymes
        const parsedResult = parseFloat(result);
        if (!isNaN(parsedResult) && parsedResult > 200) {
          return true;
        }
        break;
      case "Sputum":
      case "GeneXpert":
        // Positive TB results are critical
        const lcResult = result.toLowerCase();
        if (lcResult.includes("positive") || lcResult.includes("+")) {
          return true;
        }
        break;
      case "HIV":
        // Positive HIV results are critical
        if (result.toLowerCase().includes("positive")) {
          return true;
        }
        break;
      // Add other tests as needed
    }

    return false;
  };

  /**
   * Create a notification for critical lab results
   * @param patientRef - Patient reference
   * @param tbCode - TB code
   * @param testType - Test type
   * @param result - Test result
   */
  const createCriticalResultNotification = async (
    patientRef: DocumentReference,
    tbCode: string,
    testType: TestType,
    result: string
  ): Promise<void> => {
    try {
      const notification: Omit<
        Notification,
        "id" | "created_at" | "updated_at"
      > = {
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "LabResult",
        message: `Critical ${testType} result: ${result}. Immediate attention required.`,
        notified_user_ref: createRef("users", user?.uid || ""),
        status: "Unread",
        read_at: null,
        resolved_at: null,
      };

      await addDoc(collection(db, NOTIFICATIONS_COLLECTION), {
        ...notification,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error creating critical result notification:", error);
    }
  };

  return {
    // Single lab result
    useLabResult,
    // Query hooks
    useLabResultsByPatient,
    useLabResultsByTbCode,
    useLabResultsByTestType,
    useLatestLabResultByTestType,
    // Mutation hooks
    useCreateLabResult,
    useUpdateLabResult,
    useDeleteLabResult,
  };
}
