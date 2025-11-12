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
  writeBatch,
  WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { TbNotificationFormData } from "../tb-notification-schema";
import { COLLECTIONS } from "@/lib/constants/collections";

// Collection reference
const tbNotificationCollection = collection(db, "tb_notification_forms");

// Extended form data with workflow fields
export interface TbNotificationFormDataExtended
  extends Omit<
    TbNotificationFormData,
    "treatment_start_date" | "notification_reason" | "outcome_date"
  > {
  id?: string;

  // Patient Information
  patient_ref?: string;
  tb_code?: string;
  patient_name: string;
  sex: "M" | "F";
  age: number;
  patient_address: string;
  contact_number: string;

  // Clinical Information
  has_cough: boolean;
  cough_duration_weeks?: number;
  has_fever: boolean;
  has_night_sweats: boolean;
  has_weight_loss: boolean;

  // Chest X-Ray Information
  chest_xray_done: boolean;
  chest_xray_date?: Date | null;
  chest_xray_result?: string;

  // TB Notification Details
  tb_case_number: string;
  date_reported: Date;
  diagnosis_date: Date;
  notification_reason:
    | "new_diagnosis"
    | "update_treatment"
    | "final_outcome"
    | "monthly_report";

  // Facility Information
  facility_name: string;
  facility_address?: string;
  province: string;
  city: string;

  // Classification
  classification:
    | "new_case"
    | "relapse"
    | "treatment_after_failure"
    | "treatment_after_loss_to_followup"
    | "other";
  site_of_disease: "pulmonary" | "extrapulmonary" | "both";

  // Bacteriological Results
  bacteriologically_confirmed: boolean;
  smear_microscopy_result?: string;
  smear_microscopy_date?: Date | null;
  genexpert_result?: string;
  genexpert_date?: Date | null;
  culture_result?: string;
  culture_date?: Date | null;

  // Comorbidities
  hiv_status: "positive" | "negative" | "unknown" | "not_tested";
  diabetes: boolean;
  other_comorbidities?: string;

  // Treatment Information
  treatment_started: boolean;
  treatment_start_date?: Date | null;
  regimen?: string;
  next_followup_date?: Date | null;

  // Treatment Outcome (for updates)
  treatment_outcome?:
    | "cured"
    | "completed"
    | "failed"
    | "died"
    | "lost_to_followup"
    | "not_evaluated";
  outcome_date?: Date | null;

  // Additional Fields
  remarks?: string;

  // For flexible document usage
  [key: string]: any;

  // Metadata
  reported_by?: string;
  created_at?: Date;
  updated_at?: Date;
  notification_status?: string;
  workflow_status?: string;
  final_diagnosis?: string;
  referred_for_treatment?: boolean;
}

// Firestore data model with ID
export interface TbNotificationDocument
  extends Omit<TbNotificationFormDataExtended, "patient_ref"> {
  id?: string;
  healthcare_worker_ref?: DocumentReference;
  patient_ref?: DocumentReference;
  tb_code?: string;
  created_at?: Date;
  updated_at?: Date;
  workflow_status?: string; // "draft", "submitted", "acknowledged", "registered"
  processing_date?: Date; // Date when processed by NTP
  acknowledgment_date?: Date; // Date when acknowledged by NTP
  registry_number?: string; // Registry number if registered
}

class TbNotificationService {
  private collectionName = "tb_notification_forms";

  // Create a new TB notification
  async createTbNotification(
    data: TbNotificationFormDataExtended,
    reportedBy?: string,
    patientId?: string,
    tbCode?: string
  ): Promise<string> {
    try {
      // Add metadata and references
      const notificationData = {
        ...data,
        reported_by: reportedBy || "unknown",
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        patient_ref: patientId || null,
        tb_code: tbCode || data.tb_code || null,
        notification_status: "submitted",
        workflow_status: "notified",
      };

      // Convert dates to Firestore timestamps
      const dataForFirestore = this.convertDatesToTimestamps(notificationData);

      // Create notification document
      const docRef = await addDoc(
        collection(db, this.collectionName),
        dataForFirestore
      );

      // Create timeline entry if patient exists
      if (patientId && tbCode) {
        await this.createTimelineEntry(
          patientId,
          tbCode,
          `TB case officially notified to NTP with case number ${data.tb_case_number}`,
          "notification"
        );
      }

      // Update patient's notification status if patient exists
      if (patientId) {
        try {
          const patientRef = doc(db, "patients", patientId);
          await updateDoc(patientRef, {
            notification_status: "notified",
            tb_case_number: data.tb_case_number,
            updated_at: serverTimestamp(),
          });
        } catch (error) {
          console.error("Error updating patient notification status:", error);
          // Continue with the process as notification was created
        }
      }

      return docRef.id;
    } catch (error) {
      console.error("Error creating TB notification:", error);
      throw error;
    }
  }

  // Get all TB notifications
  async getAllTbNotifications(): Promise<TbNotificationFormDataExtended[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        orderBy("created_at", "desc")
      );

      const querySnapshot = await getDocs(q);
      const notifications: TbNotificationFormDataExtended[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        notifications.push({
          id: doc.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          date_reported: data.date_reported?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          culture_date: data.culture_date?.toDate(),
          treatment_start_date: data.treatment_start_date?.toDate(),
          outcome_date: data.outcome_date?.toDate(),
          next_followup_date: data.next_followup_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as TbNotificationFormDataExtended);
      });

