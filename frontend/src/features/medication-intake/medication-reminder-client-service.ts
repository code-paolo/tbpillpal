import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  DocumentReference,
  Timestamp,
  Unsubscribe,
  getDocs,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";
import { AuthUser } from "@/features/auth/auth-provider";
import { sendSms } from "@/services/sms-service";
import {
  preIntakeReminder,
  duringIntakePendingReminder,
  postIntakeMissedReminder,
} from "@/services/sms-fixed-messages/medication-reminder-messages";
import { MedicationIntake } from "./medication-intake-service";

// Map to store active timers for each medication intake
const activeTimers = new Map<
  string,
  {
    preIntakeTimeoutId?: number; // Changed to number
    duringIntakeIntervalId?: number; // Changed to number
    duringIntakeStopTimeoutId?: number; // Changed to number
  }
>();

// New map to track if the initial "during-intake" SMS has been sent for a specific intake_start_time
const initialDuringSmsSentMap = new Map<string, Date>(); // intakeId -> intakeStartTime for which SMS was sent

// Add cooldown tracking to prevent SMS spam
const smsCooldowns = new Map<
  string,
  {
    preIntake?: Date;
    duringIntake?: Date;
    postIntake?: Date;
  }
>();

// Track last processed time for each intake to prevent reprocessing too quickly
const lastProcessedTimestamps = new Map<string, Date>();

// Cooldown period in milliseconds (2 minutes)
const SMS_COOLDOWN_MS = 2 * 60 * 1000;

// Debug flag to track multiple initializations
let isServiceInitialized = false;
let activeListenerCount = 0;

// Store the current user type to gate visibility change logic
let currentServiceUserType: AuthUser["userType"] | null = null;

// Helper function to check if we can send SMS (respecting cooldown)
function canSendSms(
  intakeId: string,
  type: "preIntake" | "duringIntake" | "postIntake"
): boolean {
  const now = new Date();
  const cooldowns = smsCooldowns.get(intakeId) || {};

  if (!cooldowns[type]) {
    return true;
  }

  const timeSinceLastSms = now.getTime() - cooldowns[type]!.getTime();
  return timeSinceLastSms > SMS_COOLDOWN_MS;
}

// Helper function to record SMS sent
function recordSmsSent(
  intakeId: string,
  type: "preIntake" | "duringIntake" | "postIntake"
): void {
  const cooldowns = smsCooldowns.get(intakeId) || {};
  cooldowns[type] = new Date();
  smsCooldowns.set(intakeId, cooldowns);
}

// Helper to clear timers for a specific intake
function clearTimersForIntake(intakeId: string) {
  const timers = activeTimers.get(intakeId);
  if (timers) {
    if (timers.preIntakeTimeoutId) clearTimeout(timers.preIntakeTimeoutId);
    if (timers.duringIntakeIntervalId)
      clearInterval(timers.duringIntakeIntervalId);
    if (timers.duringIntakeStopTimeoutId)
      clearTimeout(timers.duringIntakeStopTimeoutId);
    activeTimers.delete(intakeId);
    console.log(
      `[MedicationReminderService] Cleared timers for intake: ${intakeId}`
    );
  }
}

// Helper function to check if we should stop reminders based on status
function shouldStopReminders(status: string): boolean {
  return ["For Review", "Invalid", "Completed", "Missed"].includes(status);
}

// Helper to get patient details (name and contact number)
interface PatientContactInfo {
  patientName: string;
  contactNumber: string;
  medicationName: string;
  dosage: string;
}

