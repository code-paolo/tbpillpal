import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adherenceService } from "../services/adherence-service";
import {
  MedicationIntakeForReview,
  UpdateAdherenceStatusPayload,
  MedicationIntakePending,
  MedicationIntakeCompleted,
} from "../adherence-types";
import { useAuth, AuthUser } from "@/features/auth/auth-provider";
import { toast } from "sonner";
import {
  doc,
  DocumentReference,
  getDoc,
  collection,
  where,
  getDocs,
  limit,
  Timestamp,
  DocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useEffect } from "react";
import { query } from "firebase/firestore";

const ADHERENCE_MONITORING_QUERY_KEY_PREFIX = "adherenceMonitoredIntakes";
const PENDING_INTAKES_QUERY_KEY_PREFIX = "pendingIntakes";
const COMPLETED_INTAKES_QUERY_KEY_PREFIX = "completedIntakes";

interface CurrentUserForService extends AuthUser {
  facility_ref?: DocumentReference | null;
}

interface PaginatedServiceResponse<T> {
  data: T[];
  nextPageCursor: DocumentSnapshot<DocumentData> | null;
}

export const useAdherenceMonitoring = (filterDate: Date | null) => {
  const queryClient = useQueryClient();
  const { user: authUser } = useAuth();

  const baseQueryEnabled =
    !!authUser && !!authUser.uid && !!authUser.userType && !!filterDate;

  useEffect(() => {
    console.log("[useAdherenceMonitoring] authUser:", authUser);
    console.log("[useAdherenceMonitoring] filterDate:", filterDate);
    console.log("[useAdherenceMonitoring] isQueryEnabled:", baseQueryEnabled);
  }, [authUser, filterDate, baseQueryEnabled]);

  const dateQueryKeyPart = filterDate?.toISOString().split("T")[0];

  const getFacilityRefForCurrentUser =
    async (): Promise<DocumentReference | null> => {
      if (
        authUser &&
        authUser.userType === "healthcare_worker" &&
        authUser.uid
      ) {
        try {
          const hcwQuery = query(
            collection(db, COLLECTIONS.HEALTHCARE_WORKER),
            where("user_ref", "==", doc(db, COLLECTIONS.USERS, authUser.uid)),
            limit(1)
          );
          const hcwQuerySnapshot = await getDocs(hcwQuery);
          if (!hcwQuerySnapshot.empty) {
            const hcwData = hcwQuerySnapshot.docs[0].data();
            if (hcwData.facility_ref instanceof DocumentReference) {
              return hcwData.facility_ref;
            }
          }
        } catch (e) {
          console.error(
            "Failed to query healthcare worker document for facility_ref:",
            e
          );
        }
      }
      return null;
    };

  // --- Intakes For Review ---
  const intakesForReviewQueryKey = [
    ADHERENCE_MONITORING_QUERY_KEY_PREFIX,
    authUser?.uid,
    dateQueryKeyPart,
  ];

  const {
    data: intakesForReview,
    isLoading: isLoadingIntakes,
    error: intakesError,
    refetch: refetchIntakesForReview,
  } = useQuery<
    PaginatedServiceResponse<MedicationIntakeForReview>,
    Error,
    MedicationIntakeForReview[]
  >({
    queryKey: intakesForReviewQueryKey,
    queryFn: async () => {
      if (!authUser) throw new Error("User not authenticated.");
      if (!filterDate) throw new Error("Filter date is missing.");
      const facility_ref = await getFacilityRefForCurrentUser();
      const currentUserForService: CurrentUserForService = {
        ...authUser,
        facility_ref,
      };
      return adherenceService.getMedicationIntakesForReview(
        currentUserForService,
        filterDate,
        false
      );
    },
    enabled: baseQueryEnabled,
    gcTime: 0,
    staleTime: 0,
    select: (response) => response.data,
    initialData: [],
  });

  // --- Pending Intakes ---
  const pendingIntakesQueryKey = [
    PENDING_INTAKES_QUERY_KEY_PREFIX,
    authUser?.uid,
    dateQueryKeyPart,
  ];
  const {
    data: pendingIntakes,
    isLoading: isLoadingPendingIntakes,
    error: pendingIntakesError,
    refetch: refetchPendingIntakes,
  } = useQuery<
    PaginatedServiceResponse<MedicationIntakePending>,
    Error,
    MedicationIntakePending[]
  >({
    queryKey: pendingIntakesQueryKey,
    queryFn: async () => {
      if (!authUser) throw new Error("User not authenticated.");
      if (!filterDate) throw new Error("Filter date is missing.");
      const facility_ref = await getFacilityRefForCurrentUser();
      const currentUserForService: CurrentUserForService = {
        ...authUser,
        facility_ref,
      };
      return adherenceService.getPendingIntakes(
        currentUserForService,
        filterDate,
        false
      );
    },
    enabled: baseQueryEnabled,
    gcTime: 0,
    staleTime: 0,
    select: (response) => response.data,
    initialData: [],
  });

  // --- Completed Intakes ---
  const completedIntakesQueryKey = [
    COMPLETED_INTAKES_QUERY_KEY_PREFIX,
    authUser?.uid,
    dateQueryKeyPart,
  ];
  const {
    data: completedIntakes,
    isLoading: isLoadingCompletedIntakes,
    error: completedIntakesError,
    refetch: refetchCompletedIntakes,
  } = useQuery<
    PaginatedServiceResponse<MedicationIntakeCompleted>,
    Error,
    MedicationIntakeCompleted[]
  >({
    queryKey: completedIntakesQueryKey,
    queryFn: async () => {
      if (!authUser) throw new Error("User not authenticated.");
      if (!filterDate) throw new Error("Filter date is missing.");
      const facility_ref = await getFacilityRefForCurrentUser();
      const currentUserForService: CurrentUserForService = {
        ...authUser,
        facility_ref,
      };
      return adherenceService.getCompletedIntakes(
        currentUserForService,
        filterDate,
        false
      );
    },
    enabled: baseQueryEnabled,
    gcTime: 0,
    staleTime: 0,
    select: (response) => response.data,
    initialData: [],
  });

  // --- Mutation ---
  const { mutateAsync: updateIntakeStatus, isPending: isUpdatingStatus } =
    useMutation<void, Error, UpdateAdherenceStatusPayload>({
      mutationFn: adherenceService.updateIntakeStatus,
      onSuccess: (_, variables) => {
        queryClient.invalidateQueries({ queryKey: intakesForReviewQueryKey });
        queryClient.invalidateQueries({ queryKey: pendingIntakesQueryKey });
        queryClient.invalidateQueries({ queryKey: completedIntakesQueryKey });
        toast.success(`Intake status updated to ${variables.newStatus}.`);
      },
      onError: (error) => {
        toast.error(`Failed to update intake status: ${error.message}`);
      },
    });

  useEffect(() => {
    if (
      !isLoadingIntakes &&
      !isLoadingPendingIntakes &&
      !isLoadingCompletedIntakes &&
      intakesForReview &&
      pendingIntakes &&
      completedIntakes
    ) {
      console.log(
        `[useAdherenceMonitoring] DATE SPECIFIC Data loaded for ${
          filterDate?.toISOString().split("T")[0]
        }:`,
        {
          forReview: intakesForReview.length,
          pending: pendingIntakes.length,
          completed: completedIntakes.length,
        }
      );
    }
  }, [
    filterDate,
    intakesForReview,
    pendingIntakes,
    completedIntakes,
    isLoadingIntakes,
    isLoadingPendingIntakes,
    isLoadingCompletedIntakes,
  ]);

  return {
    intakesForReview,
    isLoadingIntakes,
    intakesError,
    refetchIntakesForReview,

    pendingIntakes,
    isLoadingPendingIntakes,
    pendingIntakesError,
    refetchPendingIntakes,

    completedIntakes,
    isLoadingCompletedIntakes,
    completedIntakesError,
    refetchCompletedIntakes,

    updateIntakeStatus,
    isUpdatingStatus,
    currentUserId: authUser?.uid,
  };
};
