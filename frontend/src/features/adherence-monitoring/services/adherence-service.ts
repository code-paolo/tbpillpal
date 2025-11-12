import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  orderBy,
  limit as firestoreLimit,
  getDoc,
  DocumentReference,
  Timestamp,
  DocumentData,
  getFirestore,
  startAfter,
  QueryConstraint,
  DocumentSnapshot,
  deleteField,
} from "firebase/firestore";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  MedicationIntakeForReview,
  UpdateAdherenceStatusPayload,
  MedicationIntakePending,
  MedicationIntakeCompleted,
} from "../adherence-types";
import { AuthUser } from "@/features/auth/auth-provider"; // For CurrentUserForService base
import { format } from "date-fns";
import { rankService } from "@/features/rank/rank-service"; // Added import
import { sendSms } from "@/services/sms-service";
import { patientNotificationService } from "@/services/patient-notification-service";
import {
  intakeReviewedCompletedMessage,
  intakeReviewedInvalidMessage,
} from "@/services/sms-fixed-messages/messages";

// Type for the user object expected by getMedicationIntakesForReview
interface CurrentUserForService extends AuthUser {
  facility_ref?: DocumentReference | null;
}

interface PaginatedResponse<T> {
  data: T[];
  nextPageCursor: DocumentSnapshot<DocumentData> | null;
}

// Updated getPatientDetails function
async function getPatientDetails(patientRef: DocumentReference): Promise<{
  patient_id: string;
  patient_name: string; // Will be constructed from user_ref
  tb_code: string; // From patient document
  contact_number?: string; // From user_ref document
  facility_id?: string;
  facility_name?: string;
  facility_ref_path?: string;
} | null> {
  const patientSnap = await getDoc(patientRef);
  if (!patientSnap.exists()) {
    console.warn(
      `[getPatientDetails] Patient document not found for ref: ${patientRef.path}`
    );
    return null;
  }

  const patientData = patientSnap.data();
  const tb_code = patientData.tb_code || "N/A"; // Get tb_code from patient document

  let patient_name = "Unknown Patient";
  let contact_number: string | undefined;

  // Check if user_ref exists and is a DocumentReference
  if (
    patientData.user_ref &&
    patientData.user_ref instanceof DocumentReference
  ) {
    try {
      const userSnap = await getDoc(patientData.user_ref as DocumentReference);
      if (userSnap.exists()) {
        const userData = userSnap.data();
        const { first_name, middle_name, last_name, suffix } = userData;

        // Construct full name
        const nameParts: string[] = [];
        if (first_name) nameParts.push(first_name);
        if (middle_name) nameParts.push(middle_name);
        if (last_name) nameParts.push(last_name);
        patient_name = nameParts.join(" ").trim();
        if (suffix) patient_name += `, ${suffix}`;
        if (!patient_name) patient_name = "Name N/A"; // Fallback if all parts are empty

        contact_number = userData.contact_number;
        console.log(
          `[getPatientDetails] Successfully fetched user details for patient ${patientSnap.id}: Name - ${patient_name}, Contact - ${contact_number}`
        );
      } else {
        console.warn(
          `[getPatientDetails] User document not found for user_ref: ${patientData.user_ref.path} (associated with patient ${patientSnap.id})`
        );
        patient_name = "User Record N/A";
      }
    } catch (error) {
      console.error(
        `[getPatientDetails] Error fetching user document for user_ref ${patientData.user_ref.path}:`,
        error
      );
      patient_name = "Error Fetching Name";
    }
  } else {
    console.warn(
      `[getPatientDetails] user_ref not found or invalid on patient document ${patientSnap.id}. Using fallback name.`
    );
    // Fallback if user_ref is missing or invalid - try to get name from patientData if available
    patient_name =
      `${patientData.first_name || ""} ${patientData.last_name || ""}`.trim() ||
      "Patient Name N/A (no user_ref)";
    contact_number = patientData.contact_number; // Fallback contact
  }

  let facility_id: string | undefined;
  let facility_name: string | undefined;
  let facility_ref_path: string | undefined;

  if (
    patientData.facility_ref &&
    patientData.facility_ref instanceof DocumentReference
  ) {
    const facilitySnap = await getDoc(patientData.facility_ref);
    if (facilitySnap.exists()) {
      facility_id = facilitySnap.id;
      facility_name = facilitySnap.data()?.name;
      facility_ref_path = patientData.facility_ref.path;
    }
  }

  return {
    patient_id: patientSnap.id,
    patient_name, // Name from user_ref document
    tb_code, // TB code from patient document
    contact_number, // Contact from user_ref document
    facility_id,
    facility_name,
    facility_ref_path,
  };
}