async function getPatientContactDetailsForIntake(
  patientPath: string, // Expecting path string like "patients/patientId"
  medicationNameFromIntake: string,
  dosageFromIntake: string
): Promise<PatientContactInfo | null> {
  try {
    const patientRef = doc(db, patientPath); // Construct DocumentReference from path
    const patientSnap = await getDoc(patientRef);
    if (!patientSnap.exists()) {
      console.error(
        "[MedicationReminderService] Patient document not found for path:",
        patientPath
      );
      return null;
    }
    const patientData = patientSnap.data();

    if (
      !patientData.user_ref ||
      !(patientData.user_ref instanceof DocumentReference)
    ) {
      console.error(
        "[MedicationReminderService] user_ref missing or not a DocumentReference in patient document:",
        patientSnap.id
      );
      return null;
    }

    const userSnap = await getDoc(patientData.user_ref as DocumentReference);
    if (!userSnap.exists()) {
      console.error(
        "[MedicationReminderService] User document not found for ref:",
        (patientData.user_ref as DocumentReference).path
      );
      return null;
    }
    const userData = userSnap.data();

    const patientName = `${userData.first_name || ""} ${
      userData.last_name || ""
    }`.trim();
    const contactNumber = userData.contact_number;

    if (!patientName) {
      console.warn(
        "[MedicationReminderService] Patient name is missing for user:",
        userSnap.id
      );
    }
    if (!contactNumber) {
      console.warn(
        "[MedicationReminderService] Contact number is missing for user:",
        userSnap.id
      );
      return null;
    }

    return {
      patientName: patientName || "Patient",
      contactNumber,
      medicationName: medicationNameFromIntake,
      dosage: dosageFromIntake,
    };
  } catch (error) {
    console.error(
      "[MedicationReminderService] Error fetching patient contact details:",
      error
    );
    return null;
  }
}

const allListeners: Unsubscribe[] = [];

