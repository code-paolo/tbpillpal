import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";

export interface Patient {
  id: string;
  first_name: string;
  last_name: string;
  tb_code: string;
  sex?: string;
  birth_date?: string;
  user_ref?: any;
}

interface UserData {
  [key: string]: any;
}

export function usePatients() {
  // Get all patients
  const getAllPatients = useQuery({
    queryKey: ["patients"],
    queryFn: async () => {
      try {
        const patientsRef = collection(db, "patients");
        const snapshot = await getDocs(patientsRef);

        const patients = await Promise.all(
          snapshot.docs.map(async (docSnap) => {
            const patientData = docSnap.data();
            let userData: UserData = {};

            // Get user data if available
            if (patientData.user_ref) {
              try {
                const userDoc = await getDoc(patientData.user_ref);
                if (userDoc.exists()) {
                  userData = userDoc.data() as UserData;
                }
              } catch (error) {
                console.error("Error fetching user data:", error);
              }
            }

            return {
              id: docSnap.id,
              ...patientData,
              ...userData,
            };
          })
        );

        return patients;
      } catch (error) {
        console.error("Error fetching patients:", error);
        throw new Error("Failed to fetch patients");
      }
    },
  });

  // Get patient by ID
  const getPatientById = (id: string) =>
    useQuery({
      queryKey: ["patient", id],
      queryFn: async () => {
        try {
          const patientRef = doc(db, "patients", id);
          const docSnap = await getDoc(patientRef);

          if (!docSnap.exists()) {
            throw new Error("Patient not found");
          }

          const patientData = docSnap.data();
          let userData: UserData = {};

          // Get user data if available
          if (patientData.user_ref) {
            try {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                userData = userDoc.data() as UserData;
              }
            } catch (error) {
              console.error("Error fetching user data:", error);
            }
          }

          return {
            id: docSnap.id,
            ...patientData,
            ...userData,
          };
        } catch (error) {
          console.error("Error fetching patient:", error);
          throw new Error("Failed to fetch patient");
        }
      },
      enabled: !!id,
    });

  // Get patient by TB code
  const getPatientByTbCode = (tbCode: string) =>
    useQuery({
      queryKey: ["patient", "tbCode", tbCode],
      queryFn: async () => {
        try {
          const patientsRef = collection(db, "patients");
          const q = query(patientsRef, where("tb_code", "==", tbCode));
          const snapshot = await getDocs(q);

          if (snapshot.empty) {
            throw new Error("Patient not found");
          }

          const docSnap = snapshot.docs[0];
          const patientData = docSnap.data();
          let userData: UserData = {};

          // Get user data if available
          if (patientData.user_ref) {
            try {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                userData = userDoc.data() as UserData;
              }
            } catch (error) {
              console.error("Error fetching user data:", error);
            }
          }

          return {
            id: docSnap.id,
            ...patientData,
            ...userData,
          };
        } catch (error) {
          console.error("Error fetching patient by TB code:", error);
          throw new Error("Failed to fetch patient by TB code");
        }
      },
      enabled: !!tbCode,
    });

  return {
    getAllPatients,
    getPatientById,
    getPatientByTbCode,
  };
}
