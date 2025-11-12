import {
  collection,
  doc,
  getDocs,
  query,
  where,
  addDoc,
  serverTimestamp,
  orderBy,
  DocumentReference,
  updateDoc,
  getDoc,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Screening, ScreeningResult } from "./screening-schema";
import { presumptiveTbMasterlistService } from "@/features/presumptive-tb-masterlist/services/presumptive-tb-masterlist-service";
import { patientTimelineService } from "../patient-timeline/patient-timeline-service";
import {
  createScreeningProgressEntry,
  ScreeningAssessmentData,
} from "../patient-progress/services/patient-progress-service";

// Collections
const SCREENING_COLLECTION = "screening";
const SCREENING_RESULTS_COLLECTION = "screening_results";

// Helper function to resolve user ID to healthcare worker ID
const resolveHealthcareWorkerRef = async (
  userIdOrHcwIdOrRef: string | DocumentReference
): Promise<DocumentReference | null> => {
  try {
    // If it's already a DocumentReference, validate it points to healthcare_workers
    if (typeof userIdOrHcwIdOrRef !== "string") {
      const ref = userIdOrHcwIdOrRef as DocumentReference;
      if (ref.path.startsWith("healthcare_worker/")) {
        return ref;
      } else {
        console.warn(
          "DocumentReference is not pointing to healthcare_worker collection:",
          ref.path
        );
        return null;
      }
    }

    const idString = userIdOrHcwIdOrRef as string;
    console.log("🔍 Resolving healthcare worker reference for ID:", idString);

    // First, try as healthcare worker ID directly
    const directHcwRef = doc(db, "healthcare_worker", idString);
    const directHcwDoc = await getDoc(directHcwRef);

    if (directHcwDoc.exists()) {
      console.log(
        "✅ Found healthcare worker document directly with ID:",
        idString
      );
      return directHcwRef;
    }

    // If not found directly, assume it's a user ID and search for healthcare worker with this user_ref
    console.log("🔍 Searching for healthcare worker with user_ref:", idString);
    const userRef = doc(db, "users", idString);
    const hcwQuery = query(
      collection(db, "healthcare_worker"),
      where("user_ref", "==", userRef)
    );

    const hcwSnapshot = await getDocs(hcwQuery);

    if (!hcwSnapshot.empty) {
      const hcwDoc = hcwSnapshot.docs[0];
      console.log(
        "✅ Found healthcare worker document with user_ref:",
        idString,
        "-> HCW ID:",
        hcwDoc.id
      );
      return doc(db, "healthcare_worker", hcwDoc.id);
    }

    console.error(
      "❌ No healthcare worker found for ID:",
      idString,
      "(tried both as HCW ID and user ID)"
    );
    return null;
  } catch (error) {
    console.error("❌ Error resolving healthcare worker reference:", error);
    return null;
  }
};

