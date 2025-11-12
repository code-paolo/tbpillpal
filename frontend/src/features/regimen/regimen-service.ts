import { db } from "@/lib/firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";

export interface Regimen {
  name: string;
  description: string;
  recommended_duration_days: number;
  created_at: Date;
  updated_at: Date;
}

const regimensCollection = collection(db, "regimens");

export const regimenService = {
  async createRegimen(data: Omit<Regimen, "created_at" | "updated_at">) {
    try {
      const docRef = await addDoc(regimensCollection, {
        ...data,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      return docRef.id;
    } catch (error) {
      console.error("Error creating regimen:", error);
      throw error;
    }
  },

  async getRegimenById(regimenId: string) {
    try {
      const docRef = doc(db, "regimens", regimenId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
        };
      } else {
        throw new Error("Regimen not found");
      }
    } catch (error) {
      console.error("Error getting regimen:", error);
      throw error;
    }
  },

  async getAllRegimens() {
    const q = query(regimensCollection, orderBy("name", "asc"));

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
  },

  async getRegimenByName(name: string) {
    const q = query(regimensCollection, where("name", "==", name));

    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
      return null;
    }

    return {
      id: querySnapshot.docs[0].id,
      ...querySnapshot.docs[0].data(),
    };
  },
};
