// Define milestone options and their default descriptions
export const MILESTONE_OPTIONS_WITH_DESCRIPTIONS: Record<
  string,
  {
    description: string;
    defaultScore: number;
    type: "positive" | "negative" | "neutral";
  }
> = {
  // TB Treatment Phase milestones
  "Completed Intensive Phase of TB Treatment": {
    description:
      "Patient has successfully completed the initial intensive phase of TB treatment with good adherence and minimal side effects.",
    defaultScore: 4,
    type: "positive",
  },
  "Started Continuation Phase of TB Treatment": {
    description:
      "Patient has begun the continuation phase of TB treatment after successfully completing the intensive phase.",
    defaultScore: 3,
    type: "positive",
  },
  "Completed Continuation Phase of TB Treatment": {
    description:
      "Patient has completed the continuation phase of TB treatment with consistent medication adherence.",
    defaultScore: 4,
    type: "positive",
  },
  "Completed Full TB Treatment Course": {
    description:
      "Patient has successfully completed the full course of TB treatment as prescribed.",
    defaultScore: 5,
    type: "positive",
  },

  // TB-specific test milestones
  "Sputum Smear Conversion from Positive to Negative": {
    description:
      "Patient's sputum smear has converted from positive to negative, indicating effective TB treatment and reduced infectiousness.",
    defaultScore: 4,
    type: "positive",
  },
  "Improved Chest X-Ray Results for TB": {
    description:
      "Patient's chest X-ray shows significant improvement in TB-related lesions compared to previous results.",
    defaultScore: 3,
    type: "positive",
  },
  "Normal Liver Function After TB Medications": {
    description:
      "Patient's liver function tests have returned to normal range, indicating good tolerance to TB medications.",
    defaultScore: 2,
    type: "positive",
  },

  // TB symptom resolution
  "TB-related Cough Resolved": {
    description:
      "Patient reports complete resolution of TB-related cough which was present at diagnosis.",
    defaultScore: 3,
    type: "positive",
  },
  "TB-related Fever Resolved": {
    description:
      "Patient no longer experiences fever, which was a presenting symptom of TB at diagnosis.",
    defaultScore: 2,
    type: "positive",
  },
  "TB-related Night Sweats Resolved": {
    description:
      "Patient reports resolution of night sweats that were present at the start of TB treatment.",
    defaultScore: 2,
    type: "positive",
  },
  "Weight Gain Following TB Treatment": {
    description:
      "Patient has gained significant weight since starting TB treatment, indicating improved health status.",
    defaultScore: 3,
    type: "positive",
  },

  // TB medication adherence
  "One Month TB Medication Adherence": {
    description:
      "Patient has maintained perfect TB medication adherence for one month straight.",
    defaultScore: 2,
    type: "positive",
  },
  "Three Months TB Medication Adherence": {
    description:
      "Patient has maintained consistent TB medication adherence for three consecutive months.",
    defaultScore: 3,
    type: "positive",
  },
  "Six Months TB Medication Adherence": {
    description:
      "Patient has maintained excellent TB medication adherence for six months, completing the standard treatment course.",
    defaultScore: 4,
    type: "positive",
  },

  // TB management milestones
  "TB Treatment Side Effects Successfully Managed": {
    description:
      "Patient has successfully navigated and overcome TB medication side effects with appropriate interventions.",
    defaultScore: 2,
    type: "positive",
  },
  "TB Treatment After Interruption Resumed": {
    description:
      "Patient has resumed TB treatment successfully after a previous interruption.",
    defaultScore: 2,
    type: "positive",
  },
  "TB Complication Resolved": {
    description:
      "Patient has overcome a significant TB treatment complication with appropriate medical intervention.",
    defaultScore: 3,
    type: "positive",
  },

  // TB recovery indicators
  "Returned to Normal Activities After TB": {
    description:
      "Patient has resumed normal daily activities that were limited due to TB symptoms.",
    defaultScore: 3,
    type: "positive",
  },
  "Returned to Work/School After TB": {
    description:
      "Patient has been able to return to work or school activities following improvement in TB symptoms.",
    defaultScore: 4,
    type: "positive",
  },

  // TB support and advocacy
  "Joined TB Support Group": {
    description:
      "Patient has joined a TB support group, indicating commitment to treatment and recovery.",
    defaultScore: 1,
    type: "positive",
  },
  "Became TB Treatment Advocate": {
    description:
      "Patient has begun advocating for TB awareness and treatment support in their community.",
    defaultScore: 2,
    type: "positive",
  },

  // TB screening and contacts
  "Household Contacts Screened for TB": {
    description:
      "All household contacts of the patient have been screened for TB, helping prevent further transmission.",
    defaultScore: 2,
    type: "positive",
  },
  "TB Contact Investigation Completed": {
    description:
      "A thorough investigation of patient's contacts has been completed to identify potential TB transmission.",
    defaultScore: 2,
    type: "positive",
  },

  // Negative events - Adherence issues
  "Missed Multiple TB Medication Doses": {
    description:
      "Patient has missed several doses of TB medication, which may impact treatment effectiveness.",
    defaultScore: -2,
    type: "negative",
  },
  "TB Treatment Interruption": {
    description:
      "Patient has interrupted TB treatment for a period, requiring treatment modification.",
    defaultScore: -3,
    type: "negative",
  },
  "Abandoned TB Treatment": {
    description:
      "Patient has abandoned TB treatment completely, requiring intervention and potential restart.",
    defaultScore: -5,
    type: "negative",
  },

  // Negative events - Clinical deterioration
  "TB Symptoms Worsening": {
    description:
      "Patient reports worsening of TB-related symptoms despite being on treatment.",
    defaultScore: -3,
    type: "negative",
  },
  "Weight Loss During TB Treatment": {
    description:
      "Patient has experienced significant weight loss during TB treatment, indicating possible treatment failure or complication.",
    defaultScore: -3,
    type: "negative",
  },
  "Developed New TB-related Complication": {
    description:
      "Patient has developed a new TB-related complication requiring additional intervention.",
    defaultScore: -4,
    type: "negative",
  },

  // Negative events - Treatment reactions
  "Severe Adverse Reaction to TB Medication": {
    description:
      "Patient experienced severe adverse reaction to TB medication requiring treatment modification.",
    defaultScore: -3,
    type: "negative",
  },
  "Hospitalization Required for TB": {
    description:
      "Patient required hospitalization due to TB-related complications or severe adverse reactions.",
    defaultScore: -4,
    type: "negative",
  },
  "TB Drug-Induced Liver Injury": {
    description:
      "Patient has developed liver injury related to TB medications, requiring treatment adjustment.",
    defaultScore: -3,
    type: "negative",
  },

  // Negative events - Disease progression
  "TB Treatment Failure Detected": {
    description:
      "Clinical or microbiological evidence suggests TB treatment is failing despite adherence.",
    defaultScore: -5,
    type: "negative",
  },
  "TB Relapse After Completion": {
    description:
      "Patient has experienced TB relapse after previously completing treatment successfully.",
    defaultScore: -5,
    type: "negative",
  },
  "Development of Drug-Resistant TB": {
    description:
      "Patient has developed drug-resistant TB, requiring change to more complex treatment regimen.",
    defaultScore: -5,
    type: "negative",
  },

  // Neutral events
  "TB Treatment Regimen Adjustment": {
    description:
      "Patient's TB treatment regimen has been adjusted to better suit their condition.",
    defaultScore: 0,
    type: "neutral",
  },
  "Monthly TB Checkup Completed": {
    description:
      "Patient has attended their routine monthly TB checkup appointment.",
    defaultScore: 1,
    type: "positive",
  },
  "TB-related Social Support Mobilized": {
    description:
      "Patient has mobilized social support to assist with TB treatment adherence.",
    defaultScore: 1,
    type: "positive",
  },
  "Referred for Additional TB Support Services": {
    description:
      "Patient has been referred to additional support services to assist with TB treatment.",
    defaultScore: 0,
    type: "neutral",
  },
};
