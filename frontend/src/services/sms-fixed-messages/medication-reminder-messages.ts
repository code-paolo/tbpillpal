// SMS-friendly medication reminder messages

/**
 * Generates an SMS message for a pre-intake reminder.
 * @param patientName The name of the patient.
 * @param medicationName The name of the medication.
 * @param intakeTimeFormatted The formatted time of the scheduled intake (e.g., "10:00 AM").
 * @returns The formatted SMS message string.
 */
export const preIntakeReminder = (
  patientName: string,
  medicationName: string,
  intakeTimeFormatted: string
): string => {
  return `Hi ${patientName},

This is a friendly reminder from TBPill Pal.

Please remember to take your medication, at approximately ${intakeTimeFormatted}.

Stay on track with your treatment!

-TB PillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

/**
 * Generates an SMS message for a during-intake reminder when adherence is still pending.
 * @param patientName The name of the patient.
 * @param medicationName The name of the medication.
 * @returns The formatted SMS message string.
 */
export const duringIntakePendingReminder = (
  patientName: string,
  medicationName: string
): string => {
  return `Hi ${patientName},

It's time for your ${medicationName}.
Please take your medication while recording yourself and upload it in the TB PillPal app.

Your health is important!

- TB PillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

/**
 * Generates an SMS message for a post-intake reminder if the dose was missed (still pending after window).
 * @param patientName The name of the patient.
 * @param medicationName The name of the medication.
 * @returns The formatted SMS message string.
 */
export const postIntakeMissedReminder = (
  patientName: string,
  medicationName: string
): string => {
  return `Hi ${patientName},

TBPillPal records show that your medication, ${medicationName}, may have been missed.

Please update your status in the app. If you have any concerns, contact your healthcare worker.

-TB PillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

/**
 * Generates an SMS message notifying that reminders for a specific intake have been stopped.
 * This is useful for debugging or explicit user notification if needed, but not part of the primary reminder flow.
 * @param patientName The name of the patient.
 * @param medicationName The name of the medication.
 * @param reason The reason why reminders were stopped (e.g., "status updated to Taken").
 * @returns The formatted SMS message string.
 */
export const intakeRemindersStoppedMessage = (
  patientName: string,
  medicationName: string,
  reason: string
): string => {
  return `Hi ${patientName},

Reminders for your medication ${medicationName} have been stopped.
Reason: ${reason}.

- TBPillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};

function shouldStopReminders(status: string): boolean {
  return ["For Review", "Invalid", "Completed"].includes(status);
}

/**
 * Generates an SMS message notifying a patient that their treatment regimen
 * has been changed due to a reported adverse reaction.
 * @param patientFirstName The first name of the patient.
 * @param newRegimenName (Optional) The name or description of the new regimen.
 * @returns The formatted SMS message string.
 */
export const regimenChangedDueToAdverseReactionSms = (
  patientFirstName: string,
  newRegimenName?: string
): string => {
  const regimenDetails = newRegimenName
    ? ` Your new regimen is ${newRegimenName}.`
    : "";

  return `Hi ${patientFirstName},

TB PillPal App: Your TB treatment regimen has been changed due to a recently reported adverse reaction.
${regimenDetails}
Please check the app or contact your healthcare provider for more details.

-TB PillPal Team

--THIS IS AN AUTOMATED MESSAGE. DO NOT REPLY--`;
};
