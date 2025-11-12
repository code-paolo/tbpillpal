import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Facility } from "@/features/common/types/models";

const facilitiesCollection = collection(db, "facilities");

/**
 * Service for managing facilities
 */
export const facilityService = {
  /**
   * Get all facilities
   */
  async getAllFacilities(): Promise<(Facility & { id: string })[]> {
    const q = query(facilitiesCollection, orderBy("name"));
    const querySnapshot = await getDocs(q);

    return querySnapshot.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data(),
        } as Facility & { id: string })
    );
  },

  /**
   * Get facility by ID
   */
  async getFacilityById(
    id: string
  ): Promise<(Facility & { id: string }) | null> {
    const docRef = doc(db, "facilities", id);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      return null;
    }

    return {
      id: docSnap.id,
      ...docSnap.data(),
    } as Facility & { id: string };
  },

  /**
   * Create a new facility
   */
  async createFacility(
    data: Omit<Facility, "id" | "created_at" | "updated_at">
  ): Promise<string> {
    const docRef = await addDoc(facilitiesCollection, {
      ...data,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    return docRef.id;
  },

  /**
   * Update a facility
   */
  async updateFacility(
    id: string,
    data: Partial<Omit<Facility, "id" | "created_at" | "updated_at">>
  ): Promise<void> {
    const docRef = doc(db, "facilities", id);
    await updateDoc(docRef, {
      ...data,
      updated_at: serverTimestamp(),
    });
  },

  /**
   * Delete a facility
   */
  async deleteFacility(id: string): Promise<void> {
    // Check if any healthcare workers are using this facility
    const healthcareWorkersQuery = query(
      collection(db, "healthcare_workers"),
      where("facility_ref", "==", doc(db, "facilities", id))
    );
    const healthcareWorkersSnapshot = await getDocs(healthcareWorkersQuery);

    if (!healthcareWorkersSnapshot.empty) {
      throw new Error(
        "Cannot delete facility that is assigned to healthcare workers. Please reassign workers first."
      );
    }

    await deleteDoc(doc(db, "facilities", id));
  },

  /**
   * Get healthcare workers by facility
   */
  async getHealthcareWorkersByFacility(facilityId: string): Promise<any[]> {
    const facilityRef = doc(db, "facilities", facilityId);
    const q = query(
      collection(db, "healthcare_workers"),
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
  },
};
