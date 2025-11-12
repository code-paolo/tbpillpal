import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  addDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  orderBy,
  deleteDoc,
  DocumentReference,
  DocumentData,
  writeBatch,
  WriteBatch,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  Reminder,
  ReminderStatus,
  ReminderType,
  ReminderPriority,
  BaseEntity,
} from "../../common/types/models";

export type { Reminder, ReminderStatus, ReminderType, ReminderPriority };

/**
 * Optimized class for interacting with reminders in Firestore
 * Caching is handled by React Query at the hook level
 */
export class ReminderService {
  private remindersCollection = collection(db, COLLECTIONS.REMINDERS);
  private patientTimelineCollection = collection(
    db,
    COLLECTIONS.PATIENT_TIMELINE
  );

  // Ultra-fast request batching for multiple operations
  private batchQueue: Array<() => Promise<any>> = [];
  private batchTimeout: NodeJS.Timeout | null = null;

  // Batch multiple requests for ultra-fast performance
  private batchRequest<T>(operation: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.batchQueue.push(async () => {
        try {
          const result = await operation();
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });

      // Process batch after 10ms or when queue reaches 5 operations
      if (this.batchQueue.length >= 5 || !this.batchTimeout) {
        if (this.batchTimeout) {
          clearTimeout(this.batchTimeout);
        }

        this.batchTimeout = setTimeout(() => {
          this.processBatch();
        }, 10);
      }
    });
  }

  private async processBatch() {
    const operations = [...this.batchQueue];
    this.batchQueue = [];
    this.batchTimeout = null;

    // Execute all operations in parallel for maximum speed
    await Promise.allSettled(operations.map((op) => op()));
  }

  /**
   * Get all reminders - Ultra-fast with optimized Firestore query
   */
  async getAllReminders(): Promise<Reminder[]> {
    try {
      const remindersRef = collection(db, COLLECTIONS.REMINDERS);
      // Optimized query with limit for faster initial load
      const q = query(
        remindersRef,
        orderBy("due_date", "asc"),
        limit(100) // Limit initial load for speed, pagination can load more
      );
      const querySnapshot = await getDocs(q);

      // Optimized mapping with minimal object creation
      const reminders: Reminder[] = [];
      querySnapshot.docs.forEach((doc) => {
        const data = doc.data();
        reminders.push({
          id: doc.id,
          ...data,
        } as Reminder);
      });

      return reminders;
    } catch (error) {
      console.error("Error getting reminders:", error);
      throw new Error("Failed to get reminders");
    }
  }

  /**
   * Get pending reminders by TB code
   */
  async getPendingRemindersByTbCode(tbCode: string): Promise<Reminder[]> {
    try {
      const remindersRef = collection(db, COLLECTIONS.REMINDERS);
      const q = query(
        remindersRef,
        where("tb_code", "==", tbCode),
        where("status", "==", "Pending" as ReminderStatus),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as Reminder)
      );
    } catch (error) {
      console.error("Error getting pending reminders:", error);
      throw new Error("Failed to get pending reminders");
    }
  }

  /**
   * Get a reminder by ID
   */
  async getReminderById(id: string): Promise<Reminder> {
    try {
      const reminderDoc = await getDoc(doc(db, COLLECTIONS.REMINDERS, id));
      if (!reminderDoc.exists()) {
        throw new Error("Reminder not found");
      }
      return {
        id: reminderDoc.id,
        ...reminderDoc.data(),
      } as Reminder;
    } catch (error) {
      console.error("Error getting reminder:", error);
      throw new Error("Failed to get reminder");
    }
  }

  /**
   * Create a new reminder
   * Omit BaseEntity fields (id, created_at, updated_at) plus specific optional fields
   * from models.ts Reminder that are set by system or are truly optional.
   */
  async createReminder(
    reminderData: Omit<
      Reminder,
      | keyof BaseEntity
      | "sent_at"
      | "acknowledged_at"
      | "completed_at"
      | "message"
      | "notes"
      | "repeat_interval"
      | "screening_ref"
      | "monthly_checkup_ref"
      | "medication_intake_ref"
      | "treatment_plan_ref"
      | "treatment_phase_ref"
      | "medication_refill_ref"
      | "lab_result_ref"
    > &
      Partial<
        Pick<
          Reminder,
          | "message"
          | "notes"
          | "repeat_interval"
          | "screening_ref"
          | "monthly_checkup_ref"
          | "medication_intake_ref"
          | "treatment_plan_ref"
          | "treatment_phase_ref"
          | "medication_refill_ref"
          | "lab_result_ref"
          | "linked_table"
          | "linked_id"
        >
      >,
    batch?: WriteBatch
  ): Promise<string> {
    const dataToSave: Omit<Reminder, "id" | "created_at" | "updated_at"> & {
      created_at: Timestamp;
      updated_at: Timestamp;
    } = {
      patient_ref: reminderData.patient_ref,
      tb_code: reminderData.tb_code,
      reminder_type: reminderData.reminder_type,
      due_date: reminderData.due_date,
      status: reminderData.status || ("Pending" as ReminderStatus),
      priority: reminderData.priority || ("Normal" as ReminderPriority),
      ...(reminderData.message && { message: reminderData.message }),
      ...(reminderData.notes && { notes: reminderData.notes }),
      ...(reminderData.repeat_interval && {
        repeat_interval: reminderData.repeat_interval,
      }),
      ...(reminderData.screening_ref && {
        screening_ref: reminderData.screening_ref,
      }),
      ...(reminderData.monthly_checkup_ref && {
        monthly_checkup_ref: reminderData.monthly_checkup_ref,
      }),
      ...(reminderData.medication_intake_ref && {
        medication_intake_ref: reminderData.medication_intake_ref,
      }),
      ...(reminderData.treatment_plan_ref && {
        treatment_plan_ref: reminderData.treatment_plan_ref,
      }),
      ...(reminderData.treatment_phase_ref && {
        treatment_phase_ref: reminderData.treatment_phase_ref,
      }),
      ...(reminderData.medication_refill_ref && {
        medication_refill_ref: reminderData.medication_refill_ref,
      }),
      ...(reminderData.lab_result_ref && {
        lab_result_ref: reminderData.lab_result_ref,
      }),
      ...(reminderData.linked_table && {
        linked_table: reminderData.linked_table,
      }),
      ...(reminderData.linked_id && { linked_id: reminderData.linked_id }),
      created_at: serverTimestamp() as Timestamp,
      updated_at: serverTimestamp() as Timestamp,
    };

    if (batch) {
      // If a batch is provided, add the operation to the batch
      const reminderDocRef = doc(this.remindersCollection);
      batch.set(reminderDocRef, dataToSave);
      return reminderDocRef.id;
    } else {
      // If no batch, create the document normally
      const docRef = await addDoc(this.remindersCollection, dataToSave);
      return docRef.id;
    }
  }

  /**
   * Update a reminder
   */
  async updateReminder(
    id: string,
    data: Partial<
      Omit<Reminder, "id" | "created_at" | "tb_code" | "patient_ref">
    >
  ): Promise<Reminder> {
    try {
      const reminderRef = doc(db, COLLECTIONS.REMINDERS, id);

      const updateData: Partial<Omit<Reminder, "id" | "created_at">> = {
        ...data,
        updated_at: serverTimestamp() as Timestamp,
      };

      await updateDoc(reminderRef, updateData);

      const updatedReminder = await this.getReminderById(id);

      if (data.status && updatedReminder.patient_ref) {
        const patientId = updatedReminder.patient_ref.id;
        const tbCode = updatedReminder.tb_code;

        await this.addToPatientTimeline(
          patientId,
          tbCode,
          `Reminder ${data.status.toLowerCase()}: ${
            updatedReminder.reminder_type
          }`
        );
      }

      return updatedReminder;
    } catch (error) {
      console.error("Error updating reminder:", error);
      throw new Error("Failed to update reminder");
    }
  }

  /**
   * Schedule medication reminders
   */
  async scheduleMedicationReminders(
    patientRef: DocumentReference,
    tbCode: string,
    dueDate: Date,
    medicationIntakeRef: DocumentReference,
    notes?: string,
    priority: ReminderPriority = "Normal",
    batch?: WriteBatch
  ): Promise<string> {
    try {
      const reminderData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "Medication" as ReminderType,
        due_date: Timestamp.fromDate(dueDate),
        status: "Pending" as ReminderStatus,
        priority: priority,
        medication_intake_ref: medicationIntakeRef,
        notes: notes || "Remember to take your medication",
      };
      return this.createReminder(reminderData, batch);
    } catch (error) {
      console.error("Error scheduling medication reminders:", error);
      throw new Error("Failed to schedule medication reminders");
    }
  }

  /**
   * Schedule a monthly checkup reminder
   */
  async scheduleCheckupReminder(
    patientRef: DocumentReference,
    tbCode: string,
    dueDate: Date,
    monthlyCheckupRef: DocumentReference,
    notes?: string,
    priority: ReminderPriority = "Normal",
    batch?: WriteBatch
  ): Promise<string> {
    try {
      const reminderData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "MonthlyCheckup" as ReminderType,
        due_date: Timestamp.fromDate(dueDate),
        status: "Pending" as ReminderStatus,
        priority: priority,
        monthly_checkup_ref: monthlyCheckupRef,
        notes: notes || "Monthly checkup reminder",
      };
      return this.createReminder(reminderData, batch);
    } catch (error) {
      console.error("Error scheduling checkup reminder:", error);
      throw new Error("Failed to schedule checkup reminder");
    }
  }

  /**
   * Schedule a medication refill reminder
   */
  async schedulePillRefillReminder(
    patientRef: DocumentReference,
    tbCode: string,
    dueDate: Date,
    medicationRefillRef: DocumentReference,
    notes?: string,
    priority: ReminderPriority = "Normal",
    batch?: WriteBatch
  ): Promise<string> {
    try {
      const reminderData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        reminder_type: "PillRefill" as ReminderType,
        due_date: Timestamp.fromDate(dueDate),
        status: "Pending" as ReminderStatus,
        priority: priority,
        medication_refill_ref: medicationRefillRef,
        linked_table: COLLECTIONS.MEDICATION_REFILLS,
        linked_id: medicationRefillRef.id,
        notes: notes || "Medication refill reminder",
      };
      return this.createReminder(reminderData, batch);
    } catch (error) {
      console.error("Error scheduling pill refill reminder:", error);
      throw new Error("Failed to schedule pill refill reminder");
    }
  }

  /**
   * Mark reminder as completed
   */
  async markReminderAsCompleted(reminderId: string): Promise<Reminder> {
    try {
      return await this.updateReminder(reminderId, {
        status: "Completed" as ReminderStatus,
        completed_at: serverTimestamp() as Timestamp,
      });
    } catch (error) {
      console.error("Error marking reminder as completed:", error);
      throw new Error("Failed to mark reminder as completed");
    }
  }

  /**
   * Mark reminder as acknowledged by setting acknowledged_at timestamp
   */
  async markReminderAsAcknowledged(reminderId: string): Promise<Reminder> {
    try {
      return await this.updateReminder(reminderId, {
        acknowledged_at: serverTimestamp() as Timestamp,
      });
    } catch (error) {
      console.error("Error marking reminder as acknowledged:", error);
      throw new Error("Failed to mark reminder as acknowledged");
    }
  }

  /**
   * Cancel all pending or sent reminders for a given TB Code
   */
  async cancelAllPendingReminders(
    tbCode: string,
    cancellationReason: string = "No longer required"
  ): Promise<void> {
    try {
      const q = query(
        this.remindersCollection,
        where("tb_code", "==", tbCode),
        where("status", "in", ["Pending", "Sent"] as ReminderStatus[])
      );
      const querySnapshot = await getDocs(q);
      if (querySnapshot.empty) {
        console.log(
          `No pending or sent reminders found for TB code: ${tbCode}`
        );
        return;
      }

      const batch = writeBatch(db);
      let patientRefIdForTimeline: string | undefined;

      querySnapshot.forEach((docSnapshot) => {
        const reminderRef = doc(db, COLLECTIONS.REMINDERS, docSnapshot.id);
        const reminderData = docSnapshot.data() as Reminder;
        if (!patientRefIdForTimeline && reminderData.patient_ref) {
          patientRefIdForTimeline = reminderData.patient_ref.id;
        }
        const currentNotes = reminderData.notes || "";
        batch.update(reminderRef, {
          status: "Cancelled" as ReminderStatus,
          notes:
            `${currentNotes} Cancellation Reason: ${cancellationReason}`.trim(),
          updated_at: serverTimestamp() as Timestamp,
        });
      });

      await batch.commit();
      console.log(
        `Cancelled ${querySnapshot.size} reminders for TB code: ${tbCode}`
      );

      if (patientRefIdForTimeline) {
        await this.addToPatientTimeline(
          patientRefIdForTimeline,
          tbCode,
          `Cancelled ${querySnapshot.size} pending/sent reminders. Reason: ${cancellationReason}`
        );
      }
    } catch (error) {
      console.error("Error cancelling pending reminders:", error);
      throw new Error("Failed to cancel pending reminders");
    }
  }

  /**
   * Delete a reminder by ID
   */
  async deleteReminder(id: string): Promise<void> {
    try {
      const reminderRef = doc(db, COLLECTIONS.REMINDERS, id);
      const reminderDoc = await getDoc(reminderRef);
      if (!reminderDoc.exists()) {
        throw new Error("Reminder not found to delete");
      }
      const reminderData = reminderDoc.data() as Reminder;

      await deleteDoc(reminderRef);

      if (reminderData.patient_ref && reminderData.tb_code) {
        await this.addToPatientTimeline(
          reminderData.patient_ref.id,
          reminderData.tb_code,
          `Deleted reminder: ${reminderData.reminder_type} (ID: ${id})`
        );
      }
    } catch (error) {
      console.error("Error deleting reminder:", error);
      throw new Error("Failed to delete reminder");
    }
  }

  /**
   * Helper method to add events to patient timeline
   */
  private async addToPatientTimeline(
    patientId: string,
    tbCode: string,
    info: string
  ): Promise<void> {
    try {
      await addDoc(this.patientTimelineCollection, {
        patient_ref: doc(db, COLLECTIONS.PATIENTS, patientId),
        tb_code: tbCode,
        info: info,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error adding to patient timeline:", error);
    }
  }

  /**
   * Get reminders for a patient by patient ID
   */
  async getRemindersByPatientId(patientId: string): Promise<Reminder[]> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const remindersRef = collection(db, COLLECTIONS.REMINDERS);

      // Query to get all reminders for the patient, ordered by due_date
      const q = query(
        remindersRef,
        where("patient_ref", "==", patientRef),
        orderBy("due_date", "desc")
      );

      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return []; // Return empty array if no reminders found
      }

      const reminders = querySnapshot.docs.map((docSnapshot) => {
        const data = docSnapshot.data();
        // Ensure data is treated as DocumentData which is an object type
        return {
          id: docSnapshot.id,
          ...(data as DocumentData), // Correctly spread DocumentData
        } as Reminder;
      });

      return reminders;
    } catch (error) {
      console.error("Error getting reminders by patient ID:", error);
      throw error; // Re-throw the error to be handled by the caller
    }
  }

  /**
   * Get reminders by TB code
   */
  async getRemindersByTBCode(tbCode: string): Promise<Reminder[]> {
    try {
      const q = query(
        this.remindersCollection,
        where("tb_code", "==", tbCode),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as Reminder)
      );
    } catch (error) {
      console.error("Error getting reminders by TB code:", error);
      throw new Error("Failed to get reminders by TB code");
    }
  }

  /**
   * Get all pending reminders
   */
  async getPendingReminders(): Promise<Reminder[]> {
    try {
      const q = query(
        this.remindersCollection,
        where("status", "==", "Pending" as ReminderStatus),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Reminder)
      );
    } catch (error) {
      console.error("Error fetching pending reminders:", error);
      throw error;
    }
  }

  /**
   * Get reminders by patient using both patient ID and TB code
   */
  async getRemindersByPatient(
    patientId: string,
    tbCode: string
  ): Promise<Reminder[]> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const q = query(
        this.remindersCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as Reminder)
      );
    } catch (error) {
      console.error("Error getting reminders for patient:", error);
      throw new Error("Failed to get reminders for patient");
    }
  }

  /**
   * Get reminders by type
   */
  async getRemindersByType(type: ReminderType): Promise<Reminder[]> {
    try {
      const q = query(
        this.remindersCollection,
        where("reminder_type", "==", type),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Reminder)
      );
    } catch (error) {
      console.error("Error fetching reminders by type:", error);
      throw error;
    }
  }

  /**
   * Get reminders by status
   */
  async getRemindersByStatus(status: ReminderStatus): Promise<Reminder[]> {
    try {
      const q = query(
        this.remindersCollection,
        where("status", "==", status),
        orderBy("due_date", "asc")
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Reminder)
      );
    } catch (error) {
      console.error("Error fetching reminders by status:", error);
      throw error;
    }
  }

  /**
   * Update reminder status and related timestamps
   */
  async updateReminderStatus(
    reminderId: string,
    status: ReminderStatus,
    notes?: string
  ): Promise<void> {
    const updatePayload: Partial<
      Omit<Reminder, "id" | "created_at" | "patient_ref" | "tb_code">
    > = {
      status: status,
      updated_at: serverTimestamp() as Timestamp,
    };

    if (notes !== undefined) {
      updatePayload.notes = notes;
    }
    if (status === ("Sent" as ReminderStatus)) {
      updatePayload.sent_at = serverTimestamp() as Timestamp;
    }
    if (status === ("Completed" as ReminderStatus)) {
      updatePayload.completed_at = serverTimestamp() as Timestamp;
    }

    try {
      await this.updateReminder(reminderId, updatePayload);
    } catch (error) {
      console.error(
        `Error updating reminder ${reminderId} status to ${status}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Send notification for reminder (marks as Sent)
   */
  async sendReminderNotification(reminderId: string): Promise<Reminder> {
    try {
      return await this.updateReminder(reminderId, {
        status: "Sent" as ReminderStatus,
        sent_at: serverTimestamp() as Timestamp,
      });
    } catch (error) {
      console.error("Error sending reminder notification:", error);
      throw new Error("Failed to send reminder notification");
    }
  }

  /**
   * Mark all reminders as sent for a patient
   */
  async markAllRemindersAsSent(
    patientId: string,
    tbCode: string
  ): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const q = query(
        this.remindersCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("status", "==", "Pending" as ReminderStatus)
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) return;

      const batch = writeBatch(db);
      querySnapshot.forEach((docSnapshot) => {
        batch.update(docSnapshot.ref, {
          status: "Sent" as ReminderStatus,
          sent_at: serverTimestamp() as Timestamp,
          updated_at: serverTimestamp() as Timestamp,
        });
      });
      await batch.commit();
    } catch (error) {
      console.error("Error marking all reminders as sent:", error);
      throw new Error("Failed to mark all reminders as sent");
    }
  }

  /**
   * Complete all pending or sent reminders for a patient
   */
  async completeAllReminders(patientId: string, tbCode: string): Promise<void> {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const q = query(
        this.remindersCollection,
        where("patient_ref", "==", patientRef),
        where("tb_code", "==", tbCode),
        where("status", "in", ["Pending", "Sent"] as ReminderStatus[])
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) return;

      const batch = writeBatch(db);
      querySnapshot.forEach((docSnapshot) => {
        batch.update(docSnapshot.ref, {
          status: "Completed" as ReminderStatus,
          completed_at: serverTimestamp() as Timestamp,
          updated_at: serverTimestamp() as Timestamp,
        });
      });
      await batch.commit();
    } catch (error) {
      console.error("Error completing all reminders:", error);
      throw new Error("Failed to complete all reminders");
    }
  }

  /**
   * Get the linked entity for a reminder based on linked_table/linked_id or specific ref fields.
   */
  async getLinkedEntity(reminder: Reminder): Promise<DocumentData | null> {
    let linkedRefToFetch: DocumentReference | undefined;

    // Priority 1: Use linked_table and linked_id if both are present
    if (reminder.linked_table && reminder.linked_id) {
      try {
        // We trust reminder.linked_table is a valid collection path string here.
        // It should ideally be one of the constants from COLLECTIONS.
        linkedRefToFetch = doc(db, reminder.linked_table, reminder.linked_id);
      } catch (error) {
        console.error(
          `Error constructing doc ref from linked_table ('${reminder.linked_table}') and linked_id ('${reminder.linked_id}') for reminder ${reminder.id}:`,
          error
        );
        // If construction fails, linkedRefToFetch remains undefined, allowing fallback to specific refs.
      }
    }

    // Priority 2: Fallback to specific _ref fields if linkedRefToFetch is still undefined
    if (!linkedRefToFetch) {
      if (reminder.screening_ref) {
        linkedRefToFetch = reminder.screening_ref;
      } else if (reminder.monthly_checkup_ref) {
        linkedRefToFetch = reminder.monthly_checkup_ref;
      } else if (reminder.medication_intake_ref) {
        linkedRefToFetch = reminder.medication_intake_ref;
      } else if (reminder.treatment_plan_ref) {
        linkedRefToFetch = reminder.treatment_plan_ref;
      } else if (reminder.treatment_phase_ref) {
        linkedRefToFetch = reminder.treatment_phase_ref;
      } else if (reminder.medication_refill_ref) {
        // Ensure this is checked
        linkedRefToFetch = reminder.medication_refill_ref;
      }
    }

    // If a reference was determined, try to fetch the document
    if (linkedRefToFetch) {
      try {
        const docSnap = await getDoc(linkedRefToFetch);
        if (docSnap.exists()) {
          return { id: docSnap.id, ...docSnap.data() };
        }
        console.warn(
          `Linked entity document not found for reminder ${reminder.id} at path ${linkedRefToFetch.path}`
        );
        return null;
      } catch (error) {
        console.error(
          `Error fetching linked entity for reminder ${reminder.id} via ref ${linkedRefToFetch.path}:`,
          error
        );
        return null;
      }
    }

    // If no reference could be determined
    console.warn(
      `Reminder ${reminder.id} (type: ${reminder.reminder_type}) has no identifiable link. Checked linked_table/id and specific _ref fields.`
    );
    return null;
  }

  /**
   * Update a specific linked reference field in a reminder.
   */
  async updateLinkedReference(
    reminderId: string,
    refFieldName: keyof Pick<
      Reminder,
      | "screening_ref"
      | "monthly_checkup_ref"
      | "medication_intake_ref"
      | "treatment_plan_ref"
      | "treatment_phase_ref"
    >,
    newRefValue: DocumentReference | null
  ): Promise<Reminder> {
    try {
      const updatePayload: Partial<Reminder> = {};
      updatePayload[refFieldName] = newRefValue;
      return await this.updateReminder(reminderId, updatePayload);
    } catch (error) {
      console.error(
        `Error updating linked reference (${String(
          refFieldName
        )}) for reminder ${reminderId}:`,
        error
      );
      throw new Error(
        `Failed to update linked reference (${String(
          refFieldName
        )}) for reminder`
      );
    }
  }

  /**
   * Cancel all reminders for a specific patient, optionally filtered by TB code.
   * This is the method intended for the "patient deceased" workflow.
   */
  async cancelAllRemindersForPatient(
    patientRef: DocumentReference,
    tbCode: string | null,
    cancellationReason: string
  ): Promise<void> {
    try {
      let q = query(
        this.remindersCollection,
        where("patient_ref", "==", patientRef),
        where("status", "in", ["Pending", "Sent"] as ReminderStatus[])
      );

      if (tbCode) {
        q = query(q, where("tb_code", "==", tbCode));
      }

      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        console.log(
          `No active (Pending/Sent) reminders found for patient ${patientRef.id}` +
            (tbCode ? ` and TB code ${tbCode}` : "")
        );
        return;
      }

      const batch = writeBatch(db);
      querySnapshot.forEach((docSnapshot) => {
        const reminderToUpdate = docSnapshot.data() as Reminder;
        const currentNotes = reminderToUpdate.notes || "";
        const newNotes =
          `${currentNotes} Cancellation Reason: ${cancellationReason}`.trim();

        batch.update(docSnapshot.ref, {
          status: "Cancelled" as ReminderStatus,
          notes: newNotes,
          updated_at: serverTimestamp() as Timestamp,
        });
      });

      await batch.commit();
      console.log(
        `Cancelled ${querySnapshot.size} reminders for patient ${patientRef.id}` +
          (tbCode ? ` and TB code ${tbCode}` : "") +
          `. Reason: ${cancellationReason}`
      );
    } catch (error) {
      console.error(
        `Error cancelling reminders for patient ${patientRef.id}:`,
        error
      );
      throw new Error("Failed to cancel reminders for patient");
    }
  }
}

// Optional: Export an instance for easy use if not using dependency injection
export const reminderServiceInstance = new ReminderService();
