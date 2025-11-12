// SMS-friendly welcome message with simple formatting
export const welcomeMessage = (patientName: string) => {
  return `Welcome to TBPillPal, ${patientName}!

TB TREATMENT COMPANION
---------------------
We're glad to have you here. TBPillPal is your trusted companion in your TB treatment journey.

HOW WE HELP YOU:
- Reminding you to take your medication
- Tracking your progress
- Providing helpful information

With TBPillPal, you're never alone in your recovery. Let's take the first step together toward a healthier future.

- TBPillPal Team`;
};

export const passwordNotificationMessage = (
  patientName: string,
  email: string,
  password: string
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  return `${greeting} ${patientName},

TB PILLPAL LOGIN CREDENTIALS
--------------------------
You have been registered in TBPillPal!

EMAIL: ${email}
PASSWORD: ${password}

IMPORTANT:
- Please log in and change your password for security
- Download the TBPillPal app to start your treatment journey
- Your healthcare worker will guide you through the features

Keep these credentials safe and do not share them with anyone.

- TB PillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

export const privacyPolicyAndTermsMessage = (patientName: string) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  return `${greeting} ${patientName},

TBPILLPAL LEGAL DOCUMENTS
------------------------
As part of your registration in TBPillPal, please review our legal documents:

PRIVACY POLICY:
Learn how we protect your personal health information and your rights regarding your data.

TERMS & CONDITIONS:
Understand the terms of using TBPillPal for your TB treatment management.

ACCESS DOCUMENTS:
Visit: ${window.location.origin}/legal/privacy
Visit: ${window.location.origin}/legal/terms

IMPORTANT:
- These documents explain your rights and our responsibilities
- Your healthcare worker has registered you with your consent
- Contact us if you have questions about our policies

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

export const screeningSummaryMessage = (
  patientName: string,
  tbClassification: string | null,
  symptoms: {
    cough: boolean;
    fever: boolean;
    weightLoss: boolean;
    nightSweats: boolean;
  },
  recommendations: string[]
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  let symptomsSummary = "Symptoms reported: ";
  const reportedSymptoms = [];
  if (symptoms.cough) reportedSymptoms.push("cough");
  if (symptoms.fever) reportedSymptoms.push("fever");
  if (symptoms.weightLoss) reportedSymptoms.push("weight loss");
  if (symptoms.nightSweats) reportedSymptoms.push("night sweats");

  if (reportedSymptoms.length > 0) {
    symptomsSummary += reportedSymptoms.join(", ") + ".";
  } else {
    symptomsSummary += "none.";
  }

  const mainRecommendation =
    recommendations.length > 0
      ? recommendations[0]
      : "Follow up with your healthcare provider.";

  // Improved formatting with better spacing and structure
  return `${greeting} ${patientName},

TB SCREENING SUMMARY:
--------------------
Classification: ${tbClassification || "Not yet determined"}

${symptomsSummary}

NEXT STEPS:
- ${mainRecommendation}
${recommendations.length > 1 ? `- ${recommendations[1]}` : ""}
${recommendations.length > 2 ? `- ${recommendations[2]}` : ""}

Please consult your healthcare worker for details.

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Add new lab results message template
export const labResultsMessage = (
  patientName: string,
  testType: string,
  testDate: Date,
  result: string
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  // Format the test date
  const formattedDate = testDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Simplify result text if too long
  let resultText = result;
  if (result.length > 60) {
    resultText = result.substring(0, 57) + "...";
  }

  return `${greeting} ${patientName},

LAB RESULTS NOTIFICATION
-----------------------
Test: ${testType}
Date: ${formattedDate}
Result: ${resultText}

IMPORTANT:
- These results are now available in your TBPillPal app
- Please discuss these results with your healthcare worker
- Follow your recommended treatment plan

Your healthcare worker will contact you if any changes to your treatment are needed.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Add new treatment plan start message template
export const treatmentPlanStartMessage = (
  patientName: string,
  regimenName: string,
  startDate: Date,
  endDate: Date
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  // Format the dates
  const formattedStartDate = startDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const formattedEndDate = endDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `${greeting} ${patientName},

Your TB treatment plan has started!
--------------------------------
Regimen: ${regimenName}
Start Date: ${formattedStartDate}
Expected End Date: ${formattedEndDate}

KEY ACTIONS:
- Take your medication daily as prescribed.
- Attend all scheduled checkups.
- Use TBPillPal app for reminders and tracking.

We are here to support you. Reach out to your healthcare worker if you have questions.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// New message for intake reviewed and marked as COMPLETED
export const intakeReviewedCompletedMessage = (
  patientName: string,
  medicationName: string,
  intakeDate: Date
) => {
  const formattedDate = intakeDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return `Hello ${patientName},\n\nYour medication intake for ${medicationName} on ${formattedDate} has been reviewed and marked as COMPLETED.\n\nWell done on staying on track with your treatment!\n\n- TBPillPal Team\n\n--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// New message for intake reviewed and marked as INVALID
export const intakeReviewedInvalidMessage = (
  patientName: string,
  medicationName: string,
  intakeDate: Date,
  reviewNotes?: string
) => {
  const formattedDate = intakeDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  let message = `Hello ${patientName},\n\nYour medication intake for ${medicationName} on ${formattedDate} has been reviewed and marked as INVALID.\n`;

  if (reviewNotes) {
    message += `\nReviewer Notes: ${reviewNotes}\n`;
  }

  message += `\nPlease check the app or contact your healthcare worker for more details. It's important to ensure correct medication intake.\n\n- TBPillPal Team\n\n--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
  return message;
};

// New message for intensive phase extension due to positive sputum
export const intensivePhaseExtensionMessage = (
  patientName: string,
  extensionStartDate: Date,
  newEndDate: Date,
  reason: string = "positive sputum test result at Month 2"
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  // Format the dates
  const formattedExtensionDate = extensionStartDate.toLocaleDateString(
    "en-US",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    }
  );
  const formattedNewEndDate = newEndDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `${greeting} ${patientName},

TREATMENT PLAN UPDATE
--------------------
Your intensive phase has been extended due to ${reason}.

UPDATED SCHEDULE:
- Extended intensive phase starts: ${formattedExtensionDate}
- New treatment end date: ${formattedNewEndDate}
- Total treatment duration: 8 months

IMPORTANT REMINDERS:
- Continue taking your medication daily as prescribed
- Attend all scheduled checkups
- Your healthcare worker will monitor your progress closely

This extension ensures the best treatment outcome for your recovery.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Message for monthly checkup completion
export const monthlyCheckupCompletedMessage = (
  patientName: string,
  checkupMonth: number | string,
  result: string,
  nextCheckupDate?: Date
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  let nextCheckupText = "";
  if (nextCheckupDate) {
    const formattedNextDate = nextCheckupDate.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    nextCheckupText = `\nNEXT CHECKUP: ${formattedNextDate}`;
  }

  return `${greeting} ${patientName},

MONTHLY CHECKUP COMPLETED
------------------------
Month: ${checkupMonth}
Result: ${result}${nextCheckupText}

Thank you for attending your scheduled checkup. Regular monitoring is crucial for successful TB treatment.

NEXT STEPS:
- Continue taking your medications as prescribed
- Report any side effects immediately
- Stay hydrated and maintain a healthy diet

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Message for treatment completion
export const treatmentCompletionMessage = (
  patientName: string,
  completionDate: Date,
  outcome: string
) => {
  const formattedDate = completionDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `Congratulations ${patientName}!

TREATMENT COMPLETED
------------------
Date: ${formattedDate}
Outcome: ${outcome}

Your dedication to completing your TB treatment is commendable. This is a significant milestone in your health journey!

IMPORTANT REMINDERS:
- Attend your follow-up checkups
- Report any recurring symptoms immediately
- Continue maintaining a healthy lifestyle

A certificate of completion is available from your healthcare provider.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Message for treatment failure
export const treatmentFailureMessage = (
  patientName: string,
  reason: string,
  referralInfo: string
) => {
  return `Dear ${patientName},

TB TREATMENT STATUS UPDATE
-------------------------
We need to inform you about an important update to your TB treatment plan.

Based on your recent test results, your current treatment requires adjustment. Your healthcare provider has recommended specialized care to ensure you receive the most effective treatment.

NEXT STEPS:
- A referral has been created to: ${referralInfo}
- Your healthcare worker will contact you soon with details
- Continue your current medications until advised otherwise

Please contact your healthcare worker if you have any questions.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Message for phase transition (intensive to continuation)
export const phaseTransitionMessage = (
  patientName: string,
  newPhase: string,
  transitionDate: Date,
  medicationChanges: string
) => {
  const formattedDate = transitionDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `Hello ${patientName},

TB TREATMENT PHASE TRANSITION
---------------------------
New Phase: ${newPhase}
Effective Date: ${formattedDate}

Congratulations on reaching this important milestone in your treatment!

MEDICATION CHANGES:
${medicationChanges}

Your medication schedule in the app will be updated accordingly. Please follow your new medication plan carefully.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

// Message for monthly checkup rescheduling due to holidays
export const monthlyCheckupRescheduledMessage = (
  patientName: string,
  checkupMonth: number | string,
  originalDate: Date,
  newDate: Date,
  reason: string = "holiday schedule"
) => {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Hello";

  if (hour >= 5 && hour < 12) {
    greeting = "Good morning";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Good afternoon";
  } else {
    greeting = "Good evening";
  }

  // Format the dates
  const formattedOriginalDate = originalDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const formattedNewDate = newDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `${greeting} ${patientName},

MONTHLY CHECKUP RESCHEDULED
--------------------------
Your Month ${checkupMonth} checkup has been rescheduled due to ${reason}.

SCHEDULE UPDATE:
Original Date: ${formattedOriginalDate}
New Date: ${formattedNewDate}

Please mark your calendar with the new appointment date. Your healthcare worker will contact you if you have any questions.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};