// Add this helper function at the top of the file
const setDateTo8AM = (date: Date): Date => {
  const newDate = new Date(date);
  newDate.setHours(8, 0, 0, 0); // Set to 8:00:00.000 AM
  return newDate;
};

// SIMPLIFIED QUERIES: Using date range approach like reminder-scheduler

// Helper function to convert any date-like value to a JavaScript Date
function toDate(date: any): Date {
  if (!date) return new Date();
  // If it's already a Date object, return it
  if (date instanceof Date) return date;
  // If it's a Firebase Timestamp with toDate method
  if (date && typeof date.toDate === "function") return date.toDate();
  // If it's a number (timestamp), convert to Date
  if (typeof date === "number") return new Date(date);
  // Otherwise try to parse it
  return new Date(date);
}

// Helper function for case-insensitive status matching
function matchesStatus(
  actualStatus: string | undefined | null,
  targetStatus: string
): boolean {
  if (!actualStatus) return false;
  const normalized = actualStatus.toLowerCase().trim().replace(/\s+/g, "");
  const target = targetStatus.toLowerCase();

  switch (target) {
    case "completed":
      return normalized === "completed" || normalized === "complete";
    case "pending":
      return normalized === "pending";
    case "for review":
    case "forreview":
      return (
        normalized === "forreview" ||
        normalized === "review" ||
        normalized === "for_review" ||
        normalized === "inreview" ||
        normalized === "waiting"
      );
    default:
      return normalized === target;
  }
}

