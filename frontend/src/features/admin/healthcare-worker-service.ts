import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { HealthcareWorker } from "../common/types/models";

// Collection references
const healthcareWorkersCollection = collection(db, "healthcare_workers");

export const healthcareWorkerService = {
  /**
   * Get all healthcare workers
   */
  async getHealthcareWorkers(): Promise<any[]> {
    try {
      const q = query(healthcareWorkersCollection);
      const querySnapshot = await getDocs(q);

      const healthcareWorkers = [];

      for (const hwDoc of querySnapshot.docs) {
        const hwData = hwDoc.data();

        // Get user data for each healthcare worker
        if (hwData.user_ref) {
          const userDoc = await getDoc(hwData.user_ref);
          if (userDoc.exists()) {
            healthcareWorkers.push({
              id: hwDoc.id,
              ...hwData,
              user: {
                id: userDoc.id,
                ...(userDoc.data() as Record<string, any>),
              },
            });
          }
        }
      }

      return healthcareWorkers;
    } catch (error) {
      console.error("Error getting healthcare workers:", error);
      throw error;
    }
  },

  /**
   * Get healthcare worker by ID
   * @param id Healthcare worker ID
   */
  async getHealthcareWorkerById(id: string): Promise<any> {
    try {
      const docRef = doc(db, "healthcare_workers", id);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        throw new Error("Healthcare worker not found");
      }

      const hwData = docSnap.data();

      // Get user data
      if (hwData.user_ref) {
        const userDoc = await getDoc(hwData.user_ref);
        if (userDoc.exists()) {
          return {
            id: docSnap.id,
            ...hwData,
            user: {
              id: userDoc.id,
              ...(userDoc.data() as Record<string, any>),
            },
          };
        }
      }

      return {
        id: docSnap.id,
        ...hwData,
      };
    } catch (error) {
      console.error("Error getting healthcare worker:", error);
      throw error;
    }
  },

  /**
   * Get healthcare worker by user ID
   * @param userId User ID
   */
  async getHealthcareWorkerByUserId(userId: string): Promise<any> {
    try {
      const userRef = doc(db, "users", userId);
      const q = query(
        healthcareWorkersCollection,
        where("user_ref", "==", userRef)
      );
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        return null;
      }

      const hwDoc = querySnapshot.docs[0];
      const hwData = hwDoc.data();

      // Get user data
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        return {
          id: hwDoc.id,
          ...hwData,
          user: {
            id: userDoc.id,
            ...(userDoc.data() as Record<string, any>),
          },
        };
      }

      return {
        id: hwDoc.id,
        ...hwData,
      };
    } catch (error) {
      console.error("Error getting healthcare worker by user ID:", error);
      throw error;
    }
  },

  /**
   * Create a healthcare worker
   * @param userId The user ID (UID) of the user with healthcare_worker role
   * @param facilityId The facility ID to assign the healthcare worker to
   */
  async createHealthcareWorker(
    userId: string,
    facilityId: string
  ): Promise<string> {
    try {
      // Create references
      const userRef = doc(db, "users", userId);
      const facilityRef = doc(db, "facilities", facilityId);

      // Verify that the user exists and is a healthcare worker
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error("User not found");
      }

      const userData = userDoc.data();
      if (userData.user_type !== "healthcare_worker") {
        throw new Error("User is not a healthcare worker");
      }

      // Verify that the facility exists
      const facilityDoc = await getDoc(facilityRef);
      if (!facilityDoc.exists()) {
        throw new Error("Facility not found");
      }

      // Check if healthcare worker already exists for this user
      const existingHwQuery = query(
        healthcareWorkersCollection,
        where("user_ref", "==", userRef)
      );
      const existingHwSnapshot = await getDocs(existingHwQuery);

      if (!existingHwSnapshot.empty) {
        throw new Error(
          "A healthcare worker record already exists for this user"
        );
      }

      // Create the healthcare worker document
      const healthcareWorkerData = {
        user_ref: userRef,
        facility_ref: facilityRef,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      const docRef = await addDoc(
        healthcareWorkersCollection,
        healthcareWorkerData
      );
      return docRef.id;
    } catch (error) {
      console.error("Error creating healthcare worker:", error);
      throw error;
    }
  },

  /**
   * Update a healthcare worker's facility
   * @param id Healthcare worker ID
   * @param facilityId New facility ID
   */
  async updateHealthcareWorkerFacility(
    id: string,
    facilityId: string
  ): Promise<void> {
    try {
      const docRef = doc(db, "healthcare_workers", id);
      const facilityRef = doc(db, "facilities", facilityId);

      // Verify that the healthcare worker exists
      const hwDoc = await getDoc(docRef);
      if (!hwDoc.exists()) {
        throw new Error("Healthcare worker not found");
      }

      // Verify that the facility exists
      const facilityDoc = await getDoc(facilityRef);
      if (!facilityDoc.exists()) {
        throw new Error("Facility not found");
      }

      await updateDoc(docRef, {
        facility_ref: facilityRef,
        updated_at: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error updating healthcare worker facility:", error);
      throw error;
    }
  },

  /**
   * Delete a healthcare worker
   * @param id Healthcare worker ID
   */
  async deleteHealthcareWorker(id: string): Promise<void> {
    try {
      const docRef = doc(db, "healthcare_workers", id);

      // Verify that the healthcare worker exists
      const hwDoc = await getDoc(docRef);
      if (!hwDoc.exists()) {
        throw new Error("Healthcare worker not found");
      }

      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting healthcare worker:", error);
      throw error;
    }
  },

  /**
   * Get healthcare workers by facility
   * @param facilityId Facility ID
   */
  async getHealthcareWorkersByFacility(facilityId: string): Promise<any[]> {
    try {
      const facilityRef = doc(db, "facilities", facilityId);
      const q = query(
        healthcareWorkersCollection,
        where("facility_ref", "==", facilityRef)
      );

      const querySnapshot = await getDocs(q);

      const healthcareWorkers = [];

      for (const hwDoc of querySnapshot.docs) {
        const hwData = hwDoc.data();

        // Get user data for each healthcare worker
        if (hwData.user_ref) {
          const userDoc = await getDoc(hwData.user_ref);
          if (userDoc.exists()) {
            healthcareWorkers.push({
              id: hwDoc.id,
              ...hwData,
              user: {
                id: userDoc.id,
                ...(userDoc.data() as Record<string, any>),
              },
            });
          }
        }
      }

      return healthcareWorkers;
    } catch (error) {
      console.error("Error getting healthcare workers by facility:", error);
      throw error;
    }
  },

  /**
   * Assign a healthcare worker to a facility
   * This is a convenience method that either creates a new healthcare worker
   * or updates an existing one with a new facility.
   */
  async assignHealthcareWorkerToFacility(
    userId: string,
    facilityId: string
  ): Promise<string> {
    try {
      // Check if healthcare worker record already exists
      const userRef = doc(db, "users", userId);
      const existingHwQuery = query(
        healthcareWorkersCollection,
        where("user_ref", "==", userRef)
      );
      const existingHwSnapshot = await getDocs(existingHwQuery);

      if (!existingHwSnapshot.empty) {
        // Update existing healthcare worker
        const hwDoc = existingHwSnapshot.docs[0];
        await this.updateHealthcareWorkerFacility(hwDoc.id, facilityId);
        return hwDoc.id;
      } else {
        // Create new healthcare worker
        return await this.createHealthcareWorker(userId, facilityId);
      }
    } catch (error) {
      console.error("Error assigning healthcare worker to facility:", error);
      throw error;
    }
  },
};