// Create a new screening record or update existing one
export const createScreening = async (
  screeningData: Screening,
  isUpdate: boolean = false,
  existingDocId: string = ""
): Promise<{ id: string }> => {
  try {
    console.log("========================================");
    console.log("📝 createScreening service called with:", screeningData);
    console.log("is_presumptive_tb value:", screeningData.is_presumptive_tb);
    console.log("isUpdate:", isUpdate);
    console.log("existingDocId:", existingDocId);

    let patientNameForLog = "Unknown Patient";
    let tbCodeForLog = screeningData.tb_code || "N/A";
    let patientRefForLog: DocumentReference | null = null;

    // Resolve patient reference
    if (screeningData.patient_ref) {
      patientRefForLog =
        typeof screeningData.patient_ref === "string"
          ? doc(db, "patients", screeningData.patient_ref)
          : screeningData.patient_ref;
      try {
        const patientDoc = await getDoc(patientRefForLog);
        if (patientDoc.exists()) {
          const pData = patientDoc.data();
          patientNameForLog =
            `${pData?.first_name || ""} ${pData?.last_name || ""}`.trim() ||
            "Patient";
          if (!tbCodeForLog || tbCodeForLog === "N/A") {
            tbCodeForLog = pData?.tb_code || "N/A";
          }
        }
      } catch (e) {
        console.error(
          "Error fetching patient name/tb_code for screening log:",
          e
        );
      }
    }

    // Resolve healthcare worker reference
    let healthcareWorkerRefForLog: DocumentReference | null = null;
    if (screeningData.healthcare_worker_ref) {
      healthcareWorkerRefForLog = await resolveHealthcareWorkerRef(
        screeningData.healthcare_worker_ref
      );
      if (!healthcareWorkerRefForLog) {
        console.error(
          "❌ Failed to resolve healthcare worker reference:",
          screeningData.healthcare_worker_ref
        );
        throw new Error("Invalid healthcare worker reference provided");
      }
    }

    // Prepare the data with resolved references
    const resolvedScreeningData = {
      ...screeningData,
      patient_ref: patientRefForLog,
      healthcare_worker_ref: healthcareWorkerRefForLog,
    };

    let screeningId = "";
    let isNewRecord = false;

    if (isUpdate && existingDocId) {
      const screeningDocRef = doc(db, SCREENING_COLLECTION, existingDocId);
      await setDoc(
        screeningDocRef,
        { ...resolvedScreeningData, updated_at: serverTimestamp() },
        { merge: true }
      );
      screeningId = existingDocId;
      console.log("✅ Screening document updated with ID:", screeningId);
    } else {
      isNewRecord = true;
      const screeningRef = await addDoc(collection(db, SCREENING_COLLECTION), {
        ...resolvedScreeningData,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      screeningId = screeningRef.id;
      console.log("✅ Screening document created with ID:", screeningId);
    }

    if (patientRefForLog) {
      try {
        const symptomsSummary =
          [
            resolvedScreeningData.has_cough ? "Cough" : null,
            resolvedScreeningData.has_unexplained_fever ? "Fever" : null,
            resolvedScreeningData.has_unexplained_weightloss
              ? "Weight Loss"
              : null,
            resolvedScreeningData.has_nightsweats ? "Night Sweats" : null,
          ]
            .filter(Boolean)
            .join(", ") || "No clear symptoms reported";

        let logMessage = isNewRecord
          ? `TB screening performed for ${patientNameForLog}. Symptoms: ${symptomsSummary}. Screening ID: ${screeningId}.`
          : `TB screening record updated for ${patientNameForLog}. Symptoms (current): ${symptomsSummary}. Screening ID: ${screeningId}.`;

        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRefForLog,
          tb_code: tbCodeForLog,
          info: logMessage,
        });

        if (typeof resolvedScreeningData.is_presumptive_tb !== "undefined") {
          const outcomeMessage = resolvedScreeningData.is_presumptive_tb
            ? `Screening outcome for ${patientNameForLog}: Presumptive TB. Additional Info: ${
                resolvedScreeningData.additional_info || "N/A"
              }. Screening ID: ${screeningId}.`
            : `Screening outcome for ${patientNameForLog}: Not Presumptive TB. Screening ID: ${screeningId}.`;
          await patientTimelineService.addTimelineEntry({
            patient_ref: patientRefForLog,
            tb_code: tbCodeForLog,
            info: outcomeMessage,
          });
        }
      } catch (timelineError) {
        console.error(
          "Error logging screening to patient timeline:",
          timelineError
        );
      }

      // ✨ CREATE PATIENT PROGRESS ENTRY ✨
      try {
        console.log("📊 Creating patient progress entry for screening");

        const screeningAssessmentData: ScreeningAssessmentData = {
          has_cough: resolvedScreeningData.has_cough,
          has_unexplained_fever: resolvedScreeningData.has_unexplained_fever,
          has_unexplained_weightloss:
            resolvedScreeningData.has_unexplained_weightloss,
          has_nightsweats: resolvedScreeningData.has_nightsweats,
          additional_info: resolvedScreeningData.additional_info,
          is_presumptive_tb: resolvedScreeningData.is_presumptive_tb,
        };

        // Extract patient ID from patient reference
        const patientId =
          typeof patientRefForLog === "string"
            ? patientRefForLog
            : patientRefForLog.id;

        await createScreeningProgressEntry(
          patientId,
          patientRefForLog,
          tbCodeForLog,
          screeningAssessmentData,
          new Date()
        );

        console.log("✅ Patient progress entry created successfully");
      } catch (progressError) {
        console.error(
          "❌ Error creating patient progress entry:",
          progressError
        );
        // Don't throw - we don't want to fail the screening creation
      }
    }

    if (resolvedScreeningData.is_presumptive_tb) {
      console.log(
        "Patient is presumptive TB, creating/updating masterlist entry"
      );
      try {
        // Pass the ScreeningRecord data directly - it already has DocumentReferences
        const masterlistEntryId =
          await createPresumptiveTBMasterlistFromScreening(
            resolvedScreeningData as ScreeningRecord,
            screeningId
          );
        console.log(
          "Created/Updated masterlist entry with ID:",
          masterlistEntryId
        );
      } catch (masterlistError) {
        console.error(
          "❌ Error creating/updating masterlist entry:",
          masterlistError
        );
      }
    } else {
      console.log("Patient is NOT presumptive TB, skipping masterlist entry");
    }

    console.log("========================================");
    return { id: screeningId };
  } catch (error) {
    // Outer catch block for the main function execution
    console.error("❌ Error in createScreening main execution:", error);
    console.error("Error stack:", (error as Error).stack);
    throw error;
  }
};

