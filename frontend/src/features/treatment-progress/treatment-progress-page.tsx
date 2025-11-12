import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc, DocumentReference, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  treatmentProgressService,
  TreatmentProgress as TreatmentProgressData,
} from "../treatment-plan/treatment-progress-service";
import { TreatmentPlan } from "../treatment-plan/treatment-plan-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  Award,
  LineChart,
  CheckCircle2,
  XCircle,
  Medal,
  TrendingUp,
} from "lucide-react";

import { useToast } from "@/components/ui/use-toast";
import {
  RecoveryEntry,
  fetchRecoveryEntries,
} from "../recovery-journey/services/recovery-service";
import { useLocation } from "react-router-dom";
import { COLLECTIONS } from "@/lib/constants/collections";

interface PatientRank {
  id: string;
  name: string;
  description: string;
  criteria: string;
  next_rank?: string;
  next_rank_threshold?: number;
}

export function TreatmentProgressPage() {
  const { patientId: patientIdFromParams } = useParams<{
    tbCode?: string;
    patientId?: string;
  }>();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<TreatmentProgressData | null>(null);
  const [patientRank, setPatientRank] = useState<PatientRank | null>(null);
  const [patientName, setPatientName] = useState<string>("");
  const [recoveryEntries, setRecoveryEntries] = useState<RecoveryEntry[]>([]);
  const [patientRef, setPatientRef] = useState<DocumentReference | null>(null);
  const [treatmentPlan, setTreatmentPlan] = useState<TreatmentPlan | null>(
    null
  );
  const [treatmentStartDate, setTreatmentStartDate] = useState<Date | null>(
    null
  );
  const [treatmentEndDate, setTreatmentEndDate] = useState<Date | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const fetchData = async () => {
      console.log(
        "useEffect fetchData triggered. patientIdFromParams:",
        patientIdFromParams,
        "Location:",
        location
      );

      setLoading(true);
      // if (!patientIdFromParams) {
      //   toast({
      //     title: "Missing Information",
      //     description: "No patient ID provided to view treatment progress.",
      //     variant: "destructive",
      //   });
      //   setLoading(false);
      //   navigate("/dashboard/treatment-plans");
      //   return;
      // }

      try {
        const pRef = doc(db, COLLECTIONS.PATIENTS, patientIdFromParams);
        setPatientRef(pRef);
        const pSnap = await getDoc(pRef);
        if (!pSnap.exists()) {
          toast({
            title: "Patient Not Found",
            description: `No patient found for ID: ${patientIdFromParams}`,
            variant: "destructive",
          });
          setLoading(false);
          navigate("/dashboard/treatment-plans");
          return;
        }
        const patientFirebaseData = pSnap.data();
        const name = `${patientFirebaseData.first_name || ""} ${
          patientFirebaseData.last_name || ""
        }`.trim();
        setPatientName(name || "Patient");

        // Fetch recovery entries
        const recoveryEntriesData = await fetchRecoveryEntries(
          { id: patientIdFromParams },
          pRef
        );
        setRecoveryEntries(recoveryEntriesData);

        // Fetch Treatment Progress
        const patientDocRef = doc(
          db,
          COLLECTIONS.PATIENTS,
          patientIdFromParams
        );
        let progressData =
          await treatmentProgressService.getTreatmentProgressByPatient(
            patientDocRef
          );

        if (progressData) {
          setProgress(progressData);
          // Fetch rank if rank_ref exists
          if ((progressData as any).rank_ref) {
            const rankDoc = await getDoc(
              (progressData as any).rank_ref as DocumentReference
            );
            if (rankDoc.exists()) {
              setPatientRank({
                id: rankDoc.id,
                ...rankDoc.data(),
              } as PatientRank);
            }
          }
        } else {
          // No progress data found, try to create initial progress
          const patientSnapshot = await getDoc(patientDocRef); // pSnap is already patientSnapshot here
          if (patientSnapshot.exists()) {
            const patientData = patientSnapshot.data();
            if (patientData && patientData.tb_code) {
              toast({
                title: "Initializing Progress",
                description:
                  "First time viewing progress, setting up initial data.",
                variant: "default",
              });
              const newProgress =
                await treatmentProgressService.createTreatmentProgress(
                  patientDocRef,
                  patientData.tb_code
                );
              setProgress(newProgress);
              // Fetch rank for new progress if rank_ref exists (might be set by createTreatmentProgress or triggers)
              if ((newProgress as any).rank_ref) {
                const rankDoc = await getDoc(
                  (newProgress as any).rank_ref as DocumentReference
                );
                if (rankDoc.exists()) {
                  setPatientRank({
                    id: rankDoc.id,
                    ...rankDoc.data(),
                  } as PatientRank);
                }
              }
            } else {
              toast({
                title: "Cannot Initialize Progress",
                description:
                  "TB Code is missing from the patient record. Cannot create initial progress.",
                variant: "default",
              });
            }
          } else {
            // This case should ideally be caught by the earlier patient check
            toast({
              title: "Patient Not Found",
              description:
                "Patient data could not be re-fetched for progress initialization.",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        console.error("Error fetching treatment progress page data:", error);
        toast({
          title: "Error Loading Progress",
          description: `Failed to load data for patient. ${
            (error as Error).message
          }`,
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [patientIdFromParams, navigate, toast]);

  const calculateRemainingDays = () => {
    if (!progress || !treatmentEndDate || !treatmentStartDate) return 0;
    const today = new Date();
    if (today > treatmentEndDate) return 0;
    return Math.max(
      0,
      Math.ceil(
        (treatmentEndDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      )
    );
  };

  const convertToDate = (
    dateValue: Date | Timestamp | undefined | string
  ): Date | null => {
    if (!dateValue) return null;
    if (dateValue instanceof Date) return dateValue;
    if (dateValue instanceof Timestamp) return dateValue.toDate();
    if (typeof dateValue === "string") {
      const parsed = new Date(dateValue);
      return isNaN(parsed.getTime()) ? null : parsed;
    }
    return null;
  };

  const formatDateDisplay = (
    dateValue: Date | Timestamp | undefined | string
  ) => {
    const date = convertToDate(dateValue);
    if (!date || isNaN(date.getTime())) {
      return "N/A";
    }
    try {
      return new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(date);
    } catch (e) {
      console.error("Error formatting date:", e);
      return "N/A";
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="flex items-center mb-8">
          <Button variant="ghost" onClick={() => navigate(-1)} className="mr-2">
            <ChevronLeft className="h-5 w-5 mr-1" />
            Back
          </Button>
          <Skeleton className="h-8 w-64" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-72 rounded-lg md:col-span-2" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
      </div>
    );
  }

  // if (!progress && !loading) {
  //   // If still no progress after loading, and not actively loading
  //   return (
  //     <div className="container mx-auto py-8 px-4 text-center">
  //       <h1 className="text-2xl font-bold mb-2">Treatment Progress</h1>
  //       <p className="text-muted-foreground mb-4">
  //         No treatment progress data found for patient ID: {patientIdFromParams}
  //         .
  //       </p>
  //       <Button onClick={() => navigate("/dashboard/treatment-plans")}>
  //         Back to Treatment Plans
  //       </Button>
  //     </div>
  //   );
  // }

  // Fallback if progress is null after all attempts, to avoid runtime errors in render
  if (!progress) {
    return (
      <div className="container mx-auto py-8 px-4 text-center">
        <p>Still loading progress details or data is unavailable.</p>
        <Button onClick={() => navigate(-1)}>Back</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center">
          <Button variant="ghost" onClick={() => navigate(-1)} className="mr-4">
            <ChevronLeft className="h-5 w-5 mr-1" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold">
              {patientName || "Patient Progress"}
            </h1>
            <p className="text-muted-foreground">
              Patient ID: {patientIdFromParams}
            </p>
          </div>
        </div>
        {progress.current_phase && (
          <Badge variant="outline" className="px-3 py-1 text-base">
            {progress.current_phase}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <Card className="shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-lg font-medium">
              <LineChart className="h-5 w-5 mr-2 text-primary" />
              Overall Recovery
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center pt-2 pb-4">
              <RecoveryPercentageDisplay progress={progress} />
              <p className="text-sm text-muted-foreground text-center">
                Last updated:{" "}
                {progress && progress.last_updated
                  ? formatDateDisplay(progress.last_updated)
                  : "Never"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-lg font-medium">
              <Award className="h-5 w-5 mr-2 text-primary" />
              Patient Rank
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center pt-4 pb-6">
            {patientRank ? (
              <>
                <Medal className="h-12 w-12 text-yellow-500 mx-auto mb-2" />
                <h2 className="text-xl font-semibold">{patientRank.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {patientRank.description}
                </p>
                {patientRank.next_rank && (
                  <p className="text-xs mt-2">
                    Next: {patientRank.next_rank} (at{" "}
                    {patientRank.next_rank_threshold} XP)
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground py-4">
                No rank assigned yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-lg font-medium">
              <TrendingUp className="h-5 w-5 mr-2 text-green-500" />
              Key Metrics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            <div className="flex justify-between">
              <span className="text-sm">Adherence Rate:</span>
              <Badge
                variant={progress.adherence_rate >= 80 ? "success" : "warning"}
              >
                {progress.adherence_rate}%
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-sm">Adherence Streak:</span>
              <span className="font-medium">
                {progress.adherence_streak} days
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm">Weight Gain:</span>
              <span className="font-medium">{progress.weight_gain} kg</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm">Lab Conversion:</span>
              {progress.lab_conversion ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : (
                <XCircle className="h-5 w-5 text-red-500" />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 shadow-md">
          <CardHeader>
            <CardTitle>Recent Recovery Milestones</CardTitle>
            <CardDescription>
              Qualitative progress markers in the patient's journey.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recoveryEntries.length > 0 ? (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {recoveryEntries.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 border rounded-lg bg-slate-50/50"
                  >
                    <div className="flex justify-between items-center mb-1">
                      <h4 className="font-medium text-sm">
                        {entry.recovery_subject}
                      </h4>
                      <span className="text-xs text-muted-foreground">
                        {formatDateDisplay(entry.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {entry.recovery_description}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-6">
                <p className="text-muted-foreground text-center">
                  No recovery milestones recorded yet.
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() =>
                    navigate(
                      `/dashboard/recovery-journey/${patientIdFromParams}`
                    )
                  }
                >
                  Add Milestone
                </Button>
              </div>
            )}
          </CardContent>
          {recoveryEntries.length > 0 && (
            <CardFooter>
              <Button
                variant="outline"
                onClick={() =>
                  navigate(`/dashboard/recovery-journey/${patientIdFromParams}`)
                }
              >
                View All Milestones
              </Button>
            </CardFooter>
          )}
        </Card>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle>Treatment Timeline</CardTitle>
            <CardDescription>
              Track your progress through treatment phases.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!treatmentPlan ? (
              <div className="py-8 text-center">
                <div className="text-muted-foreground">
                  Treatment plan details not available.
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground">
                      Progress
                    </h3>
                    <p className="mt-1 text-2xl font-semibold">
                      {typeof progress?.recovery_percentage === "number"
                        ? `${Math.round(progress.recovery_percentage)}%`
                        : "N/A"}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground">
                      Current Phase
                    </h3>
                    <p className="mt-1 text-2xl font-semibold">
                      {progress.current_phase || "N/A"}
                    </p>
                  </div>
                </div>

                <div className="mb-4">
                  <div className="flex justify-between mb-1">
                    <span className="text-sm font-medium text-muted-foreground">
                      {progress.days_completed || 0} days completed
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      {calculateRemainingDays()} days remaining
                    </span>
                  </div>
                  <Progress
                    value={
                      progress.total_expected_duration > 0
                        ? (progress.days_completed /
                            progress.total_expected_duration) *
                          100
                        : 0
                    }
                    className="h-2"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground">
                      Treatment Start
                    </h3>
                    <p className="mt-1 text-base">
                      {formatDateDisplay(treatmentStartDate)}
                    </p>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-muted-foreground">
                      Expected End
                    </h3>
                    <p className="mt-1 text-base">
                      {formatDateDisplay(treatmentEndDate)}
                    </p>
                  </div>
                </div>

                {(treatmentPlan?.status === "Completed" ||
                  treatmentPlan?.status === "Failed" ||
                  treatmentPlan?.status === "Abandoned") && (
                  <div className="mt-4 pt-4 border-t">
                    <h3 className="text-sm font-medium text-muted-foreground">
                      Outcome
                    </h3>
                    <p className="mt-1 text-base font-semibold">
                      {treatmentPlan.status}
                    </p>
                    {treatmentPlan.notes && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Notes: {treatmentPlan.notes}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </CardContent>
          {treatmentPlan && (
            <CardFooter>
              <Button
                variant="outline"
                onClick={() => {
                  if (treatmentPlan?.id) {
                    navigate(
                      `/dashboard/treatment-plans/view/${treatmentPlan.id}`
                    );
                  } else {
                    navigate(`/dashboard/treatment-plans`);
                  }
                }}
                className="w-full"
              >
                View Full Treatment Plan
              </Button>
            </CardFooter>
          )}
        </Card>
      </div>
    </div>
  );
}

// Helper component to display recovery percentage with animation
const RecoveryPercentageDisplay: React.FC<{
  progress: TreatmentProgressData | null;
}> = ({ progress }) => {
  const [displayPercentage, setDisplayPercentage] = useState(0);

  useEffect(() => {
    if (progress?.recovery_percentage) {
      const target = Math.round(progress.recovery_percentage);
      if (target === 0) {
        setDisplayPercentage(0);
        return;
      }
      let current = 0;
      const increment = target / 50; // Animate in 50 steps
      const interval = setInterval(() => {
        current += increment;
        if (current >= target) {
          setDisplayPercentage(target);
          clearInterval(interval);
        } else {
          setDisplayPercentage(Math.round(current));
        }
      }, 20); // Update every 20ms

      return () => clearInterval(interval);
    } else {
      setDisplayPercentage(0);
    }
  }, [progress?.recovery_percentage]);

  return (
    <div className="relative w-32 h-32 mx-auto mb-3">
      <svg className="w-full h-full" viewBox="0 0 36 36">
        <path
          className="text-slate-200 stroke-current"
          strokeWidth="3.8"
          fill="none"
          d="M18 2.0845
             a 15.9155 15.9155 0 0 1 0 31.831
             a 15.9155 15.9155 0 0 1 0 -31.831"
        />
        <path
          className="text-primary stroke-current"
          strokeWidth="3.8"
          strokeDasharray={`${displayPercentage}, 100`}
          strokeLinecap="round"
          fill="none"
          d="M18 2.0845
             a 15.9155 15.9155 0 0 1 0 31.831
             a 15.9155 15.9155 0 0 1 0 -31.831"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-3xl font-bold text-primary">
          {displayPercentage}%
        </span>
      </div>
    </div>
  );
};

export default TreatmentProgressPage;
