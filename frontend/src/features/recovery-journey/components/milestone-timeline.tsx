import React from "react";
import { format } from "date-fns";
import { Loader2, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Timestamp } from "firebase/firestore";
import { useNavigate } from "react-router-dom";

// Score to status mapping
const getRecoveryStatus = (score: number) => {
  if (score <= 2)
    return {
      label: "Critical Concern",
      color: "bg-red-100 text-red-800 border-red-200",
    };
  if (score <= 4)
    return {
      label: "Needs Attention",
      color: "bg-orange-100 text-orange-800 border-orange-200",
    };
  if (score <= 6)
    return {
      label: "Stable",
      color: "bg-blue-100 text-blue-800 border-blue-200",
    };
  if (score <= 8)
    return {
      label: "Improving",
      color: "bg-green-100 text-green-800 border-green-200",
    };
  return {
    label: "Excellent Progress",
    color: "bg-emerald-100 text-emerald-800 border-emerald-200",
  };
};

// Helper function to safely format dates
const formatDate = (timestamp: Timestamp | Date | null | undefined) => {
  if (!timestamp) return "";

  try {
    // If it's a Firebase Timestamp
    if (timestamp instanceof Timestamp) {
      return format(timestamp.toDate(), "PPP");
    }
    // If it's a regular Date object
    if (timestamp instanceof Date) {
      return format(timestamp, "PPP");
    }
    // If it's a number (unix timestamp)
    if (typeof timestamp === "number") {
      return format(new Date(timestamp), "PPP");
    }
    return "";
  } catch (error) {
    console.error("Error formatting date:", error);
    return "";
  }
};

// Helper function to safely format time
const formatTime = (timestamp: Timestamp | Date | null | undefined) => {
  if (!timestamp) return "";

  try {
    // If it's a Firebase Timestamp
    if (timestamp instanceof Timestamp) {
      return format(timestamp.toDate(), "p");
    }
    // If it's a regular Date object
    if (timestamp instanceof Date) {
      return format(timestamp, "p");
    }
    // If it's a number (unix timestamp)
    if (typeof timestamp === "number") {
      return format(new Date(timestamp), "p");
    }
    return "";
  } catch (error) {
    console.error("Error formatting time:", error);
    return "";
  }
};

interface MilestoneTimelineProps {
  loading: boolean;
  selectedPatient: string | null;
  patientName: string;
  recoveryEntries: any[];
  onAddFirstMilestone: () => void;
}

export default function MilestoneTimeline({
  loading,
  selectedPatient,
  patientName,
  recoveryEntries,
  onAddFirstMilestone,
}: MilestoneTimelineProps) {
  const navigate = useNavigate();

  const handleEdit = (entryId: string) => {
    navigate(`/recovery-journey/${selectedPatient}/edit/${entryId}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (!selectedPatient) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <p className="text-lg text-gray-600 text-center mb-4">
          Select a patient to view their recovery journey
        </p>
      </div>
    );
  }

  if (recoveryEntries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <p className="text-lg text-gray-600 text-center mb-4">
          No recovery milestones recorded yet for {patientName}
        </p>
        <button
          onClick={onAddFirstMilestone}
          className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2"
        >
          Add First Milestone
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {recoveryEntries.map((entry, index) => {
        const status = getRecoveryStatus(entry.recovery_score);
        const formattedDate = formatDate(entry.created_at);
        const formattedTime = formatTime(entry.created_at);

        return (
          <Card key={index} className="p-6 transition-all hover:shadow-md">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-3">
                  <h3 className="font-semibold text-lg text-gray-900">
                    {entry.recovery_subject}
                  </h3>
                  <Badge variant="secondary" className={status.color}>
                    {status.label}
                  </Badge>
                </div>
                <p className="text-gray-600">{entry.recovery_description}</p>
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span>{formattedDate}</span>
                  {formattedDate && formattedTime && <span>•</span>}
                  <span>{formattedTime}</span>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {entry.isImproving && (
                  <Badge
                    variant="outline"
                    className="bg-green-50 text-green-700 border-green-200"
                  >
                    Positive Trend
                  </Badge>
                )}
                {index === 0 && (
                  <Badge
                    variant="outline"
                    className="bg-blue-50 text-blue-700 border-blue-200"
                  >
                    Latest Update
                  </Badge>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-2"
                  onClick={() => handleEdit(entry.id)}
                >
                  <Pencil className="h-4 w-4" />
                  Edit
                </Button>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
