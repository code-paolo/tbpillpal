import React from "react";
import { format } from "date-fns";
import {
  Activity,
  AlertCircle,
  Flame,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface Checkup {
  id: string;
  checkup_date: Date;
  weight: number;
  symptom_review?: string;
  side_effects?: string;
  adherence_check?: string;
  [key: string]: any;
}

interface ProgressStats {
  recoveryPercentage: number;
  streak: number;
  isImproving: boolean;
  latestCheckup: Checkup | null;
  previousCheckup: Checkup | null;
}

interface RecoveryProgressCardProps {
  stats: ProgressStats;
}

export const RecoveryProgressCard: React.FC<RecoveryProgressCardProps> = ({
  stats,
}) => {
  const renderCheckupComparison = () => {
    if (!stats.latestCheckup) {
      return (
        <div className="flex items-center py-2 text-sm text-muted-foreground">
          <AlertCircle className="h-4 w-4 mr-2 text-yellow-500" />
          No monthly checkups recorded yet
        </div>
      );
    }

    const latest = stats.latestCheckup;
    const previous = stats.previousCheckup;

    if (!previous) {
      return (
        <div className="text-sm py-2">
          <div className="font-medium mb-1">Latest Checkup:</div>
          <div className="text-muted-foreground">
            Weight: {latest.weight ? `${latest.weight}kg` : "Not recorded"} •{" "}
            {format(latest.checkup_date, "MMM d, yyyy")}
          </div>
        </div>
      );
    }

    // Ensure both weights are numbers before calculating the difference
    const latestWeight = typeof latest.weight === "number" ? latest.weight : 0;
    const previousWeight =
      typeof previous.weight === "number" ? previous.weight : 0;
    const weightChange = latestWeight - previousWeight;
    const hasWeightData = latestWeight > 0 && previousWeight > 0;

    return (
      <div className="text-sm py-2">
        <div className="font-medium mb-1">Progress Since Last Checkup:</div>
        <div className="flex items-center">
          {!hasWeightData ? (
            <AlertCircle className="h-4 w-4 mr-1 text-yellow-500" />
          ) : weightChange > 0 ? (
            <TrendingUp className="h-4 w-4 mr-1 text-green-500" />
          ) : weightChange < 0 ? (
            <TrendingDown className="h-4 w-4 mr-1 text-red-500" />
          ) : (
            <Activity className="h-4 w-4 mr-1 text-yellow-500" />
          )}
          <span
            className={
              !hasWeightData
                ? "text-muted-foreground"
                : weightChange > 0
                ? "text-green-600"
                : weightChange < 0
                ? "text-red-600"
                : ""
            }
          >
            {!hasWeightData ? (
              "Weight data incomplete"
            ) : (
              <>
                {weightChange > 0 ? "+" : ""}
                {weightChange.toFixed(1)}kg
              </>
            )}
          </span>
          <span className="mx-2">•</span>
          <span>{stats.isImproving ? "Improving" : "Needs attention"}</span>
        </div>
      </div>
    );
  };

  return (
    <Card className="mb-6">
      <CardContent className="pt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Recovery Progress */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-medium flex items-center">
                <TrendingUp className="w-5 h-5 mr-2" />
                Treatment Progress
              </h3>
              <span className="font-semibold text-lg">
                {stats.recoveryPercentage.toFixed(0)}%
              </span>
            </div>
            <Progress
              value={stats.recoveryPercentage}
              className={cn("h-3", {
                "bg-primary/10": true,
                "[&>div]:bg-red-400": stats.recoveryPercentage < 33,
                "[&>div]:bg-yellow-400":
                  stats.recoveryPercentage >= 33 &&
                  stats.recoveryPercentage < 66,
                "[&>div]:bg-green-400": stats.recoveryPercentage >= 66,
              })}
            />
            <p className="text-sm text-muted-foreground">
              {stats.recoveryPercentage >= 100
                ? "Ready for treatment completion!"
                : `${(100 - stats.recoveryPercentage).toFixed(
                    0
                  )}% remaining to treatment completion`}
            </p>

            {/* Checkup comparison */}
            {renderCheckupComparison()}
          </div>

          {/* Streak */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-medium flex items-center">
                <Flame className="w-5 h-5 mr-2 text-orange-500" />
                Medication Streak
              </h3>
              <Badge variant="secondary" className="text-lg px-3 py-1">
                {stats.streak} days
              </Badge>
            </div>
            <div className="text-sm text-muted-foreground">
              {stats.streak > 0
                ? `${stats.streak} consecutive days of medication adherence`
                : "No current medication streak"}
            </div>

            {/* Recovery trend */}
            <div className="pt-4 mt-2 border-t">
              <div className="flex items-center justify-between">
                <span className="font-medium">Treatment Trend</span>
                <Badge
                  variant={stats.isImproving ? "outline" : "destructive"}
                  className="text-xs"
                >
                  {stats.isImproving ? "Improving" : "Needs Attention"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.isImproving
                  ? "Patient is showing signs of improvement based on recent checkups"
                  : "Recent checkups indicate the patient may need additional support"}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default RecoveryProgressCard;
