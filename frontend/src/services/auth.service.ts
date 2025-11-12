import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  User as FirebaseUser,
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export interface UserData {
  first_name: string;
  middle_name: string;
  last_name: string;
  suffix: string;
  sex: string;
  birth_date: Date;
  email_address: string;
  contact_number: string;
  house_no: string;
  street: string;
  barangay: string;
  city: string;
  province: string;
  user_type: "admin" | "healthcare_worker" | "patient";
  created_at: Date;
  updated_at: Date;
}

export const createUser = async (
  email: string,
  password: string,
  userData: UserData
) => {
  try {
    // Create Firebase Auth user
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );
    const { user } = userCredential;

    // Create user document in Firestore using the auth UID
    await setDoc(doc(db, "users", user.uid), {
      ...userData,
      created_at: new Date(),
      updated_at: new Date(),
    });

    // If user is admin, create admin document
    if (userData.user_type === "admin") {
      await setDoc(doc(db, "admin", user.uid), {
        user_ref: doc(db, "users", user.uid),
        created_at: new Date(),
        updated_at: new Date(),
      });
    }

    return user;
  } catch (error) {
    console.error("Error creating user:", error);
    throw error;
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    return userCredential.user;
  } catch (error) {
    console.error("Error signing in:", error);
    throw error;
  }
};

export const signOutUser = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error signing out:", error);
    throw error;
  }
};

export const getCurrentUser = (): FirebaseUser | null => {
  return auth.currentUser;
};

export const getUserData = async (userId: string): Promise<UserData | null> => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId));
    if (userDoc.exists()) {
      return userDoc.data() as UserData;
    }
    return null;
  } catch (error) {
    console.error("Error getting user data:", error);
    throw error;
  }
};
