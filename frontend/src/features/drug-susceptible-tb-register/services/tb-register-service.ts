import {
  collection,
  addDoc,
  getDoc,
  getDocs,
  doc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  limit,
  Timestamp,
  deleteDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DrugSusceptibleTbRegisterData } from "../drug-susceptible-tb-register-schema";
import { getDoc as getFirestoreDoc } from "firebase/firestore";
import { ScreeningRecord } from "@/features/screening/screening-service";
import { LabResult } from "@/features/lab-results/lab-results-service";

// Collection reference
const tbRegistersCollection = collection(db, "drug_susceptible_tb_registers");

// Define standard TB regimens
export const TB_REGIMENS = {
  STANDARD_ADULT: {
    intensive: "2HRZE",
    continuation: "4HR",
    medications: ["Isoniazid", "Rifampicin", "Pyrazinamide", "Ethambutol"],
    intensiveDurationWeeks: 8,
    continuationDurationWeeks: 16,
    totalDurationWeeks: 24,
  },
  STANDARD_CHILD: {
    intensive: "2HRZ",
    continuation: "4HR",
    medications: ["Isoniazid", "Rifampicin", "Pyrazinamide"],
    intensiveDurationWeeks: 8,
    continuationDurationWeeks: 16,
    totalDurationWeeks: 24,
  },
};

// Service interface
export interface TbRegisterEntry {
  id?: string;

  // Patient Information
  patient_name: string;
  tb_case_number: string;
  age: number;
  sex: string;
  address: string;
  contact_number?: string;

  // Treatment Information
  date_treatment_started: Date;
  treatment_regimen: string; // "2HRZE/4HR" etc.
  treatment_category: string; // Category I, II, etc.
  initial_weight_kg: number;
  current_weight_kg?: number;
  treatment_facility: string;

  // Treatment Phases
  current_phase: "intensive" | "continuation" | "completed";
  intensive_phase_start_date: Date;
  intensive_phase_end_date?: Date;
  continuation_phase_start_date?: Date;
  continuation_phase_end_date?: Date;

  // Monitoring
  treatment_monitoring: Array<{
    date: Date;
    weight_kg: number;
    monitoring_type: "sputum" | "clinical" | "xray";
    result?: string;
    notes?: string;
  }>;

  // DOT (Directly Observed Therapy)
  dot_provider: string;
  dot_type: "health_center" | "community" | "household" | "video";
  adherence_percentage?: number;

  // Outcome
  treatment_outcome?:
    | "cured"
    | "completed"
    | "failed"
    | "died"
    | "lost_to_followup"
    | "not_evaluated";
  outcome_date?: Date;
  remarks?: string;

  // References
  healthcare_worker_ref?: DocumentReference;
  patient_ref?: DocumentReference;

  // Tracking
  created_at?: Date;
  updated_at?: Date;
  workflow_status?: string; // "active", "phase_transition", "completed"

  // Related notification form
  notification_form_id?: string;
}

// Firestore data model with ID
export interface TbRegisterDocument extends DrugSusceptibleTbRegisterData {
  id?: string;
  healthcare_worker_ref?: DocumentReference;
  patient_ref?: DocumentReference;
  created_at?: Date;
  updated_at?: Date;
}