async function processIntake(intakeData: MedicationIntake, intakeId: string) {
  console.log(
    `[MedicationReminderService] ==> PROCESS_INTAKE START for ${intakeId}, Status: ${intakeData.adherence_status}`
  );
  // Prevent reprocessing the same intake too quickly - add a simple guard
  const lastProcessed = lastProcessedTimestamps.get(intakeId);

  // Only process if it's a new document or has been modified significantly
  if (lastProcessed) {
    const now = new Date();
    const timeSinceLastProcess = now.getTime() - lastProcessed.getTime();
    // If processed in the last 30 seconds, skip (unless status changed)
    if (timeSinceLastProcess < 30000) {
      console.log(
        `[MedicationReminderService] Intake ${intakeId} was processed recently (<30s ago). Skipping reprocessing.`
      );
      return;
    }
  }

  // Update the last processed timestamp
  lastProcessedTimestamps.set(intakeId, new Date());

  clearTimersForIntake(intakeId); // Clear existing timers before re-evaluating

  const shouldStop = shouldStopReminders(intakeData.adherence_status);
  console.log(
    `[MedicationReminderService] For ${intakeId}: shouldStopReminders check result: ${shouldStop}`
  );

  // Only stop processing if the adherence_status is in the list of statuses that should stop reminders
  if (shouldStop) {
    console.log(
      `[MedicationReminderService] Intake ${intakeId} status is ${intakeData.adherence_status}. NO REMINDERS NEEDED. Clearing maps.`
    );
    initialDuringSmsSentMap.delete(intakeId);
    smsCooldowns.delete(intakeId);
    return;
  }

  // Ensure patient_ref is a string path before passing
  if (typeof intakeData.patient_ref !== "string") {
    console.error(
      `[MedicationReminderService] patient_ref for intake ${intakeId} is not a string path. Cannot fetch contact details.`
    );
    return;
  }

  const patientContactDetails = await getPatientContactDetailsForIntake(
    intakeData.patient_ref, // Pass string path
    intakeData.medication_name,
    intakeData.dosage
  );

  if (!patientContactDetails) {
    console.warn(
      `[MedicationReminderService] Could not get contact details for intake ${intakeId}. SKIPPING REMINDERS.`
    );
    return;
  }

  const { patientName, contactNumber, medicationName } = patientContactDetails;

  const now = new Date();
  const intakeStartTime = (intakeData.intake_time as Timestamp).toDate();
  const intakeEndTime = (intakeData.intake_time_end as Timestamp).toDate();

  console.log(
    `[MedicationReminderService] For ${intakeId}: Now: ${now.toISOString()}, IntakeStart: ${intakeStartTime.toISOString()}, IntakeEnd: ${intakeEndTime.toISOString()}`
  );

  // If adherence_status should stop reminders, ensure it's cleared from the sent map
  // This check is slightly redundant due to the earlier one, but safe to keep.
  if (shouldStopReminders(intakeData.adherence_status)) {
    initialDuringSmsSentMap.delete(intakeId);
    console.log(
      `[MedicationReminderService] Intake ${intakeId} status is ${intakeData.adherence_status}. Cleared from initialDuringSmsSentMap (second check).`
    );
    // No further processing needed
    return;
  }

  const currentTimers: {
    preIntakeTimeoutId?: number;
    duringIntakeIntervalId?: number;
    duringIntakeStopTimeoutId?: number;
  } = {};

  // --- PRE-INTAKE LOGIC ---
  // const preReminderTime = new Date(intakeStartTime.getTime() - 60 * 60 * 1000);
  // console.log(
  //   `[MedicationReminderService] For ${intakeId}: Calculated preReminderTime: ${preReminderTime.toISOString()}`
  // );

  // if (preReminderTime > now) {
  //   const delay = preReminderTime.getTime() - now.getTime();
  //   console.log(
  //     `[MedicationReminderService] PRE-INTAKE: Scheduling SMS for ${intakeId} in ${
  //       delay / 1000
  //     }s (at ${preReminderTime.toISOString()})`
  //   );
  //   currentTimers.preIntakeTimeoutId = setTimeout(async () => {
  //     console.log(
  //       `[MedicationReminderService] PRE-INTAKE TIMEOUT FIRED for ${intakeId}`
  //     );
  //     const freshIntakeSnap = await getDoc(
  //       doc(db, COLLECTIONS.MEDICATION_INTAKES, intakeId)
  //     );
  //     if (freshIntakeSnap.exists()) {
  //       const freshStatus = (freshIntakeSnap.data() as MedicationIntake)
  //         .adherence_status;
  //       const shouldStillSend = !shouldStopReminders(freshStatus);
  //       const canSend = canSendSms(intakeId, "preIntake");
  //       console.log(
  //         `[MedicationReminderService] PRE-INTAKE TIMEOUT for ${intakeId}: Fresh Status: ${freshStatus}, ShouldStillSend: ${shouldStillSend}, CanSendSms: ${canSend}`
  //       );
  //       if (shouldStillSend && canSend) {
  //         console.log(
  //           `[MedicationReminderService] PRE-INTAKE: Sending SMS for ${intakeId}`
  //         );
  //         sendSms({
  //           recipients: [contactNumber],
  //           message: preIntakeReminder(
  //             patientName,
  //             medicationName,
  //             intakeStartTime.toLocaleTimeString([], {
  //               hour: "2-digit",
  //               minute: "2-digit",
  //             })
  //           ),
  //         })
  //           .then(() => recordSmsSent(intakeId, "preIntake"))
  //           .catch((err) => console.error("SMS send error (pre-intake):", err));
  //       } else {
  //         console.log(
  //           `[MedicationReminderService] PRE-INTAKE: SMS NOT SENT for ${intakeId} due to status or cooldown.`
  //         );
  //       }
  //     } else {
  //       console.log(
  //         `[MedicationReminderService] PRE-INTAKE TIMEOUT for ${intakeId}: Document no longer exists.`
  //       );
  //     }
  //   }, delay) as unknown as number; // Cast to number
  // } else {
  //   console.log(
  //     `[MedicationReminderService] PRE-INTAKE: Not scheduling for ${intakeId} as preReminderTime (${preReminderTime.toISOString()}) is in the past or now.`
  //   );
  // }

  // --- DURING-INTAKE LOGIC ---
  console.log(
    `[MedicationReminderService] For ${intakeId}: Evaluating DURING-INTAKE logic. Now: ${now.toISOString()}, IntakeEnd: ${intakeEndTime.toISOString()}, StopReminders: ${shouldStopReminders(
      intakeData.adherence_status
    )}`
  );
  if (
    now < intakeEndTime &&
    !shouldStopReminders(intakeData.adherence_status)
  ) {
    console.log(
      `[MedicationReminderService] DURING-INTAKE: Conditions met to potentially start/manage for ${intakeId}.`
    );
    const manageDuringIntake = () => {
      const currentTime = new Date();

      if (currentTime >= intakeStartTime && currentTime < intakeEndTime) {
        console.log(
          `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: CURRENTLY WITHIN INTAKE WINDOW.`
        );
        const sentForThisStartTime = initialDuringSmsSentMap.get(intakeId);
        const canSendInitialDuring = canSendSms(intakeId, "duringIntake");
        console.log(
          `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: InitialSMSSent for this start (${intakeStartTime.toISOString()})?: ${
            sentForThisStartTime ? sentForThisStartTime.toISOString() : "No"
          }, CanSendInitial: ${canSendInitialDuring}`
        );

        if (
          (!sentForThisStartTime ||
            sentForThisStartTime.getTime() !== intakeStartTime.getTime()) &&
          canSendInitialDuring
        ) {
          console.log(
            `[MedicationReminderService] DURING-INTAKE (INITIAL): Sending SMS for ${intakeId} (start: ${intakeStartTime.toISOString()})`
          );
          sendSms({
            recipients: [contactNumber],
            message: duringIntakePendingReminder(patientName, medicationName),
          })
            .then(() => {
              initialDuringSmsSentMap.set(intakeId, intakeStartTime);
              recordSmsSent(intakeId, "duringIntake");
            })
            .catch((err) =>
              console.error("SMS send error (during-intake initial):", err)
            );
        } else {
          console.log(
            `[MedicationReminderService] DURING-INTAKE (INITIAL): SMS NOT SENT for ${intakeId} - already sent for this start time or in cooldown.`
          );
        }

        // The interval for sending reminders every 5 minutes
        if (!activeTimers.get(intakeId)?.duringIntakeIntervalId) {
          console.log(
            `[MedicationReminderService] DURING-INTAKE (INTERVAL): Setting up 5-min interval for ${intakeId}`
          );
          currentTimers.duringIntakeIntervalId = setInterval(async () => {
            console.log(
              `[MedicationReminderService] DURING-INTAKE 5-MIN INTERVAL FIRED for ${intakeId}`
            );
            const freshIntakeSnap = await getDoc(
              doc(db, COLLECTIONS.MEDICATION_INTAKES, intakeId)
            );
            if (freshIntakeSnap.exists()) {
              const freshIntake = freshIntakeSnap.data() as MedicationIntake;
              const currentIntervalTime = new Date();
              const freshIntakeEndTime = (
                freshIntake.intake_time_end as Timestamp
              ).toDate();
              const shouldStillSendInterval =
                !shouldStopReminders(freshIntake.adherence_status) &&
                currentIntervalTime < freshIntakeEndTime;
              const canSendInterval = canSendSms(intakeId, "duringIntake");
              console.log(
                `[MedicationReminderService] DURING-INTAKE 5-MIN INTERVAL for ${intakeId}: Fresh Status: ${
                  freshIntake.adherence_status
                }, CurrentTime: ${currentIntervalTime.toISOString()}, FreshIntakeEnd: ${freshIntakeEndTime.toISOString()}, ShouldStillSend: ${shouldStillSendInterval}, CanSendSms: ${canSendInterval}`
              );

              if (shouldStillSendInterval && canSendInterval) {
                console.log(
                  `[MedicationReminderService] DURING-INTAKE (5-MIN INTERVAL): Sending SMS for ${intakeId}`
                );
                sendSms({
                  recipients: [contactNumber],
                  message: duringIntakePendingReminder(
                    patientName,
                    medicationName
                  ),
                })
                  .then(() => recordSmsSent(intakeId, "duringIntake"))
                  .catch((err) =>
                    console.error(
                      "SMS send error (during-intake interval):",
                      err
                    )
                  );
              } else if (
                shouldStopReminders(freshIntake.adherence_status) ||
                currentIntervalTime >= freshIntakeEndTime
              ) {
                console.log(
                  `[MedicationReminderService] DURING-INTAKE (5-MIN INTERVAL): STOPPING for ${intakeId}. Status: ${freshIntake.adherence_status} or Time Expired.`
                );
                clearTimersForIntake(intakeId); // Clears the interval itself
              }
            } else {
              console.log(
                `[MedicationReminderService] DURING-INTAKE (5-MIN INTERVAL) for ${intakeId}: Document no longer exists. Clearing timers.`
              );
              clearTimersForIntake(intakeId);
            }
          }, 5 * 60 * 1000) as unknown as number; // Cast to number
        } else {
          console.log(
            `[MedicationReminderService] DURING-INTAKE (INTERVAL): Interval already active for ${intakeId}. Not restarting.`
          );
        }

        const stopIntervalDelay =
          intakeEndTime.getTime() - currentTime.getTime();
        console.log(
          `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: stopIntervalDelay calculated as ${
            stopIntervalDelay / 1000
          }s`
        );
        if (stopIntervalDelay > 0) {
          console.log(
            `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: Scheduling stop for during-intake interval in ${
              stopIntervalDelay / 1000
            }s`
          );
          currentTimers.duringIntakeStopTimeoutId = setTimeout(() => {
            console.log(
              `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT FIRED for ${intakeId}. Intake window ended.`
            );
            const timers = activeTimers.get(intakeId);
            if (timers?.duringIntakeIntervalId) {
              clearInterval(timers.duringIntakeIntervalId);
              activeTimers.set(intakeId, {
                ...timers,
                duringIntakeIntervalId: undefined,
                duringIntakeStopTimeoutId: undefined, // Clear this timeout id as well
              });
              console.log(
                `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT for ${intakeId}: Cleared interval.`
              );
            }

            // When intake window ends, check the current status before sending post-intake reminder
            getDoc(doc(db, COLLECTIONS.MEDICATION_INTAKES, intakeId))
              .then((doc) => {
                if (doc.exists()) {
                  const currentStatus = doc.data().adherence_status;
                  if (currentStatus === "Pending") {
                    console.log(
                      `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT for ${intakeId}: Status is still "Pending" after window ended. Checking for post-intake reminder.`
                    );
                    checkAndSendPostIntakeReminder(
                      intakeId,
                      patientName,
                      contactNumber,
                      medicationName
                    );
                  } else {
                    console.log(
                      `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT for ${intakeId}: Status is "${currentStatus}", not "Pending". Skipping post-intake reminder.`
                    );
                    clearTimersForIntake(intakeId);
                  }
                } else {
                  console.log(
                    `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT for ${intakeId}: Document no longer exists. Skipping post-intake reminder.`
                  );
                  clearTimersForIntake(intakeId);
                }
              })
              .catch((err) => {
                console.error(
                  `[MedicationReminderService] DURING-INTAKE STOP TIMEOUT for ${intakeId}: Error checking status: ${err}. Skipping post-intake reminder.`
                );
                clearTimersForIntake(intakeId);
              });
          }, stopIntervalDelay) as unknown as number; // Cast to number
        } else {
          // This case means intakeEndTime is already passed or is now, so check for post-intake immediately
          console.log(
            `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: stopIntervalDelay is not positive. Intake window likely ended. Checking post-intake.`
          );
          checkAndSendPostIntakeReminder(
            intakeId,
            patientName,
            contactNumber,
            medicationName
          );
        }
      } else if (currentTime < intakeStartTime) {
        const startDuringLogicDelay =
          intakeStartTime.getTime() - currentTime.getTime();
        currentTimers.duringIntakeStopTimeoutId = setTimeout(() => {
          manageDuringIntake();
        }, startDuringLogicDelay) as unknown as number; // Cast to number
      } else {
        console.log(
          `[MedicationReminderService] MANAGE_DURING_INTAKE for ${intakeId}: CURRENTLY AFTER INTAKE WINDOW. IntakeEnd: ${intakeEndTime.toISOString()}, CurrentTime: ${currentTime.toISOString()}`
        );
        // This means now >= intakeEndTime. Post-intake reminder check will handle this.
      }
    };
    manageDuringIntake();
  } else if (
    now >= intakeEndTime &&
    !shouldStopReminders(intakeData.adherence_status)
  ) {
    // --- POST-INTAKE LOGIC (if not handled by during-intake's end) ---
    // Only send a post-intake reminder if the status is "Pending" (meaning the dose was missed)
    if (intakeData.adherence_status === "Pending") {
      console.log(
        `[MedicationReminderService] For ${intakeId}: Conditions met for POST-INTAKE check (Now >= IntakeEnd, reminders not stopped, and status is "Pending").`
      );
      checkAndSendPostIntakeReminder(
        intakeId,
        patientName,
        contactNumber,
        medicationName
      );
    } else {
      console.log(
        `[MedicationReminderService] For ${intakeId}: Now >= IntakeEnd but status is "${intakeData.adherence_status}", not "Pending". Skipping post-intake reminder.`
      );
      clearTimersForIntake(intakeId);
    }
  } else {
    console.log(
      `[MedicationReminderService] For ${intakeId}: NO ACTION TAKEN for during/post intake logic. Either intake window not applicable, or reminders stopped. Now: ${now.toISOString()}, IntakeEnd: ${intakeEndTime.toISOString()}, StopReminders: ${shouldStopReminders(
        intakeData.adherence_status
      )}`
    );
  }

  if (
    currentTimers.preIntakeTimeoutId ||
    currentTimers.duringIntakeIntervalId ||
    currentTimers.duringIntakeStopTimeoutId
  ) {
    activeTimers.set(intakeId, currentTimers);
    console.log(
      `[MedicationReminderService] For ${intakeId}: Active timers stored:`,
      currentTimers
    );
  } else {
    console.log(
      `[MedicationReminderService] For ${intakeId}: No new timers were set in this processIntake run.`
    );
  }
  console.log(
    `[MedicationReminderService] ==> PROCESS_INTAKE END for ${intakeId}`
  );
}

