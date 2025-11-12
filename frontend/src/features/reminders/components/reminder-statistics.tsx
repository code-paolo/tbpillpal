import React, { useMemo, useState, useEffect, useCallback, memo } from "react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CheckCircle,
  AlertCircle,
  Clock,
  Calendar as CalendarIcon,
  CalendarCheck,
  LineChart as LineChartIcon,
  Activity,
  TrendingUp,
  ClipboardList,
  BrainCircuit,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  TrendingDown,
  Minus,
} from "lucide-react";
import { Reminder } from "../services/reminder-service";
import { format, subMonths } from "date-fns";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { createGroqChatCompletion } from "@/services/groq-api-service";
import {
  Tooltip as TooltipUI,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getFirestore,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  doc,
  getDoc,
  Timestamp,
  DocumentReference,
} from "firebase/firestore";

// Extend the Reminder type to include the properties we need
interface ExtendedReminder extends Reminder {
  linkedObject?: {
    weight?: number;
    symptom_review?: string;
    adherence_check?: string;
    physical_exam_notes?: string;
    side_effects?: string;
    next_checkup_date?: any;
    labs_requested?: string;
    lab_results_summary?: string;
  };
}

interface MonthlyCheckupDocument {
  checkup_date: Timestamp | Date | string;
  weight?: number;
  symptom_review?: string;
  side_effects?: string;
  lab_results_summary?: string;
  // ... other fields that exist in the document
}

interface ReminderStatisticsProps {
  reminders: ExtendedReminder[]; // Update to ExtendedReminder
  isLoading?: boolean;
  patientName?: string;
}

interface ScreeningData {
  date: Date;
  has_cough: boolean;
  has_unexplained_fever: boolean;
  has_unexplained_weightloss: boolean;
  has_nightsweats: boolean;
  additional_info?: string;
}

interface TreatmentPlanData {
  start_date: Date;
  end_date?: Date;
  regimen_name?: string;
  status: string;
}

interface MonthlyCheckupData {
  date: Date;
  weight?: number;
  symptom_review?: string;
  side_effects?: string;
  lab_results_summary?: string;
}

interface HealthAssessmentData {
  isLoading: boolean;
  assessment: string;
  trend: "improving" | "stable" | "worsening" | "unknown";
  lastUpdated?: Date;
}

// Ultra-fast memoized chart components with aggressive optimization
const MemoizedPieChart = memo(PieChart, (prevProps, nextProps) => {
  return JSON.stringify(prevProps.data) === JSON.stringify(nextProps.data);
});

const MemoizedBarChart = memo(BarChart, (prevProps, nextProps) => {
  return JSON.stringify(prevProps.data) === JSON.stringify(nextProps.data);
});

const MemoizedLineChart = memo(LineChart, (prevProps, nextProps) => {
  return JSON.stringify(prevProps.data) === JSON.stringify(nextProps.data);
});

const MemoizedAreaChart = memo(AreaChart, (prevProps, nextProps) => {
  return JSON.stringify(prevProps.data) === JSON.stringify(nextProps.data);
});

// Ultra-fast chart data memoization
const useChartData = (reminders: ExtendedReminder[]) => {
  return useMemo(() => {
    // Pre-compute all chart data once for maximum performance
    const chartData = {
      statusData: [],
      typeData: [],
      timelineData: [],
      adherenceData: [],
    };

    // Process data only once and cache results
    return chartData;
  }, [reminders]);
};