// Function to create a presumptive TB masterlist entry from screening data
export const createPresumptiveTBMasterlistFromScreening = async (
  screeningData: ScreeningRecord,
  screeningId: string
) => {
  try {
    console.log("--------------------------------------------------");
    console.log("CREATING PRESUMPTIVE TB MASTERLIST ENTRY - DEBUG INFO");
    console.log("Screening ID:", screeningId);
    console.log("is_presumptive_tb flag:", screeningData.is_presumptive_tb);
    console.log("Full screening data:", JSON.stringify(screeningData, null, 2));

    // Only create an entry if patient is presumptive TB
    if (!screeningData.is_presumptive_tb) {
      console.log(
        "⚠️ Not creating masterlist entry - patient is not marked as presumptive TB"
      );
      return null;
    }

    console.log(
      "✅ Patient is marked as presumptive TB, proceeding with masterlist entry creation"
    );

    // Get patient data - screeningData.patient_ref is already a DocumentReference
    if (!screeningData.patient_ref) {
      console.error("❌ Patient reference is missing in screening data");
      return null;
    }

    const patientRef = screeningData.patient_ref; // Already a DocumentReference
    console.log("Patient reference path:", patientRef.path);

    const patientDoc = await getDoc(patientRef);
    if (!patientDoc.exists()) {
      console.error(`❌ Patient document not found at: ${patientRef.path}`);
      return null;
    }

    console.log("✅ Patient document exists, proceeding with masterlist entry");
    const patientData = patientDoc.data() as {
      first_name?: string;
      middle_name?: string;
      last_name?: string;
      suffix?: string;
      sex?: string;
      birth_date?: any;
      house_no?: string;
      street?: string;
      barangay?: string;
      city?: string;
      province?: string;
      contact_number?: string;
    };

    console.log(
      "Retrieved patient data:",
      JSON.stringify(patientData, null, 2)
    );

    // Format address parts with fallbacks
    const street = patientData.house_no
      ? `${patientData.house_no} ${patientData.street || ""}`
      : patientData.street || "";
    const address = [
      street,
      patientData.barangay,
      patientData.city,
      patientData.province,
    ]
      .filter(Boolean)
      .join(", ");

    // Calculate age from birth date
    let age = 0;
    if (patientData.birth_date) {
      const birthDate =
        patientData.birth_date instanceof Date
          ? patientData.birth_date
          : patientData.birth_date.toDate();

      const today = new Date();
      age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();

      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < birthDate.getDate())
      ) {
        age--;
      }
    }

    // Format name
    const firstName = patientData.first_name || "";
    const middleName = patientData.middle_name
      ? ` ${patientData.middle_name}`
      : "";
    const lastName = patientData.last_name ? ` ${patientData.last_name}` : "";
    const suffix = patientData.suffix ? ` ${patientData.suffix}` : "";
    const patientName = `${firstName}${middleName}${lastName}${suffix}`.trim();

    // Convert healthcare worker ref to DocumentReference if needed
    const healthcareWorkerRef =
      typeof screeningData.healthcare_worker_ref === "string"
        ? doc(db, "healthcare_workers", screeningData.healthcare_worker_ref)
        : screeningData.healthcare_worker_ref;

    console.log("Healthcare worker reference:", healthcareWorkerRef?.path);

    // Format masterlist entry data
    const masterlistEntry = {
      patient_name: patientName,
      age: age,
      sex: patientData.sex || "",
      address: address,
      contact_number: patientData.contact_number || "",

      screening_date: new Date(),
      symptoms: {
        cough: screeningData.has_cough,
        fever: screeningData.has_unexplained_fever,
        weight_loss: screeningData.has_unexplained_weightloss,
        night_sweats: screeningData.has_nightsweats,
        other: screeningData.additional_info,
      },

      chest_xray_done: false,
      genexpert_done: false,
      smear_microscopy_done: false,

      final_diagnosis: "Pending",
      referred_for_treatment: false,

      healthcare_worker_ref: healthcareWorkerRef,
      patient_ref: patientRef,

      workflow_status: "new",
      tb_code: screeningData.tb_code,

      referral_source: "TB Screening",
    };

    console.log(
      "Final masterlist entry data:",
      JSON.stringify(masterlistEntry, null, 2)
    );

    // Verify all required fields are present
    const requiredFields = [
      "patient_name",
      "age",
      "sex",
      "address",
      "screening_date",
      "symptoms",
      "final_diagnosis",
      "patient_ref",
    ];

    const missingFields = requiredFields.filter((field) => {
      return (
        masterlistEntry[field as keyof typeof masterlistEntry] === undefined ||
        masterlistEntry[field as keyof typeof masterlistEntry] === null
      );
    });

    if (missingFields.length > 0) {
      console.error(
        "❌ Missing required fields in masterlist entry:",
        missingFields
      );
      console.error("This could cause creation to fail silently.");
    }

    // Get healthcare worker ID safely
    const healthcareWorkerId = screeningData.healthcare_worker_ref
      ? typeof screeningData.healthcare_worker_ref === "string"
        ? screeningData.healthcare_worker_ref
        : (screeningData.healthcare_worker_ref as DocumentReference).id
      : undefined;

    // Create the presumptive TB masterlist entry
    try {
      const entryId =
        await presumptiveTbMasterlistService.createPresumptiveTBRecord(
          masterlistEntry,
          healthcareWorkerId
        );

      console.log(
        "✅ Successfully created presumptive TB masterlist entry with ID:",
        entryId
      );
      console.log("--------------------------------------------------");
      return entryId;
    } catch (createError) {
      console.error(
        "❌ Error in presumptiveTbMasterlistService.createPresumptiveTBRecord:",
        createError
      );
      console.log("--------------------------------------------------");
      return null;
    }
  } catch (error) {
    console.error("❌ Error creating presumptive TB masterlist entry:", error);
    console.log("--------------------------------------------------");
    return null; // Don't throw the error to prevent blocking the screening creation
  }
};

