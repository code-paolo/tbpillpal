/**
 * Prompt template for generating AI health assessments for TB patients
 */

export const createAssessmentPrompt = (patientData: {
  name: string;
  weightHistory?: Array<{
    weight: number;
    timestamp: Date;
  }>;
  treatmentPlan?: {
    start_date: any;
    end_date: any;
    status: string;
    regimen?: {
      name: string;
      description: string;
      recommended_duration_days: number;
    };
  };
  treatmentPhases?: Array<{
    phase_name: string;
    phase_number: number;
    start_date: any;
    end_date: any;
    treatment_status: string;
    medication_regimen?: string;
  }>;
  isIntensivePhase?: boolean;
  monthlyCheckups?: Array<{
    id: string;
    weight: number;
    symptom_review: string;
    side_effects: string;
    checkup_date: any;
    date: Date;
  }>;
  labResults?: Array<{
    test_type: string;
    result: string;
    test_date: any;
    date: Date;
  }>;
  tbCode?: string;
  screeningData?: any;
  treatmentData?: any;
  medicationData?: any;
  checkupData?: any;
}) => {
  // Format weight history for better understanding
  const weightTrend = patientData.weightHistory?.length
    ? patientData.weightHistory
        .map(
          (entry) =>
            `${new Date(entry.timestamp).toISOString().split("T")[0]}: ${
              entry.weight
            } kg`
        )
        .join(", ")
    : "No weight history available";

  // Get treatment phase info
  const currentPhase = patientData.isIntensivePhase
    ? "Intensive Phase"
    : "Continuation Phase";

  // Get regimen name
  const regimenName =
    patientData.treatmentPlan?.regimen?.name ||
    patientData.treatmentPhases?.find((p) => p.phase_name === "Intensive")
      ?.medication_regimen ||
    "Standard TB Regimen";

  // Get treatment duration
  let treatmentDuration = "Unknown";
  if (
    patientData.treatmentPlan?.start_date &&
    patientData.treatmentPlan?.end_date
  ) {
    const startDate = new Date(
      patientData.treatmentPlan.start_date.seconds * 1000
    );
    const endDate = new Date(patientData.treatmentPlan.end_date.seconds * 1000);
    const durationDays = Math.round(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    treatmentDuration = `${durationDays} days`;
  }

  return `
You are an AI assistant helping healthcare workers analyze TB patient data. 
Generate a concise health assessment summary with the following structure:

Patient: ${patientData.name}
TB Code: ${patientData.tbCode || "Unknown"}
Treatment Status: ${patientData.treatmentPlan?.status || "Unknown"} 
Current Phase: ${currentPhase}
Regimen: ${regimenName}
Treatment Duration: ${treatmentDuration}

Weight History (chronological, oldest to newest; first entry is baseline at treatment start, subsequent entries are from monthly checkups):
${weightTrend}

Monthly Checkup Data: ${
    patientData.monthlyCheckups?.length
      ? patientData.monthlyCheckups
          .map(
            (c) =>
              `Date: ${new Date(c.date).toISOString().split("T")[0]}, Weight: ${
                c.weight
              }kg, Symptoms: ${
                c.symptom_review || "Not recorded"
              }, Side Effects: ${c.side_effects || "None reported"}`
          )
          .join(" | ")
      : "No monthly checkup data available"
  }

Lab Results: ${
    patientData.labResults?.length
      ? patientData.labResults
          .map(
            (l) =>
              `Date: ${new Date(l.date).toISOString().split("T")[0]}, Type: ${
                l.test_type
              }, Result: ${l.result}`
          )
          .join(" | ")
      : "No lab results available"
  }

Based on this data, generate a health assessment with:

1. Symptom Changes: Note any changes in symptoms from initial screening to latest checkup
2. Health Trends: Analyze weight changes, lab results trends, and other health indicators. Explicitly mention weight gain/loss compared to baseline (first weight entry).
3. Overall Assessment: Provide a brief assessment of treatment effectiveness and recommendations

For the timeline, create chronological entries (oldest to newest) with these data points:
- Date and time
- Description of what happened
- Current health status (use only one of these options for status):
  * "Improving" - Clear positive progress in symptoms and health indicators
  * "Getting Better" - Slight improvement, early signs of progress
  * "Stable" - Condition is unchanged but acceptable
  * "Nothing Changed" - Condition remains the same, worth monitoring
  * "Worse" - Minor deterioration in symptoms or test results
  * "Declining" - Significant deterioration requiring immediate attention

Use these status indicators precisely based on the data. For initial screenings or the start of treatment, use "Stable" unless data clearly indicates otherwise.

DO NOT use markdown formatting like asterisks (**bold**) in your response. 
DO NOT include placeholder headings like "Symptom Changes:" in your response.
DO NOT include extra explanations or introductions in your output.

Present data as factual information about the patient's condition.

Respond with a JSON object in the following format:

{
  "summaryData": {
    "symptomChanges": "Clear description of how symptoms have changed since starting treatment",
    "healthTrends": "Analysis of weight trends, lab results, and other health indicators, explicitly mentioning baseline weight comparison",
    "overallAssessment": "Brief assessment of treatment effectiveness"
  },
  "timelineEvents": [
    {
      "date": "MMM DD, YYYY",
      "time": "HH:MM AM/PM",
      "type": "Screening|Treatment|Checkup|Lab",
      "description": "Detailed description of what happened",
      "status": "Stable|Improving|Getting Better|Nothing Changed|Worse|Declining",
      "flag": "Optional flag like 'Start' or 'Latest'"
    }
  ]
}
`;
};

/**
 * Sample usage:
 *
 * const patientData = {
 *   name: "John Doe",
 *   weightHistory: [...],
 *   treatmentPlan: {...},
 *   treatmentPhases: [...],
 *   monthlyCheckups: [...],
 *   labResults: [...]
 * };
 *
 * const prompt = createAssessmentPrompt(patientData);
 * const response = await fetchFromGroqAI(prompt);
 * const formattedData = JSON.parse(response);
 *
 * <AIHealthAssessment
 *   patientName={patientData.name}
 *   treatmentStartDate={formattedData.treatmentStartDate}
 *   summaryData={formattedData.summaryData}
 *   timelineEvents={formattedData.timelineEvents}
 *   latestWeight={formattedData.latestWeight}
 *   checkupsCompleted={formattedData.checkupsCompleted}
 * />
 */