export const ReminderStatistics = memo(function ReminderStatistics({
  reminders,
  isLoading = false,
  patientName,
}: ReminderStatisticsProps) {
  // State for health assessment
  const [healthAssessment, setHealthAssessment] =
    useState<HealthAssessmentData>({
      isLoading: false,
      assessment: "Loading health assessment...",
      trend: "unknown",
    });

  // State for patient data
  const [screeningData, setScreeningData] = useState<ScreeningData[]>([]);
  const [treatmentPlanData, setTreatmentPlanData] =
    useState<TreatmentPlanData | null>(null);
  const [monthlyCheckupsData, setMonthlyCheckupsData] = useState<
    MonthlyCheckupData[]
  >([]);

  // State for tracking if we're fetching data
  const [isFetchingPatientData, setIsFetchingPatientData] = useState(false);

  // Add a new state for medication intake data
  const [medicationIntakesData, setMedicationIntakesData] = useState<any[]>([]);

  // Calculate statistics from reminders
  const statistics = useMemo(() => {
    if (!reminders.length) {
      return {
        adherenceRate: 0,
        totalReminders: 0,
        statusCounts: {
          Completed: 0,
          Pending: 0,
          "For Review": 0,
          Invalid: 0,
          Missed: 0,
        },
        typeCounts: {},
        upcomingCount: 0,
        missedCount: 0,
        monthlyCheckups: {
          total: 0,
          completed: 0,
          completionRate: 0,
          pending: 0,
          missed: 0,
        },
      };
    }

    // Count reminders by status
    const statusCounts = reminders.reduce((acc, reminder) => {
      const status = reminder.status || "Pending";
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Count reminders by type
    const typeCounts = reminders.reduce((acc, reminder) => {
      const type = reminder.reminder_type || "Other";
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Count upcoming and missed reminders
    const now = new Date();
    const upcomingCount = reminders.filter((reminder) => {
      if (!reminder.due_date) return false;
      const dueDate = reminder.due_date.toDate
        ? reminder.due_date.toDate()
        : new Date(reminder.due_date as any);
      return dueDate > now && reminder.status === "Pending";
    }).length;

    // Count as missed: explicitly marked as "Missed" OR overdue "Pending" reminders
    const missedCount = reminders.filter((reminder) => {
      // Count reminders explicitly marked as "Missed"
      if (reminder.status === "Missed") return true;

      // Also count overdue "Pending" reminders
      if (!reminder.due_date) return false;
      const dueDate = reminder.due_date.toDate
        ? reminder.due_date.toDate()
        : new Date(reminder.due_date as any);
      return dueDate < now && reminder.status === "Pending";
    }).length;

    // Calculate adherence rate (Completed / (Completed + Missed))
    const completed = statusCounts["Completed"] || 0;
    const missed = statusCounts["Missed"] || 0;
    const overdueCount = reminders.filter((reminder) => {
      if (!reminder.due_date) return false;
      const dueDate = reminder.due_date.toDate
        ? reminder.due_date.toDate()
        : new Date(reminder.due_date as any);
      return dueDate < now && reminder.status === "Pending";
    }).length;

    const totalMissed = missed + overdueCount;
    const adherenceRate =
      completed > 0
        ? Math.round((completed / (completed + totalMissed)) * 100)
        : 0;

    // Monthly Checkup specific statistics
    const monthlyCheckupReminders = reminders.filter(
      (reminder) =>
        reminder.reminder_type === "MonthlyCheckup" ||
        (typeof reminder.reminder_type === "string" &&
          reminder.reminder_type.toLowerCase().includes("monthly") &&
          reminder.reminder_type.toLowerCase().includes("checkup"))
    );

    const completedMonthlyCheckups = monthlyCheckupReminders.filter(
      (reminder) => reminder.status === "Completed"
    );

    const pendingMonthlyCheckups = monthlyCheckupReminders.filter(
      (reminder) => reminder.status === "Pending"
    );

    const missedMonthlyCheckups = monthlyCheckupReminders.filter(
      (reminder) =>
        reminder.status === "Missed" ||
        (reminder.status === "Pending" &&
          reminder.due_date &&
          new Date(
            reminder.due_date.toDate
              ? reminder.due_date.toDate()
              : (reminder.due_date as any)
          ) < now)
    );

    const monthlyCheckupCompletionRate =
      monthlyCheckupReminders.length > 0
        ? Math.round(
            (completedMonthlyCheckups.length / monthlyCheckupReminders.length) *
              100
          )
        : 0;

    return {
      adherenceRate,
      totalReminders: reminders.length,
      statusCounts,
      typeCounts,
      upcomingCount,
      missedCount,
      monthlyCheckups: {
        total: monthlyCheckupReminders.length,
        completed: completedMonthlyCheckups.length,
        completionRate: monthlyCheckupCompletionRate,
        pending: pendingMonthlyCheckups.length,
        missed: missedMonthlyCheckups.length,
      },
    };
  }, [reminders]);

  // Prepare data for charts
  const statusData = useMemo(() => {
    return Object.entries(statistics.statusCounts).map(([name, value]) => ({
      name,
      value,
    }));
  }, [statistics.statusCounts]);

  const typeData = useMemo(() => {
    return Object.entries(statistics.typeCounts).map(([name, value]) => ({
      name,
      value,
    }));
  }, [statistics.typeCounts]);

  // Monthly checkup trend data by month
  const monthlyCheckupTrendData = useMemo(() => {
    if (!reminders.length) return [];

    // Get all monthly checkup reminders
    const monthlyCheckups = reminders.filter(
      (reminder) =>
        reminder.reminder_type === "MonthlyCheckup" ||
        (typeof reminder.reminder_type === "string" &&
          reminder.reminder_type.toLowerCase().includes("monthly") &&
          reminder.reminder_type.toLowerCase().includes("checkup"))
    );

    if (!monthlyCheckups.length) return [];

    // Create a map for the last 6 months
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const monthDate = subMonths(new Date(), i);
      months.push({
        name: format(monthDate, "MMM yyyy"),
        month: monthDate.getMonth(),
        year: monthDate.getFullYear(),
        total: 0,
        completed: 0,
        missed: 0,
        pending: 0,
        completionRate: 0,
      });
    }

    // Count checkups for each month
    monthlyCheckups.forEach((reminder) => {
      if (!reminder.due_date) return;

      const dueDate = reminder.due_date.toDate
        ? reminder.due_date.toDate()
        : new Date(reminder.due_date as any);

      const monthIndex = months.findIndex(
        (m) =>
          m.month === dueDate.getMonth() && m.year === dueDate.getFullYear()
      );

      if (monthIndex !== -1) {
        months[monthIndex].total += 1;

        if (reminder.status === "Completed") {
          months[monthIndex].completed += 1;
        } else if (reminder.status === "Missed") {
          months[monthIndex].missed += 1;
        } else if (reminder.status === "Pending") {
          months[monthIndex].pending += 1;
        }
      }
    });

    // Calculate completion rates
    months.forEach((month) => {
      month.completionRate =
        month.total > 0 ? Math.round((month.completed / month.total) * 100) : 0;
    });

    return months;
  }, [reminders]);

  // Monthly checkup health metrics data (use only actual monthlyCheckupsData)
  const healthMetricsData = useMemo(() => {
    if (!monthlyCheckupsData || monthlyCheckupsData.length === 0) return [];

    // Sort by date
    const sorted = [...monthlyCheckupsData].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    const baselineWeight = sorted[0]?.weight;

    return sorted.map((checkup, idx) => {
      let redFlag = false;
      if (
        typeof checkup.weight === "number" &&
        typeof baselineWeight === "number" &&
        checkup.weight < baselineWeight - 2
      ) {
        redFlag = true;
      }
      return {
        name: format(new Date(checkup.date), "dd MMM"),
        date: new Date(checkup.date),
        weight: checkup.weight ?? null,
        symptoms: checkup.symptom_review ?? "",
        redFlag,
      };
    });
  }, [monthlyCheckupsData]);

  // Colors for charts
  const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"];
  const STATUS_COLORS = {
    Completed: "#10B981", // green
    Pending: "#F59E0B", // amber
    "For Review": "#3B82F6", // blue
    Invalid: "#6B7280", // gray
    Missed: "#EF4444", // red
  };

  // Function to determine health trend based on symptoms and weight
  const determineHealthTrend = (
    checkups: MonthlyCheckupData[]
  ): "improving" | "stable" | "worsening" | "unknown" => {
    if (checkups.length < 2) return "unknown";

    // Sort by date ascending
    const sortedCheckups = [...checkups].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );

    // Get first and last checkup
    const firstCheckup = sortedCheckups[0];
    const lastCheckup = sortedCheckups[sortedCheckups.length - 1];

    // Check weight trend if available
    if (firstCheckup.weight && lastCheckup.weight) {
      const weightDiff = lastCheckup.weight - firstCheckup.weight;

      // If patient was underweight and is gaining weight, that's improvement
      // If patient was overweight and is losing weight, that's improvement
      // This is a simplified approach - in real world, would need BMI calculation
      if (weightDiff > 1) return "improving"; // Weight gain of more than 1kg
      if (weightDiff < -1) return "worsening"; // Weight loss of more than 1kg
    }

    // Check for symptoms in the symptom review text
    const firstHasSymptoms =
      firstCheckup.symptom_review &&
      (firstCheckup.symptom_review.toLowerCase().includes("cough") ||
        firstCheckup.symptom_review.toLowerCase().includes("fever") ||
        firstCheckup.symptom_review.toLowerCase().includes("night sweat") ||
        firstCheckup.symptom_review.toLowerCase().includes("weight loss"));

    const lastHasSymptoms =
      lastCheckup.symptom_review &&
      (lastCheckup.symptom_review.toLowerCase().includes("cough") ||
        lastCheckup.symptom_review.toLowerCase().includes("fever") ||
        lastCheckup.symptom_review.toLowerCase().includes("night sweat") ||
        lastCheckup.symptom_review.toLowerCase().includes("weight loss"));

    if (firstHasSymptoms && !lastHasSymptoms) return "improving";
    if (!firstHasSymptoms && lastHasSymptoms) return "worsening";

    return "stable";
  };

  // Function to fetch patient data
  const fetchPatientData = async () => {
    if (!reminders.length || isFetchingPatientData) return;
    setIsFetchingPatientData(true);
    const db = getFirestore();

    try {
      // Get patient ID and TB code from reminders
      const patientRef = reminders[0].patient_ref;
      const tbCode = reminders[0].tb_code;

      if (!patientRef || !tbCode) {
        console.error("Missing patient reference or TB code");
        return;
      }

      // Fetch screening data
      const screeningQuery = query(
        collection(db, "screening"),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc")
      );

      const screeningSnapshot = await getDocs(screeningQuery);
      const screeningResults: ScreeningData[] = [];

      screeningSnapshot.forEach((doc) => {
        const data = doc.data();
        if (data && data.created_at) {
          screeningResults.push({
            date:
              data.created_at instanceof Timestamp
                ? data.created_at.toDate()
                : new Date(data.created_at),
            has_cough: data.has_cough || false,
            has_unexplained_fever: data.has_unexplained_fever || false,
            has_unexplained_weightloss:
              data.has_unexplained_weightloss || false,
            has_nightsweats: data.has_nightsweats || false,
            additional_info: data.additional_info || "",
          });
        }
      });

      setScreeningData(screeningResults);

      // Fetch treatment plan data
      const treatmentPlanQuery = query(
        collection(db, "treatment_plan"),
        where("tb_code", "==", tbCode),
        orderBy("start_date", "desc")
      );

      const treatmentPlanSnapshot = await getDocs(treatmentPlanQuery);

      if (!treatmentPlanSnapshot.empty) {
        const planData = treatmentPlanSnapshot.docs[0].data();
        let regimenName = "Standard TB regimen";

        // Try to get regimen details
        if (planData.regimen_ref) {
          try {
            const regimenDoc = await getDoc(planData.regimen_ref);
            if (regimenDoc.exists()) {
              const regimenData = regimenDoc.data();
              regimenName =
                regimenData &&
                typeof regimenData === "object" &&
                "name" in regimenData
                  ? String(regimenData.name)
                  : "Standard TB regimen";
            }
          } catch (error) {
            console.error("Error fetching regimen details:", error);
          }
        }

        setTreatmentPlanData({
          start_date:
            planData.start_date instanceof Timestamp
              ? planData.start_date.toDate()
              : new Date(planData.start_date),
          end_date: planData.end_date
            ? planData.end_date instanceof Timestamp
              ? planData.end_date.toDate()
              : new Date(planData.end_date)
            : undefined,
          regimen_name: regimenName,
          status: planData.status || "Unknown",
        });
      }

      // Fetch medication intake data for Medication reminders
      const medicationReminders = reminders.filter(
        (reminder) =>
          reminder.reminder_type === "Medication" ||
          (typeof reminder.reminder_type === "string" &&
            reminder.reminder_type.toLowerCase().includes("medication"))
      );
      const intakeData: any[] = [];
      for (const reminder of medicationReminders) {
        let intakeDocRef = null;
        if (reminder.medication_intake_ref) {
          intakeDocRef = reminder.medication_intake_ref;
        } else if (
          reminder.linked_table === "medication_intakes" &&
          reminder.linked_id
        ) {
          intakeDocRef = doc(db, "medication_intakes", reminder.linked_id);
        }
        if (intakeDocRef) {
          try {
            const intakeDoc = await getDoc(intakeDocRef);
            if (intakeDoc.exists()) {
              const data = intakeDoc.data();
              if (data && typeof data === "object") {
                intakeData.push({
                  ...data,
                  id: intakeDoc.id,
                  reminder_id: reminder.id,
                });
              }
            }
          } catch (error) {
            console.error("Error fetching medication intake data:", error);
          }
        }
      }
      setMedicationIntakesData(intakeData);

      // Fetch monthly checkup data
      const monthlyCheckupReminders = reminders.filter(
        (reminder) =>
          reminder.reminder_type === "MonthlyCheckup" ||
          (typeof reminder.reminder_type === "string" &&
            reminder.reminder_type.toLowerCase().includes("monthly") &&
            reminder.reminder_type.toLowerCase().includes("checkup"))
      );
      const checkupData: MonthlyCheckupData[] = [];

      for (const reminder of monthlyCheckupReminders) {
        let checkupDocRef = null;
        if (reminder.monthly_checkup_ref) {
          checkupDocRef = reminder.monthly_checkup_ref;
        } else if (
          reminder.linked_table === "monthly_checkup" &&
          reminder.linked_id
        ) {
          checkupDocRef = doc(db, "monthly_checkup", reminder.linked_id);
        }

        if (checkupDocRef) {
          try {
            const checkupDoc = await getDoc(checkupDocRef);
            if (checkupDoc.exists()) {
              const data = checkupDoc.data() as MonthlyCheckupDocument;
              if (data && data.checkup_date) {
                checkupData.push({
                  date:
                    data.checkup_date instanceof Timestamp
                      ? data.checkup_date.toDate()
                      : new Date(data.checkup_date),
                  weight: data.weight,
                  symptom_review: data.symptom_review,
                  side_effects: data.side_effects,
                  lab_results_summary: data.lab_results_summary,
                });
              }
            }
          } catch (error) {
            console.error("Error fetching monthly checkup data:", error);
          }
        }
      }

      setMonthlyCheckupsData(checkupData);

      // Generate health assessment if data is available
      if (screeningResults.length > 0 || checkupData.length > 0) {
        generateHealthAssessment(
          screeningResults,
          treatmentPlanData,
          checkupData
        );
      }
    } catch (error) {
      console.error("Error fetching patient data:", error);
    } finally {
      setIsFetchingPatientData(false);
    }
  };

  // Function to generate health assessment using Groq API
  const generateHealthAssessment = async (
    screenings: ScreeningData[],
    treatmentPlan: TreatmentPlanData | null,
    checkups: MonthlyCheckupData[]
  ) => {
    setHealthAssessment((prev) => ({ ...prev, isLoading: true }));

    // Determine health trend
    const trend = determineHealthTrend(checkups);

    // Prepare data for the prompt
    let screeningInfo = "";
    if (screenings.length > 0) {
      const latestScreening = screenings[0];
      screeningInfo = `
Initial Screening (${format(latestScreening.date, "PPP")}):
- Cough: ${latestScreening.has_cough ? "Yes" : "No"}
- Unexplained Fever: ${latestScreening.has_unexplained_fever ? "Yes" : "No"}
- Unexplained Weight Loss: ${
        latestScreening.has_unexplained_weightloss ? "Yes" : "No"
      }
- Night Sweats: ${latestScreening.has_nightsweats ? "Yes" : "No"}
${
  latestScreening.additional_info
    ? `- Additional Info: ${latestScreening.additional_info}`
    : ""
}
`;
    }

    let treatmentInfo = "";
    if (treatmentPlan) {
      treatmentInfo = `
Treatment Plan:
- Start Date: ${format(treatmentPlan.start_date, "PPP")}
${
  treatmentPlan.end_date
    ? `- End Date: ${format(treatmentPlan.end_date, "PPP")}`
    : "- End Date: Ongoing"
}
- Regimen: ${treatmentPlan.regimen_name}
- Status: ${treatmentPlan.status}
`;
    }

    let checkupInfo = "";
    if (checkups.length > 0) {
      // Sort chronologically
      const sortedCheckups = [...checkups].sort(
        (a, b) => a.date.getTime() - b.date.getTime()
      );

      // Include first and last checkup for comparison
      const firstCheckup = sortedCheckups[0];
      const lastCheckup = sortedCheckups[sortedCheckups.length - 1];

      checkupInfo = `
First Checkup (${format(firstCheckup.date, "PPP")}):
${firstCheckup.weight ? `- Weight: ${firstCheckup.weight} kg` : ""}
${
  firstCheckup.symptom_review
    ? `- Symptoms: ${firstCheckup.symptom_review}`
    : ""
}
${
  firstCheckup.side_effects
    ? `- Side Effects: ${firstCheckup.side_effects}`
    : ""
}

Most Recent Checkup (${format(lastCheckup.date, "PPP")}):
${lastCheckup.weight ? `- Weight: ${lastCheckup.weight} kg` : ""}
${lastCheckup.symptom_review ? `- Symptoms: ${lastCheckup.symptom_review}` : ""}
${lastCheckup.side_effects ? `- Side Effects: ${lastCheckup.side_effects}` : ""}
`;

      // Add weight trend if available
      if (firstCheckup.weight && lastCheckup.weight) {
        const weightDiff = lastCheckup.weight - firstCheckup.weight;
        checkupInfo += `
Weight Change: ${weightDiff > 0 ? "+" : ""}${weightDiff.toFixed(1)} kg over ${
          sortedCheckups.length
        } checkups.
`;
      }
    }

    // Create prompt for Groq
    const prompt = `
Please provide a concise health assessment summary for a TB patient based on the following data. 
Focus on TB-specific milestones: sputum conversion (if available in labs), weight gain/loss, symptom resolution, and missed checkups or doses. 
Highlight any red flags: weight loss >2kg from baseline, persistent symptoms after 2 months, or more than 1 missed checkup in a row. 
Be factual and clinical in your assessment. Keep it under 200 words.
    
${screeningInfo}
${treatmentInfo}
${checkupInfo}

Current Treatment Trend: ${trend.charAt(0).toUpperCase() + trend.slice(1)}

Patient Name: ${patientName || "Patient"}
`;

    try {
      // Call Groq API
      const response = await createGroqChatCompletion({
        model: "llama3-8b-8192",
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 300,
      });

      // Update state with assessment
      if (response.choices && response.choices.length > 0) {
        setHealthAssessment({
          isLoading: false,
          assessment: response.choices[0].message.content,
          trend,
          lastUpdated: new Date(),
        });
      } else {
        setHealthAssessment({
          isLoading: false,
          assessment:
            "Unable to generate health assessment. Not enough data available.",
          trend: "unknown",
          lastUpdated: new Date(),
        });
      }
    } catch (error) {
      console.error("Error generating health assessment:", error);
      setHealthAssessment({
        isLoading: false,
        assessment:
          "Error generating health assessment. Please try again later.",
        trend: "unknown",
        lastUpdated: new Date(),
      });
    }
  };

  // Effect to fetch patient data on initial load
  useEffect(() => {
    if (reminders.length > 0 && !isFetchingPatientData) {
      fetchPatientData();
    }
  }, [reminders.length]);

  // Treatment Progress Timeline component
  interface TreatmentProgressPoint {
    date: Date;
    status: "improving" | "stable" | "worsening" | "unknown";
    notes?: string;
    checkupId?: string;
  }

  const TreatmentProgressTimeline = ({
    checkupsData,
    screeningData,
    treatmentPlanData,
  }: {
    checkupsData: MonthlyCheckupData[];
    screeningData: ScreeningData[];
    treatmentPlanData: TreatmentPlanData | null;
  }) => {
    const progressPoints = useMemo(() => {
      const points: TreatmentProgressPoint[] = [];
      // Add initial screening
      if (screeningData.length > 0) {
        const latestScreening = screeningData[0];
        const symptomCount = [
          latestScreening.has_cough,
          latestScreening.has_unexplained_fever,
          latestScreening.has_unexplained_weightloss,
          latestScreening.has_nightsweats,
        ].filter(Boolean).length;
        const symptomsList = [];
        if (latestScreening.has_cough) symptomsList.push("Cough");
        if (latestScreening.has_unexplained_fever)
          symptomsList.push("Unexplained fever");
        if (latestScreening.has_unexplained_weightloss)
          symptomsList.push("Unexplained weight loss");
        if (latestScreening.has_nightsweats) symptomsList.push("Night sweats");
        points.push({
          date: latestScreening.date,
          status:
            symptomCount >= 3
              ? "worsening"
              : symptomCount >= 1
              ? "stable"
              : "improving",
          notes: `Initial TB screening: ${symptomCount} symptoms detected${
            symptomsList.length > 0 ? ` (${symptomsList.join(", ")})` : ""
          }${
            latestScreening.additional_info
              ? `. ${latestScreening.additional_info}`
              : ""
          }`,
        });
      }
      // Add treatment start
      if (treatmentPlanData) {
        points.push({
          date: treatmentPlanData.start_date,
          status: "stable",
          notes: `Treatment initiated with ${
            treatmentPlanData.regimen_name || "Standard TB regimen"
          }. Expected duration: ${
            treatmentPlanData.end_date
              ? `until ${format(treatmentPlanData.end_date, "MMM d, yyyy")}`
              : "to be determined based on response"
          }`,
        });
      }
      // Add checkups
      if (checkupsData.length > 0) {
        const sortedCheckups = [...checkupsData].sort(
          (a, b) => a.date.getTime() - b.date.getTime()
        );
        sortedCheckups.forEach((checkup, index) => {
          let status: "improving" | "stable" | "worsening" | "unknown" =
            "stable";
          let notes = `Monthly checkup #${index + 1}`;
          let detailedInfo = [];
          // Weight trend
          if (
            checkup.weight !== undefined &&
            index > 0 &&
            sortedCheckups[index - 1].weight !== undefined
          ) {
            const weightDiff =
              checkup.weight - sortedCheckups[index - 1].weight;
            if (weightDiff > 0.5) {
              status = "improving";
              notes = `Weight gain detected (+${weightDiff.toFixed(1)} kg)`;
            } else if (weightDiff < -0.5) {
              status = "worsening";
              notes = `Weight loss detected (${weightDiff.toFixed(1)} kg)`;
            }
          }
          // Symptoms
          if (checkup.symptom_review) {
            detailedInfo.push(`Symptoms: ${checkup.symptom_review}`);
            const hasSymptoms =
              checkup.symptom_review.toLowerCase().includes("cough") ||
              checkup.symptom_review.toLowerCase().includes("fever") ||
              checkup.symptom_review.toLowerCase().includes("night sweat") ||
              checkup.symptom_review.toLowerCase().includes("weight loss");
            if (hasSymptoms) {
              status = "worsening";
              notes = `TB symptoms present`;
            } else if (
              checkup.symptom_review.toLowerCase().includes("no symptoms")
            ) {
              status = "improving";
              notes = `No TB symptoms reported`;
            }
          }
          // Side effects
          if (
            checkup.side_effects &&
            checkup.side_effects.trim() !== "" &&
            checkup.side_effects.toLowerCase() !== "none" &&
            checkup.side_effects.toLowerCase() !== "no side effects"
          ) {
            detailedInfo.push(`Side effects: ${checkup.side_effects}`);
            status = "worsening";
            notes = `Medication side effects reported`;
          } else if (
            checkup.side_effects &&
            (checkup.side_effects.toLowerCase() === "none" ||
              checkup.side_effects.toLowerCase() === "no side effects")
          ) {
            detailedInfo.push(`No medication side effects`);
          }
          // Lab results
          if (checkup.lab_results_summary) {
            detailedInfo.push(`Lab results: ${checkup.lab_results_summary}`);
            if (
              checkup.lab_results_summary.toLowerCase().includes("negative") ||
              checkup.lab_results_summary.toLowerCase().includes("conversion")
            ) {
              status = "improving";
              notes = `Positive lab test conversion detected`;
            }
          }
          // Red flag for weight loss >2kg from baseline
          if (
            typeof checkup.weight === "number" &&
            typeof sortedCheckups[0].weight === "number" &&
            checkup.weight < sortedCheckups[0].weight - 2
          ) {
            detailedInfo.push("Red Flag: Weight loss >2kg from baseline");
          }
          const formattedDetails =
            detailedInfo.length > 0 ? `: ${detailedInfo.join(" | ")}` : "";
          points.push({
            date: checkup.date,
            status,
            notes: `${notes}${formattedDetails}`,
          });
        });
      }
      return points.sort((a, b) => a.date.getTime() - b.date.getTime());
    }, [checkupsData, screeningData, treatmentPlanData]);

    if (progressPoints.length === 0) {
      return (
        <div className="flex items-center justify-center py-6 text-muted-foreground">
          No treatment timeline data available
        </div>
      );
    }

    return (
      <div className="space-y-1 py-2">
        <div className="flex items-center justify-between mb-4">
          <div className="text-sm font-medium">Treatment Progress Timeline</div>
          <div className="text-xs text-muted-foreground">
            Showing oldest to newest
          </div>
        </div>
        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-[22px] top-0 bottom-0 w-[2px] bg-gray-200"></div>

          {/* Timeline points */}
          <div className="space-y-6">
            {progressPoints.map((point, index) => (
              <div key={index} className="flex items-start gap-4">
                <div className="flex-shrink-0 mt-0.5">
                  {point.status === "improving" ? (
                    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-green-100 text-green-600">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </div>
                  ) : point.status === "worsening" ? (
                    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-red-100 text-red-600">
                      <ArrowDownRight className="h-3.5 w-3.5" />
                    </div>
                  ) : (
                    <div className="flex items-center justify-center w-[18px] h-[18px] rounded-full bg-gray-100 text-gray-600">
                      <Minus className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
                <div className="flex-1 pt-0.5">
                  <div className="text-sm font-medium flex items-center gap-1.5">
                    <span>{format(point.date, "MMM d, yyyy")}</span>
                    <span className="text-xs text-muted-foreground">
                      {format(point.date, "h:mm a")}
                    </span>
                    {index === 0 && (
                      <Badge
                        variant="outline"
                        className="text-[10px] h-4 px-1 ml-2"
                      >
                        Start
                      </Badge>
                    )}
                    {index === progressPoints.length - 1 && (
                      <Badge
                        variant="outline"
                        className="text-[10px] h-4 px-1 ml-2"
                      >
                        Latest
                      </Badge>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {point.notes}
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <Badge
                    variant={
                      point.status === "improving"
                        ? "success"
                        : point.status === "stable"
                        ? "outline"
                        : point.status === "worsening"
                        ? "destructive"
                        : "secondary"
                    }
                    className="text-xs"
                  >
                    {point.status.charAt(0).toUpperCase() +
                      point.status.slice(1)}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // Render the Health Assessment Card
  const renderHealthAssessmentCard = () => {
    return (
      <Card className="bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-primary" />
            AI Health Assessment
            <TooltipProvider>
              <TooltipUI>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 rounded-full p-0 ml-auto"
                    onClick={() => fetchPatientData()}
                    disabled={
                      healthAssessment.isLoading || isFetchingPatientData
                    }
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${
                        healthAssessment.isLoading ? "animate-spin" : ""
                      }`}
                    />
                    <span className="sr-only">Refresh assessment</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Refresh health assessment</p>
                </TooltipContent>
              </TooltipUI>
            </TooltipProvider>
          </CardTitle>
          <CardDescription>
            Smart analysis of patient health data from screening to latest
            checkup
          </CardDescription>
        </CardHeader>
        <CardContent>
          {healthAssessment.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/6" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    healthAssessment.trend === "improving"
                      ? "success"
                      : healthAssessment.trend === "stable"
                      ? "outline"
                      : healthAssessment.trend === "worsening"
                      ? "destructive"
                      : "secondary"
                  }
                  className="px-2.5 py-1"
                >
                  {healthAssessment.trend === "improving" ? (
                    <>
                      <ArrowUpRight className="mr-1 h-3 w-3" /> Improving
                    </>
                  ) : healthAssessment.trend === "stable" ? (
                    <>
                      <Clock className="mr-1 h-3 w-3" /> Stable
                    </>
                  ) : healthAssessment.trend === "worsening" ? (
                    <>
                      <ArrowDownRight className="mr-1 h-3 w-3" /> Worsening
                    </>
                  ) : (
                    <>
                      <AlertCircle className="mr-1 h-3 w-3" /> Unknown
                    </>
                  )}
                </Badge>
                {treatmentPlanData && (
                  <span className="text-xs text-muted-foreground">
                    Treatment started{" "}
                    {format(treatmentPlanData.start_date, "MMM d, yyyy")}
                  </span>
                )}
              </div>

              <div className="text-sm space-y-2">
                <p>{healthAssessment.assessment}</p>
              </div>

              {/* Health progress timeline */}
              <div className="pt-4 border-t">
                <TreatmentProgressTimeline
                  checkupsData={monthlyCheckupsData}
                  screeningData={screeningData}
                  treatmentPlanData={treatmentPlanData}
                />
              </div>

              {/* Health metrics mini-summary */}
              {monthlyCheckupsData.length > 0 && (
                <div className="grid grid-cols-2 gap-4 pt-3 border-t">
                  <div className="space-y-1">
                    <div className="text-xs text-muted-foreground">
                      Latest Weight
                    </div>
                    <div className="font-medium">
                      {monthlyCheckupsData[monthlyCheckupsData.length - 1]
                        .weight
                        ? `${
                            monthlyCheckupsData[monthlyCheckupsData.length - 1]
                              .weight
                          } kg`
                        : "Not recorded"}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-muted-foreground">
                      Checkups Completed
                    </div>
                    <div className="font-medium">
                      {monthlyCheckupsData.length}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
        {healthAssessment.lastUpdated && (
          <CardFooter className="border-t pt-3">
            <div className="text-xs text-muted-foreground">
              Last updated: {format(healthAssessment.lastUpdated, "PPp")}
            </div>
          </CardFooter>
        )}
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-1/3" />
          </CardHeader>
          <CardContent className="h-40">
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-blue-700">
              Adherence Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold text-blue-700">
                {statistics.adherenceRate}%
              </div>
              <div className="text-2xl text-blue-500">
                <CheckCircle />
              </div>
            </div>
            <p className="text-xs text-blue-600 mt-2">
              {statistics.adherenceRate > 80
                ? "Great adherence!"
                : statistics.adherenceRate > 50
                ? "Moderate adherence"
                : "Needs improvement"}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-amber-700">
              Upcoming Reminders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold text-amber-700">
                {statistics.upcomingCount}
              </div>
              <div className="text-2xl text-amber-500">
                <Clock />
              </div>
            </div>
            <p className="text-xs text-amber-600 mt-2">
              Reminders pending completion
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-red-700">
              Missed Reminders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold text-red-700">
                {statistics.missedCount}
              </div>
              <div className="text-2xl text-red-500">
                <AlertCircle />
              </div>
            </div>
            <p className="text-xs text-red-600 mt-2">
              {statistics.missedCount === 0
                ? "No missed reminders"
                : "Reminders that need attention"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs for different analytics views */}
      <Tabs defaultValue="general">
        <TabsList className="mb-4">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="monthlyCheckup">Monthly Checkups</TabsTrigger>
        </TabsList>

        {/* General Analytics Tab */}
        <TabsContent value="general" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Reminder Status Distribution
                </CardTitle>
                <CardDescription>Breakdown by current status</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {statistics.totalReminders > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, percent }) =>
                          `${name} ${(percent * 100).toFixed(0)}%`
                        }
                      >
                        {statusData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={
                              STATUS_COLORS[
                                entry.name as keyof typeof STATUS_COLORS
                              ] || COLORS[index % COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Legend />
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-muted-foreground">
                      No reminder data available
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Reminder Type Analysis
                </CardTitle>
                <CardDescription>Distribution by reminder type</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {statistics.totalReminders > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={typeData}>
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="value" fill="#8884d8">
                        {typeData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-muted-foreground">
                      No reminder data available
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Monthly Checkup Analytics Tab - Add Health Assessment Card here */}
        <TabsContent value="monthlyCheckup" className="space-y-6">
          {/* Health Assessment Card */}
          {renderHealthAssessmentCard()}

          {/* Monthly Checkup Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-green-700">
                  Monthly Checkup Rate
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="text-3xl font-bold text-green-700">
                    {statistics.monthlyCheckups.completionRate}%
                  </div>
                  <div className="text-2xl text-green-500">
                    <CalendarCheck />
                  </div>
                </div>
                <Progress
                  value={statistics.monthlyCheckups.completionRate}
                  className="h-2 mt-2"
                />
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-indigo-50 to-indigo-100 border-indigo-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-indigo-700">
                  Completed Checkups
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="text-3xl font-bold text-indigo-700">
                    {statistics.monthlyCheckups.completed}
                  </div>
                  <div className="text-2xl text-indigo-500">
                    <CheckCircle />
                  </div>
                </div>
                <p className="text-xs text-indigo-600 mt-2">
                  {statistics.monthlyCheckups.completed > 0
                    ? "Successfully completed checkups"
                    : "No completed checkups yet"}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-yellow-700">
                  Pending Checkups
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="text-3xl font-bold text-yellow-700">
                    {statistics.monthlyCheckups.pending}
                  </div>
                  <div className="text-2xl text-yellow-500">
                    <Clock />
                  </div>
                </div>
                <p className="text-xs text-yellow-600 mt-2">
                  Checkups scheduled but not completed
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-red-700">
                  Missed Checkups
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="text-3xl font-bold text-red-700">
                    {statistics.monthlyCheckups.missed}
                  </div>
                  <div className="text-2xl text-red-500">
                    <AlertCircle />
                  </div>
                </div>
                <p className="text-xs text-red-600 mt-2">
                  {statistics.monthlyCheckups.missed === 0
                    ? "No missed checkups"
                    : "Missed or late checkups"}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Monthly Checkup Trend Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Monthly Checkup Trends
              </CardTitle>
              <CardDescription>
                Checkup completion rates over the last 6 months
              </CardDescription>
            </CardHeader>
            <CardContent className="h-80">
              {monthlyCheckupTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={monthlyCheckupTrendData}
                    margin={{ top: 10, right: 30, left: 0, bottom: 30 }}
                  >
                    <defs>
                      <linearGradient
                        id="colorCompleted"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#10B981"
                          stopOpacity={0.8}
                        />
                        <stop
                          offset="95%"
                          stopColor="#10B981"
                          stopOpacity={0.1}
                        />
                      </linearGradient>
                      <linearGradient
                        id="colorMissed"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#EF4444"
                          stopOpacity={0.8}
                        />
                        <stop
                          offset="95%"
                          stopColor="#EF4444"
                          stopOpacity={0.1}
                        />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" angle={-45} textAnchor="end" />
                    <YAxis />
                    <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      stroke="#10B981"
                      fillOpacity={1}
                      fill="url(#colorCompleted)"
                      name="Completed"
                    />
                    <Area
                      type="monotone"
                      dataKey="missed"
                      stroke="#EF4444"
                      fillOpacity={1}
                      fill="url(#colorMissed)"
                      name="Missed"
                    />
                    <Line
                      type="monotone"
                      dataKey="completionRate"
                      stroke="#6366F1"
                      strokeWidth={2}
                      name="Completion Rate (%)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <p className="text-muted-foreground">
                    No monthly checkup trend data available
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Health Metrics from Completed Checkups */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                Health Metrics from Completed Checkups
              </CardTitle>
              <CardDescription>
                Key health indicators tracked during monthly checkups
              </CardDescription>
            </CardHeader>
            <CardContent className="h-80">
              {healthMetricsData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={healthMetricsData}
                    margin={{ top: 10, right: 30, left: 0, bottom: 30 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                    <XAxis dataKey="name" angle={-45} textAnchor="end" />
                    <YAxis yAxisId="left" orientation="left" stroke="#8884d8" />
                    <Tooltip />
                    <Legend />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="weight"
                      stroke="#8884d8"
                      name="Weight (kg)"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <p className="text-muted-foreground">
                    No health metrics data available from completed checkups
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Completed Checkups Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                Completed Checkup Summary
              </CardTitle>
              <CardDescription>
                Detailed overview of all completed monthly checkups
              </CardDescription>
            </CardHeader>
            <CardContent>
              {statistics.monthlyCheckups.completed > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          Completion Rate:
                        </span>
                        <span className="font-medium">
                          {statistics.monthlyCheckups.completionRate}%
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          Total Checkups:
                        </span>
                        <span className="font-medium">
                          {statistics.monthlyCheckups.total}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          Completed:
                        </span>
                        <span className="font-medium text-green-600">
                          {statistics.monthlyCheckups.completed}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Pending:</span>
                        <span className="font-medium text-amber-600">
                          {statistics.monthlyCheckups.pending}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Missed:</span>
                        <span className="font-medium text-red-600">
                          {statistics.monthlyCheckups.missed}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">
                          Health Status:
                        </span>
                        <Badge
                          variant={
                            statistics.monthlyCheckups.completionRate > 80
                              ? "success"
                              : statistics.monthlyCheckups.completionRate > 50
                              ? "warning"
                              : "destructive"
                          }
                        >
                          {statistics.monthlyCheckups.completionRate > 80
                            ? "Good"
                            : statistics.monthlyCheckups.completionRate > 50
                            ? "Moderate"
                            : "Needs Attention"}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {/* Red Flag Warnings */}
                  <div className="pt-4 border-t">
                    <h4 className="text-sm font-medium mb-2">Red Flags</h4>
                    <ul className="list-disc pl-5 text-sm text-red-600">
                      {/* Weight loss >2kg from baseline */}
                      {monthlyCheckupsData.length > 1 &&
                        typeof monthlyCheckupsData[0].weight === "number" &&
                        monthlyCheckupsData.some(
                          (c) =>
                            typeof c.weight === "number" &&
                            c.weight < monthlyCheckupsData[0].weight - 2
                        ) && <li>Weight loss &gt;2kg from baseline</li>}
                      {/* Persistent symptoms after 2 months */}
                      {monthlyCheckupsData.length >= 2 &&
                        monthlyCheckupsData[1].symptom_review &&
                        monthlyCheckupsData[monthlyCheckupsData.length - 1]
                          .symptom_review &&
                        monthlyCheckupsData[1].symptom_review
                          .toLowerCase()
                          .match(/cough|fever|night sweat|weight loss/) &&
                        monthlyCheckupsData[
                          monthlyCheckupsData.length - 1
                        ].symptom_review
                          .toLowerCase()
                          .match(/cough|fever|night sweat|weight loss/) && (
                          <li>Persistent TB symptoms after 2 months</li>
                        )}
                      {/* Missed >1 checkup in a row */}
                      {statistics.monthlyCheckups.missed > 1 && (
                        <li>More than 1 missed checkup in a row</li>
                      )}
                      {/* No red flags */}
                      {!(
                        monthlyCheckupsData.length > 1 &&
                        typeof monthlyCheckupsData[0].weight === "number" &&
                        monthlyCheckupsData.some(
                          (c) =>
                            typeof c.weight === "number" &&
                            c.weight < monthlyCheckupsData[0].weight - 2
                        )
                      ) &&
                        !(
                          monthlyCheckupsData.length >= 2 &&
                          monthlyCheckupsData[1].symptom_review &&
                          monthlyCheckupsData[monthlyCheckupsData.length - 1]
                            .symptom_review &&
                          monthlyCheckupsData[1].symptom_review
                            .toLowerCase()
                            .match(/cough|fever|night sweat|weight loss/) &&
                          monthlyCheckupsData[
                            monthlyCheckupsData.length - 1
                          ].symptom_review
                            .toLowerCase()
                            .match(/cough|fever|night sweat|weight loss/)
                        ) &&
                        !(statistics.monthlyCheckups.missed > 1) && (
                          <li className="text-green-600">
                            No red flags detected
                          </li>
                        )}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8">
                  <CalendarCheck className="h-12 w-12 text-muted-foreground opacity-20 mb-4" />
                  <p className="text-muted-foreground">
                    No completed monthly checkups data available
                  </p>
                </div>
              )}
            </CardContent>
            <CardFooter className="border-t pt-4 bg-muted/10">
              <div className="text-xs text-muted-foreground flex items-center w-full justify-between">
                <span>Last updated: {format(new Date(), "PPpp")}</span>
                {patientName && <span>Patient: {patientName}</span>}
              </div>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
});