export const tbRegisterService = {
  // Create a new TB register entry
  async createRegisterEntry(
    data: Omit<
      TbRegisterEntry,
      "id" | "created_at" | "updated_at" | "workflow_status" | "current_phase"
    >,
    healthcareWorkerId?: string,
    patientId?: string
  ): Promise<string> {
    try {
      console.log("Creating TB register entry:", data);

      // Set initial workflow status
      const workflowStatus = "active";

      const registerData: any = {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        workflow_status: workflowStatus,
        current_phase: "intensive",
        current_weight_kg: data.initial_weight_kg, // Start with initial weight

        // Initialize monitoring array if not provided
        treatment_monitoring: data.treatment_monitoring || [
          {
            date: data.date_treatment_started,
            weight_kg: data.initial_weight_kg,
            monitoring_type: "clinical",
            notes: "Initial assessment at treatment start",
          },
        ],
      };

      // Add references if IDs are provided
      if (healthcareWorkerId) {
        registerData.healthcare_worker_ref = doc(
          db,
          "healthcare_workers",
          healthcareWorkerId
        );
      }

      if (patientId) {
        registerData.patient_ref = doc(db, "patients", patientId);
      }

      const docRef = await addDoc(tbRegistersCollection, registerData);
      console.log("TB register entry created with ID:", docRef.id);

      // Create timeline entry if patient exists
      if (patientId) {
        try {
          await this.createTimelineEntry(
            patientId,
            "TB treatment initiated with regimen: " + data.treatment_regimen,
            data.tb_case_number
          );
        } catch (error) {
          console.error("Error creating timeline entry:", error);
          // Continue anyway as the main operation succeeded
        }
      }

      // Update patient TB case history if exists
      if (patientId && data.tb_case_number) {
        try {
          // Create an entry in tb_case_history
          await addDoc(collection(db, "tb_case_history"), {
            patient_ref: doc(db, "patients", patientId),
            tb_code: data.tb_case_number,
            episode_number: 1, // Default to 1, should be updated if multiple episodes
            classification: "new", // Default, should be updated if relapse
            diagnosis_date: data.date_treatment_started,
            treatment_plan_ref: docRef,
            notes: "Treatment initiated with " + data.treatment_regimen,
            created_at: serverTimestamp(),
          });
        } catch (error) {
          console.error("Error creating TB case history:", error);
          // Continue anyway
        }
      }

      // Generate treatment reminders
      try {
        await this.generateInitialReminders(
          docRef.id,
          data.tb_case_number,
          data.date_treatment_started,
          data.treatment_regimen,
          patientId
        );
      } catch (error) {
        console.error("Error generating initial reminders:", error);
        // Continue anyway
      }

      return docRef.id;
    } catch (error) {
      console.error("Error creating TB register entry:", error);
      throw error;
    }
  },

  // Get an entry by ID
  async getRegisterEntryById(id: string): Promise<TbRegisterEntry | null> {
    try {
      const docRef = doc(db, "drug_susceptible_tb_registers", id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
        } as TbRegisterEntry;
      } else {
        return null;
      }
    } catch (error) {
      console.error("Error fetching TB register entry:", error);
      throw error;
    }
  },

  // Get entries by TB case number
  async getRegisterEntriesByTbCaseNumber(
    tbCaseNumber: string
  ): Promise<TbRegisterEntry[]> {
    try {
      const q = query(
        tbRegistersCollection,
        where("tb_case_number", "==", tbCaseNumber),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error("Error fetching TB register entries:", error);
      throw error;
    }
  },

  // Get entries by patient ID
  async getRegisterEntriesByPatientId(
    patientId: string
  ): Promise<TbRegisterEntry[]> {
    try {
      const patientRef = doc(db, "patients", patientId);
      const q = query(
        tbRegistersCollection,
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error("Error fetching TB register entries:", error);
      throw error;
    }
  },

  // Update an entry
  async updateRegisterEntry(
    id: string,
    data: Partial<TbRegisterEntry>
  ): Promise<void> {
    try {
      const docRef = doc(db, "drug_susceptible_tb_registers", id);

      // Get current entry data
      const currentDoc = await getDoc(docRef);
      if (!currentDoc.exists()) {
        throw new Error("Register entry not found");
      }

      const currentData = currentDoc.data() as TbRegisterEntry;
      let workflowStatus = currentData.workflow_status || "active";
      let timelineMessage = "";

      // Check for phase changes
      if (
        data.current_phase === "continuation" &&
        currentData.current_phase === "intensive"
      ) {
        workflowStatus = "phase_transition";
        timelineMessage = "Patient moved to continuation phase of treatment";

        // Add phase transition date if not specified
        if (!data.continuation_phase_start_date) {
          data.continuation_phase_start_date = new Date();
        }

        // Set intensive phase end date if not specified
        if (!data.intensive_phase_end_date) {
          data.intensive_phase_end_date = new Date();
        }
      }

      // Check for treatment completion
      if (
        (data.treatment_outcome === "cured" ||
          data.treatment_outcome === "completed") &&
        (!currentData.treatment_outcome ||
          (currentData.treatment_outcome !== "cured" &&
            currentData.treatment_outcome !== "completed"))
      ) {
        workflowStatus = "completed";

        if (data.treatment_outcome === "cured") {
          timelineMessage = "Patient cured of TB";
        } else {
          timelineMessage = "Patient completed TB treatment";
        }

        // Set phases end dates if not specified
        if (
          currentData.current_phase === "continuation" &&
          !data.continuation_phase_end_date
        ) {
          data.continuation_phase_end_date = data.outcome_date || new Date();
        }

        // Update patient rank/experience if patient exists
        if (currentData.patient_ref) {
          try {
            const patientDoc = await getDoc(currentData.patient_ref);
            if (patientDoc.exists()) {
              const patientData = patientDoc.data();

              // Add experience points for completed treatment
              const experienceToAdd =
                data.treatment_outcome === "cured" ? 500 : 400;

              await updateDoc(currentData.patient_ref, {
                experience: (patientData.experience || 0) + experienceToAdd,
                updated_at: serverTimestamp(),
              });

              // Create a reward voucher for treatment completion
              await addDoc(collection(db, "vouchers"), {
                code: `TB-COMPLETE-${new Date().getTime()}`,
                description: "Reward for completing TB treatment successfully",
                patient_ref: currentData.patient_ref,
                reward_type: "health_checkup",
                rank_ref: patientData.rank_ref,
                is_redeemed: false,
                issued_at: serverTimestamp(),
                remarks: "Congratulations on completing your TB treatment!",
              });
            }
          } catch (error) {
            console.error("Error updating patient data:", error);
            // Continue anyway
          }
        }
      }

      // Check for treatment failure
      if (
        data.treatment_outcome === "failed" &&
        currentData.treatment_outcome !== "failed"
      ) {
        workflowStatus = "completed";
        timelineMessage = "Treatment failed - patient needs re-evaluation";
      }

      // Check for new monitoring entry
      if (
        data.treatment_monitoring &&
        data.treatment_monitoring.length >
          (currentData.treatment_monitoring?.length || 0)
      ) {
        const latestMonitoring =
          data.treatment_monitoring[data.treatment_monitoring.length - 1];

        // Update current weight if monitoring includes weight
        if (latestMonitoring.weight_kg) {
          data.current_weight_kg = latestMonitoring.weight_kg;
        }

        // Add sputum result to timeline if available
        if (
          latestMonitoring.monitoring_type === "sputum" &&
          latestMonitoring.result
        ) {
          timelineMessage = `Sputum monitoring: ${latestMonitoring.result}`;
        }
      }

      // Calculate adherence if not provided
      if (
        currentData.treatment_monitoring &&
        currentData.treatment_monitoring.length > 0 &&
        !data.adherence_percentage
      ) {
        // In a real app, would calculate based on actual DOT records
        // This is a simplified placeholder
        data.adherence_percentage = 95; // Sample value for now
      }

      const updateData = {
        ...data,
        updated_at: serverTimestamp(),
        workflow_status: data.workflow_status || workflowStatus,
      };

      await updateDoc(docRef, updateData);
      console.log("TB register entry updated successfully");

      // Create timeline entry if patient exists and there's a significant event
      if (timelineMessage && currentData.patient_ref) {
        const patientDoc = await getDoc(currentData.patient_ref);
        if (patientDoc.exists()) {
          await this.createTimelineEntry(
            patientDoc.id,
            timelineMessage,
            currentData.tb_case_number
          );
        }
      }

      // Create notifications for significant events
      if (
        data.treatment_outcome === "cured" ||
        data.treatment_outcome === "completed" ||
        data.treatment_outcome === "failed"
      ) {
        // Create notification for healthcare providers
        await addDoc(collection(db, "notifications"), {
          tb_code: currentData.tb_case_number,
          message: `Patient ${currentData.patient_name} has ${data.treatment_outcome} TB treatment.`,
          notification_type: "TREATMENT_OUTCOME",
          status: "Unread",
          triggered_by: "system",
          created_at: serverTimestamp(),
        });
      }
    } catch (error) {
      console.error("Error updating TB register entry:", error);
      throw error;
    }
  },

  // Add a monitoring record
  async addMonitoringRecord(
    id: string,
    monitoringData: {
      date: Date;
      weight_kg: number;
      monitoring_type: "sputum" | "clinical" | "xray";
      result?: string;
      notes?: string;
    }
  ): Promise<void> {
    try {
      const docRef = doc(db, "drug_susceptible_tb_registers", id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        throw new Error("Register entry not found");
      }

      const registerData = docSnap.data() as TbRegisterEntry;
      const monitoring = registerData.treatment_monitoring || [];

      // Add new monitoring data
      monitoring.push(monitoringData);

      // Update doc with new monitoring array and current weight
      await updateDoc(docRef, {
        treatment_monitoring: monitoring,
        current_weight_kg: monitoringData.weight_kg,
        updated_at: serverTimestamp(),
      });

      console.log("Monitoring record added successfully");

      // Update patient timeline if significant
      if (
        registerData.patient_ref &&
        monitoringData.monitoring_type === "sputum"
      ) {
        const patientDoc = await getDoc(registerData.patient_ref);
        if (patientDoc.exists()) {
          await this.createTimelineEntry(
            patientDoc.id,
            `Follow-up sputum test: ${
              monitoringData.result || "Result pending"
            }`,
            registerData.tb_case_number
          );
        }
      }
    } catch (error) {
      console.error("Error adding monitoring record:", error);
      throw error;
    }
  },

  // Record treatment outcome
  async recordTreatmentOutcome(
    id: string,
    outcome:
      | "cured"
      | "completed"
      | "failed"
      | "died"
      | "lost_to_followup"
      | "not_evaluated",
    outcomeDate: Date,
    remarks?: string
  ): Promise<void> {
    try {
      await this.updateRegisterEntry(id, {
        treatment_outcome: outcome,
        outcome_date: outcomeDate,
        remarks: remarks,
      });

      console.log("Treatment outcome recorded successfully");
    } catch (error) {
      console.error("Error recording treatment outcome:", error);
      throw error;
    }
  },

  // Get entries by treatment outcome
  async getEntriesByTreatmentOutcome(
    outcome: string,
    limitCount: number = 50
  ): Promise<TbRegisterEntry[]> {
    try {
      const q = query(
        tbRegistersCollection,
        where("treatment_outcome", "==", outcome),
        orderBy("outcome_date", "desc"),
        limit(limitCount)
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error(`Error fetching entries with outcome ${outcome}:`, error);
      throw error;
    }
  },

  // Get active treatment cases
  async getActiveTreatmentCases(
    limitCount: number = 50
  ): Promise<TbRegisterEntry[]> {
    try {
      const q = query(
        tbRegistersCollection,
        where("workflow_status", "in", ["active", "phase_transition"]),
        orderBy("updated_at", "desc"),
        limit(limitCount)
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error("Error fetching active treatment cases:", error);
      throw error;
    }
  },

  // Generate treatment reminders
  async generateInitialReminders(
    registerId: string,
    tbCode: string,
    startDate: Date,
    regimen: string,
    patientId?: string
  ): Promise<void> {
    try {
      // Parse regimen to determine durations
      let regimenConfig;
      if (regimen.includes("HRZE")) {
        regimenConfig = TB_REGIMENS.STANDARD_ADULT;
      } else {
        regimenConfig = TB_REGIMENS.STANDARD_CHILD;
      }

      const registerRef = doc(db, "drug_susceptible_tb_registers", registerId);

      // Create initial reminders
      const remindersToCreate = [
        // Medication reminders (just creating a few examples here)
        {
          reminder_type: "Medication",
          linked_table: "drug_susceptible_tb_registers",
          linked_id: registerId,
          due_date: new Date(startDate), // Today
          status: "Pending",
          notes: "Daily medication intake",
        },
        // Monthly checkup reminders
        {
          reminder_type: "MonthlyCheckup",
          linked_table: "drug_susceptible_tb_registers",
          linked_id: registerId,
          due_date: new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000), // +30 days
          status: "Pending",
          notes: "First monthly follow-up checkup",
        },
        // End of treatment checkup
        {
          reminder_type: "FinalCheckup",
          linked_table: "drug_susceptible_tb_registers",
          linked_id: registerId,
          due_date: new Date(
            startDate.getTime() +
              regimenConfig.totalDurationWeeks * 7 * 24 * 60 * 60 * 1000
          ),
          status: "Pending",
          notes: "Final treatment assessment",
        },
      ];

      // Add patient reference if available
      const remindersBatch = remindersToCreate.map((reminder) => {
        const reminderData = {
          ...reminder,
          tb_code: tbCode,
          created_at: serverTimestamp(),
        };

        if (patientId) {
          reminderData.patient_ref = doc(db, "patients", patientId);
        }

        return reminderData;
      });

      // Create all reminders
      for (const reminder of remindersBatch) {
        await addDoc(collection(db, "reminders"), reminder);
      }

      console.log(
        `Created ${remindersBatch.length} initial reminders for treatment`
      );
    } catch (error) {
      console.error("Error generating reminders:", error);
      throw error;
    }
  },

  // Create timeline entry
  async createTimelineEntry(
    patientId: string,
    info: string,
    tbCode?: string
  ): Promise<void> {
    try {
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: doc(db, "patients", patientId),
        tb_code: tbCode || "",
        info: info,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error creating timeline entry:", error);
      throw error;
    }
  },

  // Get entries that need follow-up
  async getEntriesNeedingFollowUp(): Promise<TbRegisterEntry[]> {
    try {
      const today = new Date();
      const twoMonthsAgo = new Date();
      twoMonthsAgo.setMonth(today.getMonth() - 2);

      // Find active patients who haven't had a monitoring record in the last 2 months
      const q = query(
        tbRegistersCollection,
        where("workflow_status", "in", ["active", "phase_transition"]),
        where("updated_at", "<=", twoMonthsAgo),
        orderBy("updated_at", "asc")
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error("Error fetching entries needing follow-up:", error);
      throw error;
    }
  },

  // Get treatment statistics
  async getTreatmentStatistics(): Promise<{
    active: number;
    completed: number;
    cured: number;
    failed: number;
    died: number;
    lost: number;
  }> {
    try {
      const stats = {
        active: 0,
        completed: 0,
        cured: 0,
        failed: 0,
        died: 0,
        lost: 0,
      };

      // Get active cases count
      const activeQuery = query(
        tbRegistersCollection,
        where("workflow_status", "in", ["active", "phase_transition"])
      );
      const activeSnapshot = await getDocs(activeQuery);
      stats.active = activeSnapshot.size;

      // Get outcome statistics
      const outcomeTypes = [
        "completed",
        "cured",
        "failed",
        "died",
        "lost_to_followup",
      ];

      for (const outcome of outcomeTypes) {
        const q = query(
          tbRegistersCollection,
          where("treatment_outcome", "==", outcome)
        );

        const querySnapshot = await getDocs(q);

        if (outcome === "lost_to_followup") {
          stats.lost = querySnapshot.size;
        } else {
          stats[outcome] = querySnapshot.size;
        }
      }

      return stats;
    } catch (error) {
      console.error("Error generating treatment statistics:", error);
      throw error;
    }
  },

  // Export to CSV
  async exportToCSV(): Promise<string> {
    try {
      // Get entries for export (limit to active and recently completed)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const q = query(
        tbRegistersCollection,
        where("updated_at", ">=", sixMonthsAgo),
        orderBy("updated_at", "desc"),
        limit(1000)
      );

      const querySnapshot = await getDocs(q);
      const entries: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        entries.push({ id: doc.id, ...doc.data() } as TbRegisterEntry);
      });

      // Define CSV headers
      const headers = [
        "TB Case Number",
        "Patient Name",
        "Age",
        "Sex",
        "Treatment Start Date",
        "Regimen",
        "Initial Weight",
        "Current Weight",
        "Phase",
        "Outcome",
        "Outcome Date",
        "Treatment Facility",
      ].join(",");

      // Generate CSV rows
      const rows = entries.map((entry) => {
        return [
          entry.tb_case_number || "",
          entry.patient_name || "",
          entry.age || "",
          entry.sex || "",
          entry.date_treatment_started instanceof Date
            ? entry.date_treatment_started.toISOString().split("T")[0]
            : typeof entry.date_treatment_started === "object" &&
              entry.date_treatment_started?.toDate
            ? entry.date_treatment_started.toDate().toISOString().split("T")[0]
            : "",
          entry.treatment_regimen || "",
          entry.initial_weight_kg || "",
          entry.current_weight_kg || entry.initial_weight_kg || "",
          entry.current_phase || "intensive",
          entry.treatment_outcome || "active",
          entry.outcome_date instanceof Date
            ? entry.outcome_date.toISOString().split("T")[0]
            : typeof entry.outcome_date === "object" &&
              entry.outcome_date?.toDate
            ? entry.outcome_date.toDate().toISOString().split("T")[0]
            : "",
          entry.treatment_facility || "",
        ].join(",");
      });

      // Combine and return
      return [headers, ...rows].join("\n");
    } catch (error) {
      console.error("Error exporting TB register to CSV:", error);
      throw error;
    }
  },

  // Find entries by facility
  async findEntriesByFacility(
    facilityName: string,
    limitCount: number = 50
  ): Promise<TbRegisterEntry[]> {
    try {
      const q = query(
        tbRegistersCollection,
        where("treatment_facility", "==", facilityName),
        orderBy("updated_at", "desc"),
        limit(limitCount)
      );

      const querySnapshot = await getDocs(q);
      const results: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        results.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return results;
    } catch (error) {
      console.error(
        `Error fetching entries for facility ${facilityName}:`,
        error
      );
      throw error;
    }
  },

  // Get all TB register entries
  async getAllTbRegisters(): Promise<TbRegisterEntry[]> {
    try {
      const q = query(tbRegistersCollection, orderBy("created_at", "desc"));

      const querySnapshot = await getDocs(q);
      const entries: TbRegisterEntry[] = [];

      querySnapshot.forEach((doc) => {
        entries.push({
          id: doc.id,
          ...doc.data(),
        } as TbRegisterEntry);
      });

      return entries;
    } catch (error) {
      console.error("Error fetching TB register entries:", error);
      throw error;
    }
  },

  // Delete a TB register entry
  async deleteTbRegister(id: string): Promise<void> {
    try {
      // First get the current record to preserve information for audit
      const record = await this.getRegisterEntryById(id);

      if (!record) {
        throw new Error("Register entry not found");
      }

      // Log the deletion for audit purposes
      await this.logDeletion(id, record);

      // Create a timeline entry about deletion
      if (record.patient_ref && record.tb_code) {
        await this.createTimelineEntry(
          record.patient_ref.id,
          "TB Register entry has been deleted",
          record.tb_code
        );
      }

      // Delete the document
      const docRef = doc(db, "drug_susceptible_tb_registers", id);
      await deleteDoc(docRef);

      // Create notification about deletion
      if (record.patient_ref) {
        const notificationRef = collection(db, "notifications");
        await addDoc(notificationRef, {
          patient_ref: record.patient_ref,
          tb_code: record.tb_code,
          triggered_by: "system",
          notification_type: "RecordDeleted",
          message: `TB Register entry (TB Case #${record.tb_case_number}) was deleted`,
          status: "Unread",
          created_at: serverTimestamp(),
        });
      }
    } catch (error) {
      console.error("Error deleting TB register entry:", error);
      throw error;
    }
  },

  async logDeletion(id: string, record: TbRegisterEntry): Promise<void> {
    try {
      // Log the deletion in a separate audit collection
      const auditRef = collection(db, "audit_logs");
      await addDoc(auditRef, {
        action: "DELETE",
        collection: "drug_susceptible_tb_registers",
        document_id: id,
        timestamp: serverTimestamp(),
        previous_data: JSON.parse(JSON.stringify(record)),
      });
    } catch (error) {
      console.error("Error logging deletion:", error);
      // Don't throw here - we want the actual deletion to proceed even if logging fails
    }
  },
};
