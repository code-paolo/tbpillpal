import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";

export interface Patient {
  id: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  tb_code?: string;
  email_address?: string;
  contact_number?: string;
  sex?: string;
  birth_date?: string;
  user_id?: string;
  patient_ref?: DocumentReference;
  user_ref?: any;
}

export class PatientService {
  private collectionName = "patients";

  async getAllPatients(): Promise<Patient[]> {
    try {
      const patientsRef = collection(db, this.collectionName);
      const patientsSnapshot = await getDocs(patientsRef);

      const patients: Patient[] = [];

      for (const patientDoc of patientsSnapshot.docs) {
        const patientData = patientDoc.data();

        // Initialize patient with basic data
        const patient: Patient = {
          id: patientDoc.id,
          first_name: "", // Will be filled from user data
          last_name: "", // Will be filled from user data
          middle_name: undefined,
          tb_code: patientData.tb_code,
          email_address: patientData.email_address,
          contact_number: patientData.contact_number,
          sex: patientData.sex,
          birth_date: patientData.birth_date,
          user_id: patientData.user_id,
        };

        // Try to get user data from user_ref
        if (patientData.user_ref) {
          try {
            console.log(`Getting user data for patient ${patient.id}`);
            let userRef;

            // Handle different types of user_ref
            if (typeof patientData.user_ref === "string") {
              // If userRef is a string path like "users/123"
              const pathParts = patientData.user_ref.split("/");
              userRef = doc(db, pathParts[0], pathParts[1]);
            } else if (
              patientData.user_ref &&
              typeof patientData.user_ref === "object"
            ) {
              if (patientData.user_ref.path) {
                // If userRef has a path property
                const pathParts = patientData.user_ref.path.split("/");
                userRef = doc(db, pathParts[0], pathParts[1]);
              } else if (patientData.user_ref.id) {
                // If userRef has just an id
                userRef = doc(db, "users", patientData.user_ref.id);
              } else if (patientData.user_ref.firestore) {
                // It's already a DocumentReference
                userRef = patientData.user_ref;
              }
            }

            // Get user document if we have a valid reference
            if (userRef) {
              const userDoc = await getDoc(userRef);
              if (userDoc.exists()) {
                const userData = userDoc.data() as {
                  first_name?: string;
                  middle_name?: string;
                  last_name?: string;
                  email_address?: string;
                  contact_number?: string;
                  sex?: string;
                  birth_date?: string;
                };
                // Update patient with user data
                patient.first_name = userData.first_name || "";
                patient.middle_name = userData.middle_name || undefined;
                patient.last_name = userData.last_name || "";
                patient.email_address =
                  userData.email_address || patient.email_address;
                patient.contact_number =
                  userData.contact_number || patient.contact_number;
                patient.sex = userData.sex || patient.sex;
                patient.birth_date = userData.birth_date || patient.birth_date;

                console.log(`Retrieved user data for patient ${patient.id}:`, {
                  first_name: patient.first_name,
                  last_name: patient.last_name,
                });
              } else {
                console.warn(
                  `User document not found for patient ${patient.id}`
                );
              }
            } else {
              console.warn(`Invalid user reference for patient ${patient.id}`);
            }
          } catch (userError) {
            console.error(
              `Error getting user data for patient ${patient.id}:`,
              userError
            );
          }
        } else if (patientData.user_id) {
          // Try using user_id as fallback
          try {
            const userDoc = await getDoc(doc(db, "users", patientData.user_id));
            if (userDoc.exists()) {
              const userData = userDoc.data() as {
                first_name?: string;
                middle_name?: string;
                last_name?: string;
              };
              patient.first_name = userData.first_name || "";
              patient.middle_name = userData.middle_name || undefined;
              patient.last_name = userData.last_name || "";
              // Update other fields if needed
            }
          } catch (userError) {
            console.error(
              `Error getting user data using user_id for patient ${patient.id}:`,
              userError
            );
          }
        }

        patients.push(patient);
      }

      return patients;
    } catch (error) {
      console.error("Error fetching patients:", error);
      throw error;
    }
  }

  async getPatientById(patientId: string): Promise<Patient | null> {
    try {
      const patientRef = doc(db, this.collectionName, patientId);
      const patientDoc = await getDoc(patientRef);

      if (!patientDoc.exists()) {
        return null;
      }

      const patientData = patientDoc.data();
      return {
        id: patientDoc.id,
        first_name: patientData.first_name || "",
        middle_name: patientData.middle_name,
        last_name: patientData.last_name || "",
        tb_code: patientData.tb_code,
        email_address: patientData.email_address,
        contact_number: patientData.contact_number,
        sex: patientData.sex,
        birth_date: patientData.birth_date,
        user_id: patientData.user_id,
      };
    } catch (error) {
      console.error(`Error fetching patient with ID ${patientId}:`, error);
      throw error;
    }
  }

  async getPatientByTbCode(tbCode: string): Promise<Patient | null> {
    try {
      const patientsRef = collection(db, this.collectionName);
      const q = query(patientsRef, where("tb_code", "==", tbCode));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return null;
      }

      const patientDoc = querySnapshot.docs[0];
      const patientData = patientDoc.data();

      return {
        id: patientDoc.id,
        first_name: patientData.first_name || "",
        middle_name: patientData.middle_name,
        last_name: patientData.last_name || "",
        tb_code: patientData.tb_code,
        email_address: patientData.email_address,
        contact_number: patientData.contact_number,
        sex: patientData.sex,
        birth_date: patientData.birth_date,
        user_id: patientData.user_id,
      };
    } catch (error) {
      console.error(`Error fetching patient with TB code ${tbCode}:`, error);
      throw error;
    }
  }

  async getPatientsByUserId(userId: string): Promise<Patient | null> {
    try {
      const patientsRef = collection(db, this.collectionName);
      const q = query(patientsRef, where("user_id", "==", userId));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return null;
      }

      const patientDoc = querySnapshot.docs[0];
      const patientData = patientDoc.data();

      return {
        id: patientDoc.id,
        first_name: patientData.first_name || "",
        middle_name: patientData.middle_name,
        last_name: patientData.last_name || "",
        tb_code: patientData.tb_code,
        email_address: patientData.email_address,
        contact_number: patientData.contact_number,
        sex: patientData.sex,
        birth_date: patientData.birth_date,
        user_id: patientData.user_id,
      };
    } catch (error) {
      console.error(`Error fetching patient with user ID ${userId}:`, error);
      throw error;
    }
  }
}