async function checkAndSendPostIntakeReminder(
  intakeId: string,
  patientName: string,
  contactNumber: string,
  medicationName: string
) {
  console.log(`[MedicationReminderService] CHECK_POST_INTAKE for ${intakeId}`);
  const freshIntakeSnap = await getDoc(
    doc(db, COLLECTIONS.MEDICATION_INTAKES, intakeId)
  );
  if (freshIntakeSnap.exists()) {
    const freshStatus = (freshIntakeSnap.data() as MedicationIntake)
      .adherence_status;

    // Only send post-intake reminder if status is still "Pending" (meaning it was missed)
    // This is because we only want to send "missed" notifications when the dose was actually missed
    const shouldStillSend = freshStatus === "Pending";
    const canSend = canSendSms(intakeId, "postIntake");
    console.log(
      `[MedicationReminderService] CHECK_POST_INTAKE for ${intakeId}: Fresh Status: ${freshStatus}, ShouldStillSend: ${shouldStillSend} (requires "Pending" status), CanSendSms: ${canSend}`
    );
    if (shouldStillSend && canSend) {
      console.log(
        `[MedicationReminderService] POST-INTAKE: Sending MISSED DOSE SMS for ${intakeId}`
      );
      sendSms({
        recipients: [contactNumber],
        message: postIntakeMissedReminder(patientName, medicationName),
      })
        .then(() => recordSmsSent(intakeId, "postIntake"))
        .catch((err) => console.error("SMS send error (post-intake):", err));
    } else {
      console.log(
        `[MedicationReminderService] POST-INTAKE: SMS NOT SENT for ${intakeId}. Status: ${freshStatus} (${
          shouldStillSend ? "qualifies" : "does not qualify"
        } for missed reminder), Cooldown: ${canSend ? "allowed" : "in effect"}.`
      );
    }
  } else {
    console.log(
      `[MedicationReminderService] CHECK_POST_INTAKE for ${intakeId}: Document no longer exists.`
    );
  }
  clearTimersForIntake(intakeId); // Always clear timers after post-intake check
}

