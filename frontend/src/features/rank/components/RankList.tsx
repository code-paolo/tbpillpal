import React from "react";
import { Rank } from "../types/rank-types";
import { RankCard } from "./RankCard";

interface RankListProps {
  ranks: Rank[];
  onEditRank: (rank: Rank) => void;
  onDeleteRank: (rankId: string) => void;
  onAssignRank?: (rank: Rank) => void; // Pass down if assign action is needed from card
  canManageRanks?: boolean;
  isLoading?: boolean;
  error?: Error | null;
}

export const RankList: React.FC<RankListProps> = ({
  ranks,
  onEditRank,
  onDeleteRank,
  onAssignRank,
  canManageRanks,
  isLoading,
  error,
}) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
        {[...Array(2)].map((_, index) => (
          // Placeholder for a Skeleton Loader for RankCard
          <div
            key={index}
            className="bg-gray-200 h-60 rounded-lg animate-pulse"
          ></div>
        ))}
      </div>
    );
  }

  if (error) {
    return <p className="text-red-500">Error loading ranks: {error.message}</p>;
  }

  if (!ranks || ranks.length === 0) {
    return (
      <p className="text-center text-gray-500">
        No ranks found. Get started by creating one!
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
      {ranks.map((rank) => (
        <RankCard
          key={rank.id}
          rank={rank}
          onEdit={onEditRank}
          onDelete={onDeleteRank}
          onAssign={onAssignRank} // Pass down if the card itself handles direct assignment initiation
          canManage={canManageRanks}
        />
      ))}
    </div>
  );
};