// Get all screenings for a specific patient
export const getScreeningByPatient = async (patientId: string) => {
  try {
    const userDoc = doc(db, "users", patientId);
    const q = query(
      collection(db, SCREENING_COLLECTION),
      where("patient_ref", "==", userDoc),
      orderBy("created_at", "desc")
    );

    const snapshot = await getDocs(q);
    const screenings: any[] = [];

    // Iterate through each document returned by the query, and extract the
    // id and data from each document. The data is then spread into an object
    // and assigned to the id property. This object is then pushed into the
    // screenings array.
    snapshot.forEach((doc) => {
      screenings.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    return screenings;
  } catch (error) {
    console.error("Error getting screening:", error);
    throw error;
  }
};

// Get all screenings by TB code
export const getScreeningByTbCode = async (tbCode: string) => {
  try {
    const q = query(
      collection(db, SCREENING_COLLECTION),
      where("tb_code", "==", tbCode)
    );

    const snapshot = await getDocs(q);
    const screenings: any[] = [];

    snapshot.forEach((doc) => {
      screenings.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    return screenings;
  } catch (error) {
    console.error("Error getting screening by TB code:", error);
    throw error;
  }
};

// Create screening result
export const createScreeningResult = async (resultData: ScreeningResult) => {
  try {
    const resultRef = await addDoc(
      collection(db, SCREENING_RESULTS_COLLECTION),
      {
        ...resultData,
        performed_at: resultData.performed_at || new Date(),
        created_at: serverTimestamp(),
      }
    );

    return {
      id: resultRef.id,
    };
  } catch (error) {
    console.error("Error creating screening result:", error);
    throw error;
  }
};

// Get screening result by screening ID
export const getScreeningResult = async (screeningId: string) => {
  try {
    const q = query(
      collection(db, SCREENING_RESULTS_COLLECTION),
      where("screening_id", "==", screeningId)
    );

    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      return null;
    }

    const resultDoc = snapshot.docs[0];

    return {
      id: resultDoc.id,
      ...resultDoc.data(),
    };
  } catch (error) {
    console.error("Error getting screening result:", error);
    throw error;
  }
};

export interface ScreeningRecord {
  patient_ref: DocumentReference;
  tb_code: string;
  healthcare_worker_ref: DocumentReference;
  has_cough: boolean;
  has_unexplained_fever: boolean;
  has_unexplained_weightloss: boolean;
  has_nightsweats: boolean;
  additional_info: string;
  tb_classification?: string;
  is_presumptive_tb?: boolean;
  created_at?: Date;
  updated_at?: Date;
}

const screeningCollection = collection(db, "screening");

export const screeningService = {
  async createScreening(
    data: Omit<ScreeningRecord, "created_at" | "updated_at"> | any,
    isUpdate: boolean = false,
    existingDocId: string = ""
  ): Promise<string | { id: string }> {
    try {
      console.log("========================================");
      console.log("📝 screeningService.createScreening called with:", data);
      console.log("is_presumptive_tb value:", data.is_presumptive_tb);
      console.log("isUpdate:", isUpdate);
      console.log("existingDocId:", existingDocId);

      // Get patient information for logging and progress tracking
      let patientNameForLog = "Unknown Patient";
      let tbCodeForLog = data.tb_code || "N/A";
      let patientRefForLog: DocumentReference | null = null;

      // Resolve patient reference
      if (data.patient_ref) {
        patientRefForLog =
          typeof data.patient_ref === "string"
            ? doc(db, "patients", data.patient_ref)
            : data.patient_ref;
        try {
          const patientDoc = await getDoc(patientRefForLog);
          if (patientDoc.exists()) {
            const pData = patientDoc.data();
            patientNameForLog =
              `${pData?.first_name || ""} ${pData?.last_name || ""}`.trim() ||
              "Patient";
            if (!tbCodeForLog || tbCodeForLog === "N/A") {
              tbCodeForLog = pData?.tb_code || "N/A";
            }
          }
        } catch (e) {
          console.error(
            "Error fetching patient name/tb_code for screening log:",
            e
          );
        }
      }

      // Resolve healthcare worker reference
      let healthcareWorkerRefForLog: DocumentReference | null = null;
      if (data.healthcare_worker_ref) {
        healthcareWorkerRefForLog = await resolveHealthcareWorkerRef(
          data.healthcare_worker_ref
        );
        if (!healthcareWorkerRefForLog) {
          console.error(
            "❌ Failed to resolve healthcare worker reference:",
            data.healthcare_worker_ref
          );
          throw new Error("Invalid healthcare worker reference provided");
        }
      }

      // Prepare the data with resolved references
      const resolvedData = {
        ...data,
        patient_ref: patientRefForLog,
        healthcare_worker_ref: healthcareWorkerRefForLog,
      };

      let screeningId = "";
      let isNewRecord = false;

      if (isUpdate && existingDocId) {
        console.log("Updating existing screening record:", existingDocId);
        const screeningRef = doc(db, "screening", existingDocId);
        await setDoc(
          screeningRef,
          {
            ...resolvedData,
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
        screeningId = existingDocId;
        console.log("✅ Screening document updated with ID:", screeningId);
      } else {
        isNewRecord = true;
        console.log("Creating new screening record");
        const docRef = await addDoc(screeningCollection, {
          ...resolvedData,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
        screeningId = docRef.id;
        console.log("✅ Screening document created with ID:", screeningId);
      }

      // Add patient timeline entry and progress tracking
      if (patientRefForLog) {
        try {
          const symptomsSummary =
            [
              resolvedData.has_cough ? "Cough" : null,
              resolvedData.has_unexplained_fever ? "Fever" : null,
              resolvedData.has_unexplained_weightloss ? "Weight Loss" : null,
              resolvedData.has_nightsweats ? "Night Sweats" : null,
            ]
              .filter(Boolean)
              .join(", ") || "No clear symptoms reported";

          let logMessage = isNewRecord
            ? `TB screening performed for ${patientNameForLog}. Symptoms: ${symptomsSummary}. Screening ID: ${screeningId}.`
            : `TB screening record updated for ${patientNameForLog}. Symptoms (current): ${symptomsSummary}. Screening ID: ${screeningId}.`;

          await patientTimelineService.addTimelineEntry({
            patient_ref: patientRefForLog,
            tb_code: tbCodeForLog,
            info: logMessage,
          });

          if (typeof resolvedData.is_presumptive_tb !== "undefined") {
            const outcomeMessage = resolvedData.is_presumptive_tb
              ? `Screening outcome for ${patientNameForLog}: Presumptive TB. Additional Info: ${
                  resolvedData.additional_info || "N/A"
                }. Screening ID: ${screeningId}.`
              : `Screening outcome for ${patientNameForLog}: Not Presumptive TB. Screening ID: ${screeningId}.`;
            await patientTimelineService.addTimelineEntry({
              patient_ref: patientRefForLog,
              tb_code: tbCodeForLog,
              info: outcomeMessage,
            });
          }
        } catch (timelineError) {
          console.error(
            "Error logging screening to patient timeline:",
            timelineError
          );
        }

        // ✨ CREATE PATIENT PROGRESS ENTRY ✨
        try {
          console.log("📊 Creating patient progress entry for screening");

          const screeningAssessmentData: ScreeningAssessmentData = {
            has_cough: resolvedData.has_cough,
            has_unexplained_fever: resolvedData.has_unexplained_fever,
            has_unexplained_weightloss: resolvedData.has_unexplained_weightloss,
            has_nightsweats: resolvedData.has_nightsweats,
            additional_info: resolvedData.additional_info,
            is_presumptive_tb: resolvedData.is_presumptive_tb,
          };

          // Extract patient ID from patient reference
          const patientId = patientRefForLog.id;

          await createScreeningProgressEntry(
            patientId,
            patientRefForLog,
            tbCodeForLog,
            screeningAssessmentData,
            new Date()
          );

          console.log("✅ Patient progress entry created successfully");
        } catch (progressError) {
          console.error(
            "❌ Error creating patient progress entry:",
            progressError
          );
          // Don't throw - we don't want to fail the screening creation
        }
      }

      // Handle presumptive TB masterlist creation if needed
      if (resolvedData.is_presumptive_tb) {
        console.log(
          "Patient is presumptive TB, creating/updating masterlist entry"
        );
        try {
          // Pass the ScreeningRecord data directly - it already has DocumentReferences
          const masterlistEntryId =
            await createPresumptiveTBMasterlistFromScreening(
              resolvedData as ScreeningRecord,
              screeningId
            );
          console.log(
            "Created/Updated masterlist entry with ID:",
            masterlistEntryId
          );
        } catch (masterlistError) {
          console.error(
            "❌ Error creating/updating masterlist entry:",
            masterlistError
          );
        }
      }

      console.log("========================================");
      return { id: screeningId };
    } catch (error) {
      console.error(
        `Error ${isUpdate ? "updating" : "creating"} screening:`,
        error
      );
      throw error;
    }
  },

  async updateScreening(
    screeningId: string,
    data: Partial<Omit<ScreeningRecord, "created_at" | "updated_at">>
  ): Promise<{ id: string }> {
    try {
      // TODO: SERVICE-LEVEL DECEASED CHECK (CLASS UPDATE)
      // Before proceeding, fetch the screening document to get patient_ref
      // Then fetch the patient document using patient_ref from screening data.
      // const screeningDoc = await getDoc(doc(db, SCREENING_COLLECTION, screeningId));
      // if (screeningDoc.exists()) {
      //   const patientRef = screeningDoc.data().patient_ref;
      //   const patientDoc = await getDoc(patientRef);
      //   if (patientDoc.exists() && patientDoc.data().status === "deceased") {
      //     throw new Error("Cannot update screening for a deceased patient.");
      //   }
      // }

      const screeningRef = doc(db, SCREENING_COLLECTION, screeningId);
      await updateDoc(screeningRef, {
        ...data,
        updated_at: serverTimestamp(),
      });
      return { id: screeningId };
    } catch (error) {
      console.error("Error updating screening:", error);
      throw error;
    }
  },

  async getScreeningByPatient(patientId: string) {
    const patientRef = doc(db, "patients", patientId);
    const q = query(
      screeningCollection,
      where("patient_ref", "==", patientRef),
      orderBy("created_at", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  async getScreeningByHealthcareWorker(healthcareWorkerId: string) {
    const healthcareWorkerRef = doc(
      db,
      "healthcare_workers",
      healthcareWorkerId
    );
    const q = query(
      screeningCollection,
      where("healthcare_worker_ref", "==", healthcareWorkerRef),
      orderBy("created_at", "desc")
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  async getScreeningById(screeningId: string) {
    try {
      const screeningRef = doc(db, "screening", screeningId);
      const screeningDoc = await getDoc(screeningRef);

      if (!screeningDoc.exists()) {
        throw new Error("Screening record not found");
      }

      return {
        id: screeningDoc.id,
        ...screeningDoc.data(),
      };
    } catch (error) {
      console.error("Error getting screening by ID:", error);
      throw error;
    }
  },
};