// New function to listen to ALL pending intakes
function setupListenerForAllPendingIntakes() {
  if (activeListenerCount > 0) {
    console.warn(
      `[MedicationReminderService] WARNING: Already have ${activeListenerCount} active listeners. Possible duplicate initialization.`
    );
  }

  console.log(
    "[MedicationReminderService] Setting up listener for ALL pending medication intakes."
  );
  const q = query(
    collection(db, COLLECTIONS.MEDICATION_INTAKES),
    where("adherence_status", "in", ["Pending", "Taken", "Missed"])
  );

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      activeListenerCount++;
      console.log(
        `[MedicationReminderService] SNAPSHOT FIRING! Active listener count: ${activeListenerCount}. ${
          snapshot.docChanges().length
        } changes detected.`
      );

      snapshot.docChanges().forEach((change) => {
        const intakeId = change.doc.id;
        const rawData = change.doc.data();
        console.log(
          `[MedicationReminderService] Processing change for Intake ID: ${intakeId}, Type: ${change.type}, Raw Status: ${rawData.adherence_status}`
        );

        let patientRefPath: string;

        if (rawData.patient_ref instanceof DocumentReference) {
          patientRefPath = rawData.patient_ref.path;
        } else if (typeof rawData.patient_ref === "string") {
          patientRefPath = rawData.patient_ref;
        } else {
          console.error(
            `[MedicationReminderService] patient_ref for intake ${change.doc.id} is of unexpected type.`
          );
          return;
        }

        const intakeData = {
          ...rawData,
          patient_ref: patientRefPath,
          id: change.doc.id,
        } as MedicationIntake;

        console.log(
          `[MedicationReminderService] Intake change: ${intakeId}, Type: ${change.type}, Status: ${intakeData.adherence_status}`
        );

        if (change.type === "added" || change.type === "modified") {
          console.log(
            `[MedicationReminderService] Calling processIntake for ${intakeId} (Type: ${change.type})`
          );
          processIntake(intakeData, intakeId);
        } else if (change.type === "removed") {
          console.log(
            `[MedicationReminderService] Intake ${intakeId} removed. Clearing its timers and maps.`
          );
          clearTimersForIntake(intakeId);
          initialDuringSmsSentMap.delete(intakeId);
          smsCooldowns.delete(intakeId);
          lastProcessedTimestamps.delete(intakeId);
        }
      });
    },
    (error) => {
      console.error(
        "[MedicationReminderService] Error in onSnapshot (all intakes):",
        error
      );
      activeListenerCount--;
    }
  );

  allListeners.push(() => {
    unsubscribe();
    activeListenerCount--;
    console.log(
      `[MedicationReminderService] Removed one listener. Active count: ${activeListenerCount}`
    );
  });

  console.log(
    "[MedicationReminderService] Attached onSnapshot listener for ALL pending medication intakes."
  );
}

