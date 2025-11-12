import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useRef,
} from "react";
import { db } from "@/lib/firebase";
import { auth } from "@/lib/firebase";
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import axios from "axios";
import { useNavigate, useLocation } from "react-router-dom";
import { API_URL } from "@/lib/config";

// API-first authentication configuration
const authApi = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 5000, // Fast timeout for quick failure
});

// Minimal retry configuration for critical operations only
const RETRY_CONFIG = {
  maxRetries: 1,
  delay: 500,
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Fast-fail retry function
const retryRequest = async <T,>(
  operation: () => Promise<T>,
  context: string,
  maxRetries: number = RETRY_CONFIG.maxRetries
): Promise<T> => {
  let lastError: any;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;

      // Fast fail on auth errors
      if (
        error.response?.status &&
        [400, 401, 403].includes(error.response.status)
      ) {
        throw error;
      }

      // Fast fail on network errors that indicate no backend
      if (
        error.code === "ECONNABORTED" ||
        error.code === "ECONNREFUSED" ||
        error.code === "ENETUNREACH"
      ) {
        throw error;
      }

      if (attempt === maxRetries) {
        break;
      }

      await delay(RETRY_CONFIG.delay);
    }
  }

  throw lastError;
};

type UserType = "admin" | "healthcare_worker" | "patient";

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  userType?: UserType;
  isAdmin?: boolean;
  isHealthcareWorker?: boolean;
  isPatient?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isLoading?: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  logout: () => Promise<void>;
  loginError: string | null;
  isLoginLoading: boolean;
  isAuthenticated: boolean;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  error: null,
  signIn: async () => {},
  signOut: async () => {},
  logout: async () => {},
  loginError: null,
  isLoginLoading: false,
  isAuthenticated: false,
  refreshAuth: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const authCheckCompleted = useRef(false);
  const isRefreshing = useRef(false);
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // API-based authentication check - no Firebase dependency
  const checkBackendAuth = useCallback(async (): Promise<{
    uid: string;
    email: string;
  } | null> => {
    try {
      const response = await authApi.get("/auth/check");

      if (response.status === 200 && response.data?.uid) {
        return {
          uid: response.data.uid,
          email: response.data.email || null,
        };
      }
      return null;
    } catch (error: any) {
      // If it's a 401, try refresh once
      if (error.response?.status === 401 && !isRefreshing.current) {
        const refreshSuccess = await refreshToken();
        if (refreshSuccess) {
          // Retry after successful refresh
          try {
            const retryResponse = await authApi.get("/auth/check");
            if (retryResponse.status === 200 && retryResponse.data?.uid) {
              return {
                uid: retryResponse.data.uid,
                email: retryResponse.data.email || null,
              };
            }
          } catch (retryError) {
            console.warn("[Auth] Auth check failed after refresh:", retryError);
          }
        }
      }
      return null;
    }
  }, []);

  // Redirect logic based on auth state
  useEffect(() => {
    if (loading || !authCheckCompleted.current) return;

    // Define public routes that don't require authentication
    const publicRoutes = [
      "/login",
      "/legal",
      "/legal/privacy",
      "/legal/terms",
      "/terms",
      "/privacy",
      "/privacy-policy",
      "/terms-and-conditions",
      "/error",
    ];

    // Check if current path is a public route or starts with a public route
    const isPublicRoute = publicRoutes.some(
      (route) =>
        location.pathname === route || location.pathname.startsWith("/legal/")
    );

    if (user && location.pathname === "/login") {
      navigate("/dashboard", { replace: true });
    } else if (!user && !isPublicRoute) {
      navigate("/login", { replace: true });
    }
  }, [user, loading, location.pathname, navigate]);

  // API-only token refresh
  // Note: This function handles token refresh for maintaining user sessions
  const refreshToken = useCallback(async (): Promise<boolean> => {
    if (isRefreshing.current) return false;

    isRefreshing.current = true;
    try {
      await authApi.post("/auth/refresh");
      return true;
    } catch (error: any) {
      console.warn("[Auth] Token refresh failed:", error.message);
      return false;
    } finally {
      isRefreshing.current = false;
    }
  }, []);

  // Automatic token refresh interceptor
  useEffect(() => {
    const interceptorId = authApi.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;

        if (
          error.response?.status === 401 &&
          !originalRequest._retry &&
          !originalRequest.url?.includes("/auth/")
        ) {
          originalRequest._retry = true;

          const refreshSuccess = await refreshToken();
          if (refreshSuccess) {
            return authApi(originalRequest);
          } else {
            // Refresh failed, clear user state
            setUser(null);
          }
        }
        return Promise.reject(error);
      }
    );

    return () => authApi.interceptors.response.eject(interceptorId);
  }, [refreshToken]);

  // Load user data from Firestore
  const loadUserData = async (uid: string, email: string | null) => {
    try {
      const userDoc = await getDoc(doc(db, "users", uid));

      if (userDoc.exists()) {
        const userData = userDoc.data();
        const userType = userData.user_type as UserType;

        setUser({
          uid,
          email,
          displayName: `${userData.first_name || ""} ${
            userData.middle_name ? userData.middle_name + " " : ""
          }${userData.last_name || ""} ${userData.suffix || ""}`.trim(),
          userType,
          isAdmin: userType === "admin",
          isHealthcareWorker: userType === "healthcare_worker",
          isPatient: userType === "patient",
        });
      } else {
        setUser({
          uid,
          email,
          displayName: null,
        });
      }
    } catch (err: any) {
      console.error("[Auth] Error loading user data:", err);
      setUser(null);
    }
  };

  // Main authentication check using only our API
  const checkAuthentication = useCallback(async () => {
    if (authCheckCompleted.current) return;

    try {
      const authData = await checkBackendAuth();

      if (authData) {
        await loadUserData(authData.uid, authData.email);
      } else {
        setUser(null);
      }
    } catch (error: any) {
      console.warn("[Auth] Authentication check failed:", error);
      setUser(null);
    } finally {
      setLoading(false);
      authCheckCompleted.current = true;
    }
  }, [checkBackendAuth]);

  // Periodic auth refresh to maintain session
  const startAuthRefreshInterval = useCallback(() => {
    // Clear any existing interval
    if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
    }

    // Set up periodic auth check every 15 minutes
    refreshIntervalRef.current = setInterval(async () => {
      if (user) {
        const authData = await checkBackendAuth();
        if (!authData) {
          // Session expired, clear user
          setUser(null);
        }
      }
    }, 15 * 60 * 1000); // 15 minutes
  }, [user, checkBackendAuth]);

  // Start refresh interval when user is authenticated
  useEffect(() => {
    if (user) {
      startAuthRefreshInterval();
    } else if (refreshIntervalRef.current) {
      clearInterval(refreshIntervalRef.current);
      refreshIntervalRef.current = null;
    }

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [user, startAuthRefreshInterval]);

  // Initial auth check on mount
  useEffect(() => {
    checkAuthentication();
  }, [checkAuthentication]);

  // Manual refresh function for external use
  const refreshAuth = useCallback(async () => {
    try {
      const authData = await checkBackendAuth();

      if (authData) {
        await loadUserData(authData.uid, authData.email);
      } else {
        setUser(null);
      }
    } catch (error: any) {
      console.warn("[Auth] Manual auth refresh failed:", error);
      setUser(null);
    }
  }, [checkBackendAuth]);

  // API-first login function
  const login = useCallback(async (email: string, password: string) => {
    try {
      setLoginError(null);
      setIsLoginLoading(true);

      // Step 1: Firebase Authentication (only for initial verification)
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
      const firebaseUser = userCredential.user;

      if (!firebaseUser) {
        throw new Error("Firebase authentication failed");
      }

      const uid = firebaseUser.uid;

      // Step 2: Get user document from Firestore
      const userDoc = await getDoc(doc(db, "users", uid));

      if (!userDoc.exists()) {
        throw new Error("User not found in database");
      }

      const userData = userDoc.data();
      const userType = userData.user_type;

      if (userType === "patient") {
        throw new Error("Patients cannot access the dashboard");
      }

      // Step 3: Establish backend session
      await authApi.post("/auth/login", {
        email,
        uid,
        userType,
        firstName: userData.first_name || "",
        middleName: userData.middle_name || "",
        lastName: userData.last_name || "",
        suffix: userData.suffix || "",
      });

      // Step 4: Load user data and set auth state
      await loadUserData(uid, email);

      // Firebase is only used for initial auth, backend session takes over
      console.log("[Auth] Login successful - backend session established");
    } catch (err: any) {
      // Clean up Firebase state on error
      try {
        await firebaseSignOut(auth);
      } catch (signOutErr) {
        console.warn("[Auth] Error during cleanup signout:", signOutErr);
      }

      setLoginError(
        err.response?.data?.message ||
          err.message ||
          "Failed to login. Please check your credentials."
      );
      setUser(null);
      throw err;
    } finally {
      setIsLoginLoading(false);
    }
  }, []);

  // API-first sign out
  const signOut = async () => {
    try {
      setLoading(true);
      setError(null);

      // Clear refresh interval
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
        refreshIntervalRef.current = null;
      }

      // Backend logout (primary)
      try {
        await authApi.post("/auth/logout");
      } catch (err) {
        console.warn("[Auth] Backend logout failed:", err);
      }

      // Firebase logout (cleanup)
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn("[Auth] Firebase logout failed:", err);
      }

      setUser(null);
      navigate("/login");
    } catch (err: any) {
      console.error("[Auth] Logout failed:", err);
      setError("Failed to logout. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        signIn: login,
        signOut,
        logout: signOut,
        loginError,
        isLoginLoading,
        isAuthenticated: !!user,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
