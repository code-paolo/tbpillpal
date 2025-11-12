import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { auth, db } from "@/lib/firebase"; // Assuming db (Firestore instance) is exported from here
import { doc, getDoc } from "firebase/firestore";
import { UserRole } from "./role-access-control"; // UserRole is in the same directory

// Define an AppUser interface that can hold the role and other app-specific data
// This should ideally align with your Firestore 'users' document structure
interface AppUser extends FirebaseUser {
  user_type?: UserRole; // This field from Firestore 'users' doc stores the role
  // Add other fields from your Firestore 'users' document as needed
  first_name?: string;
  last_name?: string;
}

interface AuthContextType {
  currentUser: AppUser | null;
  userRole: UserRole | null;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Base user object from Firebase Auth
        const baseAppUser = firebaseUser as AppUser;

        // Fetch app-specific user data from Firestore to get the role and other details
        const userDocRef = doc(db, "users", firebaseUser.uid);
        try {
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const appSpecificData = userDocSnap.data();
            // Merge Firebase user data with Firestore application-specific data
            setCurrentUser({ ...baseAppUser, ...appSpecificData });
            setUserRole(appSpecificData.user_type as UserRole);
          } else {
            // User exists in Firebase Auth, but no corresponding document in Firestore 'users' collection
            setCurrentUser(baseAppUser); // Use base Firebase user data
            setUserRole(null); // No role information available
            console.warn(
              `User document for UID ${firebaseUser.uid} not found in Firestore 'users' collection.`
            );
          }
        } catch (error) {
          console.error("Error fetching user document from Firestore:", error);
          setCurrentUser(baseAppUser); // Fallback to base Firebase user data
          setUserRole(null); // Role is unknown due to error
        }
      } else {
        // No Firebase user logged in
        setCurrentUser(null);
        setUserRole(null);
      }
      setIsLoading(false);
    });

    return unsubscribe; // Cleanup subscription on unmount
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, userRole, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
