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
  setDoc,
} from "firebase/firestore";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth, db } from "../../lib/firebase";
import { User } from "../patient/patient-schema";

// Collection reference
const USERS_COLLECTION = "users";
const usersCollection = collection(db, USERS_COLLECTION);

// Interface for user with ID
export interface UserData extends User {
  id: string;
}

// Interface for creating a new user
export interface CreateUserData
  extends Omit<User, "created_at" | "updated_at"> {
  password: string;
}

// Get all users
const getUsers = async (): Promise<UserData[]> => {
  try {
    const querySnapshot = await getDocs(usersCollection);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<User, "id">),
    }));
  } catch (error: any) {
    console.error("Error getting users:", error);
    throw new Error("Failed to fetch users");
  }
};

// Get user by ID
const getUserById = async (userId: string): Promise<UserData> => {
  try {
    const userDoc = await getDoc(doc(usersCollection, userId));
    if (!userDoc.exists()) {
      throw new Error("User not found");
    }
    return {
      id: userDoc.id,
      ...(userDoc.data() as Omit<User, "id">),
    };
  } catch (error: any) {
    console.error("Error getting user:", error);
    throw new Error("Failed to fetch user");
  }
};

// Create a new user
const createUser = async (userData: CreateUserData): Promise<string> => {
  try {
    // Create Firebase Auth user
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      userData.email_address,
      userData.password
    );

    const uid = userCredential.user.uid;

    // Create user document using the Firebase UID as document ID
    await setDoc(doc(db, "users", uid), {
      ...userData,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });

    return uid;
  } catch (error: any) {
    console.error("Error creating user:", error);
    throw new Error("Failed to create user");
  }
};

// Update user
const updateUser = async (
  userId: string,
  userData: Partial<User>
): Promise<void> => {
  try {
    const userRef = doc(usersCollection, userId);
    await updateDoc(userRef, {
      ...userData,
      updated_at: serverTimestamp(),
    });
  } catch (error: any) {
    console.error("Error updating user:", error);
    throw new Error("Failed to update user");
  }
};

// Delete user
const deleteUser = async (userId: string): Promise<void> => {
  try {
    await deleteDoc(doc(usersCollection, userId));
  } catch (error: any) {
    console.error("Error deleting user:", error);
    throw new Error("Failed to delete user");
  }
};

// Get users by facility
const getUsersByFacility = async (facilityId: string): Promise<UserData[]> => {
  try {
    const q = query(usersCollection, where("facility_id", "==", facilityId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<User, "id">),
    }));
  } catch (error: any) {
    console.error("Error getting users by facility:", error);
    throw new Error("Failed to fetch users by facility");
  }
};

// Export admin service object
export const adminService = {
  getAllUsers: getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  getUsersByFacility,
};
