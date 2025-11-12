import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Rank, rankService } from "../rank-service";
import { Star } from "lucide-react";

interface PatientRankCardProps {
  patientId: string;
  experience: number;
}

export function PatientRankCard({
  patientId,
  experience,
}: PatientRankCardProps) {
  const [currentRank, setCurrentRank] = useState<Rank | null>(null);
  const [nextRank, setNextRank] = useState<Rank | null>(null);
  const [progressPercentage, setProgressPercentage] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadRankData = async () => {
      try {
        setIsLoading(true);

        // Get all ranks to determine current and next rank
        const ranks = await rankService.getAllRanks();

        if (ranks.length === 0) {
          setError("No ranks available");
          return;
        }

        // Sort ranks by experience threshold
        ranks.sort((a, b) => a.experience_threshold - b.experience_threshold);

        // Find current rank
        let currentRankIndex = -1;
        for (let i = ranks.length - 1; i >= 0; i--) {
          if (experience >= ranks[i].experience_threshold) {
            currentRankIndex = i;
            break;
          }
        }

        // If no rank found, use the first rank
        if (currentRankIndex === -1) {
          currentRankIndex = 0;
        }

        const current = ranks[currentRankIndex];
        setCurrentRank(current);

        // Determine next rank if not at highest rank
        if (currentRankIndex < ranks.length - 1) {
          const next = ranks[currentRankIndex + 1];
          setNextRank(next);

          // Calculate progress percentage to next rank
          const currentThreshold = current.experience_threshold;
          const nextThreshold = next.experience_threshold;
          const progress =
            ((experience - currentThreshold) /
              (nextThreshold - currentThreshold)) *
            100;
          setProgressPercentage(Math.min(Math.max(progress, 0), 100));
        } else {
          // Already at highest rank
          setNextRank(null);
          setProgressPercentage(100);
        }
      } catch (err) {
        console.error("Error loading rank data:", err);
        setError("Failed to load rank information");
      } finally {
        setIsLoading(false);
      }
    };

    loadRankData();
  }, [patientId, experience]);

  if (isLoading) {
    return (
      <Card className="w-full h-48 flex items-center justify-center">
        <div className="animate-pulse">Loading rank information...</div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="w-full">
        <CardContent className="pt-6 text-center text-destructive">
          {error}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center">
          Patient Rank
        </CardTitle>
      </CardHeader>
      <CardContent>
        {currentRank.image_url && (
          <div className="space-y-4">
            <div className="flex flex-col">
              <div className="mr-4">
                <img
                  src={currentRank?.image_url}
                  alt={currentRank?.name}
                  className="h-32 w-32 text-primary rounded-md"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h3 className="text-xl font-semibold">{currentRank.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {currentRank.description}
                </p>
              </div>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-sm mb-1">
                <div className="flex items-center">
                  <Star
                    className="h-4 w-4 mr-1 text-yellow-500"
                    aria-hidden="true"
                  />
                  <span>{experience} XP</span>
                </div>
                {nextRank && (
                  <span>
                    Next: {nextRank.name} ({nextRank.experience_threshold} XP)
                  </span>
                )}
              </div>

              <Progress
                value={progressPercentage}
                className="h-2"
                aria-label="Progress to next rank"
              />

              {nextRank ? (
                <p className="text-xs text-muted-foreground mt-1">
                  {Math.round(nextRank.experience_threshold - experience)} XP
                  until next rank
                </p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  Maximum rank achieved
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
