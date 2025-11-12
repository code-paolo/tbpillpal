import { db, auth } from "@/lib/firebase";
import {
  doc,
  updateDoc,
  setDoc,
  addDoc,
  collection,
  serverTimestamp,
  Timestamp,
  writeBatch,
  DocumentReference,
} from "firebase/firestore";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { COLLECTIONS } from "@/constants/collections";

export interface UserUpdateData {
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  suffix?: string;
  sex?: string;
  birth_date?: Date;
  email_address?: string;
  contact_number?: string;
  user_type?: string;
  password?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
}

// Helper to create related documents based on user type
const createRelatedUserDocument = async (
  batch: ReturnType<typeof writeBatch>,
  userId: string,
  userData: UserUpdateData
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
    batch.set(healthcareWorkerRef, {
      user_ref: userRef,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } else if (userData.user_type === "patient") {
    // Generate TB code for patients
    const tbCode = `TB${Date.now().toString().slice(-6)}`;

    const patientRef = doc(collection(db, COLLECTIONS.PATIENTS));
    batch.set(patientRef, {
      user_ref: userRef,
      patient_type: "new",
      status: "active",
      tb_code: tbCode,
      streak: 0,
      experience: 0,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }
};

// Helper to create related documents based on user type
const createRelatedUserDocument = async (
  batch: ReturnType<typeof writeBatch>,
  userId: string,
  userData: UserUpdateData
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
    batch.set(healthcareWorkerRef, {
      user_ref: userRef,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  } else if (userData.user_type === "patient") {
    // Generate TB code for patients
    const tbCode = `TB${Date.now().toString().slice(-6)}`;

    const patientRef = doc(collection(db, COLLECTIONS.PATIENT));
    batch.set(patientRef, {
      user_ref: userRef,
      patient_type: "new",
      status: "active",
      tb_code: tbCode,
      streak: 0,
      experience: 0,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }
};

export const userService = {
  /**
   * Update an existing user in Firebase
   */
  async updateUser(userId: string, userData: UserUpdateData): Promise<void> {
    try {
      console.log("Updating user in Firebase:", { userId, userData });

      const userRef = doc(db, "users", userId);

      // Clean the data: convert undefined values to empty strings, exclude password fields
      const cleanedData: any = {};
      Object.entries(userData).forEach(([key, value]) => {
        if (key === "password" || key === "confirm_password") {
          // Never include password fields in updates
          return;
        } else {
          // Convert undefined to empty string for other fields
          cleanedData[key] = value === undefined ? "" : value;
        }
      });

      const updateData = {
        ...cleanedData,
        updated_at: serverTimestamp(),
      };

      await updateDoc(userRef, updateData);
      console.log("User updated successfully in Firebase");
    } catch (error) {
      console.error("Error updating user:", error);
      throw error;
    }
  },

  /**
   * Create a new user in Firebase following the proper pattern
   */
  async createUser(userData: UserUpdateData): Promise<string> {
    try {
      console.log(
        "Creating user with Firebase Auth and proper document structure:",
        userData
      );

      const { email_address, password, ...firestoreData } = userData;

      if (!email_address || !password) {
        throw new Error("Email and password are required");
      }

      // Step 1: Create Firebase Authentication user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email_address,
        password
      );
      const userId = userCredential.user.uid;
      console.log("Firebase Auth user created with UID:", userId);

      // Step 2: Prepare user document data
      const cleanedData: any = {};
      Object.entries(firestoreData).forEach(([key, value]) => {
        cleanedData[key] = value === undefined ? "" : value;
      });

      const userDocData = {
        ...cleanedData,
        email_address,
        is_password_changed: false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      };

      // Handle birth_date conversion
      if (userData.birth_date && userData.birth_date instanceof Date) {
        userDocData.birth_date = Timestamp.fromDate(userData.birth_date);
      }

      // Step 3: Use batch to create user document and related documents
      const batch = writeBatch(db);
      const userDocRef = doc(db, COLLECTIONS.USERS, userId);

      // Set user document with UID as document ID
      batch.set(userDocRef, userDocData);

      // Create related documents based on user type
      await createRelatedUserDocument(batch, userId, userData);

      // Commit all operations
      await batch.commit();

      console.log(
        "User and related documents created successfully with UID:",
        userId
      );
      return userId;
    } catch (error) {
      console.error("Error creating user:", error);
      throw error;
    }
  },
};