async function fetchAndProcessRelevantIntakesForCatchup() {
  console.log(
    "[MedicationReminderService] Tab became visible. Starting catch-up for relevant intakes."
  );
  try {
    const q = query(
      collection(db, COLLECTIONS.MEDICATION_INTAKES),
      where("adherence_status", "in", ["Pending", "Taken", "Missed"])
    );
    const snapshot = await getDocs(q);
    console.log(
      `[MedicationReminderService] Catch-up query found ${snapshot.docs.length} intakes to re-evaluate.`
    );
    snapshot.forEach((docChange) => {
      // Using docChange variable name for consistency, though it's a full doc here
      const rawData = docChange.data();
      let patientRefPath: string;

      if (rawData.patient_ref instanceof DocumentReference) {
        patientRefPath = rawData.patient_ref.path;
      } else if (typeof rawData.patient_ref === "string") {
        patientRefPath = rawData.patient_ref;
      } else {
        console.error(
          `[MedicationReminderService] Catch-up: patient_ref for intake ${docChange.id} is of unexpected type.`
        );
        return;
      }

      const intakeData = {
        ...rawData,
        patient_ref: patientRefPath,
        id: docChange.id,
      } as MedicationIntake;
      const intakeId = docChange.id;

      console.log(
        `[MedicationReminderService] Catch-up: Re-processing intake ${intakeId}, Status: ${intakeData.adherence_status}`
      );
      // Calling processIntake will re-evaluate timers and necessary actions
      processIntake(intakeData, intakeId);
    });
  } catch (error) {
    console.error(
      "[MedicationReminderService] Error during visibility catch-up fetch:",
      error
    );
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible") {
    // Only run catch-up if the service was initialized for a relevant user type
    if (
      currentServiceUserType === "healthcare_worker" ||
      currentServiceUserType === "admin"
    ) {
      fetchAndProcessRelevantIntakesForCatchup();
    } else {
      console.log(
        "[MedicationReminderService] Tab became visible, but reminders are not active for this user type. Skipping catch-up."
      );
    }
  } else {
    console.log("[MedicationReminderService] Tab became hidden.");
    // Optionally, one could consider clearing some non-critical interval timers here
    // to save resources, but `processIntake` on visible should re-establish them.
    // For now, we rely on `processIntake` during catch-up.
  }
}

