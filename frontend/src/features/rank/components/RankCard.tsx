import React from "react";
import { Rank } from "../types/rank-types";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit2, Trash2, UserPlus } from "lucide-react"; // Icons

interface RankCardProps {
  rank: Rank;
  onEdit: (rank: Rank) => void;
  onDelete: (rankId: string) => void;
  onAssign?: (rank: Rank) => void; // Optional: if assign functionality is directly on card
  canManage?: boolean; // To control visibility of edit/delete buttons
}

export const RankCard: React.FC<RankCardProps> = ({
  rank,
  onEdit,
  onDelete,
  onAssign,
  canManage,
}) => {
  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex justify-between items-start">
          <CardTitle>{rank.name}</CardTitle>
          {rank.image_url && (
            <img
              src={rank.image_url}
              alt={rank.name}
              className="w-16 h-16 object-cover rounded-md border ml-4"
            />
          )}
        </div>
        <CardDescription>{rank.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <div>
            <span className="font-semibold">Experience Threshold: </span>
            <Badge variant="secondary">{rank.experience_threshold} XP</Badge>
          </div>
          {/* Additional criteria can be displayed here if criteria field becomes more complex */}
          {/* <p><span className="font-semibold">Criteria:</span> {rank.criteria}</p> */}
        </div>
      </CardContent>
      {canManage && (
        <CardFooter className="flex flex-wrap justify-start sm:justify-end gap-2 pt-4">
          {onAssign && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAssign(rank)}
              title="Assign to Patient"
            >
              <UserPlus className="h-4 w-4 mr-1" /> Assign
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(rank)}
            title="Edit Rank"
          >
            <Edit2 className="h-4 w-4 mr-1" /> Edit
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(rank.id)}
            title="Delete Rank"
          >
            <Trash2 className="h-4 w-4 mr-1" /> Delete
          </Button>
        </CardFooter>
      )}
    </Card>
  );
};
