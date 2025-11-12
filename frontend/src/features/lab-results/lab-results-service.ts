import { db, storage } from "@/lib/firebase";
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
  doc,
  getDoc,
  updateDoc,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { notificationService } from "../notifications/notification-service";
import { drTbWorkflowService } from "./dr-tb-workflow-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import { workflowOrchestrator } from "../workflow/workflow-orchestrator";
import { formatISO } from "date-fns";

export type LabTestType = "Sputum" | "Smear" | "GeneXpert" | "LFT" | "CBC";

export interface LabResult {
  patient_ref: DocumentReference;
  tb_code: string;
  test_type: LabTestType;
  result: string;
  test_date: Date;
  facility_name: string;
  prepared_by: DocumentReference;
  interpreting_physician: string;
  file_upload?: string;
  medical_technologist_name: string;
  medical_technologist_license: string;
  created_at: Date;
  updated_at: Date;
}

const labResultsCollection = collection(db, "lab_results");

export const labResultsService = {
  // Create a pending lab result for reminder scheduling
  async createPendingLabResult(
    patientRef: DocumentReference,
    tbCode: string,
    testType: LabTestType,
    dueDate: Date,
    testedBy?: DocumentReference,
    purpose?: string
  ): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, "lab_results"), {
        patient_ref: patientRef,
        tb_code: tbCode,
        test_type: testType,
        result: "Pending", // Mark as pending
        test_date: dueDate,
        tested_by: testedBy || null,
        file_upload: "",
        status: "Pending", // Add status field
        purpose: purpose || "Treatment monitoring",
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      console.log(
        `📋 Pending ${testType} lab result created with ID: ${docRef.id}`
      );
      return docRef.id;
    } catch (error) {
      console.error("Error creating pending lab result:", error);
      throw error;
    }
  },

  // Upload image to Firebase Storage
  async uploadImage(file: File, tbCode: string): Promise<string> {
    if (!file) throw new Error("No file provided");

    // Verify file is an image
    if (!file.type.startsWith("image/")) {
      throw new Error("Only image files are allowed");
    }

    try {
      // Create a unique filename with timestamp
      const fileExt = file.name.split(".").pop();
      const fileName = `${tbCode}_${Date.now()}.${fileExt}`;
      const storageRef = ref(storage, `lab_results/${fileName}`);

      // Set metadata with CORS settings
      const metadata = {
        contentType: file.type,
        customMetadata: {
          "Access-Control-Allow-Origin": "*",
        },
      };

      // Upload the file with metadata
      await uploadBytes(storageRef, file, metadata);

      // Get download URL
      const downloadURL = await getDownloadURL(storageRef);
      return downloadURL;
    } catch (error) {
      console.error("Error uploading image:", error);
      throw new Error("Failed to upload image. Please try again.");
    }
  },

  // Delete image from Firebase Storage
  async deleteImage(fileUrl: string): Promise<void> {
    if (!fileUrl) return;

    try {
      // For direct fileUrl, we need to extract the path
      // The format is usually like: https://firebasestorage.googleapis.com/v0/b/PROJECT_ID.appspot.com/o/PATH?token=TOKEN
      let filePath;

      if (fileUrl.includes("/o/")) {
        // Extract the path between /o/ and ?
        const pathStart = fileUrl.indexOf("/o/") + 3;
        let pathEnd = fileUrl.indexOf("?", pathStart);
        if (pathEnd === -1) pathEnd = fileUrl.length;

        filePath = decodeURIComponent(fileUrl.substring(pathStart, pathEnd));
      } else {
        // If it's not a standard Firebase Storage URL, use as is
        filePath = fileUrl;
      }

      // Create reference to the file
      const fileRef = ref(storage, filePath);

      // Try to delete the file
      await deleteObject(fileRef);
      console.log("File successfully deleted");
    } catch (error) {
      console.error("Error deleting file:", error);
      // Don't throw - if file doesn't exist, that's okay
    }
  },

  async createLabResult(
    data: Omit<LabResult, "created_at" | "updated_at" | "id">
  ) {
    try {
      // Filter out undefined values to prevent Firebase errors
      const filteredData = Object.fromEntries(
        Object.entries(data).filter(([_, value]) => value !== undefined)
      );

      const docRef = await addDoc(collection(db, "lab_results"), {
        ...filteredData,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });

      const formattedTestDate = data.test_date
        ? formatISO(new Date(data.test_date), { representation: "date" })
        : "N/A";

      // Check for rifampicin resistance in GeneXpert results
      if (
        data.test_type === "GeneXpert" &&
        data.result.toLowerCase().includes("rifampicin resistance detected")
      ) {
        // Process the DR-TB detection
        await drTbWorkflowService.processRifampicinResistance(
          data.patient_ref,
          data.tb_code,
          docRef.id
        );
      }

      // ===== CURE DETERMINATION INTEGRATION =====
      try {
        // Get patient ID for workflow integration
        const patientDoc = await getDoc(data.patient_ref);
        const patientId = patientDoc.id;

        // Check if this is a bacteriological test that could be used for cure evaluation
        if (["GeneXpert", "Sputum", "Smear"].includes(data.test_type)) {
          const resultLower = data.result.toLowerCase();
          const isPositiveResult =
            resultLower.includes("mtb detected") ||
            resultLower.includes("positive") ||
            resultLower.includes("acid fast bacilli seen") ||
            resultLower.includes("afb seen");

          // For initial positive results (potential initial bacteriological confirmation)
          if (isPositiveResult) {
            await workflowOrchestrator.trackInitialBacteriologicalConfirmation(
              patientId,
              {
                testType: data.test_type as "GeneXpert" | "Sputum" | "Smear",
                result: data.result,
                testDate: data.test_date,
              }
            );
            console.log(
              `📝 Initial bacteriological confirmation tracked for patient ${patientId}`
            );
          }

          // For follow-up results during treatment (both positive and negative)
          if (data.test_type === "Sputum" || data.test_type === "Smear") {
            await workflowOrchestrator.processFollowUpLabResult(patientId, {
              testType: data.test_type as "Sputum" | "Smear",
              result: data.result,
              testDate: data.test_date,
            });
            console.log(
              `📋 Follow-up lab result processed for cure evaluation: ${data.test_type} - ${data.result}`
            );
          }
        }
      } catch (cureIntegrationError) {
        console.error(
          "Error in cure determination integration:",
          cureIntegrationError
        );
        // Don't fail lab result creation if cure integration fails
      }

      // Automation: If result is critical/abnormal, notify and log
      const criticalKeywords = ["positive", "abnormal", "critical", "detected"];
      const isCritical = criticalKeywords.some((kw) =>
        data.result?.toLowerCase().includes(kw)
      );

      if (isCritical) {
        try {
          // Notify healthcare workers
          const healthcareWorkersQuery = collection(db, "healthcare_workers");
          const healthcareWorkersSnapshot = await getDocs(
            healthcareWorkersQuery
          );

          // Create a reference to the lab result
          const labResultRef = doc(db, "lab_results", docRef.id);

          // Get healthcare workers and notify each
          for (const hwDoc of healthcareWorkersSnapshot.docs) {
            const hwData = hwDoc.data();
            if (hwData.user_ref) {
              const message = `Critical lab result (${data.test_type}) for patient with TB Code ${data.tb_code}: ${data.result}`;
              await notificationService.createCriticalAlert(
                data.patient_ref,
                data.tb_code,
                hwData.user_ref,
                "lab_result",
                message,
                labResultRef
              );
            }
          }

          // Notify admins
          const adminsQuery = collection(db, "admin");
          const adminsSnapshot = await getDocs(adminsQuery);

          for (const adminDoc of adminsSnapshot.docs) {
            const adminData = adminDoc.data();
            if (adminData.user_ref) {
              const message = `Critical lab result (${data.test_type}) for patient with TB Code ${data.tb_code}: ${data.result}`;
              await notificationService.createCriticalAlert(
                data.patient_ref,
                data.tb_code,
                adminData.user_ref,
                "lab_result",
                message,
                labResultRef
              );
            }
          }

          // Log in patient timeline (Refactored)
          try {
            await patientTimelineService.addTimelineEntry({
              patient_ref: data.patient_ref,
              tb_code: data.tb_code,
              info: `Critical Lab Result: ${data.test_type} - ${data.result}. Test Date: ${formattedTestDate}. Result ID: ${docRef.id}.`,
            });
          } catch (timelineError) {
            console.error(
              "Error logging critical lab result to timeline:",
              timelineError
            );
          }
        } catch (notifyError) {
          console.error(
            "Error sending critical result notifications:",
            notifyError
          );
          // Continue execution - don't fail the lab result creation if notifications fail
        }
      }

      // Add to patient timeline (Refactored general log)
      // This log should occur regardless of criticality, so it's placed outside the isCritical block.
      // However, if it was critical, the more specific log above already fired.
      // To avoid duplicate general message if critical was already logged:
      if (!isCritical) {
        // Only log general if not already logged as critical
        try {
          await patientTimelineService.addTimelineEntry({
            patient_ref: data.patient_ref,
            tb_code: data.tb_code,
            info: `Lab Result Recorded: ${data.test_type} - ${data.result}. Test Date: ${formattedTestDate}. Result ID: ${docRef.id}.`,
          });
        } catch (timelineError) {
          console.error(
            "Error logging general lab result to timeline:",
            timelineError
          );
        }
      }

      return docRef.id;
    } catch (error) {
      console.error("Error creating lab result:", error);
      throw error;
    }
  },

  async getLabResult(labResultId: string) {
    try {
      const docRef = doc(db, "lab_results", labResultId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
        };
      }

      throw new Error("Lab result not found");
    } catch (error) {
      console.error("Error getting lab result:", error);
      throw error;
    }
  },

  async updateLabResult(
    labResultId: string,
    data: Partial<Omit<LabResult, "created_at" | "id">>
  ) {
    try {
      const docRef = doc(db, "lab_results", labResultId);

      // Fetch original data for complete logging information
      let originalData: LabResult | null = null;
      try {
        const originalSnap = await getDoc(docRef);
        if (originalSnap.exists()) {
          originalData = originalSnap.data() as LabResult;
        }
      } catch (fetchError) {
        console.error(
          "Error fetching original lab result for timeline log:",
          fetchError
        );
      }

      await updateDoc(docRef, {
        ...data,
        updated_at: serverTimestamp(),
      });

      // Log to patient timeline
      if (originalData) {
        // Only log if we have the original data for context
        try {
          const testTypeForLog = data.test_type || originalData.test_type;
          const resultForLog = data.result || originalData.result;
          const testDateForLog = data.test_date
            ? new Date(data.test_date)
            : originalData.test_date
            ? new Date(originalData.test_date)
            : null;
          const formattedTestDate = testDateForLog
            ? formatISO(testDateForLog, { representation: "date" })
            : "N/A";

          await patientTimelineService.addTimelineEntry({
            patient_ref: originalData.patient_ref, // Use original ref
            tb_code: originalData.tb_code, // Use original tb_code
            info: `Lab Result Updated: ${testTypeForLog} - ${resultForLog}. Test Date: ${formattedTestDate}. Result ID: ${labResultId}.`,
          });
        } catch (timelineError) {
          console.error(
            "Error logging lab result update to timeline:",
            timelineError
          );
        }
      } else {
        // Fallback log if original data couldn't be fetched
        try {
          // Attempt to use patient_ref and tb_code from the update data if available, though less likely
          const patientRefFromUpdate = data.patient_ref as
            | DocumentReference
            | undefined;
          const tbCodeFromUpdate = data.tb_code as string | undefined;

          if (patientRefFromUpdate && tbCodeFromUpdate) {
            await patientTimelineService.addTimelineEntry({
              patient_ref: patientRefFromUpdate,
              tb_code: tbCodeFromUpdate,
              info: `Lab Result (ID: ${labResultId}) updated. Test Type: ${
                data.test_type || "Unknown"
              }, Result: ${data.result || "Unknown"}.`,
            });
          } else {
            console.warn(
              "Skipped timeline log for lab update due to missing patient_ref/tb_code context."
            );
          }
        } catch (timelineError) {
          console.error(
            "Error logging lab result update (fallback) to timeline:",
            timelineError
          );
        }
      }

      return labResultId;
    } catch (error) {
      console.error("Error updating lab result:", error);
      throw error;
    }
  },

  async getLabResultsByPatient(patientId: string) {
    const patientRef = doc(db, "patients", patientId);
    const q = query(
      labResultsCollection,
      where("patient_ref", "==", patientRef),
      orderBy("test_date", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  async getLabResultsByTbCode(tbCode: string) {
    const q = query(
      labResultsCollection,
      where("tb_code", "==", tbCode),
      orderBy("test_date", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  async getLabResultsByTestType(patientId: string, testType: LabTestType) {
    const patientRef = doc(db, "patients", patientId);
    const q = query(
      labResultsCollection,
      where("patient_ref", "==", patientRef),
      where("test_type", "==", testType),
      orderBy("test_date", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },
};

// Function added for NTP Referral Form
export const fetchPatientLabResults = async (patientId: string) => {
  try {
    return await labResultsService.getLabResultsByPatient(patientId);
  } catch (error) {
    console.error("Error fetching patient lab results:", error);
    return [];
  }
};