export const adherenceService = {
  // Get intakes for review (uses intake_time)
  async getMedicationIntakesForReview(
    currentUser: CurrentUserForService,
    filterDate: Date | null,
    isAllTimeView: boolean,
    pageSize?: number,
    lastVisibleDoc?: DocumentSnapshot<DocumentData>
  ): Promise<PaginatedResponse<MedicationIntakeForReview>> {
    console.log(
      `[adherenceService][getMedicationIntakesForReview] Called with isAllTimeView: ${isAllTimeView}, filterDate: ${filterDate?.toISOString()}, pageSize: ${pageSize}`
    );

    const intakesRef = collection(db, COLLECTIONS.MEDICATION_INTAKES);
    const queryConstraints: QueryConstraint[] = [];

    if (isAllTimeView && pageSize) {
      queryConstraints.push(orderBy("intake_time", "desc"));
      queryConstraints.push(orderBy("created_at", "desc"));
      if (lastVisibleDoc) {
        queryConstraints.push(startAfter(lastVisibleDoc));
      }
      queryConstraints.push(firestoreLimit(pageSize));
    } else if (!isAllTimeView) {
      queryConstraints.push(firestoreLimit(500));
      queryConstraints.push(orderBy("intake_time", "desc"));
    } else {
      queryConstraints.push(firestoreLimit(pageSize || 500));
      queryConstraints.push(orderBy("intake_time", "desc"));
      queryConstraints.push(orderBy("created_at", "desc"));
    }

    const q = query(intakesRef, ...queryConstraints);
    const intakeSnapshots = await getDocs(q);
    console.log(
      `[adherenceService][getMedicationIntakesForReview] Firestore query returned ${intakeSnapshots.size} intakes.`
    );

    if (intakeSnapshots.empty) {
      return { data: [], nextPageCursor: null };
    }

    let docsToProcess = intakeSnapshots.docs;
    let nextPageCursor: DocumentSnapshot<DocumentData> | null = null;

    if (isAllTimeView && pageSize && intakeSnapshots.docs.length === pageSize) {
      nextPageCursor = intakeSnapshots.docs[intakeSnapshots.docs.length - 1];
    }

    if (!isAllTimeView && filterDate) {
      const jsFilterDateStart = new Date(filterDate);
      jsFilterDateStart.setHours(0, 0, 0, 0);
      const jsFilterDateEnd = new Date(filterDate);
      jsFilterDateEnd.setHours(23, 59, 59, 999);
      docsToProcess = docsToProcess.filter((doc) => {
        const data = doc.data();
        if (!data.intake_time) return false;
        const intakeDate = toDate(data.intake_time);
        return intakeDate >= jsFilterDateStart && intakeDate <= jsFilterDateEnd;
      });
      console.log(
        `[adherenceService][getMedicationIntakesForReview] JS date filtering: ${
          docsToProcess.length
        } intakes for ${format(filterDate, "yyyy-MM-dd")}`
      );
    }

    const intakesForReview: MedicationIntakeForReview[] = [];
    for (const intakeDoc of docsToProcess) {
      const intakeData = intakeDoc.data();
      const intakeId = intakeDoc.id;
      console.log(
        `[adherenceService][getMedicationIntakesForReview] Processing doc ID: ${intakeId}`
      );

      const adherenceStatus = intakeData.adherence_status;
      const status = intakeData.status;

      // Check if this intake should be in the "For Review" category
      const isForReview =
        matchesStatus(adherenceStatus, "for review") ||
        matchesStatus(status, "for review") ||
        // Include intakes with video_url that aren't completed or pending
        (intakeData.video_url &&
          !matchesStatus(adherenceStatus, "completed") &&
          !matchesStatus(status, "completed") &&
          !matchesStatus(adherenceStatus, "pending") &&
          !matchesStatus(status, "pending"));

      if (!isForReview) {
        console.log(
          `[adherenceService][getMedicationIntakesForReview] Skipping doc ID: ${intakeId} - not in "For Review" status.`
        );
        continue;
      }

      console.log(
        `[adherenceService][getMedicationIntakesForReview] Doc ID: ${intakeId} passed status check. Fetching patient details.`
      );
      const patientDetails = intakeData.patient_ref
        ? await getPatientDetails(intakeData.patient_ref)
        : null;

      if (!patientDetails) {
        console.warn(
          `[adherenceService][getMedicationIntakesForReview] Patient details not found for intake ${intakeId}, skipping.`
        );
        continue;
      }
      console.log(
        `[adherenceService][getMedicationIntakesForReview] Doc ID: ${intakeId}, Patient Details found: TB Code ${patientDetails.tb_code}, Patient Facility Path: ${patientDetails.facility_ref_path}`
      );

      // Facility filtering REMOVED
      console.log(
        `[adherenceService][getMedicationIntakesForReview] Doc ID: ${intakeId}, Facility filter was REMOVED. Proceeding to add.`
      );

      intakesForReview.push({
        id: intakeId,
        patient_id: patientDetails.patient_id,
        patient_name: patientDetails.patient_name,
        tb_code: patientDetails.tb_code || intakeData.tb_code,
        medication_name: intakeData.medication_name,
        intake_time: intakeData.intake_time, // Timestamp
        video_url: intakeData.video_url,
        adherence_status: "For Review", // Explicitly set
        submitted_at: intakeData.created_at || intakeData.intake_time, // Timestamp
        facility_id: patientDetails.facility_id, // Still useful for display, just not filtering
        facility_name: patientDetails.facility_name, // Still useful for display
      });
      console.log(
        `[adherenceService][getMedicationIntakesForReview] Added doc ID: ${intakeId} to intakesForReview list.`
      );
    }

    console.log(
      `[adherenceService][getMedicationIntakesForReview] Processed ${intakesForReview.length} intakes for review.`
    );
    return { data: intakesForReview, nextPageCursor };
  },

  // Get pending intakes
  async getPendingIntakes(
    currentUser: CurrentUserForService,
    filterDate: Date | null,
    isAllTimeView: boolean,
    pageSize?: number,
    lastVisibleDoc?: DocumentSnapshot<DocumentData>
  ): Promise<PaginatedResponse<MedicationIntakePending>> {
    console.log(
      `[adherenceService][getPendingIntakes] Called with isAllTimeView: ${isAllTimeView}, filterDate: ${filterDate?.toISOString()}, pageSize: ${pageSize}`
    );

    const intakesRef = collection(db, COLLECTIONS.MEDICATION_INTAKES);
    const queryConstraints: QueryConstraint[] = [];

    if (isAllTimeView && pageSize) {
      queryConstraints.push(orderBy("intake_time", "desc"));
      queryConstraints.push(orderBy("created_at", "desc"));
      if (lastVisibleDoc) {
        queryConstraints.push(startAfter(lastVisibleDoc));
      }
      queryConstraints.push(firestoreLimit(pageSize));
    } else if (!isAllTimeView) {
      queryConstraints.push(firestoreLimit(500));
      queryConstraints.push(orderBy("intake_time", "desc"));
    } else {
      queryConstraints.push(firestoreLimit(pageSize || 500));
      queryConstraints.push(orderBy("intake_time", "desc"));
      queryConstraints.push(orderBy("created_at", "desc"));
    }

    const q = query(intakesRef, ...queryConstraints);
    const intakeSnapshots = await getDocs(q);
    console.log(
      `[adherenceService][getPendingIntakes] Firestore query returned ${intakeSnapshots.size} intakes.`
    );

    if (intakeSnapshots.empty) {
      return { data: [], nextPageCursor: null };
    }

    let docsToProcess = intakeSnapshots.docs;
    let nextPageCursor: DocumentSnapshot<DocumentData> | null = null;

    if (isAllTimeView && pageSize && intakeSnapshots.docs.length === pageSize) {
      nextPageCursor = intakeSnapshots.docs[intakeSnapshots.docs.length - 1];
    }

    if (!isAllTimeView && filterDate) {
      const jsFilterDateStart = new Date(filterDate);
      jsFilterDateStart.setHours(0, 0, 0, 0);
      const jsFilterDateEnd = new Date(filterDate);
      jsFilterDateEnd.setHours(23, 59, 59, 999);
      docsToProcess = docsToProcess.filter((doc) => {
        const data = doc.data();
        if (!data.intake_time) return false;
        const intakeDate = toDate(data.intake_time);
        return intakeDate >= jsFilterDateStart && intakeDate <= jsFilterDateEnd;
      });
      console.log(
        `[adherenceService][getPendingIntakes] JS date filtering: ${
          docsToProcess.length
        } intakes for ${format(filterDate, "yyyy-MM-dd")}`
      );
    }

    const pendingIntakes: MedicationIntakePending[] = [];
    for (const intakeDoc of docsToProcess) {
      const intakeData = intakeDoc.data();
      const intakeId = intakeDoc.id;
      console.log(
        `[adherenceService][getPendingIntakes] Processing doc ID: ${intakeId}`
      );

      const adherenceStatus = intakeData.adherence_status;
      const status = intakeData.status;

      // Check if this intake should be in the "Pending" category
      const isPending =
        (matchesStatus(adherenceStatus, "pending") ||
          matchesStatus(status, "pending") ||
          (!adherenceStatus && !status)) && // No status means pending
        // Make sure it's not in other categories
        !matchesStatus(adherenceStatus, "completed") &&
        !matchesStatus(status, "completed") &&
        !matchesStatus(adherenceStatus, "for review") &&
        !matchesStatus(status, "for review");

      if (!isPending) {
        console.log(
          `[adherenceService][getPendingIntakes] Skipping doc ID: ${intakeId} - not in "Pending" status.`
        );
        continue;
      }

      console.log(
        `[adherenceService][getPendingIntakes] Doc ID: ${intakeId} passed status check. Fetching patient details.`
      );
      const patientDetails = intakeData.patient_ref
        ? await getPatientDetails(intakeData.patient_ref)
        : null;

      if (!patientDetails) {
        console.warn(
          `[adherenceService][getPendingIntakes] Patient details not found for intake ${intakeId}, skipping.`
        );
        continue;
      }
      console.log(
        `[adherenceService][getPendingIntakes] Doc ID: ${intakeId}, Patient Details found: TB Code ${patientDetails.tb_code}, Patient Facility Path: ${patientDetails.facility_ref_path}`
      );

      // Facility filtering REMOVED
      console.log(
        `[adherenceService][getPendingIntakes] Doc ID: ${intakeId}, Facility filter was REMOVED. Proceeding to add.`
      );

      pendingIntakes.push({
        id: intakeId,
        patient_id: patientDetails.patient_id,
        patient_name: patientDetails.patient_name,
        tb_code: patientDetails.tb_code || intakeData.tb_code,
        contact_number: patientDetails.contact_number,
        medication_name: intakeData.medication_name,
        expected_intake_time: intakeData.intake_time,
        adherence_status: "Pending",
      });
      console.log(
        `[adherenceService][getPendingIntakes] Added doc ID: ${intakeId} to pendingIntakes list.`
      );
    }
    console.log(
      `[adherenceService][getPendingIntakes] Processed ${pendingIntakes.length} pending intakes.`
    );
    return { data: pendingIntakes, nextPageCursor };
  },

  // Get completed intakes
  async getCompletedIntakes(
    currentUser: CurrentUserForService,
    filterDate: Date | null,
    isAllTimeView: boolean,
    pageSize?: number,
    lastVisibleDoc?: DocumentSnapshot<DocumentData>
  ): Promise<PaginatedResponse<MedicationIntakeCompleted>> {
    console.log(
      `[adherenceService][getCompletedIntakes] Called with isAllTimeView: ${isAllTimeView}, filterDate: ${filterDate?.toISOString()}, pageSize: ${pageSize}`
    );
    const intakesRef = collection(db, COLLECTIONS.MEDICATION_INTAKES);
    const queryConstraints: QueryConstraint[] = [];

    // Define order by fields, completed_at takes precedence if available.
    // Using intake_time and created_at for robust ordering if completed_at is missing or for tie-breaking.
    const primarySortField = "completed_at"; // Preferred field for completed items
    const secondarySortField = "intake_time";
    const tertiarySortField = "created_at";

    if (isAllTimeView && pageSize) {
      queryConstraints.push(orderBy(primarySortField, "desc"));
      queryConstraints.push(orderBy(secondarySortField, "desc"));
      queryConstraints.push(orderBy(tertiarySortField, "desc"));
      if (lastVisibleDoc) {
        queryConstraints.push(startAfter(lastVisibleDoc));
      }
      queryConstraints.push(firestoreLimit(pageSize));
    } else if (!isAllTimeView) {
      queryConstraints.push(firestoreLimit(500));
      queryConstraints.push(orderBy(secondarySortField, "desc")); // intake_time for date filtering
    } else {
      queryConstraints.push(firestoreLimit(pageSize || 500));
      queryConstraints.push(orderBy(primarySortField, "desc"));
      queryConstraints.push(orderBy(secondarySortField, "desc"));
      queryConstraints.push(orderBy(tertiarySortField, "desc"));
    }

    const q = query(intakesRef, ...queryConstraints);
    const intakeSnapshots = await getDocs(q);
    console.log(
      `[adherenceService][getCompletedIntakes] Firestore query returned ${intakeSnapshots.size} intakes.`
    );

    if (intakeSnapshots.empty) {
      return { data: [], nextPageCursor: null };
    }

    let docsToProcess = intakeSnapshots.docs;
    let nextPageCursor: DocumentSnapshot<DocumentData> | null = null;

    if (isAllTimeView && pageSize && intakeSnapshots.docs.length === pageSize) {
      nextPageCursor = intakeSnapshots.docs[intakeSnapshots.docs.length - 1];
    }

    if (!isAllTimeView && filterDate) {
      const jsFilterDateStart = new Date(filterDate);
      jsFilterDateStart.setHours(0, 0, 0, 0);
      const jsFilterDateEnd = new Date(filterDate);
      jsFilterDateEnd.setHours(23, 59, 59, 999);
      docsToProcess = docsToProcess.filter((doc) => {
        const data = doc.data();
        // For completed, the primary date association might be intake_time or completed_at.
        // Sticking with intake_time for consistency with other filters for date-specific view.
        if (!data.intake_time) return false;
        const intakeDate = toDate(data.intake_time);
        return intakeDate >= jsFilterDateStart && intakeDate <= jsFilterDateEnd;
      });
      console.log(
        `[adherenceService][getCompletedIntakes] JS date filtering: ${
          docsToProcess.length
        } intakes for ${format(filterDate, "yyyy-MM-dd")}`
      );
    }

    const completedIntakes: MedicationIntakeCompleted[] = [];
    for (const intakeDoc of docsToProcess) {
      const intakeData = intakeDoc.data();
      const intakeId = intakeDoc.id;
      console.log(
        `[adherenceService][getCompletedIntakes] Processing doc ID: ${intakeId}`
      );

      const adherenceStatus = intakeData.adherence_status;
      const status = intakeData.status;

      // Check if this intake should be in the "Completed" category
      const isCompleted =
        (matchesStatus(adherenceStatus, "completed") ||
          matchesStatus(status, "completed") ||
          (intakeData.completed_at !== undefined &&
            intakeData.completed_at !== null)) &&
        // Make sure it's not in other categories
        !matchesStatus(adherenceStatus, "pending") &&
        !matchesStatus(status, "pending") &&
        !matchesStatus(adherenceStatus, "for review") &&
        !matchesStatus(status, "for review");

      if (!isCompleted) {
        console.log(
          `[adherenceService][getCompletedIntakes] Skipping doc ID: ${intakeId} - not in "Completed" status.`
        );
        continue;
      }

      console.log(
        `[adherenceService][getCompletedIntakes] Doc ID: ${intakeId} passed status check. Fetching patient details.`
      );
      const patientDetails = intakeData.patient_ref
        ? await getPatientDetails(intakeData.patient_ref)
        : null;

      if (!patientDetails) {
        console.warn(
          `[adherenceService][getCompletedIntakes] Patient details not found for intake ${intakeId}, skipping.`
        );
        continue;
      }
      console.log(
        `[adherenceService][getCompletedIntakes] Doc ID: ${intakeId}, Patient Details found: TB Code ${patientDetails.tb_code}, Patient Facility Path: ${patientDetails.facility_ref_path}`
      );

      console.log(
        `[adherenceService][getCompletedIntakes] Doc ID: ${intakeId}, Facility filter was REMOVED. Proceeding to add.`
      );

      console.log(
        `[adherenceService][getCompletedIntakes] Adding doc ID: ${intakeId} to completedIntakes list.`
      );
      const completedAtTimestamp =
        intakeData.completed_at || // Prefer completed_at if available
        intakeData.completion_date || // Fallback to completion_date
        intakeData.updated_at || // Then updated_at
        intakeData.intake_time; // Finally intake_time

      completedIntakes.push({
        id: intakeId,
        patient_id: patientDetails.patient_id,
        patient_name: patientDetails.patient_name,
        tb_code: patientDetails.tb_code || intakeData.tb_code,
        medication_name: intakeData.medication_name,
        completed_at: completedAtTimestamp,
        adherence_status: "Completed",
        reviewed_by: intakeData.last_reviewed_by?.id || undefined,
      });
    }
    console.log(
      `[adherenceService][getCompletedIntakes] Processed ${completedIntakes.length} completed intakes.`
    );
    return { data: completedIntakes, nextPageCursor };
  },

  async updateIntakeStatus(
    payload: UpdateAdherenceStatusPayload
  ): Promise<void> {
    const intakeRef = doc(db, COLLECTIONS.MEDICATION_INTAKES, payload.intakeId);
    const updateData: { [key: string]: any } = {
      adherence_status: payload.newStatus,
      last_reviewed_by: doc(db, COLLECTIONS.USERS, payload.reviewerId),
      review_notes: payload.reviewNotes || null,
      updated_at: Timestamp.now(),
      status: deleteField(),
    };

    if (payload.newStatus === "Completed") {
      updateData.completed_at = Timestamp.now();
    } else {
      updateData.completed_at = null;
    }

    await updateDoc(intakeRef, updateData);

    // Fetch intake data again for notifications and XP
    const intakeDocSnap = await getDoc(intakeRef);
    if (!intakeDocSnap.exists()) {
      console.error(
        `Intake document ${payload.intakeId} not found after update. Skipping notifications and XP.`
      );
      return;
    }
    const intakeData = intakeDocSnap.data();
    if (!intakeData || !intakeData.patient_ref) {
      console.error(
        `Patient reference not found on intake ${payload.intakeId} after update. Skipping notifications and XP. Intake data:`,
        intakeData
      );
      return;
    }

    const patientRef = intakeData.patient_ref as DocumentReference;
    const patientId = patientRef.id;

    // If successfully updated to "Completed", add experience
    if (payload.newStatus === "Completed") {
      try {
        await rankService.addPatientExperience(
          patientId,
          25, // Award 25 XP for verified completion
          "Medication intake completed and verified"
        );
        console.log(
          `Successfully added 25 XP to patient ${patientId} for completed intake ${payload.intakeId}`
        );
      } catch (error) {
        console.error(
          `Error adding experience points for intake ${payload.intakeId} to patient ${patientId}:`,
          error
        );
      }
    }

    // Send Notifications (SMS and In-App)
    try {
      const patientDetails = await getPatientDetails(patientRef);
      if (!patientDetails) {
        console.error(
          `Failed to get patient details for ${patientId}. Skipping notifications.`
        );
        return;
      }

      const {
        patient_name: patientName,
        contact_number: contactNumber,
        tb_code: tbCode,
      } = patientDetails;
      const medicationName = intakeData.medication_name || "your medication";
      const intakeDate = intakeData.intake_time
        ? (intakeData.intake_time as Timestamp).toDate()
        : new Date();
      const reviewNotes = payload.reviewNotes;

      let smsMessage: string | undefined;
      let notificationType: string | undefined;
      let notificationMsg: string | undefined;

      if (payload.newStatus === "Completed") {
        smsMessage = intakeReviewedCompletedMessage(
          patientName,
          medicationName,
          intakeDate
        );
        notificationType = "INTAKE_COMPLETED";
        notificationMsg = `Your medication intake for ${medicationName} on ${format(
          intakeDate,
          "MMM d"
        )} was approved. Well done!`;
      } else if (payload.newStatus === "Invalid") {
        smsMessage = intakeReviewedInvalidMessage(
          patientName,
          medicationName,
          intakeDate,
          reviewNotes
        );
        notificationType = "INTAKE_INVALID";
        notificationMsg = `Your medication intake for ${medicationName} on ${format(
          intakeDate,
          "MMM d"
        )} was marked invalid. Notes: ${reviewNotes || "No notes."}`;
      }

      // Send SMS if contact number and message exist
      if (contactNumber && smsMessage) {
        try {
          await sendSms({ recipients: [contactNumber], message: smsMessage });
          console.log(
            `SMS notification sent to ${contactNumber} for intake ${payload.intakeId} status ${payload.newStatus}.`
          );
        } catch (smsError) {
          console.error(
            `Failed to send SMS notification for intake ${payload.intakeId} to ${contactNumber}:`,
            smsError
          );
        }
      } else if (smsMessage) {
        console.warn(
          `No contact number for patient ${patientId}, skipping SMS for intake ${payload.intakeId}.`
        );
      }

      // Create In-App Notification
      if (notificationType && notificationMsg) {
        try {
          await patientNotificationService.createPatientNotification({
            patient_ref: patientRef,
            tb_code: tbCode,
            notification_type: notificationType,
            notification_msg: notificationMsg,
            trigger_source: "adherence-monitoring",
            notification_isRead: false,
          });
          console.log(
            `In-app notification created for intake ${payload.intakeId} status ${payload.newStatus}.`
          );
        } catch (inAppNotificationError) {
          console.error(
            `Failed to create in-app notification for intake ${payload.intakeId}:`,
            inAppNotificationError
          );
        }
      }
    } catch (notificationError) {
      console.error(
        `General error during notification process for intake ${payload.intakeId}:`,
        notificationError
      );
      // The primary operation (status update and XP) succeeded, so not re-throwing.
    }

    // Update status of related reminder(s)
    if (payload.newStatus === "Completed" || payload.newStatus === "Invalid") {
      try {
        const remindersRef = collection(db, COLLECTIONS.REMINDERS);
        const medicationIntakeDocRef = doc(
          db,
          COLLECTIONS.MEDICATION_INTAKES,
          payload.intakeId
        );

        const qReminders = query(
          remindersRef,
          where("medication_intake_ref", "==", medicationIntakeDocRef)
        );

        const reminderSnapshots = await getDocs(qReminders);

        if (reminderSnapshots.empty) {
          console.log(
            `No reminders found linked to intake ${payload.intakeId} for status update.`
          );
        } else {
          for (const reminderDoc of reminderSnapshots.docs) {
            const reminderDocRef = doc(
              db,
              COLLECTIONS.REMINDERS,
              reminderDoc.id
            );
            await updateDoc(reminderDocRef, {
              status: payload.newStatus, // Set reminder status to 'Completed' or 'Invalid'
              updated_at: Timestamp.now(),
            });
            console.log(
              `Updated reminder ${reminderDoc.id} status to ${payload.newStatus} for intake ${payload.intakeId}.`
            );
          }
        }
      } catch (reminderUpdateError) {
        console.error(
          `Error updating reminder status for intake ${payload.intakeId}:`,
          reminderUpdateError
        );
        // Do not re-throw, as primary operations succeeded.
      }
    }
  },
};
