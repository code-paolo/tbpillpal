import { useState, useEffect, useCallback } from "react";
import { Rank, RankFormData } from "../types/rank-types";
import { rankService, LeaderboardFilters } from "../rank-service";
import { useToast } from "@/components/ui/use-toast";
import { LeaderboardEntry } from "@/features/users/user-types";
import { QueryDocumentSnapshot } from "firebase/firestore";

const LEADERBOARD_PAGE_SIZE = 5;

export const useRanks = () => {
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);
  const { toast } = useToast();

  // Leaderboard states
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>(
    []
  );
  const [isLeaderboardLoading, setIsLeaderboardLoading] =
    useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<Error | null>(null);

  // State for leaderboard filters
  const [leaderboardFilters, setLeaderboardFilters] =
    useState<LeaderboardFilters>({});

  // Pagination states for leaderboard
  const [lastDocSnapshot, setLastDocSnapshot] =
    useState<QueryDocumentSnapshot | null>(null);
  const [firstDocSnapshot, setFirstDocSnapshot] =
    useState<QueryDocumentSnapshot | null>(null);
  const [docSnapshotsHistory, setDocSnapshotsHistory] = useState<
    (QueryDocumentSnapshot | null)[]
  >([]);
  const [currentPageNumber, setCurrentPageNumber] = useState<number>(1);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);

  const fetchRanks = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fetchedRanks = await rankService.getAllRanks();
      setRanks(fetchedRanks);
    } catch (err) {
      const e = err as Error;
      setError(e);
      toast({
        variant: "destructive",
        title: "Error fetching ranks",
        description: e.message,
      });
    }
    setIsLoading(false);
  }, [toast]);

  const fetchLeaderboard = useCallback(
    async (pageDirection: "initial" | "next" | "prev" = "initial") => {
      setIsLeaderboardLoading(true);
      setLeaderboardError(null);

      let docToStartAfter: QueryDocumentSnapshot | undefined | null = null;
      let newPageNumber = currentPageNumber;
      let newSnapshotsHistory = [...docSnapshotsHistory];

      if (pageDirection === "next") {
        docToStartAfter = lastDocSnapshot;
        newPageNumber = currentPageNumber + 1;
        if (currentPageNumber === 1 && docSnapshotsHistory.length === 0) {
          newSnapshotsHistory = [null];
        }
        newSnapshotsHistory.push(firstDocSnapshot);
      } else if (pageDirection === "prev") {
        if (currentPageNumber <= 1) {
          setIsLeaderboardLoading(false);
          return;
        }
        newPageNumber = currentPageNumber - 1;
        newSnapshotsHistory.pop();
        docToStartAfter = newSnapshotsHistory[newSnapshotsHistory.length - 1];
      } else {
        newPageNumber = 1;
        newSnapshotsHistory = [];
        docToStartAfter = null;
      }

      try {
        const { entries, lastDoc } = await rankService.getLeaderboardData(
          LEADERBOARD_PAGE_SIZE,
          leaderboardFilters,
          docToStartAfter ?? undefined
        );
        setLeaderboardData(entries);
        setLastDocSnapshot(lastDoc);
        setFirstDocSnapshot(
          entries.length > 0
            ? await rankService.getPatientDocSnapshot(entries[0].patientId)
            : null
        );

        setCurrentPageNumber(newPageNumber);
        setDocSnapshotsHistory(newSnapshotsHistory);
        setHasNextPage(entries.length === LEADERBOARD_PAGE_SIZE && !!lastDoc);
      } catch (err) {
        const e = err as Error;
        setLeaderboardError(e);
        toast({
          variant: "destructive",
          title: "Error fetching leaderboard",
          description: e.message,
        });
        setHasNextPage(false);
      }
      setIsLeaderboardLoading(false);
    },
    [
      toast,
      leaderboardFilters,
      lastDocSnapshot,
      currentPageNumber,
      docSnapshotsHistory,
      firstDocSnapshot,
    ]
  );

  useEffect(() => {
    fetchRanks();
    fetchLeaderboard("initial");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRanks]); // Assuming fetchRanks is stable after initial mount and doesn't cause loops

  useEffect(() => {
    // When filters change, fetch the first page with new filters.
    // fetchLeaderboard("initial") will use the latest leaderboardFilters
    // because leaderboardFilters is a dependency of fetchLeaderboard's useCallback.
    fetchLeaderboard("initial");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaderboardFilters]); // Only run this when leaderboardFilters actually change.

  const createRank = async (data: RankFormData) => {
    setIsLoading(true);
    try {
      await rankService.createRank(data);
      toast({
        title: "Rank Created",
        description: `Rank "${data.name}" has been successfully created.`,
      });
      await fetchRanks();
      return true;
    } catch (err) {
      const e = err as Error;
      setError(e);
      toast({
        variant: "destructive",
        title: "Error creating rank",
        description: e.message,
      });
      setIsLoading(false);
      return false;
    }
  };

  const updateRank = async (rankId: string, data: RankFormData) => {
    setIsLoading(true);
    try {
      await rankService.updateRank(rankId, data);
      toast({
        title: "Rank Updated",
        description: `Rank "${data.name}" has been successfully updated.`,
      });
      await fetchRanks();
      return true;
    } catch (err) {
      const e = err as Error;
      setError(e);
      toast({
        variant: "destructive",
        title: "Error updating rank",
        description: e.message,
      });
      setIsLoading(false);
      return false;
    }
  };

  const deleteRank = async (rankId: string) => {
    setIsLoading(true);
    try {
      const rankToDelete = ranks.find((r) => r.id === rankId);
      await rankService.deleteRank(rankId);
      toast({
        title: "Rank Deleted",
        description: `Rank "${
          rankToDelete?.name || "Selected rank"
        }" has been successfully deleted.`,
      });
      await fetchRanks();
    } catch (err) {
      const e = err as Error;
      setError(e);
      toast({
        variant: "destructive",
        title: "Error deleting rank",
        description: e.message,
      });
    }
    setIsLoading(false);
  };

  const goToNextPage = () => {
    if (hasNextPage) {
      fetchLeaderboard("next");
    }
  };

  const goToPreviousPage = () => {
    if (currentPageNumber > 1) {
      fetchLeaderboard("prev");
    }
  };

  return {
    ranks,
    isLoading,
    error,
    leaderboardData,
    isLeaderboardLoading,
    leaderboardError,
    fetchRanks,
    createRank,
    updateRank,
    deleteRank,
    leaderboardFilters,
    setLeaderboardFilters,
    fetchLeaderboard,
    goToNextPage,
    goToPreviousPage,
    hasNextPage,
    currentPageNumber,
  };
};
