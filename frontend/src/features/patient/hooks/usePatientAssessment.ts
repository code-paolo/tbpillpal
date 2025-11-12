import { useState, useEffect } from "react";
import {
  generatePatientAssessment,
  fetchPatientWeightHistory,
  fetchTreatmentPlanDetails,
  fetchMonthlyCheckups,
  fetchLabResults,
} from "../services/ai-assessment.service";
import { useToast } from "@/components/ui/use-toast";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  TimelineEvent,
  TimelineEventType,
  createScreeningEvent,
  createTreatmentStartEvent,
  createCheckupEvent,
  createLabResultEvent,
  determineWeightStatus,
  determineOverallStatus,
  ProgressStatus,
} from "../utils/timeline-data-formatter";

interface PatientAssessmentData {
  patientName: string;
  treatmentStartDate: string;
  summaryData: {
    symptomChanges: string;
    healthTrends: string;
    overallAssessment: string;
  };
  timelineEvents: TimelineEvent[];
  latestWeight: number;
  checkupsCompleted: number;
}

export function usePatientAssessment(patientId: string) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assessmentData, setAssessmentData] =
    useState<PatientAssessmentData | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    async function fetchPatientData() {
      if (!patientId) return;

      setLoading(true);
      setError(null);

      try {
        // Fetch patient document
        const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        const patientDoc = await getDoc(patientDocRef);

        if (!patientDoc.exists()) {
          throw new Error("Patient not found");
        }

        const patientData = patientDoc.data();
        const tbCode = patientData.tb_code;

        // Fetch user document for name
        let patientName = "Unknown Patient";
        if (patientData.user_ref) {
          const userDoc = await getDoc(patientData.user_ref);
          if (userDoc.exists()) {
            const userData = userDoc.data() as {
              first_name?: string;
              last_name?: string;
            };
            patientName = `${userData.first_name || ""} ${
              userData.last_name || ""
            }`.trim();
          }
        }

        try {
          // Try to generate assessment using AI
          const aiAssessment = await generatePatientAssessment({
            id: patientId,
            name: patientName,
            tbCode: tbCode,
            screeningData: {},
            treatmentData: {},
            medicationData: {},
            checkupData: {},
            labResults: {},
          });

          // Convert the AI assessment to match our interface
          const convertedAssessment: PatientAssessmentData = {
            patientName: aiAssessment.patientName,
            treatmentStartDate: aiAssessment.treatmentStartDate,
            summaryData: aiAssessment.summaryData,
            timelineEvents: aiAssessment.timelineEvents.map((event) => ({
              ...event,
              type: mapToTimelineEventType(event.type),
              status: event.status as ProgressStatus,
            })),
            latestWeight: aiAssessment.latestWeight,
            checkupsCompleted: aiAssessment.checkupsCompleted,
          };

          setAssessmentData(convertedAssessment);
        } catch (aiError) {
          console.warn(
            "AI assessment failed, falling back to generated data:",
            aiError
          );

          // If AI assessment fails, create a fallback assessment from raw data
          const weightHistory = await fetchPatientWeightHistory(
            patientId,
            tbCode
          );
          const treatmentPlanDetails = await fetchTreatmentPlanDetails(
            patientId
          );
          const monthlyCheckups = await fetchMonthlyCheckups(patientId, tbCode);
          const labResults = await fetchLabResults(patientId, tbCode);

          // Get latest weight
          const latestWeight =
            weightHistory.length > 0
              ? weightHistory[0].weight
              : monthlyCheckups.length > 0 && monthlyCheckups[0].weight
              ? monthlyCheckups[0].weight
              : 0;

          // Fetch screening data
          const screeningCollection = collection(db, COLLECTIONS.SCREENING);
          const screeningQuery = query(
            screeningCollection,
            where("tb_code", "==", tbCode),
            orderBy("created_at", "desc"),
            where("patient_ref", "==", patientDocRef)
          );
          const screeningSnapshot = await getDocs(screeningQuery);
          const screeningData =
            screeningSnapshot.docs.length > 0
              ? screeningSnapshot.docs[0].data()
              : null;

          // Generate timeline events manually
          const timelineEvents: TimelineEvent[] = [];

          // Add screening event if available
          if (screeningData) {
            const symptoms = [];
            if (screeningData.has_cough) symptoms.push("Cough");
            if (screeningData.has_unexplained_fever)
              symptoms.push("Unexplained fever");
            if (screeningData.has_unexplained_weightloss)
              symptoms.push("Weight loss");
            if (screeningData.has_nightsweats) symptoms.push("Night sweats");

            const screeningDate =
              screeningData.created_at?.toDate() || new Date();
            timelineEvents.push(createScreeningEvent(screeningDate, symptoms));
          }

          // Add treatment initiation event
          if (treatmentPlanDetails) {
            const startDate = treatmentPlanDetails.start_date?.toDate()
              ? new Date(treatmentPlanDetails.start_date.seconds * 1000)
              : new Date();

            const regimenName =
              treatmentPlanDetails.regimen?.name || "Standard regimen";
            const duration = treatmentPlanDetails.regimen
              ?.recommended_duration_days
              ? `${Math.round(
                  treatmentPlanDetails.regimen.recommended_duration_days / 30
                )} months`
              : "Unknown duration";

            timelineEvents.push(
              createTreatmentStartEvent(startDate, regimenName, duration)
            );
          }

          // Add monthly checkups
          monthlyCheckups.forEach((checkup, index) => {
            const checkupDate = checkup.date
              ? new Date(checkup.date)
              : new Date();
            const checkupNumber = index + 1;

            // Determine status based on weight change
            const prevCheckup = monthlyCheckups[index + 1]; // Earlier checkup (reverse chronological)
            const prevWeight = prevCheckup?.weight;

            // Is this still in intensive phase?
            const isIntensivePhase = treatmentPlanDetails?.phases?.some(
              (phase) =>
                phase.phase_name === "Intensive" &&
                phase.treatment_status === "Ongoing"
            );

            const weightStatus = determineWeightStatus(
              prevWeight || 0,
              checkup.weight || 0,
              !!isIntensivePhase
            );

            // Check for symptom improvement
            const symptomsImproved =
              !checkup.symptom_review ||
              checkup.symptom_review.toLowerCase().includes("improv") ||
              checkup.symptom_review.toLowerCase().includes("better");

            // Check for positive lab results
            const labResultsPositive =
              !checkup.labs_requested ||
              (checkup.lab_results_summary &&
                !checkup.lab_results_summary
                  .toLowerCase()
                  .includes("positive") &&
                !checkup.lab_results_summary
                  .toLowerCase()
                  .includes("detected"));

            const status = determineOverallStatus({
              weightStatus,
              symptomsImproved,
              labResultsPositive,
            });

            timelineEvents.push(
              createCheckupEvent(
                checkupDate,
                checkupNumber,
                checkup.weight || 0,
                checkup.symptom_review || "",
                checkup.lab_results_summary || "",
                status,
                index === 0 // Latest checkup
              )
            );
          });

          // Add lab results
          labResults.forEach((lab) => {
            const labDate = lab.date ? new Date(lab.date) : new Date();

            // Determine status based on result
            let status: ProgressStatus = "Stable";
            if (lab.result) {
              if (
                lab.result.toLowerCase().includes("negative") ||
                lab.result.toLowerCase().includes("not detected")
              ) {
                status = "Improving";
              } else if (
                lab.result.toLowerCase().includes("positive") ||
                lab.result.toLowerCase().includes("detected")
              ) {
                status = "Worse";
              }
            }

            timelineEvents.push(
              createLabResultEvent(
                labDate,
                lab.test_type || "Lab test",
                lab.result || "No result recorded",
                status
              )
            );
          });

          // Sort timeline events by date
          timelineEvents.sort((a, b) => {
            const dateA = new Date(a.date + (a.time ? ` ${a.time}` : ""));
            const dateB = new Date(b.date + (b.time ? ` ${b.time}` : ""));
            return dateA.getTime() - dateB.getTime();
          });

          // Generate a summary based on available data
          const treatmentStartDate = treatmentPlanDetails?.start_date
            ? new Date(
                treatmentPlanDetails.start_date.seconds * 1000
              ).toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            : "Unknown";

          // Generate basic summaries
          const symptomChanges =
            monthlyCheckups.length > 0
              ? `Patient's symptoms have ${
                  symptomsImproved(monthlyCheckups)
                    ? "improved"
                    : "not significantly changed"
                } since treatment began.`
              : "No checkup data available to assess symptom changes.";

          const weightChange = calculateWeightChange(weightHistory);
          const healthTrends =
            weightHistory.length > 0
              ? `Patient's weight has ${describeWeightTrend(
                  weightChange
                )} (${Math.abs(weightChange).toFixed(1)} kg ${
                  weightChange >= 0 ? "gain" : "loss"
                }) since treatment began.`
              : "No weight history available to assess health trends.";

          const labStatus = positiveLabResults(labResults)
            ? "positive"
            : "negative";
          const overallAssessment = `Patient is currently undergoing treatment. Current status: ${assessOverallStatus(
            timelineEvents
          )}. Lab results: ${labStatus}.`;

          // Create final assessment data
          const fallbackAssessment: PatientAssessmentData = {
            patientName,
            treatmentStartDate,
            summaryData: {
              symptomChanges,
              healthTrends,
              overallAssessment,
            },
            timelineEvents,
            latestWeight,
            checkupsCompleted: monthlyCheckups.length,
          };

          setAssessmentData(fallbackAssessment);
        }
      } catch (err: any) {
        console.error("Error fetching patient assessment:", err);
        setError(err.message || "Failed to generate patient assessment");
        toast({
          title: "Error",
          description:
            "Failed to generate health assessment. Please try again.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    }

    fetchPatientData();
  }, [patientId, toast]);

  const refreshAssessment = async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch patient document
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientDoc = await getDoc(patientDocRef);

      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }

      const patientData = patientDoc.data();
      const tbCode = patientData.tb_code;

      // Fetch user document for name
      let patientName = "Unknown Patient";
      if (patientData.user_ref) {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as {
            first_name?: string;
            last_name?: string;
          };
          patientName = `${userData.first_name || ""} ${
            userData.last_name || ""
          }`.trim();
        }
      }

      toast({
        title: "Refreshing",
        description: "Generating updated health assessment...",
      });

      // Generate assessment using AI
      const aiAssessment = await generatePatientAssessment({
        id: patientId,
        name: patientName,
        tbCode: tbCode,
        screeningData: {},
        treatmentData: {},
        medicationData: {},
        checkupData: {},
        labResults: {},
      });

      // Convert the AI assessment to match our interface
      const convertedAssessment: PatientAssessmentData = {
        patientName: aiAssessment.patientName,
        treatmentStartDate: aiAssessment.treatmentStartDate,
        summaryData: aiAssessment.summaryData,
        timelineEvents: aiAssessment.timelineEvents.map((event) => ({
          ...event,
          type: mapToTimelineEventType(event.type),
          status: event.status as ProgressStatus,
        })),
        latestWeight: aiAssessment.latestWeight,
        checkupsCompleted: aiAssessment.checkupsCompleted,
      };

      setAssessmentData(convertedAssessment);

      toast({
        title: "Success",
        description: "Health assessment updated successfully.",
      });
    } catch (err: any) {
      setError(err.message || "Failed to refresh assessment");
      toast({
        title: "Error",
        description: "Failed to refresh health assessment. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return {
    loading,
    error,
    assessmentData,
    refreshAssessment,
  };
}

// Map string event type to TimelineEventType enum
function mapToTimelineEventType(type: string): TimelineEventType {
  switch (type.toLowerCase()) {
    case "screening":
      return "Screening";
    case "treatment":
      return "Treatment";
    case "checkup":
      return "Checkup";
    case "lab":
      return "Lab";
    case "medicationchange":
      return "MedicationChange";
    case "adversereaction":
      return "AdverseReaction";
    default:
      return "Checkup"; // Default to Checkup for unknown types
  }
}

// Helper functions for fallback assessment generation

function symptomsImproved(checkups: any[]): boolean {
  if (checkups.length < 2) return false;

  const latestCheckup = checkups[0];
  return (
    !latestCheckup.symptom_review ||
    latestCheckup.symptom_review.toLowerCase().includes("improv") ||
    latestCheckup.symptom_review.toLowerCase().includes("better")
  );
}

function calculateWeightChange(weightHistory: any[]): number {
  if (weightHistory.length < 2) return 0;

  const latestWeight = weightHistory[0]?.weight || 0;
  const earliestWeight = weightHistory[weightHistory.length - 1]?.weight || 0;

  return latestWeight - earliestWeight;
}

function describeWeightTrend(change: number): string {
  if (change > 3) return "significantly increased";
  if (change > 1) return "increased";
  if (change > 0) return "slightly increased";
  if (change < -3) return "significantly decreased";
  if (change < -1) return "decreased";
  if (change < 0) return "slightly decreased";
  return "remained stable";
}

function positiveLabResults(labResults: any[]): boolean {
  if (labResults.length === 0) return false;

  const latestLab = labResults[0];
  return (
    latestLab.result &&
    (latestLab.result.toLowerCase().includes("positive") ||
      latestLab.result.toLowerCase().includes("detected"))
  );
}

function assessOverallStatus(timelineEvents: TimelineEvent[]): string {
  // Get the latest non-lab event (checkup or treatment)
  const latestEvent = timelineEvents
    .filter((e) => e.type === "Checkup" || e.type === "Treatment")
    .sort((a, b) => {
      const dateA = new Date(a.date + (a.time ? ` ${a.time}` : ""));
      const dateB = new Date(b.date + (b.time ? ` ${b.time}` : ""));
      return dateB.getTime() - dateA.getTime();
    })[0];

  return latestEvent?.status || "Stable";
}
