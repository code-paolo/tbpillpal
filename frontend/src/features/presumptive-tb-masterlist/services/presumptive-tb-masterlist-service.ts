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
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";

// Collection reference
const presumptiveTbMasterlistCollection = collection(
  db,
  "presumptive_tb_masterlist"
);

// Service interface
export interface PresumptiveTbMasterlistEntry {
  id?: string;

  // Patient Information
  patient_name: string;
  age: number;
  sex: string;
  address: string;
  contact_number?: string;

  // Screening Information
  screening_date: Date;
  symptoms: {
    cough: boolean;
    cough_duration_weeks?: number;
    fever: boolean;
    weight_loss: boolean;
    night_sweats: boolean;
    tb_contact?: boolean;
    other?: string;
  };

  // Referral Information
  referral_source?: string; // self-reporting, barangay health worker, contact tracing, etc.

  // Diagnostic Information
  chest_xray_done: boolean;
  chest_xray_result?: string;
  chest_xray_date?: Date;

  genexpert_done: boolean;
  genexpert_result?: string;
  genexpert_date?: Date;

  smear_microscopy_done: boolean;
  smear_microscopy_result?: string;
  smear_microscopy_date?: Date;

  tst_done?: boolean;
  tst_result?: string;
  tst_date?: Date;

  // Status and Outcome
  tb_case_number?: string;
  diagnosis_date?: Date;
  final_diagnosis: string; // "TB Confirmed", "TB Ruled Out", "Pending"
  referred_for_treatment: boolean;
  treatment_facility?: string;

  // References
  healthcare_worker_ref?: DocumentReference;
  patient_ref?: DocumentReference;

  // Tracking
  created_at?: Date;
  updated_at?: Date;
  follow_up_date?: Date;
  follow_up_status?: string;

  // Workflow status
  workflow_status?: string; // "new", "pending_diagnosis", "diagnosed", "notified", "treatment_started"

  // Metadata
  created_by?: string;
  tb_code?: string;
}

class PresumptiveTbMasterlistService {
  private collectionName = "presumptive_tb_masterlist";

  // Create a new presumptive TB record
  async createPresumptiveTBRecord(
    data: PresumptiveTbMasterlistEntry,
    userId?: string
  ): Promise<string> {
    try {
      console.log(
        "🔍 PRESUMPTIVE TB SERVICE - createPresumptiveTBRecord called"
      );
      console.log("Data received:", JSON.stringify(data, null, 2));
      console.log("User ID:", userId);

      // Check if required fields are present
      if (!data.patient_name) {
        console.error("❌ Missing required field: patient_name");
      }
      if (!data.age) {
        console.error("❌ Missing required field: age");
      }
      if (!data.sex) {
        console.error("❌ Missing required field: sex");
      }
      if (!data.address) {
        console.error("❌ Missing required field: address");
      }
      if (!data.screening_date) {
        console.error("❌ Missing required field: screening_date");
      }
      if (!data.symptoms) {
        console.error("❌ Missing required field: symptoms");
      }
      if (!data.final_diagnosis) {
        console.error("❌ Missing required field: final_diagnosis");
      }

      // Check if reference fields are valid
      if (data.patient_ref) {
        console.log("✅ Patient reference is present:", data.patient_ref.path);
      } else {
        console.error("❌ Missing patient_ref");
      }

      if (data.healthcare_worker_ref) {
        console.log(
          "✅ Healthcare worker reference is present:",
          data.healthcare_worker_ref.path
        );
      } else {
        console.error("❌ Missing healthcare_worker_ref");
      }

      // Add metadata
      const dataWithMetadata = {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        created_by: userId || "unknown",
        workflow_status:
          data.final_diagnosis === "TB Confirmed" ? "confirmed" : "screening",
      };

      // Convert dates to Firestore timestamps
      const dataForFirestore = this.convertDatesToTimestamps(dataWithMetadata);
      console.log("Data after timestamp conversion:", dataForFirestore);

      console.log("Attempting to write to collection:", this.collectionName);
      const docRef = await addDoc(
        collection(db, this.collectionName),
        dataForFirestore
      );

      console.log(
        "✅ Successfully created presumptive TB record with ID:",
        docRef.id
      );

      // Log initial creation to patient timeline
      try {
        // patient_ref might not exist if this is a brand new presumptive entry not yet linked to a patient
        // tb_code also might not exist yet.
        // For consistency, timeline entries require patient_ref. If not available, we might skip this specific log
        // or have a different type of system log if that's desired.
        // For now, only log if patient_ref exists, implying it's linked to an *existing* patient record.
        if (data.patient_ref) {
          await patientTimelineService.addTimelineEntry({
            patient_ref: data.patient_ref, // This should be a DocumentReference
            tb_code: data.tb_code || "N/A", // Use tb_code if available
            info: `Added to Presumptive TB Registry. Name: ${data.patient_name}. Status: ${dataForFirestore.workflow_status}. Diagnosis: ${data.final_diagnosis}. Presumptive ID: ${docRef.id}.`,
          });
        }
      } catch (timelineError) {
        console.error(
          "Error logging presumptive creation to patient timeline:",
          timelineError
        );
      }

      // If TB is confirmed at creation, and patient_ref and tb_code are available
      if (
        data.final_diagnosis === "TB Confirmed" &&
        data.patient_ref && // Ensure patient_ref is a DocumentReference
        data.tb_code
      ) {
        try {
          await patientTimelineService.addTimelineEntry({
            patient_ref: data.patient_ref,
            tb_code: data.tb_code,
            info: `TB diagnosis confirmed at presumptive registration for ${data.patient_name}. Presumptive ID: ${docRef.id}. TB Code: ${data.tb_code}.`,
          });
        } catch (timelineError) {
          console.error(
            "Error logging confirmed TB at presumptive creation to patient timeline:",
            timelineError
          );
        }
      }

      return docRef.id;
    } catch (error) {
      console.error("❌ Error creating presumptive TB record:", error);
      console.error("Error details:", JSON.stringify(error, null, 2));
      console.error("Error stack:", (error as Error).stack);
      throw error;
    }
  }