      return notifications;
    } catch (error) {
      console.error("Error getting TB notifications:", error);
      throw error;
    }
  }

  // Get a specific TB notification by ID
  async getTbNotificationById(
    id: string
  ): Promise<TbNotificationFormDataExtended | null> {
    try {
      const docRef = doc(db, this.collectionName, id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          date_reported: data.date_reported?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          culture_date: data.culture_date?.toDate(),
          treatment_start_date: data.treatment_start_date?.toDate(),
          outcome_date: data.outcome_date?.toDate(),
          next_followup_date: data.next_followup_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as TbNotificationFormDataExtended;
      }

      return null;
    } catch (error) {
      console.error("Error getting TB notification:", error);
      throw error;
    }
  }

  // Update a TB notification
  async updateTbNotification(
    id: string,
    data: Partial<TbNotificationFormDataExtended>,
    userId?: string
  ): Promise<void> {
    try {
      // Get the current notification
      const currentNotification = await this.getTbNotificationById(id);
      if (!currentNotification) throw new Error("Notification not found");

      // Prepare update data
      const updateData = {
        ...data,
        updated_at: serverTimestamp(),
        updated_by: userId || "unknown",
      };

      // Update notification status if treatment outcome is provided
      if (data.treatment_outcome && !currentNotification.treatment_outcome) {
        updateData.notification_status = "updated_with_outcome";
        updateData.workflow_status = "completed";
      }
      // Update notification status if treatment started
      else if (
        data.treatment_started &&
        !currentNotification.treatment_started
      ) {
        updateData.notification_status = "updated_with_treatment";
        updateData.workflow_status = "treatment_started";
      }

      // Convert dates to Firestore timestamps
      const dataForFirestore = this.convertDatesToTimestamps(updateData);

      // Update the document
      const docRef = doc(db, this.collectionName, id);
      await updateDoc(docRef, dataForFirestore);

      // Create a timeline entry if patient exists and significant changes
      if (
        currentNotification.patient_ref &&
        currentNotification.tb_code &&
        (data.treatment_outcome || data.treatment_started || data.regimen)
      ) {
        let timelineMessage = "";
        let entryType = "notification_update";

        if (data.treatment_outcome) {
          timelineMessage = `Treatment outcome recorded: ${data.treatment_outcome}`;
          entryType = "treatment_outcome";
        } else if (data.treatment_started && data.regimen) {
          timelineMessage = `Treatment started with regimen: ${data.regimen}`;
          entryType = "treatment_started";
        } else if (
          data.regimen &&
          currentNotification.regimen !== data.regimen
        ) {
          timelineMessage = `Treatment regimen updated to: ${data.regimen}`;
          entryType = "regimen_change";
        }

        if (timelineMessage) {
          await this.createTimelineEntry(
            currentNotification.patient_ref,
            currentNotification.tb_code,
            timelineMessage,
            entryType
          );
        }
      }
    } catch (error) {
      console.error("Error updating TB notification:", error);
      throw error;
    }
  }

  // Delete a TB notification
  async deleteTbNotification(id: string): Promise<void> {
    try {
      // Get the notification first (for audit purposes)
      const notification = await this.getTbNotificationById(id);
      if (!notification) throw new Error("Notification not found");

      // Delete the document
      const docRef = doc(db, this.collectionName, id);
      await deleteDoc(docRef);

      // Log the deletion in audit trail
      await this.logDeletion(id, notification);
    } catch (error) {
      console.error("Error deleting TB notification:", error);
      throw error;
    }
  }

  // Filter TB notifications
  async filterTbNotifications(filters: {
    patientName?: string;
    tbCaseNumber?: string;
    province?: string;
    city?: string;
    fromDate?: Date;
    toDate?: Date;
    classification?: string;
    status?: string;
  }): Promise<TbNotificationFormDataExtended[]> {
    try {
      let q = query(collection(db, this.collectionName));

      // Apply filters sequentially
      if (filters.patientName) {
        q = query(
          q,
          where("patient_name", ">=", filters.patientName),
          where("patient_name", "<=", filters.patientName + "\uf8ff")
        );
      }

      if (filters.tbCaseNumber) {
        q = query(q, where("tb_case_number", "==", filters.tbCaseNumber));
      }

      if (filters.province) {
        q = query(q, where("province", "==", filters.province));
      }

      if (filters.city) {
        q = query(q, where("city", "==", filters.city));
      }

      if (filters.classification) {
        q = query(q, where("classification", "==", filters.classification));
      }

      if (filters.status) {
        q = query(q, where("notification_status", "==", filters.status));
      }

      // Note: Date range queries must be on a field that is not used in equality queries
      // and you can't use inequality operators on different fields, so this is a bit limited
      // If both fromDate and toDate are used, we'll need a compound query or client-side filtering

      // Get documents and convert timestamps
      const querySnapshot = await getDocs(q);
      const notifications: TbNotificationFormDataExtended[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();

        // Apply date filtering client-side if needed
        if (filters.fromDate || filters.toDate) {
          const reportDate = data.date_reported?.toDate();
          if (!reportDate) return;

          if (filters.fromDate && reportDate < filters.fromDate) return;
          if (filters.toDate && reportDate > filters.toDate) return;
        }

        notifications.push({
          id: doc.id,
          ...data,
          // Convert Firestore timestamps to JavaScript Date objects
          date_reported: data.date_reported?.toDate(),
          diagnosis_date: data.diagnosis_date?.toDate(),
          chest_xray_date: data.chest_xray_date?.toDate(),
          smear_microscopy_date: data.smear_microscopy_date?.toDate(),
          genexpert_date: data.genexpert_date?.toDate(),
          culture_date: data.culture_date?.toDate(),
          treatment_start_date: data.treatment_start_date?.toDate(),
          outcome_date: data.outcome_date?.toDate(),
          next_followup_date: data.next_followup_date?.toDate(),
          created_at: data.created_at?.toDate(),
          updated_at: data.updated_at?.toDate(),
        } as TbNotificationFormDataExtended);
      });

      return notifications;
    } catch (error) {
      console.error("Error filtering TB notifications:", error);
      throw error;
    }
  }

  // Pre-fill notification form from patient data
  async prefillFromPatientData(
    patientId: string,
    tbCode: string
  ): Promise<Partial<TbNotificationFormDataExtended>> {
    try {
      // Get patient data
      const patientDoc = await getDoc(doc(db, "patients", patientId));
      if (!patientDoc.exists()) throw new Error("Patient not found");

      const patientData = patientDoc.data();

      // Get screening data
      const screeningQuery = query(
        collection(db, "presumptive_tb_masterlist"),
        where("patient_ref", "==", patientId),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc"),
        limit(1)
      );

      const screeningSnapshot = await getDocs(screeningQuery);
      let screeningData: Record<string, any> = {};

      if (!screeningSnapshot.empty) {
        screeningData = screeningSnapshot.docs[0].data();
      }

      // Get lab results
      const labQuery = query(
        collection(db, "lab_results"),
        where("patient_ref", "==", patientId),
        where("tb_code", "==", tbCode),
        orderBy("created_at", "desc")
      );

      const labSnapshot = await getDocs(labQuery);
      const labResults: any[] = [];

      labSnapshot.forEach((doc) => {
        labResults.push(doc.data());
      });

      // Find relevant lab results
      const genexpertResult = labResults.find(
        (lab) => lab.test_type === "GeneXpert"
      );
      const smearResult = labResults.find((lab) => lab.test_type === "Sputum");
      const chestXrayResult = labResults.find(
        (lab) => lab.test_type === "Chest X-Ray"
      );

      // Safely extract values from screening data
      const symptoms = (screeningData.symptoms as Record<string, any>) || {};
      const tbCaseNumber = (screeningData.tb_case_number as string) || "";
      const diagnosisDate =
        screeningData.diagnosis_date?.toDate?.() || new Date();

      // Combine data to pre-fill the form
      return {
        patient_ref: patientId,
        tb_code: tbCode,
        patient_name: patientData.first_name + " " + patientData.last_name,
        age: this.calculateAge(patientData.birth_date?.toDate()),
        sex: patientData.sex === "Male" ? "M" : "F",
        patient_address: [
          patientData.house_no,
          patientData.street,
          patientData.barangay,
          patientData.city,
          patientData.province,
        ]
          .filter(Boolean)
          .join(", "),
        contact_number: patientData.contact_number,

        // Pre-fill from screening if available
        has_cough: symptoms.cough || false,
        cough_duration_weeks: symptoms.cough_duration_weeks,
        has_fever: symptoms.fever || false,
        has_weight_loss: symptoms.weight_loss || false,
        has_night_sweats: symptoms.night_sweats || false,

        // Pre-fill diagnostic information if available
        tb_case_number: tbCaseNumber,
        diagnosis_date: diagnosisDate,
        classification: this.determineClassification(screeningData),

        // Pre-fill from lab results if available
        genexpert_result: genexpertResult?.result,
        genexpert_date: genexpertResult?.test_date?.toDate(),
        smear_microscopy_result: smearResult?.result,
        smear_microscopy_date: smearResult?.test_date?.toDate(),
        chest_xray_result: chestXrayResult?.result,
        chest_xray_date: chestXrayResult?.test_date?.toDate(),

        // Default values
        date_reported: new Date(),
        notification_reason: "new_diagnosis" as const,
        site_of_disease: "pulmonary", // Default, can be updated
        hiv_status: "unknown",
        treatment_started: false,
      };
    } catch (error) {
      console.error("Error pre-filling notification form:", error);
      return {};
    }
  }

  // Get workflow summary statistics grouped by status
  async getWorkflowSummary(): Promise<{ [key: string]: number }> {
    try {
      const entries = await this.getAllTbNotifications();

      // Count entries by workflow status
      const summary: { [key: string]: number } = {
        submitted: 0,
        acknowledged: 0,
        registered: 0,
        draft: 0,
        total: entries.length,
      };

      // Group by workflow status
      entries.forEach((entry) => {
        if (
          entry.workflow_status &&
          summary[entry.workflow_status] !== undefined
        ) {
          summary[entry.workflow_status]++;
        } else {
          // Default to draft if no status or unknown status
          summary.draft++;
        }
      });

      return summary;
    } catch (error) {
      console.error("Error getting workflow summary:", error);
      throw error;
    }
  }

  // Helper: Calculate age from birth date
  private calculateAge(birthDate?: Date): number {
    if (!birthDate) return 0;

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }

    return age;
  }

  // Helper: Determine TB classification from screening data
  private determineClassification(
    screeningData: any
  ):
    | "new_case"
    | "relapse"
    | "treatment_after_failure"
    | "treatment_after_loss_to_followup"
    | "other" {
    // Default to new case
    if (!screeningData) return "new_case";

    // Logic to determine classification based on patient history
    // This is just a placeholder and should be updated with actual business logic
    const symptoms = screeningData?.symptoms || {};
    const history = screeningData?.patient_history || {};

    return "new_case";
  }

  // Helper: Add patient timeline entry
  private async createTimelineEntry(
    patientRef: string,
    tbCode: string,
    info: string,
    entryType: string
  ): Promise<void> {
    try {
      await addDoc(collection(db, "patient_timeline"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        info: info,
        entry_type: entryType,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error creating timeline entry:", error);
      // Don't throw here to prevent the main operation from failing
    }
  }

  // Helper: Convert JS Dates to Firestore Timestamps
  private convertDatesToTimestamps(data: any): any {
    const result = { ...data };

    // List all possible date fields
    const dateFields = [
      "date_reported",
      "diagnosis_date",
      "chest_xray_date",
      "smear_microscopy_date",
      "genexpert_date",
      "culture_date",
      "treatment_start_date",
      "outcome_date",
      "next_followup_date",
    ];

    for (const field of dateFields) {
      if (result[field] instanceof Date) {
        result[field] = Timestamp.fromDate(result[field]);
      }
    }

    return result;
  }

  // Helper: Log deletion for audit purposes
  private async logDeletion(
    id: string,
    notification: TbNotificationFormDataExtended
  ): Promise<void> {
    try {
      await addDoc(collection(db, "audit_logs"), {
        action: "delete",
        collection: this.collectionName,
        document_id: id,
        record_data: notification,
        timestamp: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error logging deletion:", error);
      // Don't throw here to prevent the main operation from failing
    }
  }

  // AUTOMATION FUNCTIONS FOR TRIGGER EVENTS

  /**
   * Automatically creates a TB notification when a TB diagnosis is confirmed
   * @param patientId ID of the patient diagnosed with TB
   * @param tbCode The patient's TB code
   * @param diagnosisDetails Additional diagnosis details
   */
  async autoCreateNotificationOnDiagnosis(
    patientId: string,
    tbCode: string,
    diagnosisDetails: {
      classification:
        | "new_case"
        | "relapse"
        | "treatment_after_failure"
        | "treatment_after_loss_to_followup"
        | "other";
      site_of_disease: "pulmonary" | "extrapulmonary" | "both";
      diagnosisDate: Date;
      bacteriologicallyConfirmed: boolean;
      healthcareWorkerId?: string;
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification creation for diagnosis of patient ${patientId}`
      );

      // 1. Auto-fill form with patient data
      const prefillData = await this.prefillFromPatientData(patientId, tbCode);

      // 2. Override with diagnosis-specific details
      const notificationData: TbNotificationFormDataExtended = {
        ...prefillData,
        patient_ref: patientId,
        tb_code: tbCode,
        date_reported: new Date(),
        diagnosis_date: diagnosisDetails.diagnosisDate,
        classification: diagnosisDetails.classification,
        site_of_disease: diagnosisDetails.site_of_disease,
        bacteriologically_confirmed:
          diagnosisDetails.bacteriologicallyConfirmed,
        notification_reason: "new_diagnosis",
        tb_case_number: `TB-${tbCode}-${new Date().getFullYear()}`, // Generate temporary case number
        treatment_started: false,
      } as TbNotificationFormDataExtended;

      // 3. Create the notification
      const notificationId = await this.createTbNotification(
        notificationData,
        diagnosisDetails.healthcareWorkerId,
        patientId,
        tbCode
      );

      console.log(`Auto-created TB notification with ID: ${notificationId}`);
      return notificationId;
    } catch (error) {
      console.error(
        "Error in auto-creating TB notification on diagnosis:",
        error
      );
      return null;
    }
  }

  /**
   * Automatically creates a TB notification when treatment is started
   * @param patientId ID of the patient starting treatment
   * @param tbCode The patient's TB code
   * @param treatmentDetails Treatment details
   */
  async autoCreateNotificationOnTreatmentStart(
    patientId: string,
    tbCode: string,
    treatmentDetails: {
      startDate: Date;
      regimen: string;
      healthcareWorkerId?: string;
      facilityCityProvince?: { city: string; province: string };
      facilityName?: string;
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification for treatment start of patient ${patientId}`
      );

      // Check if notification already exists
      const existingNotifications = await this.filterTbNotifications({
        tbCaseNumber: `TB-${tbCode}-${new Date().getFullYear()}`,
      });

      // If notification exists, update it instead of creating new
      if (existingNotifications.length > 0) {
        const notificationId = existingNotifications[0].id!;

        await this.updateTbNotification(
          notificationId,
          {
            treatment_started: true,
            treatment_start_date: treatmentDetails.startDate,
            regimen: treatmentDetails.regimen,
            notification_reason: "update_treatment",
            notification_status: "updated_with_treatment",
            workflow_status: "treatment_started",
          },
          treatmentDetails.healthcareWorkerId
        );

        console.log(
          `Updated existing TB notification ${notificationId} with treatment info`
        );
        return notificationId;
      }
      // Otherwise create a new notification
      else {
        // Prefill data from patient
        const prefillData = await this.prefillFromPatientData(
          patientId,
          tbCode
        );

        const notificationData: TbNotificationFormDataExtended = {
          ...prefillData,
          patient_ref: patientId,
          tb_code: tbCode,
          date_reported: new Date(),
          diagnosis_date: new Date(), // Should ideally have actual diagnosis date
          treatment_started: true,
          treatment_start_date: treatmentDetails.startDate,
          regimen: treatmentDetails.regimen,
          notification_reason: "new_diagnosis",
          tb_case_number: `TB-${tbCode}-${new Date().getFullYear()}`,
          city:
            treatmentDetails.facilityCityProvince?.city ||
            prefillData.city ||
            "",
          province:
            treatmentDetails.facilityCityProvince?.province ||
            prefillData.province ||
            "",
          facility_name: treatmentDetails.facilityName || "",
        } as TbNotificationFormDataExtended;

        const notificationId = await this.createTbNotification(
          notificationData,
          treatmentDetails.healthcareWorkerId,
          patientId,
          tbCode
        );

        console.log(
          `Auto-created TB notification with ID: ${notificationId} for treatment start`
        );
        return notificationId;
      }
    } catch (error) {
      console.error(
        "Error in auto-creating TB notification on treatment start:",
        error
      );
      return null;
    }
  }

  /**
   * Automatically creates a TB notification when drug-resistant TB is detected
   * @param patientId ID of the patient with drug-resistant TB
   * @param tbCode The patient's TB code
   * @param drTbDetails Drug-resistant TB details
   */
  async autoCreateNotificationOnDrTbDetection(
    patientId: string,
    tbCode: string,
    drTbDetails: {
      detectionDate: Date;
      drugResistanceType: "RR-TB" | "MDR-TB" | "XDR-TB" | "Other";
      detectionMethod: string;
      healthcareWorkerId?: string;
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification for DR-TB detection for patient ${patientId}`
      );

      // Check if notification already exists
      const existingNotifications = await this.filterTbNotifications({
        tbCaseNumber: `TB-${tbCode}-${new Date().getFullYear()}`,
      });

      // Create notification data for DR-TB
      const drTbData = {
        drug_resistance_detected: true,
        drug_resistance_type: drTbDetails.drugResistanceType,
        drug_resistance_detection_date: drTbDetails.detectionDate,
        drug_resistance_detection_method: drTbDetails.detectionMethod,
        notification_reason:
          existingNotifications.length > 0
            ? ("update_treatment" as const)
            : ("new_diagnosis" as const),
        remarks: `Drug-resistant TB detected on ${drTbDetails.detectionDate.toLocaleDateString()}. Type: ${
          drTbDetails.drugResistanceType
        }, Method: ${drTbDetails.detectionMethod}`,
      };

      // If notification exists, update it
      if (existingNotifications.length > 0) {
        const notificationId = existingNotifications[0].id!;

        await this.updateTbNotification(
          notificationId,
          drTbData,
          drTbDetails.healthcareWorkerId
        );

        console.log(
          `Updated existing TB notification ${notificationId} with DR-TB info`
        );
        return notificationId;
      }
      // Otherwise create a new notification
      else {
        // Prefill data from patient
        const prefillData = await this.prefillFromPatientData(
          patientId,
          tbCode
        );

        const notificationData: TbNotificationFormDataExtended = {
          ...prefillData,
          ...drTbData,
          patient_ref: patientId,
          tb_code: tbCode,
          date_reported: new Date(),
          diagnosis_date: drTbDetails.detectionDate,
          tb_case_number: `TB-${tbCode}-${new Date().getFullYear()}`,
        } as TbNotificationFormDataExtended;

        const notificationId = await this.createTbNotification(
          notificationData,
          drTbDetails.healthcareWorkerId,
          patientId,
          tbCode
        );

        console.log(
          `Auto-created TB notification with ID: ${notificationId} for DR-TB`
        );

        // Create timeline entry for DR-TB
        await this.createTimelineEntry(
          patientId,
          tbCode,
          `Drug-resistant TB detected: ${drTbDetails.drugResistanceType}. Notification submitted to NTP.`,
          "dr_tb_detection"
        );

        return notificationId;
      }
    } catch (error) {
      console.error("Error in auto-creating TB notification for DR-TB:", error);
      return null;
    }
  }

  /**
   * Automatically creates a TB notification for classification changes
   * @param patientId ID of the patient
   * @param tbCode The patient's TB code
   * @param classificationDetails New classification details
   */
  async autoCreateNotificationOnClassificationChange(
    patientId: string,
    tbCode: string,
    classificationDetails: {
      oldClassification: string;
      newClassification:
        | "new_case"
        | "relapse"
        | "treatment_after_failure"
        | "treatment_after_loss_to_followup"
        | "other";
      changeDate: Date;
      reason: string;
      healthcareWorkerId?: string;
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification for classification change of patient ${patientId}`
      );

      // Check if notification already exists
      const existingNotifications = await this.filterTbNotifications({
        tbCaseNumber: `TB-${tbCode}-${new Date().getFullYear()}`,
      });

      const classificationChangeData = {
        classification: classificationDetails.newClassification,
        notification_reason: "update_treatment" as const,
        remarks: `Classification changed from ${
          classificationDetails.oldClassification
        } to ${
          classificationDetails.newClassification
        } on ${classificationDetails.changeDate.toLocaleDateString()}. Reason: ${
          classificationDetails.reason
        }`,
      };

      // If notification exists, update it
      if (existingNotifications.length > 0) {
        const notificationId = existingNotifications[0].id!;

        await this.updateTbNotification(
          notificationId,
          classificationChangeData,
          classificationDetails.healthcareWorkerId
        );

        console.log(
          `Updated existing TB notification ${notificationId} with classification change`
        );

        // Add timeline entry for classification change
        await this.createTimelineEntry(
          patientId,
          tbCode,
          `Patient classification changed to ${classificationDetails.newClassification}. Reason: ${classificationDetails.reason}`,
          "classification_change"
        );

        return notificationId;
      }
      // Otherwise create a new notification
      else {
        // Prefill data from patient
        const prefillData = await this.prefillFromPatientData(
          patientId,
          tbCode
        );

        const notificationData: TbNotificationFormDataExtended = {
          ...prefillData,
          ...classificationChangeData,
          patient_ref: patientId,
          tb_code: tbCode,
          date_reported: new Date(),
          diagnosis_date: classificationDetails.changeDate,
          tb_case_number: `TB-${tbCode}-${new Date().getFullYear()}`,
        } as TbNotificationFormDataExtended;

        const notificationId = await this.createTbNotification(
          notificationData,
          classificationDetails.healthcareWorkerId,
          patientId,
          tbCode
        );

        console.log(
          `Auto-created TB notification with ID: ${notificationId} for classification change`
        );
        return notificationId;
      }
    } catch (error) {
      console.error(
        "Error in auto-creating TB notification for classification change:",
        error
      );
      return null;
    }
  }

  /**
   * Automatically creates a TB notification when patient is transferred
   * @param patientId ID of the patient being transferred
   * @param tbCode The patient's TB code
   * @param transferDetails Transfer details
   */
  async autoCreateNotificationOnPatientTransfer(
    patientId: string,
    tbCode: string,
    transferDetails: {
      transferDate: Date;
      fromFacility: string;
      toFacility: string;
      reasonForTransfer: string;
      treatmentStatus: string;
      healthcareWorkerId?: string;
      facilityCityProvince?: { city: string; province: string };
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification for patient transfer: ${patientId}`
      );

      // Prefill data from patient
      const prefillData = await this.prefillFromPatientData(patientId, tbCode);

      // Create transfer notification data
      const transferData: TbNotificationFormDataExtended = {
        ...prefillData,
        patient_ref: patientId,
        tb_code: tbCode,
        date_reported: new Date(),
        notification_reason: "update_treatment",
        facility_name: transferDetails.toFacility,
        city:
          transferDetails.facilityCityProvince?.city || prefillData.city || "",
        province:
          transferDetails.facilityCityProvince?.province ||
          prefillData.province ||
          "",
        remarks: `Patient transferred from ${transferDetails.fromFacility} to ${
          transferDetails.toFacility
        } on ${transferDetails.transferDate.toLocaleDateString()}. Reason: ${
          transferDetails.reasonForTransfer
        }. Treatment status: ${transferDetails.treatmentStatus}`,
        tb_case_number: `TB-TRANSFER-${tbCode}-${new Date()
          .getTime()
          .toString()
          .slice(-6)}`,
      } as TbNotificationFormDataExtended;

      // Create the notification
      const notificationId = await this.createTbNotification(
        transferData,
        transferDetails.healthcareWorkerId,
        patientId,
        tbCode
      );

      // Create timeline entry for transfer
      await this.createTimelineEntry(
        patientId,
        tbCode,
        `Patient transferred to ${transferDetails.toFacility}. Reason: ${transferDetails.reasonForTransfer}`,
        "patient_transfer"
      );

      console.log(
        `Auto-created TB notification for transfer with ID: ${notificationId}`
      );
      return notificationId;
    } catch (error) {
      console.error(
        "Error in auto-creating TB notification for patient transfer:",
        error
      );
      return null;
    }
  }

  /**
   * Automatically creates a TB notification for treatment outcome
   * @param patientId ID of the patient
   * @param tbCode The patient's TB code
   * @param outcomeDetails Outcome details
   */
  async autoCreateNotificationOnTreatmentOutcome(
    patientId: string,
    tbCode: string,
    outcomeDetails: {
      outcome:
        | "cured"
        | "completed"
        | "failed"
        | "died"
        | "lost_to_followup"
        | "not_evaluated";
      outcomeDate: Date;
      remarks?: string;
      healthcareWorkerId?: string;
    }
  ): Promise<string | null> {
    try {
      console.log(
        `Automating TB notification for treatment outcome of patient ${patientId}`
      );

      // Check if notification already exists
      const existingNotifications = await this.filterTbNotifications({
        tbCaseNumber: `TB-${tbCode}-${new Date().getFullYear()}`,
      });

      const outcomeData = {
        treatment_outcome: outcomeDetails.outcome,
        outcome_date: outcomeDetails.outcomeDate,
        notification_reason: "final_outcome" as const,
        remarks:
          outcomeDetails.remarks ||
          `Treatment outcome recorded as "${
            outcomeDetails.outcome
          }" on ${outcomeDetails.outcomeDate.toLocaleDateString()}.`,
        workflow_status: "completed",
      };

      // If notification exists, update it
      if (existingNotifications.length > 0) {
        const notificationId = existingNotifications[0].id!;

        await this.updateTbNotification(
          notificationId,
          outcomeData,
          outcomeDetails.healthcareWorkerId
        );

        console.log(
          `Updated existing TB notification ${notificationId} with treatment outcome`
        );

        // Add timeline entry for outcome
        await this.createTimelineEntry(
          patientId,
          tbCode,
          `Treatment outcome: ${outcomeDetails.outcome}. ${
            outcomeDetails.remarks || ""
          }`,
          "treatment_outcome"
        );

        return notificationId;
      }
      // Otherwise create a new notification
      else {
        // Prefill data from patient
        const prefillData = await this.prefillFromPatientData(
          patientId,
          tbCode
        );

        const notificationData: TbNotificationFormDataExtended = {
          ...prefillData,
          ...outcomeData,
          patient_ref: patientId,
          tb_code: tbCode,
          date_reported: new Date(),
          tb_case_number: `TB-${tbCode}-${new Date().getFullYear()}`,
        } as TbNotificationFormDataExtended;

        const notificationId = await this.createTbNotification(
          notificationData,
          outcomeDetails.healthcareWorkerId,
          patientId,
          tbCode
        );

        console.log(
          `Auto-created TB notification with ID: ${notificationId} for treatment outcome`
        );
        return notificationId;
      }
    } catch (error) {
      console.error(
        "Error in auto-creating TB notification for treatment outcome:",
        error
      );
      return null;
    }
  }

  /**
   * Automatically creates monthly TB reports
   * @param facilityDetails Facility information
   * @param healthcareWorkerId Healthcare worker creating the report
   * @param reportMonth Month to report (defaults to previous month)
   */
  async autoCreateMonthlyTbReport(
    facilityDetails: {
      name: string;
      city: string;
      province: string;
      zeroReport?: boolean;
    },
    healthcareWorkerId?: string,
    reportMonth?: Date
  ): Promise<string | null> {
    try {
      // Default to previous month if not specified
      const reportDate = reportMonth || new Date();
      reportDate.setMonth(reportDate.getMonth() - 1);

      // Format month and year
      const monthYear = `${
        reportDate.getMonth() + 1
      }/${reportDate.getFullYear()}`;

      console.log(
        `Generating monthly TB report for ${facilityDetails.name}, ${monthYear}`
      );

      // Monthly report data
      const reportData: Partial<TbNotificationFormDataExtended> = {
        notification_reason: "monthly_report",
        facility_name: facilityDetails.name,
        city: facilityDetails.city,
        province: facilityDetails.province,
        date_reported: new Date(),
        tb_case_number: `MONTHLY-${facilityDetails.name
          .substring(0, 3)
          .toUpperCase()}-${monthYear.replace("/", "-")}`,
        remarks: facilityDetails.zeroReport
          ? `Zero TB cases reported for ${monthYear}`
          : `Monthly TB report for ${monthYear}`,
        patient_name: `Monthly Report ${monthYear}`,
        age: 0, // Not applicable for monthly report
        sex: "M", // Not applicable for monthly report
        patient_address: facilityDetails.name,
        contact_number: "",
        has_cough: false,
        has_fever: false,
        has_night_sweats: false,
        has_weight_loss: false,
        chest_xray_done: false,
        bacteriologically_confirmed: false,
        treatment_started: false,
        classification: "other", // Not applicable for monthly report
        site_of_disease: "pulmonary", // Not applicable for monthly report
        hiv_status: "unknown", // Not applicable for monthly report
        final_diagnosis: "Pending",
        referred_for_treatment: false,
        diagnosis_date: new Date(reportDate),
        workflow_status: "notified",
      };

      // Create the notification
      const notificationId = await this.createTbNotification(
        reportData as TbNotificationFormDataExtended,
        healthcareWorkerId
      );

      console.log(`Created monthly TB report with ID: ${notificationId}`);
      return notificationId;
    } catch (error) {
      console.error("Error creating monthly TB report:", error);
      return null;
    }
  }

  // Helper methods to detect when notifications should be triggered

  /**
   * Listens for TB diagnosis confirmations and auto-creates notifications
   * This would be called by other services when a diagnosis is confirmed
   */
  async listenForTbDiagnosisConfirmations() {
    // This would be implemented based on your event system
    // Could be Cloud Functions, Webhooks, or custom event listeners
    console.log("Started listening for TB diagnosis confirmations");
  }

  /**
   * Validates notification data before submission
   * @param data Notification data to validate
   * @returns Validation result with errors if any
   */
  validateNotificationData(data: Partial<TbNotificationFormDataExtended>): {
    isValid: boolean;
    errors: { field: string; message: string }[];
  } {
    const errors: { field: string; message: string }[] = [];

    // Required fields for all notification types
    if (!data.patient_name || data.patient_name.trim() === "") {
      errors.push({
        field: "patient_name",
        message: "Patient name is required",
      });
    }

    if (!data.tb_case_number || data.tb_case_number.trim() === "") {
      errors.push({
        field: "tb_case_number",
        message: "TB case number is required",
      });
    }

    if (!data.date_reported) {
      errors.push({
        field: "date_reported",
        message: "Reporting date is required",
      });
    }

    // Add specific validation based on notification reason
    if (data.notification_reason === "new_diagnosis") {
      if (!data.diagnosis_date) {
        errors.push({
          field: "diagnosis_date",
          message: "Diagnosis date is required for new diagnoses",
        });
      }

      if (!data.classification) {
        errors.push({
          field: "classification",
          message: "TB classification is required for new diagnoses",
        });
      }

      if (!data.site_of_disease) {
        errors.push({
          field: "site_of_disease",
          message: "Site of disease is required for new diagnoses",
        });
      }
    }

    if (
      data.notification_reason === "update_treatment" &&
      data.treatment_started
    ) {
      if (!data.treatment_start_date) {
        errors.push({
          field: "treatment_start_date",
          message:
            "Treatment start date is required when treatment has started",
        });
      }

      if (!data.regimen) {
        errors.push({
          field: "regimen",
          message: "Treatment regimen is required when treatment has started",
        });
      }
    }

    if (data.notification_reason === "final_outcome") {
      if (!data.treatment_outcome) {
        errors.push({
          field: "treatment_outcome",
          message:
            "Treatment outcome is required for final outcome notifications",
        });
      }

      if (!data.outcome_date) {
        errors.push({
          field: "outcome_date",
          message: "Outcome date is required for final outcome notifications",
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Integrates with DR-TB workflow when rifampicin-resistant TB is detected
   * @param patientId Patient ID
   * @param tbCode TB Code
   * @param resultId Lab result ID that confirmed RR-TB
   */
  async processDrTbDetection(
    patientId: string,
    tbCode: string,
    resultId: string
  ): Promise<void> {
    try {
      // Get patient reference
      const patientRef = doc(db, "patients", patientId);

      // Check if patient exists
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found");
      }

      // 1. Create DR-TB notification
      await this.autoCreateNotificationOnDrTbDetection(patientId, tbCode, {
        detectionDate: new Date(),
        drugResistanceType: "RR-TB",
        detectionMethod: "GeneXpert",
      });

      // 2. Update patient DR-TB status
      await updateDoc(patientRef, {
        ds_tb_status: "dr_tb_detected",
        referral_status: "referred_to_dr_tb_center",
        updated_at: serverTimestamp(),
      });

      // 3. Add to patient timeline
      await this.createTimelineEntry(
        patientId,
        tbCode,
        "⚠️ Rifampicin resistance detected. Patient referred to DR-TB center for specialized care.",
        "dr_tb_detection"
      );

      // 4. Create high-priority notification for healthcare workers
      await addDoc(collection(db, "notifications"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        triggered_by: "system",
        notification_type: "CriticalAlert",
        message:
          "CRITICAL: Rifampicin resistance detected for patient. DR-TB workflow initiated.",
        status: "Unread",
        created_at: serverTimestamp(),
      });

      // 5. Check and update any ongoing treatment plans
      const treatmentPlansQuery = query(
        collection(db, "treatment_plan"),
        where("patient_ref", "==", patientRef),
        where("status", "==", "Ongoing")
      );

      const treatmentPlansSnapshot = await getDocs(treatmentPlansQuery);

      if (!treatmentPlansSnapshot.empty) {
        const planDoc = treatmentPlansSnapshot.docs[0];
        const planData = planDoc.data();

        await updateDoc(doc(db, "treatment_plan", planDoc.id), {
          status: "Failed",
          notes: planData.notes
            ? `${planData.notes}\nTreatment stopped due to rifampicin resistance detection.`
            : "Treatment stopped due to rifampicin resistance detection.",
          updated_at: serverTimestamp(),
        });
      }

      console.log(
        "DR-TB workflow initiated successfully for patient:",
        patientId
      );
    } catch (error) {
      console.error("Error processing DR-TB detection:", error);
      throw error;
    }
  }

  // Add more helper methods as needed
}

export const tbNotificationService = new TbNotificationService();

// Workflow integration helpers
export const tbNotificationAutomation = {
  /**
   * Integrates with lab results service to auto-create notifications
   * Call this when a lab result is positive for TB
   */
  async triggerFromPositiveLabResult(
    patientId: string,
    tbCode: string,
    labResultData: {
      resultId: string;
      testType: string;
      result: string;
      testDate: Date;
      testedBy: string;
    }
  ) {
    // Only proceed if result is positive for TB
    if (
      !labResultData.result.toLowerCase().includes("positive") &&
      !labResultData.result.toLowerCase().includes("detected")
    ) {
      console.log("Lab result not positive for TB, skipping notification");
      return null;
    }

    console.log(
      `Triggering TB notification from positive ${labResultData.testType} result`
    );

    // Determine classification (default to new case)
    const classification = "new_case";

    // Determine site of disease based on test type
    let siteOfDisease: "pulmonary" | "extrapulmonary" | "both" = "pulmonary";
    if (labResultData.testType.toLowerCase().includes("extra")) {
      siteOfDisease = "extrapulmonary";
    }

    // Check for drug resistance in GeneXpert results
    let isDrTb = false;
    let resistanceType = "";

    if (
      labResultData.testType === "GeneXpert" &&
      labResultData.result.toLowerCase().includes("rif") &&
      labResultData.result.toLowerCase().includes("resist")
    ) {
      isDrTb = true;
      resistanceType = "RR-TB";
    }

    // Create appropriate notification based on result type
    if (isDrTb) {
      return await tbNotificationService.autoCreateNotificationOnDrTbDetection(
        patientId,
        tbCode,
        {
          detectionDate: labResultData.testDate,
          drugResistanceType: "RR-TB",
          detectionMethod: "GeneXpert",
          healthcareWorkerId: labResultData.testedBy,
        }
      );
    } else {
      return await tbNotificationService.autoCreateNotificationOnDiagnosis(
        patientId,
        tbCode,
        {
          classification: classification,
          site_of_disease: siteOfDisease,
          diagnosisDate: labResultData.testDate,
          bacteriologicallyConfirmed: true,
          healthcareWorkerId: labResultData.testedBy,
        }
      );
    }
  },

  /**
   * Integrates with treatment plan service to auto-create notifications
   * Call this when a treatment plan is created
   */
  async triggerFromTreatmentPlanCreation(
    patientId: string,
    tbCode: string,
    treatmentData: {
      planId: string;
      startDate: Date;
      regimen: string;
      facilityName: string;
      city: string;
      province: string;
      healthcareWorkerId: string;
    },
    batch?: WriteBatch
  ) {
    try {
      // IMPORTANT: We now ALWAYS create a new notification form in the given batch
      // rather than checking for an existing one to ensure atomicity

      // Prepare notification data
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const healthcareWorkerRef = doc(
        db,
        COLLECTIONS.HEALTHCARE_WORKER,
        treatmentData.healthcareWorkerId
      );

      // Prepare notification data
      const notificationData = {
        patient_ref: patientRef,
        tb_code: tbCode,
        date_reported: serverTimestamp(),
        reporting_unit: treatmentData.facilityName,
        province: treatmentData.province,
        city: treatmentData.city,
        classification: "new", // Default to "new" - can be updated
        type_of_tb: "pulmonary", // Default to "pulmonary" - can be updated
        method_of_diagnosis: "GeneXpert", // Default method - can be updated
        hiv_status: "Unknown", // Default to "Unknown" - can be updated
        remarks: `Treatment started on ${treatmentData.startDate.toLocaleDateString()}. Regimen: ${
          treatmentData.regimen
        }`,
        reported_by: healthcareWorkerRef,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      // Create the notification form
      let notificationId: string;

      if (batch) {
        // Use the provided batch
        const notificationDocRef = doc(
          collection(db, COLLECTIONS.TB_NOTIFICATION_FORM)
        );
        batch.set(notificationDocRef, notificationData);
        notificationId = notificationDocRef.id;
        console.log(
          `Created TB notification form with ID ${notificationId} in batch for patient ${patientId}`
        );
      } else {
        // Create with regular addDoc if no batch provided (shouldn't happen with new integration)
        const notificationDocRef = await addDoc(
          collection(db, COLLECTIONS.TB_NOTIFICATION_FORM),
          notificationData
        );
        notificationId = notificationDocRef.id;
        console.log(
          `Created TB notification form with ID ${notificationId} for patient ${patientId}`
        );
      }

      return notificationId;
    } catch (error) {
      console.error("Error triggering TB notification:", error);
      throw error;
    }
  },

  /**
   * Integrates with patient transfer service to auto-create notifications
   * Call this when a patient is transferred
   */
  async triggerFromPatientTransfer(
    patientId: string,
    tbCode: string,
    transferData: {
      transferDate: Date;
      fromFacility: string;
      toFacility: string;
      reasonForTransfer: string;
      treatmentStatus: string;
      healthcareWorkerId?: string;
      city?: string;
      province?: string;
    }
  ) {
    console.log(`Triggering TB notification from patient transfer`);

    return await tbNotificationService.autoCreateNotificationOnPatientTransfer(
      patientId,
      tbCode,
      {
        transferDate: transferData.transferDate,
        fromFacility: transferData.fromFacility,
        toFacility: transferData.toFacility,
        reasonForTransfer: transferData.reasonForTransfer,
        treatmentStatus: transferData.treatmentStatus,
        healthcareWorkerId: transferData.healthcareWorkerId,
        facilityCityProvince: {
          city: transferData.city || "",
          province: transferData.province || "",
        },
      }
    );
  },

  /**
   * Integrates with treatment outcome service to auto-create notifications
   * Call this when a treatment outcome is recorded
   */
  async triggerFromTreatmentOutcome(
    patientId: string,
    tbCode: string,
    outcomeData: {
      outcome:
        | "cured"
        | "completed"
        | "failed"
        | "died"
        | "lost_to_followup"
        | "not_evaluated";
      outcomeDate: Date;
      remarks?: string;
      healthcareWorkerId?: string;
    }
  ) {
    console.log(
      `Triggering TB notification from treatment outcome: ${outcomeData.outcome}`
    );

    return await tbNotificationService.autoCreateNotificationOnTreatmentOutcome(
      patientId,
      tbCode,
      outcomeData
    );
  },

  /**
   * Integrates with classification change events
   * Call this when a patient's classification changes
   */
  async triggerFromClassificationChange(
    patientId: string,
    tbCode: string,
    classificationData: {
      oldClassification: string;
      newClassification:
        | "new_case"
        | "relapse"
        | "treatment_after_failure"
        | "treatment_after_loss_to_followup"
        | "other";
      changeDate: Date;
      reason: string;
      healthcareWorkerId?: string;
    }
  ) {
    console.log(
      `Triggering TB notification from classification change: ${classificationData.oldClassification} → ${classificationData.newClassification}`
    );

    return await tbNotificationService.autoCreateNotificationOnClassificationChange(
      patientId,
      tbCode,
      classificationData
    );
  },

  /**
   * Schedules monthly TB reports for a facility
   * @param facilityDetails Facility information
   * @param healthcareWorkerId Healthcare worker ID
   * @returns Function to cancel the schedule
   */
  scheduleMonthlyReports(
    facilityDetails: {
      name: string;
      city: string;
      province: string;
    },
    healthcareWorkerId?: string
  ) {
    console.log(
      `Scheduling monthly TB reports for facility: ${facilityDetails.name}`
    );

    // In a real implementation, this would set up a recurring job
    // For this example, we'll just return a mock function

    // In production, implement this with a proper scheduling system
    // like cron jobs, cloud functions, or a task queue

    // Return a function that would cancel the scheduled reports
    return () => {
      console.log(
        `Cancelled monthly TB reports for facility: ${facilityDetails.name}`
      );
    };
  },
};
