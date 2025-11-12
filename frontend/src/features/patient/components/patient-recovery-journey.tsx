import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  RecoveryJourneyEntry,
  patientRecoveryService,
} from "../patient-recovery-service";
import { PlusCircle, Clipboard, Star, ArrowUp, TrendingUp } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { doc, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AddRecoveryEntryForm } from "./add-recovery-entry-form";

interface PatientRecoveryJourneyProps {
  patientId: string;
  tbCode: string;
}

export function PatientRecoveryJourney({
  patientId,
  tbCode,
}: PatientRecoveryJourneyProps) {
  const [recoveryEntries, setRecoveryEntries] = useState<
    RecoveryJourneyEntry[]
  >([]);
  const [averageScore, setAverageScore] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const loadRecoveryJourney = async () => {
    try {
      setIsLoading(true);
      const patientRef = doc(db, "patients", patientId);

      // Get all recovery entries
      const entries = await patientRecoveryService.getPatientRecoveryJourney(
        patientRef,
        tbCode
      );
      setRecoveryEntries(entries);

      // Get average recovery score
      const avgScore = await patientRecoveryService.getAverageRecoveryScore(
        patientRef,
        tbCode
      );
      setAverageScore(avgScore);

      setError(null);
    } catch (err) {
      console.error("Error loading recovery journey:", err);
      setError("Failed to load recovery journey data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRecoveryJourney();
  }, [patientId, tbCode]);

  const handleAddEntry = async (
    entry: Omit<RecoveryJourneyEntry, "id" | "created_at" | "patient_ref">
  ) => {
    try {
      const patientRef = doc(db, "patients", patientId);

      await patientRecoveryService.addRecoveryEntry({
        ...entry,
        patient_ref: patientRef,
        tb_code: tbCode,
      });

      // Reload journey data
      await loadRecoveryJourney();
      setIsAddDialogOpen(false);
    } catch (err) {
      console.error("Error adding recovery entry:", err);
      setError("Failed to add recovery entry");
    }
  };

  const renderRecoveryScore = () => {
    let scoreColor = "text-yellow-500";

    if (averageScore >= 4) {
      scoreColor = "text-green-500";
    } else if (averageScore < 3) {
      scoreColor = "text-red-500";
    }

    return (
      <div className="flex items-center justify-center mb-4">
        <div className="relative w-20 h-20 flex items-center justify-center">
          <div className={`text-3xl font-bold ${scoreColor}`}>
            {averageScore.toFixed(1)}
          </div>
          <div className="absolute inset-0 flex justify-center">
            <div
              className={`w-full h-full rounded-full border-4 ${scoreColor} opacity-20`}
            ></div>
          </div>
        </div>
        <div className="ml-4">
          <h3 className="text-lg font-medium">Recovery Score</h3>
          <p className="text-sm text-muted-foreground">
            Based on {recoveryEntries.length} milestone
            {recoveryEntries.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <Card className="w-full h-48 flex items-center justify-center">
        <div className="animate-pulse">Loading recovery journey...</div>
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
        <div className="flex justify-between items-center">
          <CardTitle className="text-lg flex items-center">
            <TrendingUp className="mr-2 h-5 w-5 text-primary" />
            Recovery Journey
          </CardTitle>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <PlusCircle className="h-4 w-4 mr-1" />
                Add Milestone
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Recovery Milestone</DialogTitle>
              </DialogHeader>
              <AddRecoveryEntryForm
                patientId={patientId}
                tbCode={tbCode}
                onSubmitSuccess={() => {
                  loadRecoveryJourney();
                  setIsAddDialogOpen(false);
                }}
                onCancel={() => setIsAddDialogOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>

      <CardContent>
        {recoveryEntries.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground flex flex-col items-center">
            <Clipboard className="h-8 w-8 mb-2" />
            <p>No recovery milestones recorded yet</p>
            <p className="text-sm mt-1">
              Add milestones to track patient's recovery progress
            </p>
          </div>
        ) : (
          <div>
            {renderRecoveryScore()}

            <div className="mt-4 space-y-4">
              {recoveryEntries.map((entry) => (
                <div key={entry.id} className="p-4 border rounded-lg bg-card">
                  <div className="flex items-start">
                    <div className="flex-shrink-0 mr-3">
                      <Star
                        className={`h-5 w-5 ${
                          entry.recovery_score >= 4
                            ? "text-yellow-500"
                            : "text-gray-400"
                        }`}
                      />
                    </div>
                    <div className="flex-grow">
                      <div className="flex justify-between items-start">
                        <h4 className="text-sm font-medium">
                          {entry.recovery_subject}
                        </h4>
                        <div className="flex items-center bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">
                          <ArrowUp className="h-3 w-3 mr-1" />
                          Score: {entry.recovery_score}
                        </div>
                      </div>
                      <p className="text-sm mt-1 text-muted-foreground">
                        {entry.recovery_description}
                      </p>
                      <div className="text-xs text-muted-foreground mt-2">
                        {formatDistanceToNow(
                          getDateFromTimestamp(entry.created_at),
                          {
                            addSuffix: true,
                          }
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="pt-0">
        <p className="text-xs text-muted-foreground">
          Track milestones in the patient's TB treatment journey.
        </p>
      </CardFooter>
    </Card>
  );
}

// Helper function to handle Firestore Timestamp objects or regular Dates
function getDateFromTimestamp(timestamp: Date | Timestamp): Date {
  if (timestamp instanceof Timestamp) {
    return timestamp.toDate();
  }
  return timestamp;
}