  // Read all presumptive TB records
  async getAllPresumptiveTBRecords(): Promise<PresumptiveTbMasterlistEntry[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      const records: PresumptiveTbMasterlistEntry[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          screening_date: data.screening_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          tst_date: data.tst_date?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          follow_up_date: data.follow_up_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as PresumptiveTbMasterlistEntry);
      });

      return records;
    } catch (error) {
      console.error("Error getting presumptive TB records:", error);
      throw error;
    }
  }

  // Read a specific presumptive TB record by ID
  async getPresumptiveTBRecordById(
    id: string
  ): Promise<PresumptiveTbMasterlistEntry | null> {
    try {
      const docRef = doc(db, this.collectionName, id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          screening_date: data.screening_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          tst_date: data.tst_date?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          follow_up_date: data.follow_up_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as PresumptiveTbMasterlistEntry;
      }

      return null;
    } catch (error) {
      console.error("Error getting presumptive TB record:", error);
      throw error;
    }
  }

  // Update a presumptive TB record
  async updatePresumptiveTBRecord(
    id: string,
    data: Partial<PresumptiveTbMasterlistEntry>,
    userId?: string
  ): Promise<void> {
    try {
      console.log(
        `🔍 PRESUMPTIVE TB SERVICE - updatePresumptiveTBRecord called for ID: ${id}`
      );
      const docRef = doc(db, this.collectionName, id);
      const originalDocSnap = await getDoc(docRef);

      if (!originalDocSnap.exists()) {
        throw new Error(`Record with ID ${id} not found`);
      }
      const originalData =
        originalDocSnap.data() as PresumptiveTbMasterlistEntry;

      const dataWithMetadata = {
        ...data,
        updated_at: serverTimestamp(),
        updated_by: userId || "unknown", // Assuming you might want to track who updated
      };

      const dataForFirestore = this.convertDatesToTimestamps(dataWithMetadata);

      await updateDoc(docRef, dataForFirestore);
      console.log(
        `✅ Successfully updated presumptive TB record with ID: ${id}`
      );

      // Timeline logging for status or diagnosis changes
      const updatedData = {
        ...originalData,
        ...dataForFirestore,
      } as PresumptiveTbMasterlistEntry;

      if (updatedData.patient_ref) {
        // Only log if linked to a patient
        let loggedUpdate = false;
        if (
          data.workflow_status &&
          data.workflow_status !== originalData.workflow_status
        ) {
          try {
            await patientTimelineService.addTimelineEntry({
              patient_ref: updatedData.patient_ref, // Should be DocumentReference
              tb_code: updatedData.tb_code || originalData.tb_code || "N/A",
              info: `Presumptive TB workflow status for ${
                updatedData.patient_name || originalData.patient_name
              } updated to: ${data.workflow_status}. Presumptive ID: ${id}.`,
            });
            loggedUpdate = true;
          } catch (timelineError) {
            console.error(
              "Error logging presumptive workflow_status update to timeline:",
              timelineError
            );
          }
        }

        if (
          data.final_diagnosis &&
          data.final_diagnosis !== originalData.final_diagnosis
        ) {
          try {
            await patientTimelineService.addTimelineEntry({
              patient_ref: updatedData.patient_ref,
              tb_code: updatedData.tb_code || originalData.tb_code || "N/A",
              info: `Presumptive TB final diagnosis for ${
                updatedData.patient_name || originalData.patient_name
              } updated to: ${data.final_diagnosis}. Presumptive ID: ${id}.`,
            });
            loggedUpdate = true;
          } catch (timelineError) {
            console.error(
              "Error logging presumptive final_diagnosis update to timeline:",
              timelineError
            );
          }
        }

        // If TB is confirmed as part of this update
        if (
          data.final_diagnosis === "TB Confirmed" &&
          originalData.final_diagnosis !== "TB Confirmed"
        ) {
          if (updatedData.tb_code) {
            // tb_code must exist to log this specific message
            try {
              await patientTimelineService.addTimelineEntry({
                patient_ref: updatedData.patient_ref,
                tb_code: updatedData.tb_code,
                info: `TB diagnosis confirmed for ${
                  updatedData.patient_name || originalData.patient_name
                } (from presumptive update). Presumptive ID: ${id}. TB Code: ${
                  updatedData.tb_code
                }.`,
              });
              loggedUpdate = true;
            } catch (timelineError) {
              console.error(
                "Error logging confirmed TB from presumptive update to patient timeline:",
                timelineError
              );
            }
          } else {
            console.warn(
              "TB Confirmed in presumptive update, but tb_code is missing for specific timeline log. Presumptive ID:",
              id
            );
          }
        }

        // Generic update log if no specific status/diagnosis change was logged but other changes occurred and patient_ref exists
        if (
          !loggedUpdate &&
          Object.keys(data).length > 0 &&
          updatedData.patient_ref
        ) {
          try {
            await patientTimelineService.addTimelineEntry({
              patient_ref: updatedData.patient_ref,
              tb_code: updatedData.tb_code || originalData.tb_code || "N/A",
              info: `Presumptive TB record for ${
                updatedData.patient_name || originalData.patient_name
              } updated. Presumptive ID: ${id}.`,
            });
          } catch (timelineError) {
            console.error(
              "Error logging generic presumptive update to timeline:",
              timelineError
            );
          }
        }
      }
    } catch (error) {
      console.error("Error updating presumptive TB record:", error);
      throw error;
    }
  }

  // Delete a presumptive TB record
  async deletePresumptiveTBRecord(id: string): Promise<void> {
    try {
      // Optional: Log deletion event or move to an audit log
      // For patient timeline, it might not make sense if the presumptive entry isn't linked to a patient
      const record = await this.getPresumptiveTBRecordById(id);
      if (record && record.patient_ref && record.tb_code) {
        // If it was linked, perhaps a log is useful
        await patientTimelineService.addTimelineEntry({
          patient_ref: record.patient_ref, // Ensure this is DocumentReference
          tb_code: record.tb_code,
          info: `Presumptive TB Record (ID: ${id}, Name: ${record.patient_name}) deleted.`,
        });
      }
      await this.logDeletion(
        id,
        record ||
          ({ patient_name: `Record ID ${id}` } as PresumptiveTbMasterlistEntry)
      ); // For audit/system log

      const docRef = doc(db, this.collectionName, id);
      await deleteDoc(docRef);
      console.log(
        `✅ Successfully deleted presumptive TB record with ID: ${id}`
      );
    } catch (error) {
      console.error("Error deleting presumptive TB record:", error);
      throw error;
    }
  }

  // Filter presumptive TB records
  async filterPresumptiveTBRecords(filters: {
    patientName?: string;
    diagnosisStatus?: string;
    fromDate?: Date;
    toDate?: Date;
  }): Promise<PresumptiveTbMasterlistEntry[]> {
    try {
      let q = query(collection(db, this.collectionName));

      // Apply filters
      if (filters.patientName) {
        q = query(
          q,
          where("patient_name", ">=", filters.patientName),
          where("patient_name", "<=", filters.patientName + "\uf8ff")
        );
      }

      if (filters.diagnosisStatus) {
        q = query(q, where("final_diagnosis", "==", filters.diagnosisStatus));
      }

      if (filters.fromDate) {
        q = query(
          q,
          where("screening_date", ">=", Timestamp.fromDate(filters.fromDate))
        );
      }

      if (filters.toDate) {
        q = query(
          q,
          where("screening_date", "<=", Timestamp.fromDate(filters.toDate))
        );
      }

      const querySnapshot = await getDocs(q);
      const records: PresumptiveTbMasterlistEntry[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          screening_date: data.screening_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          tst_date: data.tst_date?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          follow_up_date: data.follow_up_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as PresumptiveTbMasterlistEntry);
      });

      return records;
    } catch (error) {
      console.error("Error filtering presumptive TB records:", error);
      throw error;
    }
  }

  // Get recent presumptive TB records
  async getRecentPresumptiveTBRecords(
    limitCount: number = 10
  ): Promise<PresumptiveTbMasterlistEntry[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        orderBy("created_at", "desc"),
        limit(limitCount)
      );

      const querySnapshot = await getDocs(q);
      const records: PresumptiveTbMasterlistEntry[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        records.push({
          id: doc.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          screening_date: data.screening_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          tst_date: data.tst_date?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          follow_up_date: data.follow_up_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as PresumptiveTbMasterlistEntry);
      });

      return records;
    } catch (error) {
      console.error("Error getting recent presumptive TB records:", error);
      throw error;
    }
  }

  // Helper: Convert JS Dates to Firestore Timestamps
  private convertDatesToTimestamps(data: any): any {
    console.log("Converting dates to timestamps...");
    const convertedData = { ...data };

    // Handle top-level date fields
    const dateFields = [
      "screening_date",
      "chest_xray_date",
      "genexpert_date",
      "smear_microscopy_date",
      "tst_date",
      "diagnosis_date",
      "follow_up_date",
    ];

    for (const field of dateFields) {
      try {
        if (convertedData[field]) {
          console.log(
            `Field ${field} before conversion:`,
            convertedData[field]
          );

          // Handle different date formats
          if (convertedData[field] instanceof Date) {
            convertedData[field] = Timestamp.fromDate(convertedData[field]);
            console.log(`✅ Converted Date object for ${field}`);
          } else if (typeof convertedData[field] === "string") {
            // Try to parse string date
            const parsedDate = new Date(convertedData[field]);
            if (!isNaN(parsedDate.getTime())) {
              convertedData[field] = Timestamp.fromDate(parsedDate);
              console.log(`✅ Converted string date for ${field}`);
            } else {
              console.error(
                `❌ Failed to parse string date for ${field}:`,
                convertedData[field]
              );
            }
          } else if (
            convertedData[field].toDate &&
            typeof convertedData[field].toDate === "function"
          ) {
            // Already a Firestore timestamp
            console.log(`✅ Field ${field} is already a Firestore timestamp`);
          } else {
            console.error(
              `❌ Unrecognized date format for ${field}:`,
              convertedData[field]
            );
          }

          console.log(`Field ${field} after conversion:`, convertedData[field]);
        }
      } catch (error) {
        console.error(`❌ Error converting ${field} to timestamp:`, error);
      }
    }

    // Handle symptoms complex object - no dates to convert
    console.log("Completed date to timestamp conversion");
    return convertedData;
  }

  // Helper: Log deletion for audit purposes
  private async logDeletion(
    id: string,
    record: PresumptiveTbMasterlistEntry
  ): Promise<void> {
    try {
      await addDoc(collection(db, "audit_logs"), {
        action: "delete",
        collection: this.collectionName,
        document_id: id,
        record_data: record,
        timestamp: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error logging deletion:", error);
      // Don't throw here to prevent the main operation from failing
    }
  }

  // Get workflow summary statistics grouped by status
  async getWorkflowSummary(): Promise<{ [key: string]: number }> {
    try {
      const entries = await this.getAllPresumptiveTBRecords();

      // Count entries by workflow status
      const summary: { [key: string]: number } = {
        new: 0,
        pending_diagnosis: 0,
        diagnosed: 0,
        notified: 0,
        ruled_out: 0,
        total: entries.length,
      };

      // Group by workflow status
      entries.forEach((entry) => {
        if (
          entry.workflow_status &&
          summary[entry.workflow_status] !== undefined
        ) {
          summary[entry.workflow_status]++;
        } else if (entry.final_diagnosis === "TB Confirmed") {
          summary.diagnosed++;
        } else if (entry.final_diagnosis === "TB Ruled Out") {
          summary.ruled_out++;
        } else {
          summary.pending_diagnosis++;
        }
      });

      return summary;
    } catch (error) {
      console.error("Error getting workflow summary:", error);
      throw error;
    }
  }

  // Paginate presumptive TB records
  async getPaginatedPresumptiveTBRecords(
    pageNumber: number = 1,
    pageSize: number = 10
  ): Promise<{ data: PresumptiveTbMasterlistEntry[]; total: number }> {
    try {
      // Get all records and paginate in memory
      // This is a workaround since Firestore has limitations on pagination
      const allRecords = await this.getAllPresumptiveTBRecords();

      const startIndex = (pageNumber - 1) * pageSize;
      const endIndex = startIndex + pageSize;

      return {
        data: allRecords.slice(startIndex, endIndex),
        total: allRecords.length,
      };
    } catch (error) {
      console.error("Error paginating presumptive TB records:", error);
      throw error;
    }
  }
}

export const presumptiveTbMasterlistService =
  new PresumptiveTbMasterlistService();
