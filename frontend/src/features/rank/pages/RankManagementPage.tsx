import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PlusCircle, Users } from "lucide-react";
import { RankForm } from "../components/RankForm";
import { RankList } from "../components/RankList";
import { AssignRankDialog } from "../components/AssignRankDialog";
import { useRanks } from "../hooks/useRanks";
import { Rank, RankFormData } from "../types/rank-types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RankLeaderboard } from "../components/RankLeaderboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LeaderboardFilters as LeaderboardFiltersType } from "../rank-service";
import { useToast } from "@/components/ui/use-toast";

export const RankManagementPage: React.FC = () => {
  const {
    ranks,
    isLoading,
    error,
    createRank,
    updateRank,
    deleteRank: deleteRankHook,
    leaderboardData,
    isLeaderboardLoading,
    leaderboardError,
    leaderboardFilters,
    setLeaderboardFilters,
    currentPageNumber,
    hasNextPage,
    goToNextPage,
    goToPreviousPage,
  } = useRanks();

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const [selectedRankForEdit, setSelectedRankForEdit] = useState<Rank | null>(
    null
  );
  const [selectedRankForAssign, setSelectedRankForAssign] =
    useState<Rank | null>(null);
  const [rankIdToDelete, setRankIdToDelete] = useState<string | null>(null);
  const { toast } = useToast();

  const handleOpenFormModal = (rank?: Rank) => {
    setSelectedRankForEdit(rank || null);
    setIsFormModalOpen(true);
  };

  const handleCloseFormModal = () => {
    setIsFormModalOpen(false);
    setSelectedRankForEdit(null);
  };

  const handleOpenAssignModal = (rank: Rank) => {
    setSelectedRankForAssign(rank);
    setIsAssignModalOpen(true);
  };

  const handleCloseAssignModal = () => {
    setIsAssignModalOpen(false);
    setSelectedRankForAssign(null);
  };

  const handleFormSubmit = async (data: RankFormData) => {
    // Client-side validation for unique experience_threshold
    const isThresholdTaken = ranks.some(
      (rank) =>
        rank.experience_threshold === data.experience_threshold &&
        (!selectedRankForEdit || rank.id !== selectedRankForEdit.id) // Exclude current rank if editing
    );

    if (isThresholdTaken) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description:
          "This experience threshold is already in use by another rank.",
      });
      return; // Stop submission
    }

    let success = false;
    if (selectedRankForEdit) {
      success = await updateRank(selectedRankForEdit.id, data);
    } else {
      success = await createRank(data);
    }
    if (success) {
      handleCloseFormModal();
    }
  };

  const handleDeleteRank = (rankId: string) => {
    setRankIdToDelete(rankId);
    setIsDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (rankIdToDelete) {
      await deleteRankHook(rankIdToDelete);
      setRankIdToDelete(null);
    }
    setIsDeleteDialogOpen(false);
  };

  const handleFilterChange = (newFilters: LeaderboardFiltersType) => {
    setLeaderboardFilters(newFilters);
  };

  // TODO: Implement proper role-based access control
  const canManageRanks = true; // Placeholder

  return (
    <div className="container mx-auto p-4 md:p-6">
      <header className="mb-6 flex flex-col sm:flex-row justify-between items-center">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
          Rank Management
        </h1>
        {canManageRanks && (
          <div className="flex space-x-2 mt-4 sm:mt-0">
            <Button onClick={() => handleOpenFormModal()}>
              <PlusCircle className="mr-2 h-4 w-4" /> Create New Rank
            </Button>
            {/* Assign button might be better placed on individual cards or a general assign page */}
            {/* Or if we want a general assign button here, it needs to pick rank first */}
            {/* <Button variant="outline" onClick={() => setIsAssignModalOpen(true)} disabled={!ranks.length}>
              <Users className="mr-2 h-4 w-4" /> Assign Rank to Patient
            </Button> */}
          </div>
        )}
      </header>

      {/* Flex container for Leaderboard and Ranks List */}
      <div className="flex flex-col lg:flex-row gap-8 mt-8">
        {/* Div 1: Leaderboard Section (Now includes filters via Popover in RankLeaderboard) */}
        <div className="lg:w-1/3 flex flex-col gap-6">
          <section>
            <RankLeaderboard
              leaderboardData={leaderboardData}
              isLoading={isLeaderboardLoading}
              error={leaderboardError}
              initialFilters={leaderboardFilters}
              onFilterChange={handleFilterChange}
              currentPageNumber={currentPageNumber}
              hasNextPage={hasNextPage}
              onGoToNextPage={goToNextPage}
              onGoToPreviousPage={goToPreviousPage}
            />
          </section>
        </div>

        {/* Div 2: Rank List Section */}
        <div className="lg:w-2/3">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl sm:text-2xl">
                Available Ranks
              </CardTitle>
            </CardHeader>
            <CardContent>
              <RankList
                ranks={ranks}
                isLoading={isLoading}
                error={error}
                onEditRank={handleOpenFormModal}
                onDeleteRank={handleDeleteRank}
                onAssignRank={handleOpenAssignModal}
                canManageRanks={canManageRanks}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Create/Edit Rank Modal */}
      <Dialog open={isFormModalOpen} onOpenChange={setIsFormModalOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>
              {selectedRankForEdit ? "Edit Rank" : "Create New Rank"}
            </DialogTitle>
            <DialogDescription>
              {selectedRankForEdit
                ? "Update the details of this rank."
                : "Fill in the details to create a new rank for patients."}
            </DialogDescription>
          </DialogHeader>
          <RankForm
            onSubmit={handleFormSubmit}
            initialData={selectedRankForEdit}
            onCancel={handleCloseFormModal}
            isLoading={isLoading}
          />
        </DialogContent>
      </Dialog>

      {/* Assign Rank Modal */}
      {selectedRankForAssign && (
        <AssignRankDialog
          open={isAssignModalOpen}
          onOpenChange={setIsAssignModalOpen}
          rankToAssign={selectedRankForAssign}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              rank. Patients currently holding this rank will not automatically
              be reassigned. Consider implications before deleting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setRankIdToDelete(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Yes, delete rank
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