export function initializeMedicationReminders(
  currentUser: AuthUser
): () => void {
  if (isServiceInitialized) {
    console.warn(
      "[MedicationReminderService] Service already initialized! Cleaning up before reinitializing."
    );
    // Clean up existing listeners and timers to avoid duplicates
    allListeners.forEach((unsub) => unsub());
    allListeners.length = 0;
    activeTimers.forEach((_, key) => clearTimersForIntake(key));
    initialDuringSmsSentMap.clear();
    smsCooldowns.clear();
    lastProcessedTimestamps.clear();
  }

  console.log(
    "[MedicationReminderService] Initializing for user:",
    currentUser.uid,
    "Type:",
    currentUser.userType
  );

  isServiceInitialized = true;
  currentServiceUserType = currentUser.userType; // Store user type

  // Modified logic for fetching and setting up listeners
  async function fetchAndSetupForUser() {
    if (
      currentUser.userType === "healthcare_worker" ||
      currentUser.userType === "admin"
    ) {
      console.log(
        `[MedicationReminderService] User type is ${currentUser.userType}. Setting up listener for all pending intakes.`
      );
      setupListenerForAllPendingIntakes(); // Directly listen to all pending intakes
    } else {
      console.log(
        "[MedicationReminderService] User is not a healthcare worker or admin. Client-side reminders not activated for this user type."
      );
    }
  }

  fetchAndSetupForUser();

  // Add visibility change listener only if reminders are relevant for the user type
  if (
    currentUser.userType === "healthcare_worker" ||
    currentUser.userType === "admin"
  ) {
    document.addEventListener("visibilitychange", handleVisibilityChange);
    console.log(
      "[MedicationReminderService] Visibility change listener added."
    );
  }

  return () => {
    console.log(
      "[MedicationReminderService] Cleaning up all listeners and timers."
    );
    allListeners.forEach((unsub) => unsub());
    allListeners.length = 0;
    activeTimers.forEach((_, key) => clearTimersForIntake(key));
    initialDuringSmsSentMap.clear();
    smsCooldowns.clear();
    lastProcessedTimestamps.clear();
    isServiceInitialized = false;
    activeListenerCount = 0;
    currentServiceUserType = null; // Reset user type

    // Remove visibility change listener
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    console.log(
      "[MedicationReminderService] Visibility change listener removed."
    );
  };
}

// NOTE: This client-side approach has significant limitations:
// 1. Reminders only work if the app is open and active in the user's browser.
// 2. Exposing SMS API keys (even via VITE_ env vars) in client-side code is a security risk.
// 3. Browser may throttle or stop timers if the tab is inactive or the browser is in the background.
//    The visibilitychange handler implemented above is an attempt to mitigate this.
// 4. Managing a large number of patients/intakes and their timers client-side can be resource-intensive.
// A backend solution (e.g., Cloud Functions) is strongly recommended for a reliable reminder system.
