import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  query,
  orderBy,
  where,
  writeBatch,
  DocumentReference,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  deleteUser as deleteAuthUser, // Alias to avoid conflict
  getAuth,
} from "firebase/auth";
import { db, auth } from "@/lib/firebase"; // Assuming auth is exported from firebase config
import { COLLECTIONS } from "@/lib/constants/collections";
import { User, UserFormData, UserUpdateData, UserType } from "../user-types";
import { rankService } from "../../rank/rank-service";
import { patientTimelineService } from "../../patient-timeline/patient-timeline-service";

// Helper to create related documents
const createRelatedUserDocument = async (
  batch: ReturnType<typeof writeBatch>,
  userId: string,
  userData: Partial<UserFormData> // Use Partial as not all fields needed for this helper
) => {
  const userRef = doc(db, COLLECTIONS.USERS, userId);

  if (userData.user_type === "admin") {
    const adminRef = doc(collection(db, COLLECTIONS.ADMIN));
    batch.set(adminRef, {
      user_ref: userRef,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } else if (userData.user_type === "healthcare_worker") {
    const healthcareWorkerRef = doc(
      collection(db, COLLECTIONS.HEALTHCARE_WORKER)
    );
    let facilityData: {
      user_ref: DocumentReference;
      facility_ref?: DocumentReference;
      created_at: any;
      updated_at: any;
    } = {
      user_ref: userRef,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    if (userData.facility_ref) {
      facilityData.facility_ref = userData.facility_ref;
    }
    batch.set(healthcareWorkerRef, facilityData);
  } else if (userData.user_type === "patient") {
    // Patient creation requires special handling - will be done separately outside batch
    // to get the patient document ID for additional records
    return;
  }
};

export const userService = {
  async getAllUsers(): Promise<User[]> {
    const usersCollectionRef = collection(db, COLLECTIONS.USERS);
    const q = query(usersCollectionRef, orderBy("last_name", "asc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as User));
  },

  async getUserById(id: string): Promise<User | null> {
    const userDocRef = doc(db, COLLECTIONS.USERS, id);
    const docSnap = await getDoc(userDocRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() } as User;
    }
    return null;
  },

  async createUser(userData: UserFormData): Promise<string> {
    const { email_address, password, ...firestoreData } = userData;

    console.log("Creating user with Firebase Auth...");

    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email_address,
      password
    );
    const userId = userCredential.user.uid;
    console.log("Firebase Auth user created with UID:", userId);

    // Create the user document
    const userDocRef = doc(db, COLLECTIONS.USERS, userId);
    const dataToSave: any = {
      ...firestoreData,
      is_password_changed: false,
      email_address,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    if (firestoreData.birth_date && firestoreData.birth_date instanceof Date) {
      dataToSave.birth_date = Timestamp.fromDate(firestoreData.birth_date);
    }

    await setDoc(userDocRef, dataToSave);
    console.log("User document created with UID:", userId);

    // Handle patient creation with special logic (like in patient-service.ts)
    if (userData.user_type === "patient") {
      // Generate TB code
      const tbCode = `TB${Date.now().toString().slice(-6)}`;

      // Get default rank for new patients
      let rankRef = null;
      try {
        const defaultRank = await rankService.getRankByExperience(0);
        if (defaultRank) {
          rankRef = doc(db, COLLECTIONS.RANK, defaultRank.id);
        }
      } catch (rankError) {
        console.warn("Could not get default rank for new patient:", rankError);
      }

      // Create the patient document
      const patientDoc = await addDoc(collection(db, COLLECTIONS.PATIENTS), {
        user_ref: userDocRef,
        patient_type: "new",
        status: "active",
        tb_code: tbCode,
        streak: userData.streak || 0,
        experience: userData.experience || 0,
        rank_ref: rankRef,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      console.log("Patient document created with ID:", patientDoc.id);

      // Create initial treatment progress record
      await addDoc(collection(db, COLLECTIONS.TREATMENT_PROGRESS), {
        patient_ref: doc(db, COLLECTIONS.PATIENTS, patientDoc.id),
        tb_code: tbCode,
        current_phase: "Intensive", // Default to Intensive phase
        total_expected_duration: 0,
        days_completed: 0,
        adherence_rate: 0,
        weight_gain: 0,
        lab_conversion: false,
        recovery_percentage: 0,
        last_updated: serverTimestamp(),
      });
      console.log("Treatment progress record created");

      // Add to patient timeline
      try {
        await patientTimelineService.addTimelineEntry({
          patient_ref: doc(db, COLLECTIONS.PATIENTS, patientDoc.id),
          tb_code: tbCode,
          info: `Patient account created and registered. Patient Type: new, TB Code: ${tbCode}.`,
        });
      } catch (timelineError) {
        console.error(
          "Failed to log patient creation to timeline:",
          timelineError
        );
        // Non-critical, so don't re-throw
      }

      return patientDoc.id;
    } else {
      // Handle admin and healthcare_worker creation with batch
      const batch = writeBatch(db);
      await createRelatedUserDocument(batch, userId, userData);
      await batch.commit();
      return userId;
    }
  },

  async updateUser(id: string, userData: UserUpdateData): Promise<void> {
    const userDocRef = doc(db, COLLECTIONS.USERS, id);
    const dataToUpdate: any = {
      ...userData,
      updated_at: serverTimestamp(),
    };
    if (userData.birth_date && userData.birth_date instanceof Date) {
      dataToUpdate.birth_date = Timestamp.fromDate(userData.birth_date);
    }
    await updateDoc(userDocRef, dataToUpdate);

    if (userData.user_type === "healthcare_worker" && userData.facility_ref) {
      const q = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        where("user_ref", "==", userDocRef)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const hwDocRef = snapshot.docs[0].ref;
        await updateDoc(hwDocRef, {
          facility_ref: userData.facility_ref,
          updated_at: serverTimestamp(),
        });
      } else {
        const batch = writeBatch(db);
        await createRelatedUserDocument(batch, id, {
          user_type: "healthcare_worker",
          facility_ref: userData.facility_ref,
        } as UserFormData);
        await batch.commit();
      }
    }
  },

  async deleteUser(id: string): Promise<void> {
    const userDocRef = doc(db, COLLECTIONS.USERS, id);
    await deleteDoc(userDocRef);

    const batch = writeBatch(db);
    const collectionsToClean = [
      COLLECTIONS.ADMIN,
      COLLECTIONS.HEALTHCARE_WORKER,
      COLLECTIONS.PATIENTS,
    ];
    for (const collName of collectionsToClean) {
      const q = query(
        collection(db, collName),
        where("user_ref", "==", userDocRef)
      );
      const snapshot = await getDocs(q);
      snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    }
    await batch
      .commit()
      .catch((err) =>
        console.warn("Partial cleanup failed during user delete:", err)
      );

    alert(
      "Firestore user document and related records (admin, hw, patient) deleted. Auth user deletion requires backend implementation or manual Firebase Console action for users other than self."
    );
  },
};
