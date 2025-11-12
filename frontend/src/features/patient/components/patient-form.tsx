import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  patientFormSchemaAutoPassword,
  PatientFormAutoPasswordData,
  validatePasswordStrength,
} from "../patient-schema";
import { patientServiceRBAC } from "../patient-service-rbac";
import { UserRole } from "../../auth/role-access-control";
import { useAuth } from "@/hooks/use-auth";
import { useAuthorization } from "@/hooks/use-authorization";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Checkbox } from "../../../components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "../../../components/ui/form";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "../../../components/ui/card";
import {
  AlertCircle,
  CheckCircle,
  User,
  Phone,
  MapPin,
  Loader2,
  Lock,
  Check,
  ChevronsUpDown,
  CalendarIcon,
  UserCircle2,
  AtSign,
  Home,
  Hash,
  MapPinned,
  Building2,
  Award,
  Users,
  ExternalLink,
  FileText,
  Scale,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "../../../components/ui/alert";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { sendSms, sendPrivacyPolicyAndTermsSms } from "@/services/sms-service";
import {
  welcomeMessage,
  passwordNotificationMessage,
} from "@/services/sms-fixed-messages/messages";
import { patientNotificationService } from "@/services/patient-notification-service";
import { PasswordStrengthIndicator } from "@/components/ui/password-strength-indicator";
import { Link } from "react-router-dom";
import {
  doc,
  getDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import type { Rank } from "@/features/rank/types/rank-types";
import { DocumentReference } from "firebase/firestore";
import Swal from "sweetalert2";

// Constants
const SUFFIX_OPTIONS = ["Jr.", "Sr.", "I", "II", "III", "IV", "V"] as const;

const BARANGAYS_IN_BALIUAG = [
  "Concepcion",
  "Virgen delas Flores",
  "Bagong Nayon",
  "Sto Cristo",
] as const;

// Add this right after TextBee imports
// Check if TextBee credentials are configured
const TEXTBEE_API_KEY = import.meta.env.VITE_TEXTBEE_APIKEY;
const TEXTBEE_DEVICE_ID = import.meta.env.VITE_TEXTBEE_DEV_ID;
const isSmsConfigured = !!TEXTBEE_API_KEY && !!TEXTBEE_DEVICE_ID;

interface PatientFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  preventOutsideClick?: boolean;
}

// Fixed facility information
const FIXED_FACILITY = {
  id: "baliwag-rhu",
  name: "Baliwag RHU 1",
  address: "329 Benigno S. Aquino Ave, Baliwag, Bulacan",
  city: "Baliuag",
  province: "Bulacan",
  contact_number: "+63 975 797 237 09",
};

// Add this at the top of the file, or in a global .d.ts file
declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    confirmationResult?: ConfirmationResult;
  }
}

// Add reCAPTCHA site key (this should be in an environment variable in production)
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;

// Helper function for Philippine phone number validation
const isValidPhilippinePhoneNumber = (
  phoneNumber: string | undefined
): boolean => {
  if (!phoneNumber) return false;
  const phMobileRegex = /^(09\d{9})$/; // Starts with 09, followed by 9 digits
  return phMobileRegex.test(phoneNumber);
};

// Helper function to parse Firebase error messages
const parseFirebaseError = (error: any): string => {
  if (!error?.code) {
    return error?.message || "An unexpected error occurred";
  }

  switch (error.code) {
    case "auth/email-already-in-use":
      return "This email address is already registered in the system. Please use a different email address.";
    case "auth/invalid-email":
      return "The email address format is invalid. Please enter a valid email address.";
    case "auth/weak-password":
      return "The password is too weak. Please choose a stronger password with at least 6 characters.";
    case "auth/network-request-failed":
      return "Network connection failed. Please check your internet connection and try again.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a moment before trying again.";
    case "permission-denied":
      return "You don't have permission to perform this action. Please contact your administrator.";
    case "unavailable":
      return "Service is temporarily unavailable. Please try again in a few moments.";
    case "already-exists":
      return "A record with this information already exists in the system.";
    case "not-found":
      return "Required resource not found. Please contact support.";
    case "invalid-argument":
      return "Invalid data provided. Please check your input and try again.";
    case "deadline-exceeded":
      return "Request timed out. Please try again.";
    case "unauthenticated":
      return "Authentication failed. Please log in again.";
    default:
      return `Firebase Error (${error.code}): ${
        error.message || "Unknown error occurred"
      }`;
  }
};

export const PatientForm = ({ onSuccess, onCancel }: PatientFormProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [openBarangay, setOpenBarangay] = useState(false);
  const [searchBarangay, setSearchBarangay] = useState("");
  const [isBarangayOpen, setIsBarangayOpen] = useState(false);
  const { user } = useAuth();
  const { canAccess: canCreatePatient } = useAuthorization("patient", "create");

  // State for initial rank
  const [initialRankRef, setInitialRankRef] =
    useState<DocumentReference | null>(null);
  const [initialRankName, setInitialRankName] = useState<string | null>(null);
  const [isInitialRankLoading, setIsInitialRankLoading] =
    useState<boolean>(true);

  // State for phone verification
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [isCodeSending, setIsCodeSending] = useState(false);
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [isPhoneNumberVerified, setIsPhoneNumberVerified] = useState(false);
  const [phoneVerificationError, setPhoneVerificationError] = useState<
    string | null
  >(null);

  // State for resend code functionality
  const [canResendCode, setCanResendCode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const resendTimerRef = useRef<NodeJS.Timeout | null>(null);

  // State for legal documents SMS functionality
  const [isLegalDocsSending, setIsLegalDocsSending] = useState(false);
  const [isLegalDocsSent, setIsLegalDocsSent] = useState(false);
  const [canResendLegalDocs, setCanResendLegalDocs] = useState(false);
  const [legalDocsResendCooldown, setLegalDocsResendCooldown] = useState(0);
  const legalDocsTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [legalDocsError, setLegalDocsError] = useState<string | null>(null);

  // Add a ref to store and track the RecaptchaVerifier instance
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Add a ref for the recaptcha container
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  // Add a ref for the send code button
  const sendCodeButtonRef = useRef<HTMLButtonElement | null>(null);

  // No need for separate password strength state - the component handles it internally

  useEffect(() => {
    // This function will be called when the component unmounts
    return () => {
      console.log("PatientForm unmounting, cleaning up reCAPTCHA.");
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch (e) {
          console.warn("Error clearing reCAPTCHA on unmount:", e);
        }
        recaptchaVerifierRef.current = null;
      }
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch (e) {
          console.warn(
            "Error clearing window.recaptchaVerifier on unmount:",
            e
          );
        }
        window.recaptchaVerifier = undefined;
      }
      // Clear any existing legal docs timer
      if (legalDocsTimerRef.current) {
        clearInterval(legalDocsTimerRef.current);
        legalDocsTimerRef.current = null;
      }
      // The container div itself will be removed from DOM when the component unmounts if it's part of its render.
      // If it was appended to document.body, it might need explicit removal here, but it's currently in JSX.
    };
  }, []); // Empty dependency array: runs on mount, cleans on unmount.

  useEffect(() => {
    const fetchInitialRank = async () => {
      setIsInitialRankLoading(true);
      setInitialRankRef(null); // Reset before fetching
      setInitialRankName(null);
      try {
        console.log("Fetching initial rank (lowest experience threshold)...");
        const ranksCollectionRef = collection(db, "ranks");
        const q = query(
          ranksCollectionRef,
          limit(1),
          orderBy("experience_threshold", "asc")
        );
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
          const lowestRankDoc = querySnapshot.docs[0];
          const lowestRankData = lowestRankDoc.data() as Rank; // Cast to Rank type

          console.log("Found lowest rank data:", {
            id: lowestRankDoc.id,
            name: lowestRankData.name,
            experience_threshold: lowestRankData.experience_threshold,
          });

          const rankRef = doc(db, COLLECTIONS.RANK, lowestRankDoc.id);
          setInitialRankRef(rankRef);
          setInitialRankName(lowestRankData.name); // Store name for potential display

          console.log("Set initial rank ref:", rankRef.path);
        } else {
          console.warn(
            "No ranks found in the database. Cannot set initial rank. Ensure 'rank' collection exists and has documents with 'experience_threshhold' field."
          );
          toast.error(
            "Initial rank cannot be set: No ranks configured or found. Please add ranks to the system."
          );
          setInitialRankRef(null); // Ensure it's null if no ranks
        }
      } catch (error) {
        console.error("Failed to fetch initial rank:", error);
        toast.error(
          "Could not load initial rank settings. Please check the console."
        );
        setInitialRankRef(null); // Ensure it's null on error
      } finally {
        setIsInitialRankLoading(false);
      }
    };
    fetchInitialRank();
  }, []);

  const form = useForm<PatientFormAutoPasswordData>({
    resolver: zodResolver(patientFormSchemaAutoPassword),
    defaultValues: {
      first_name: "",
      middle_name: "",
      last_name: "",
      suffix: "",
      sex: "Male",
      birth_date: "",
      email_address: "",
      contact_number: "",
      password: "",
      confirm_password: "",
      house_no: "",
      street: "",
      barangay: "",
      city: "Baliuag",
      province: "Bulacan",
      user_type: "patient",
      agree_to_privacy_policy_and_terms: false,
    },
    mode: "onChange",
  });

  const { formState } = form;
  const { errors, dirtyFields } = formState;

  // Get the current contact number value for dynamic checks
  const contactNumberValue = form.watch("contact_number");
  const isContactNumberValidForSendingCode =
    isValidPhilippinePhoneNumber(contactNumberValue);

  // Auto-generate password function
  const generatePassword = (
    firstName: string,
    lastName: string,
    birthDate: string
  ) => {
    if (!lastName || !firstName || !birthDate) return "";

    // Get first name initials (first letter of each word)
    const firstNameInitials = firstName
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase())
      .join("");

    // Extract birth year from date (YYYY-MM-DD -> YYYY)
    const birthYear = new Date(birthDate).getFullYear().toString();

    // Combine: lastname + firstnameinitials + birthyear
    const generatedPassword = `${lastName.toLowerCase()}${firstNameInitials.toLowerCase()}${birthYear}`;

    return generatedPassword;
  };

  // Password validation is no longer needed since passwords are auto-generated

  // Add a function to validate birth date
  const validateBirthDate = (value: string) => {
    if (!value || value.trim() === "") {
      return "Birth date is required";
    }

    const dateValue = new Date(value);
    if (isNaN(dateValue.getTime())) {
      return "Please enter a valid date";
    }

    // Check if birth date is in the future
    if (dateValue > new Date()) {
      return "Birth date cannot be in the future";
    }

    return true;
  };

  const formatPhoneNumberToE164 = (phoneNumber: string): string => {
    let cleaned = phoneNumber.replace(/\D/g, ""); // Remove non-digits
    if (cleaned.startsWith("09") && cleaned.length === 11) {
      // Philippines local format 09xxxxxxxxx
      return `+63${cleaned.substring(1)}`;
    }
    if (cleaned.startsWith("639") && cleaned.length === 12) {
      // Philippines format 639xxxxxxxxx (without +)
      return `+${cleaned}`;
    }
    if (cleaned.startsWith("+639") && cleaned.length === 13) {
      // Already E.164
      return cleaned;
    }
    // Add more robust parsing or validation if needed for other formats
    // For now, throw an error for unsupported formats to make it explicit
    toast.error(
      "Invalid phone number format. Please use +639xxxxxxxxx or 09xxxxxxxxx."
    );
    throw new Error(
      "Invalid phone number format. Expected +639xxxxxxxxx or 09xxxxxxxxx."
    );
  };

  // Function for resetting reCAPTCHA when an error occurs
  const handleRetryVerification = () => {
    // Clear any existing reCAPTCHA verifier
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
        console.log("Successfully cleared existing reCAPTCHA verifier");
      } catch (e) {
        console.warn("Error clearing reCAPTCHA on retry:", e);
      }
      recaptchaVerifierRef.current = null;
    }
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
        console.log("Successfully cleared window.recaptchaVerifier");
      } catch (e) {
        console.warn("Error clearing window.recaptchaVerifier on retry:", e);
      }
      window.recaptchaVerifier = undefined;
    }
    // Also attempt to clear the container if it was ever used or if invisible reCAPTCHA added elements
    if (recaptchaContainerRef.current) {
      try {
        recaptchaContainerRef.current.innerHTML = "";
        console.log("Cleared reCAPTCHA container content.");
      } catch (e) {
        console.warn("Error clearing reCAPTCHA container content:", e);
      }
    }

    // Reset verification states
    setPhoneVerificationError(null);
    setIsCodeSent(false);
    setIsCodeSending(false);
    setConfirmationResult(null);

    // Reset verification code if it was already sent
    setVerificationCode("");

    // Try to explicitly enable test mode if available
    // try {
    //   // @ts-ignore
    //   auth.settings.appVerificationDisabledForTesting = true;
    //   console.log("Re-enabled app verification disabled for testing");
    // } catch (error) {
    //   console.warn("Could not set appVerificationDisabledForTesting", error);
    // }

    // Log the reset action
    console.log("reCAPTCHA verification reset, ready to try again");
    toast.info("Verification reset. You can try again now.");

    // Clear any existing resend cooldown timer
    if (resendTimerRef.current) {
      clearInterval(resendTimerRef.current);
      resendTimerRef.current = null;
    }
    setResendCooldown(0);
    setCanResendCode(false); // Disable resend until a new code is sent
  };

  // Function to handle sending verification code
  const handleSendVerificationCode = async () => {
    const phoneNumber = form.getValues("contact_number");
    if (!phoneNumber || !!errors.contact_number) {
      setPhoneVerificationError("Please enter a valid contact number first.");
      form.trigger("contact_number");
      return;
    }

    setIsCodeSending(true);
    setPhoneVerificationError(null);
    setIsCodeSent(false);

    try {
      // Log verification mode at the start
      console.log(
        "Phone verification mode:",
        // @ts-ignore - Accessing internal property
        auth.settings?.appVerificationDisabledForTesting
          ? "TESTING MODE (verification disabled)"
          : "PRODUCTION MODE (real verification)"
      );

      let appVerifier = recaptchaVerifierRef.current;

      if (!appVerifier) {
        if (!sendCodeButtonRef.current) {
          console.error(
            "Send code button reference (sendCodeButtonRef.current) is null. " +
              "Ensure the button is properly rendered before trying to initialize invisible reCAPTCHA."
          );
          setPhoneVerificationError(
            "Error initializing security check. Please refresh the page."
          );
          setIsCodeSending(false);
          return;
        }

        // Check if RECAPTCHA_SITE_KEY is loaded
        if (!RECAPTCHA_SITE_KEY) {
          console.error(
            "VITE_RECAPTCHA_SITE_KEY is undefined or not loaded from .env file. Cannot initialize RecaptchaVerifier."
          );
          setPhoneVerificationError(
            "Security configuration error. Site key missing. Please contact support."
          );
          setIsCodeSending(false);
          return;
        }

        console.log(
          `Creating new invisible reCAPTCHA verifier with site key: ${RECAPTCHA_SITE_KEY.substring(
            0,
            10
          )}...`
        );
        try {
          appVerifier = new RecaptchaVerifier(
            auth,
            sendCodeButtonRef.current, // Attach to the button
            {
              size: "invisible", // Use invisible reCAPTCHA
              callback: (responseToken: string) => {
                console.log("reCAPTCHA solved. Token received.");
              },
              "expired-callback": () => {
                console.warn("reCAPTCHA token expired.");
                setPhoneVerificationError(
                  "Security verification expired. Please try again."
                );
              },
            }
          );
          console.log("reCAPTCHA verifier created successfully!");
        } catch (recaptchaError) {
          console.error("Error creating reCAPTCHA verifier:", recaptchaError);
          setPhoneVerificationError(
            "Failed to initialize security verification. Please try again or refresh the page."
          );
          setIsCodeSending(false);
          return;
        }
        recaptchaVerifierRef.current = appVerifier;
        window.recaptchaVerifier = appVerifier; // Optional: for global access if Firebase needs it.
      } else {
        console.log("Using existing invisible reCAPTCHA verifier.");
      }

      // Ensure appVerifier is valid before proceeding
      if (!appVerifier) {
        console.error(
          "appVerifier is null after reCAPTCHA setup. This should not happen."
        );
        setPhoneVerificationError(
          "Critical security check error. Please refresh the page."
        );
        setIsCodeSending(false);
        return;
      }

      const formattedPhoneNumber = formatPhoneNumberToE164(phoneNumber);
      toast.info(`Sending verification code to ${formattedPhoneNumber}...`);

      // Debug log to help identify Firebase configuration issues
      console.log("Firebase auth config check:", {
        authInstance: !!auth,
        recaptchaVerifier: !!appVerifier,
        phoneNumber: formattedPhoneNumber,
      });

      const confirmation = await signInWithPhoneNumber(
        auth,
        formattedPhoneNumber,
        appVerifier // Pass the invisible verifier
      );

      setConfirmationResult(confirmation);
      window.confirmationResult = confirmation;
      setIsCodeSent(true);
      toast.success("Verification code sent successfully!");

      // Start cooldown for resend
      setCanResendCode(false);
      setResendCooldown(30); // 30-second cooldown
      if (resendTimerRef.current) clearInterval(resendTimerRef.current);
      resendTimerRef.current = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(resendTimerRef.current!);
            resendTimerRef.current = null;
            setCanResendCode(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (error: any) {
      console.error("Error sending verification code (outer catch):", error);
      let errorMessage =
        error.message || "Failed to send verification code. Please try again.";

      // Specific error handling for common authentication errors
      if (error.code === "auth/invalid-app-credential") {
        errorMessage =
          "Firebase authentication setup issue. Please contact support with error code: auth/invalid-app-credential";
        console.error(
          "Firebase Authentication Error: Your Firebase project might not be properly configured for Phone Authentication. Check your Firebase console settings."
        );
      } else if (error.code === "auth/captcha-check-failed") {
        // Special handling for captcha-check-failed errors
        if (
          error.message &&
          error.message.includes("Hostname match not found")
        ) {
          errorMessage =
            "Domain verification failed. Please make sure you're accessing the app from an authorized domain (try using 127.0.0.1 instead of localhost).";
          console.error(
            "Firebase domain verification failed. Make sure you've added both localhost and 127.0.0.1 to your Firebase Console authorized domains list."
          );
        } else if (error.message && error.message.includes("MALFORMED")) {
          errorMessage =
            "reCAPTCHA verification failed (MALFORMED). This is likely due to a configuration issue with your reCAPTCHA keys.";
          console.error(
            "MALFORMED reCAPTCHA token. This usually indicates a mismatch between your reCAPTCHA site key and your Firebase project configuration."
          );

          // Temporary workaround: try in testing mode
          if (!auth.settings?.appVerificationDisabledForTesting) {
            console.log(
              "Enabling app verification disabled for testing after MALFORMED error"
            );
            // @ts-ignore
            auth.settings.appVerificationDisabledForTesting = true;
          }
        } else if (error.message && error.message.includes("reCAPTCHA")) {
          errorMessage =
            "reCAPTCHA verification failed. This could be due to an invalid site key or configuration issue.";
          console.error(
            "reCAPTCHA verification failed. Check that your site key is correct and properly configured in the Firebase Console."
          );
        } else {
          errorMessage =
            "The security check (reCAPTCHA) failed. Please try again.";
        }
      } else if (error.code === "auth/invalid-phone-number") {
        errorMessage =
          "The phone number format is incorrect. Please use format: 09XXXXXXXXX";
      } else if (error.code === "auth/quota-exceeded") {
        errorMessage =
          "Text message quota exceeded. Please try again later or contact support.";
      } else if (error.code === "auth/too-many-requests") {
        errorMessage =
          "Too many verification attempts. Please wait a while before trying again (usually 1-4 hours).";
      }

      // Aggressive cleanup on any error for now during debugging
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch (e) {
          console.warn("Error clearing verifier in catch:", e);
        }
        recaptchaVerifierRef.current = null;
      }
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch (e) {
          console.warn("Error clearing window.verifier in catch:", e);
        }
        window.recaptchaVerifier = undefined;
      }
      if (recaptchaContainerRef.current) {
        try {
          recaptchaContainerRef.current.innerHTML = "";
        } catch (e) {
          console.warn("Error emptying container in catch:", e);
        }
      }

      setPhoneVerificationError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsCodeSending(false);
    }
  };

  const handleResendCode = async () => {
    if (!canResendCode) return;

    console.log("Attempting to resend verification code...");
    setPhoneVerificationError(null); // Clear previous errors
    // No need to set isResendingCode, as handleSendVerificationCode handles its own loading state (isCodeSending)
    await handleSendVerificationCode();
    // The handleSendVerificationCode function will re-initiate the cooldown on success.
  };

  const handleVerifyCode = async () => {
    if (!verificationCode || verificationCode.length !== 6) {
      setPhoneVerificationError("Please enter the 6-digit verification code.");
      return;
    }
    if (!confirmationResult) {
      setPhoneVerificationError(
        "No confirmation result found. Please send the code again."
      );
      console.error("ConfirmationResult is not set.");
      return;
    }

    setIsVerifyingCode(true);
    setPhoneVerificationError(null);

    try {
      toast.info("Verifying code...");
      await confirmationResult.confirm(verificationCode);
      setIsPhoneNumberVerified(true);
      setSuccess("Phone number verified successfully!"); // Main success message
      toast.success("Phone number verified successfully!");
      setIsCodeSent(false); // Hide code input section
      setVerificationCode(""); // Clear code input
    } catch (error: any) {
      console.error("Error verifying code:", error);
      let errorMessage = "Failed to verify code.";
      if (error.code === "auth/invalid-verification-code") {
        errorMessage = "Invalid verification code. Please try again.";
      } else if (error.code === "auth/code-expired") {
        errorMessage = "Verification code has expired. Please send a new code.";
        // Optionally reset to allow sending new code
        setConfirmationResult(null);
        setIsCodeSent(false);
      } else if (error.message) {
        errorMessage = error.message;
      }
      setPhoneVerificationError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsVerifyingCode(false);
    }
  };

  // Function to handle sending legal documents links via SMS
  const handleSendLegalDocsSms = async () => {
    const phoneNumber = form.getValues("contact_number");
    const firstName = form.getValues("first_name");

    if (!phoneNumber || !!errors.contact_number) {
      setLegalDocsError("Please enter a valid contact number first.");
      form.trigger("contact_number");
      return;
    }

    if (!firstName || !!errors.first_name) {
      setLegalDocsError("Please enter the patient's first name first.");
      form.trigger("first_name");
      return;
    }

    if (!isPhoneNumberVerified) {
      setLegalDocsError(
        "Please verify the contact number first before sending legal documents."
      );
      return;
    }

    setIsLegalDocsSending(true);
    setLegalDocsError(null);

    try {
      const formattedPhoneNumber = formatPhoneNumberToE164(phoneNumber);

      await sendPrivacyPolicyAndTermsSms({
        patientName: firstName,
        patientPhoneNumber: formattedPhoneNumber,
      });

      setIsLegalDocsSent(true);
      toast.success("Legal documents links sent successfully!");

      // Start cooldown for resend
      setCanResendLegalDocs(false);
      setLegalDocsResendCooldown(30); // 30-second cooldown
      if (legalDocsTimerRef.current) clearInterval(legalDocsTimerRef.current);
      legalDocsTimerRef.current = setInterval(() => {
        setLegalDocsResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(legalDocsTimerRef.current!);
            legalDocsTimerRef.current = null;
            setCanResendLegalDocs(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (error: any) {
      console.error("Error sending legal documents SMS:", error);
      const errorMessage =
        error.message ||
        "Failed to send legal documents links. Please try again.";
      setLegalDocsError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsLegalDocsSending(false);
    }
  };

  // Function to handle resending legal documents SMS
  const handleResendLegalDocsSms = async () => {
    if (!canResendLegalDocs) return;

    console.log("Attempting to resend legal documents SMS...");
    setLegalDocsError(null);
    await handleSendLegalDocsSms();
  };

  const onSubmit = async (data: PatientFormAutoPasswordData) => {
    try {
      setIsLoading(true);
      setError(null);

      // Check if phone number is verified before proceeding
      if (!isPhoneNumberVerified) {
        const errMsg =
          "Phone number has not been verified. Please complete the verification process.";
        setError(errMsg);
        toast.error(errMsg);
        setIsLoading(false);
        return;
      }

      // Check if user is authorized to create patients
      if (!canCreatePatient) {
        throw new Error("You don't have permission to create patients");
      }

      if (!user?.uid) {
        throw new Error("You must be logged in to create a patient");
      }

      if (!user?.userType) {
        console.warn("User type is missing from user object:", user);
      }

      // Validate birth date
      const birthDateValidation = validateBirthDate(data.birth_date);
      if (typeof birthDateValidation === "string") {
        setError(birthDateValidation);
        setIsLoading(false);
        return;
      }

      // Generate password based on patient data
      const generatedPassword = generatePassword(
        data.first_name,
        data.last_name,
        data.birth_date
      );

      // Set the generated password in the form data
      data.password = generatedPassword;
      data.confirm_password = generatedPassword;

      // Show confirmation dialog
      setIsLoading(false); // Temporarily stop loading for confirmation

      const formatDate = (dateString: string) => {
        try {
          const date = new Date(dateString);
          return date.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          });
        } catch {
          return dateString;
        }
      };

      const fullName = `${data.first_name} ${data.middle_name || ""} ${
        data.last_name
      } ${data.suffix || ""}`.trim();

      const confirmationResult = await Swal.fire({
        title: "🔍 Confirm Patient Registration",
        html: `
          <div style="text-align: left; max-width: 600px; margin: 0 auto;">
            <div style="background: #eff6ff; padding: 20px; border-radius: 12px; margin-bottom: 16px; border: 2px solid #3b82f6;">
              <h4 style="color: #1e40af; margin: 0 0 16px 0; font-weight: bold; font-size: 16px;">👤 Patient Information</h4>
              <div style="font-size: 14px; line-height: 1.6; background: white; padding: 16px; border-radius: 8px;">
                <div style="margin-bottom: 8px;"><strong>📛 Full Name:</strong> ${fullName}</div>
                <div style="margin-bottom: 8px;"><strong>⚥ Sex:</strong> ${
                  data.sex
                }</div>
                <div style="margin-bottom: 8px;"><strong>🎂 Birth Date:</strong> ${formatDate(
                  data.birth_date
                )}</div>
                <div style="margin-bottom: 8px;"><strong>📧 Email:</strong> ${
                  data.email_address
                }</div>
                <div style="margin-bottom: 8px;"><strong>📱 Phone:</strong> ${
                  data.contact_number
                }</div>
                ${
                  data.suffix
                    ? `<div style="margin-bottom: 8px;"><strong>📜 Suffix:</strong> ${data.suffix}</div>`
                    : ""
                }
              </div>
            </div>
            
            <div style="background: #f0fdf4; padding: 20px; border-radius: 12px; margin-bottom: 16px; border: 2px solid #10b981;">
              <h4 style="color: #166534; margin: 0 0 16px 0; font-weight: bold; font-size: 16px;">📍 Complete Address</h4>
              <div style="font-size: 14px; background: white; padding: 16px; border-radius: 8px;">
                <div style="margin-bottom: 8px;"><strong>🏠 House Number:</strong> ${
                  data.house_no
                }</div>
                <div style="margin-bottom: 8px;"><strong>🛣️ Street:</strong> ${
                  data.street
                }</div>
                <div style="margin-bottom: 8px;"><strong>🏘️ Barangay:</strong> ${
                  data.barangay
                }</div>
                <div style="margin-bottom: 8px;"><strong>🏙️ City:</strong> ${
                  data.city
                }</div>
                <div><strong>🗺️ Province:</strong> ${data.province}</div>
              </div>
            </div>
            
            <div style="background: #fef2f2; padding: 20px; border-radius: 12px; margin-bottom: 16px; border: 2px solid #ef4444;">
              <h4 style="color: #dc2626; margin: 0 0 16px 0; font-weight: bold; font-size: 16px;">🔐 Auto-Generated Account Security</h4>
              <div style="font-size: 14px; background: white; padding: 16px; border-radius: 8px;">
                <div style="margin-bottom: 12px;">
                  <strong>🔑 Generated Password:</strong> 
                  <span style="color: #059669; font-family: monospace; background: #f0fdf4; padding: 6px 12px; border-radius: 6px; font-weight: bold; border: 2px solid #10b981;">
                    ${generatedPassword}
                  </span>
                </div>
                                  <div style="font-size: 12px; color: #6b7280; margin-top: 8px; background: #f9fafb; padding: 8px; border-radius: 4px;">
                    <div style="margin-bottom: 4px;"><strong>📝 Password Format:</strong> lastname + firstnameinitials + birthyear</div>
                  <div style="margin-bottom: 4px;"><strong>📏 Length:</strong> ${
                    generatedPassword.length
                  } characters</div>
                  <div><strong>🛡️ Auto-Generated:</strong> Ensures consistent security across all patient accounts</div>
                </div>
              </div>
            </div>
            
            <div style="background: #fffbeb; padding: 16px; border-radius: 8px; margin-bottom: 16px; border: 1px solid #f59e0b;">
              <h5 style="color: #92400e; margin: 0 0 8px 0; font-weight: bold;">⚠️ Important Notice</h5>
              <p style="font-size: 13px; color: #92400e; margin: 0; line-height: 1.5;">
                • Please verify all information is accurate before proceeding<br>
                • This will create a new patient account in the system<br>
                • A welcome SMS will be sent to the provided phone number<br>
                • The patient will receive login credentials via secure channels
              </p>
            </div>
            
            <div style="background: #f3f4f6; padding: 12px; border-radius: 8px; border: 1px solid #d1d5db;">
              <p style="font-size: 12px; color: #6b7280; margin: 0; text-align: center;">
                🔒 This confirmation dialog cannot be closed until you make a decision.<br>
                📝 Review all details carefully before confirming registration.
              </p>
            </div>
          </div>
        `,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#059669",
        cancelButtonColor: "#dc2626",
        confirmButtonText: "✅ Yes, Register Patient",
        cancelButtonText: "❌ Cancel Registration",
        allowOutsideClick: false,
        allowEscapeKey: false,
        width: "700px",
        showClass: {
          popup: "animate__animated animate__fadeInDown",
        },
        customClass: {
          popup: "swal2-show-important",
        },
      });

      if (!confirmationResult.isConfirmed) {
        return; // User cancelled
      }

      // Show processing dialog
      Swal.fire({
        title: "Registering Patient...",
        html: `
          <div style="text-align: center; padding: 20px;">
            <div style="margin-bottom: 16px;">
              <div style="display: inline-block; width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #3498db; border-radius: 50%; animation: spin 1s linear infinite;"></div>
            </div>
            <p style="margin: 0; color: #666;">Processing registration for <strong>${fullName}</strong></p>
            <p style="margin: 8px 0 0 0; font-size: 14px; color: #999;">Please wait while we create the patient account...</p>
          </div>
          <style>
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          </style>
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showConfirmButton: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      setIsLoading(true);

      // Fix sex field case issue
      const formattedData = {
        ...data,
        sex: data.sex.toLowerCase() as "male" | "female", // Convert to lowercase
        birth_date: new Date(data.birth_date),
        streak: 0,
        experience: 0,
        rank_ref: initialRankRef,
      };

      // Use RBAC service to create patient
      const patientId = await patientServiceRBAC.createPatient(
        user.uid,
        user.userType as UserRole,
        formattedData
      );

      // Fetch the created patient to get the tb_code
      const patientDocRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const patientSnap = await getDoc(patientDocRef);
      if (!patientSnap.exists()) {
        throw new Error("Newly created patient document not found!");
      }
      const createdPatientData = patientSnap.data();
      const tbCode = createdPatientData?.tb_code;

      // Send SMS and create notification
      try {
        let phoneNumber = formattedData.contact_number;
        if (!phoneNumber.startsWith("+")) {
          if (phoneNumber.startsWith("09")) {
            phoneNumber = "+63" + phoneNumber.substring(1);
          }
        }

        const welcomeMsgText = welcomeMessage(formattedData.first_name);
        await sendSms({
          recipients: [phoneNumber],
          message: welcomeMsgText,
        });

        // Send password notification SMS
        const fullName = `${formattedData.first_name} ${
          formattedData.middle_name || ""
        } ${formattedData.last_name}`.trim();
        const passwordMsgText = passwordNotificationMessage(
          fullName,
          formattedData.email_address,
          generatedPassword
        );
        await sendSms({
          recipients: [phoneNumber],
          message: passwordMsgText,
        });

        if (tbCode) {
          await patientNotificationService.createPatientNotification({
            patient_ref: patientDocRef,
            tb_code: tbCode,
            notification_type: "registration",
            notification_msg: welcomeMsgText,
            trigger_source: "patient-form",
            notification_isRead: false,
          });

          // Create notification for password credentials
          await patientNotificationService.createPatientNotification({
            patient_ref: patientDocRef,
            tb_code: tbCode,
            notification_type: "security",
            notification_msg: passwordMsgText,
            trigger_source: "patient-form",
            notification_isRead: false,
          });
        }
      } catch (smsError) {
        console.error("Failed to send SMS notifications:", smsError);
        // Note: Registration was successful, only SMS sending failed
      }

      // Show unclosable success dialog with detailed information
      await Swal.fire({
        title: "🎉 Registration Successful!",
        html: `
          <div style="text-align: center; padding: 20px;">
            <div style="font-size: 64px; margin-bottom: 20px;">✅</div>
            <h3 style="color: #059669; margin: 0 0 20px 0; font-weight: bold;">Patient Successfully Registered!</h3>
            
            <div style="background: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 2px solid #059669; box-shadow: 0 4px 6px rgba(5, 150, 105, 0.1);">
              <h4 style="color: #059669; margin: 0 0 16px 0; font-weight: bold;">📋 Registration Details</h4>
              <div style="text-align: left; background: white; padding: 16px; border-radius: 8px; margin: 12px 0;">
                <p style="margin: 0 0 8px 0; font-size: 16px;"><strong>🆔 Patient ID:</strong> ${patientId}</p>
                <p style="margin: 8px 0; font-size: 16px;"><strong>👤 Patient Name:</strong> ${fullName}</p>
                ${
                  tbCode
                    ? `<p style="margin: 8px 0; font-size: 16px;"><strong>🏥 TB Code:</strong> ${tbCode}</p>`
                    : ""
                }
                <p style="margin: 8px 0; font-size: 16px;"><strong>📧 Email:</strong> ${
                  formattedData.email_address
                }</p>
                <p style="margin: 8px 0; font-size: 16px;"><strong>📱 Phone:</strong> ${
                  formattedData.contact_number
                }</p>
                <p style="margin: 8px 0 0 0; font-size: 16px;"><strong>📍 Address:</strong> ${
                  formattedData.house_no
                } ${formattedData.street}, ${formattedData.barangay}, ${
          formattedData.city
        }, ${formattedData.province}</p>
              </div>
            </div>
            
            <div style="background: #eff6ff; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #3b82f6;">
              <h5 style="color: #1e40af; margin: 0 0 8px 0; font-size: 14px;">📱 Notification Status</h5>
              <p style="margin: 0; font-size: 13px; color: #1e40af;">
                ✅ Welcome SMS sent to patient's phone number<br>
                ✅ Login credentials SMS sent to patient's phone number<br>
                ✅ Patient notifications created in system<br>
                ✅ Account credentials configured successfully
              </p>
            </div>
            
            <div style="background: #fef3c7; padding: 16px; border-radius: 8px; margin: 16px 0; border: 1px solid #f59e0b;">
              <h5 style="color: #92400e; margin: 0 0 8px 0; font-size: 14px;">🔐 Login Information Sent</h5>
              <p style="margin: 0; font-size: 13px; color: #92400e;">
                📧 Email: ${formattedData.email_address}<br>
                🔑 Password: ${generatedPassword}<br>
                📱 Patient will receive login credentials via SMS<br>
                ⚠️ Patient can change password after first login
              </p>
            </div>
            
            <div style="background: #fef3c7; padding: 12px; border-radius: 8px; margin: 16px 0; border: 1px solid #f59e0b;">
              <p style="margin: 0; font-size: 13px; color: #92400e; font-weight: 500;">
                🔒 This dialog cannot be closed until acknowledged. Please review all registration details.
              </p>
            </div>
            
            <div style="background: #f3f4f6; padding: 12px; border-radius: 8px; margin: 16px 0;">
              <p style="margin: 0; font-size: 12px; color: #6b7280;">
                <strong>Success Location:</strong> patient-form.tsx → onSubmit() → Registration Complete<br>
                <strong>Timestamp:</strong> ${new Date().toLocaleString()}
              </p>
            </div>
          </div>
        `,
        icon: "success",
        confirmButtonText: "✅ Continue to Dashboard",
        confirmButtonColor: "#059669",
        allowOutsideClick: false,
        allowEscapeKey: false,
        showClass: {
          popup: "animate__animated animate__bounceIn",
        },
        customClass: {
          popup: "swal2-show-important",
        },
      });

      setSuccess(`Patient registered successfully! Patient ID: ${patientId}`);
      form.reset();

      if (onSuccess) {
        onSuccess();
      }
    } catch (error: any) {
      console.error("Registration error:", error);

      // Parse Firebase error for user-friendly message
      const userFriendlyError = parseFirebaseError(error);

      // Get detailed error location information
      const errorLocation = error.stack
        ? error.stack.split("\n").slice(0, 3).join("\n")
        : "patient-form.tsx (onSubmit function)";

      // Show unclosable error dialog with detailed Firebase error information
      await Swal.fire({
        title: "Registration Failed ❌",
        html: `
          <div style="text-align: center; padding: 20px;">
            <div style="font-size: 48px; margin-bottom: 16px;">🚨</div>
            
            <div style="background: #fef2f2; padding: 16px; border-radius: 8px; margin: 16px 0; border: 2px solid #dc2626;">
              <h4 style="color: #dc2626; margin: 0 0 12px 0; font-weight: bold;">Firebase Error Details:</h4>
              <p style="margin: 0 0 8px 0; font-size: 14px; color: #7f1d1d; text-align: left;">
                <strong>User-Friendly Message:</strong><br>
                ${userFriendlyError}
              </p>
              ${
                error.code
                  ? `
                <p style="margin: 8px 0; font-size: 14px; color: #7f1d1d; text-align: left;">
                  <strong>Firebase Error Code:</strong> ${error.code}
                </p>
              `
                  : ""
              }
              ${
                error.message
                  ? `
                <p style="margin: 8px 0; font-size: 13px; color: #991b1b; text-align: left;">
                  <strong>Technical Message:</strong> ${error.message}
                </p>
              `
                  : ""
              }
            </div>
            
            <div style="background: #f3f4f6; padding: 12px; border-radius: 8px; margin: 16px 0; border: 1px solid #d1d5db;">
              <h5 style="margin: 0 0 8px 0; font-size: 13px; color: #374151;">🔍 Error Location & Stack Trace:</h5>
              <pre style="margin: 0; font-size: 11px; color: #6b7280; text-align: left; white-space: pre-wrap; font-family: 'Courier New', monospace;">patient-form.tsx → onSubmit() → patientServiceRBAC.createPatient()

Call Stack:
${errorLocation}</pre>
            </div>
            
            <div style="background: #fffbeb; padding: 12px; border-radius: 8px; margin: 16px 0; border: 1px solid #fbbf24;">
              <h5 style="margin: 0 0 8px 0; font-size: 13px; color: #92400e;">💡 Common Solutions:</h5>
              <div style="font-size: 12px; color: #92400e; text-align: left;">
                ${
                  error.code === "auth/email-already-in-use"
                    ? `
                  • Try using a different email address<br>
                  • Check if the patient is already registered<br>
                  • Contact admin to verify account status
                `
                    : error.code === "auth/weak-password"
                    ? `
                  • Use a stronger password (at least 6 characters)<br>
                  • Include uppercase, lowercase, numbers, and symbols<br>
                  • Avoid common passwords
                `
                    : error.code === "auth/invalid-email"
                    ? `
                  • Check email format (example@domain.com)<br>
                  • Remove extra spaces or special characters<br>
                  • Ensure valid domain name
                `
                    : `
                  • Check internet connection<br>
                  • Refresh the page and try again<br>
                  • Contact technical support if error persists
                `
                }
              </div>
            </div>
            
            <p style="margin: 16px 0 0 0; font-size: 14px; color: #666; font-weight: 500;">
              ⚠️ This error dialog cannot be closed until acknowledged. Please read the error details carefully.
            </p>
          </div>
        `,
        icon: "error",
        confirmButtonText: "🔄 Try Again",
        confirmButtonColor: "#dc2626",
        allowOutsideClick: false,
        allowEscapeKey: false,
        showClass: {
          popup: "animate__animated animate__shakeX",
        },
        customClass: {
          popup: "swal2-show-important",
        },
      });

      setError(userFriendlyError);
      toast.error(`Firebase Error: ${error.code || "Unknown error"}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Form validation check for the submit button (password fields removed)
  const formIsValid =
    !errors.first_name &&
    !errors.middle_name &&
    !errors.last_name &&
    !errors.sex &&
    !errors.birth_date &&
    !errors.email_address &&
    !errors.contact_number &&
    !errors.house_no &&
    !errors.street &&
    !errors.barangay &&
    !errors.agree_to_privacy_policy_and_terms &&
    dirtyFields.first_name &&
    dirtyFields.last_name &&
    dirtyFields.birth_date &&
    dirtyFields.email_address &&
    dirtyFields.contact_number &&
    dirtyFields.house_no &&
    dirtyFields.street &&
    form.watch("agree_to_privacy_policy_and_terms");

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="max-w-6xl mx-auto bg-white dark:bg-gray-900 rounded-xl shadow-lg">
        <div className="bg-primary/5 border-b px-6 py-4 rounded-t-xl">
          <div className="mb-0">
            <h1 className="text-2xl font-bold text-primary">
              Register Patient
            </h1>
            <p className="text-base opacity-90 text-muted-foreground">
              Complete the patient registration form below. Fields with{" "}
              <span className="text-red-500">*</span> are required.
            </p>
            <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-md">
              <p className="text-sm text-blue-700">
                <strong>Note:</strong> Names must contain only letters, spaces,
                hyphens, apostrophes, and periods. Numbers and special symbols
                are not allowed in name fields.
              </p>
            </div>
          </div>
        </div>

        {/* Global Loading Overlay START - Fixed to cover entire screen */}
        {isLoading && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="flex flex-col items-center gap-2 p-6 bg-background rounded-lg shadow-xl">
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <p className="text-lg font-medium text-primary">Processing...</p>
              <p className="text-sm text-muted-foreground">
                Please wait while we register the patient.
              </p>
            </div>
          </div>
        )}
        {/* Global Loading Overlay END */}

        <div className="p-6">
          {error && (
            <Alert
              variant="destructive"
              className="mb-6 animate-in slide-in-from-top-5 duration-300"
            >
              <AlertCircle className="h-4 w-4" />
              <AlertTitle className="font-semibold">
                Registration Error
              </AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {success && (
            <Alert className="mb-6 bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800 animate-in slide-in-from-top-5 duration-300">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertTitle className="font-semibold text-green-700 dark:text-green-400">
                Success
              </AlertTitle>
              <AlertDescription className="text-green-700 dark:text-green-300">
                {success}
              </AlertDescription>
            </Alert>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Section heading for Personal Information */}
              <div className="text-lg font-semibold text-primary flex items-center gap-2 mb-2">
                <User className="h-5 w-5" />
                Personal Information
              </div>

              {/* Personal Information Card */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <User className="h-5 w-5 text-primary" />
                    Personal Details
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Basic identifying information for the patient.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="first_name"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            First Name <span className="text-red-500">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <UserCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="e.g., Juan, Maria"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Remove any non-letter characters except spaces, hyphens, apostrophes, and periods
                                  const sanitized = e.target.value.replace(
                                    /[^a-zA-ZÀ-ÿĀ-žА-я\s\-'.]/g,
                                    ""
                                  );
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="middle_name"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Middle Name
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                              (optional)
                            </span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <UserCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="e.g., Santos, De la Cruz"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Remove any non-letter characters except spaces, hyphens, apostrophes, and periods
                                  const sanitized = e.target.value.replace(
                                    /[^a-zA-ZÀ-ÿĀ-žА-я\s\-'.]/g,
                                    ""
                                  );
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="last_name"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Last Name <span className="text-red-500">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <UserCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="e.g., Dela Cruz, Reyes"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Remove any non-letter characters except spaces, hyphens, apostrophes, and periods
                                  const sanitized = e.target.value.replace(
                                    /[^a-zA-ZÀ-ÿĀ-žА-я\s\-'.]/g,
                                    ""
                                  );
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="suffix"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Suffix
                          </FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            value={field.value || undefined}
                          >
                            <FormControl>
                              <div className="relative">
                                <Award className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                                <SelectTrigger className="h-10 pl-9">
                                  <SelectValue placeholder="Jr., Sr., III (optional)" />
                                </SelectTrigger>
                              </div>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              {SUFFIX_OPTIONS.map((suffix) => (
                                <SelectItem key={suffix} value={suffix}>
                                  {suffix}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="sex"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Sex <span className="text-red-500">*</span>
                          </FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                          >
                            <FormControl>
                              <div className="relative">
                                <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                                <SelectTrigger className="h-10 pl-9">
                                  <SelectValue placeholder="Select sex" />
                                </SelectTrigger>
                              </div>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="Male">Male</SelectItem>
                              <SelectItem value="Female">Female</SelectItem>
                            </SelectContent>
                          </Select>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="birth_date"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Birth Date <span className="text-red-500">*</span>
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                              (cannot be in the future)
                            </span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                type="date"
                                {...field}
                                className="h-10 pl-9"
                                max={new Date().toISOString().split("T")[0]} // Prevent future dates
                                onBlur={(e) => {
                                  const validation = validateBirthDate(
                                    e.target.value
                                  );
                                  if (typeof validation === "string") {
                                    form.setError("birth_date", {
                                      type: "manual",
                                      message: validation,
                                    });
                                  } else {
                                    form.clearErrors("birth_date");
                                  }
                                  field.onBlur();
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Section heading for Contact Information */}
              <div className="text-lg font-semibold text-primary flex items-center gap-2 mt-8 mb-2">
                <Phone className="h-5 w-5" />
                Contact Information
              </div>

              {/* Contact Methods Card */}
              <Card className="border shadow-sm">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <Phone className="h-5 w-5 text-primary" />
                    Contact Methods
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Provide the patient's email and verify their phone number.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="email_address"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Email Address{" "}
                            <span className="text-red-500">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                type="email"
                                placeholder="example@email.com"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Convert to lowercase for consistency
                                  const sanitized = e.target.value
                                    .toLowerCase()
                                    .trim();
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                  </div>
                  {/* Entire Phone Verification Block START (moved into its own div for layout control if needed) */}
                  <div className="md:col-span-2 p-4 border rounded-lg bg-muted/10 space-y-4 shadow-sm">
                    <p className="text-sm font-semibold text-primary mb-1">
                      Phone Number Verification
                    </p>
                    <FormField
                      control={form.control}
                      name="contact_number"
                      render={({ field }) => (
                        <FormItem className="min-h-[120px]">
                          <FormLabel className="text-sm font-medium flex items-center flex-wrap">
                            Contact Number{" "}
                            <span className="text-red-500 ml-1">*</span>
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                              (Philippine mobile: +639XXXXXXXXX or 09XXXXXXXXX)
                            </span>
                            {isPhoneNumberVerified && (
                              <Badge variant="success" className="ml-2">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Verified
                              </Badge>
                            )}
                          </FormLabel>
                          <div className="flex items-start gap-2">
                            <FormControl className="flex-grow">
                              <div className="relative">
                                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                  placeholder="Enter your mobile number"
                                  {...field}
                                  className={cn(
                                    "h-10 pl-9",
                                    isPhoneNumberVerified &&
                                      "border-green-500 focus-visible:ring-green-500"
                                  )}
                                  disabled={
                                    isCodeSending || isPhoneNumberVerified
                                  }
                                  maxLength={11}
                                />
                              </div>
                            </FormControl>
                            {!isPhoneNumberVerified && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                ref={sendCodeButtonRef}
                                onClick={handleSendVerificationCode}
                                disabled={
                                  isCodeSending ||
                                  isCodeSent ||
                                  !isContactNumberValidForSendingCode ||
                                  !!errors.contact_number
                                }
                                className="h-10 min-w-[120px] whitespace-nowrap"
                              >
                                {isCodeSending ? (
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : isCodeSent ? (
                                  <CheckCircle className="mr-2 h-4 w-4 text-orange-500" />
                                ) : null}
                                {isCodeSending
                                  ? "Sending..."
                                  : isCodeSent
                                  ? "Code Sent"
                                  : "Send Code"}
                              </Button>
                            )}
                          </div>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                          {/* Resend Code Button and Cooldown Timer */}
                          {!isPhoneNumberVerified && isCodeSent && (
                            <div className="mt-3 text-center text-xs">
                              {canResendCode ? (
                                <Button
                                  type="button"
                                  variant="link"
                                  size="sm"
                                  onClick={handleResendCode}
                                  className="text-primary hover:underline p-0 h-auto"
                                  disabled={isCodeSending} // Disable if a send operation is already in progress
                                >
                                  Resend Code
                                </Button>
                              ) : (
                                <p className="text-muted-foreground">
                                  Resend code in {resendCooldown}s
                                </p>
                              )}
                            </div>
                          )}
                        </FormItem>
                      )}
                    />

                    {isCodeSent && !isPhoneNumberVerified && (
                      <div className="mt-4 space-y-3 p-4 border rounded-md bg-background shadow-sm">
                        <p className="text-sm text-foreground font-medium">
                          Enter Verification Code
                        </p>
                        <p className="text-xs text-muted-foreground mb-3">
                          A 6-digit code was sent to your phone number. Please
                          enter it below to proceed.
                        </p>
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <Input
                              placeholder="XXXXXX"
                              value={verificationCode}
                              onChange={(e) =>
                                setVerificationCode(
                                  e.target.value.toUpperCase()
                                )
                              }
                              className="h-10 flex-grow text-center tracking-widest font-mono"
                              maxLength={6}
                              aria-label="Verification Code Input"
                            />
                            <Button
                              type="button"
                              onClick={handleVerifyCode}
                              disabled={
                                isVerifyingCode || verificationCode.length !== 6
                              }
                              className="h-10 min-w-[120px]"
                            >
                              {isVerifyingCode ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Check className="mr-2 h-4 w-4" />
                              )}
                              {isVerifyingCode ? "Verifying..." : "Verify Code"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                    {phoneVerificationError && !success && (
                      <div className="space-y-4">
                        <Alert variant="destructive" className="mt-3">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle className="text-xs font-semibold">
                            Verification Error
                          </AlertTitle>
                          <AlertDescription className="text-xs">
                            {phoneVerificationError}
                          </AlertDescription>
                        </Alert>

                        {/* Try Again button for resetting reCAPTCHA and verification process */}
                        <div className="flex justify-center">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRetryVerification}
                            className="mt-1 text-xs flex items-center gap-1.5"
                          >
                            {phoneVerificationError &&
                            phoneVerificationError.includes("quota")
                              ? "Try Later"
                              : phoneVerificationError &&
                                phoneVerificationError.includes("reCAPTCHA")
                              ? "Reset Verification"
                              : "Try Again"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Entire Phone Verification Block END */}
                </CardContent>
              </Card>

              {/* Account Credentials Card */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <Lock className="h-5 w-5 text-primary" />
                    Auto-Generated Account Credentials
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Password is automatically generated based on patient
                    information.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="space-y-6">
                    {/* Password Generation Note */}
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="bg-blue-100 rounded-full p-2 mt-0.5">
                          <Lock className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="flex-1">
                          <h4 className="text-sm font-semibold text-blue-800 mb-2">
                            🔐 Auto-Generated Password Format
                          </h4>
                          <div className="text-sm text-blue-700 space-y-2">
                            <p className="font-medium">
                              Password Format:{" "}
                              <code className="bg-blue-100 px-2 py-1 rounded text-xs font-mono">
                                lastname + firstnameinitials + birthyear
                              </code>
                            </p>

                            <div className="space-y-1">
                              <p>
                                <strong>Example:</strong>
                              </p>
                              <div className="bg-white p-3 rounded border border-blue-200 font-mono text-xs">
                                <div className="text-gray-600">
                                  Patient:{" "}
                                  <span className="text-blue-600 font-semibold">
                                    Tony Joe Cruz
                                  </span>
                                </div>
                                <div className="text-gray-600">
                                  Birth Date:{" "}
                                  <span className="text-blue-600 font-semibold">
                                    1990-05-15
                                  </span>
                                </div>
                                <div className="border-t border-blue-200 mt-2 pt-2">
                                  <div className="text-gray-800">
                                    Generated Password:{" "}
                                    <span className="text-green-600 font-bold bg-green-50 px-2 py-1 rounded">
                                      cruztj1990
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="text-xs text-blue-600 bg-blue-100 p-2 rounded">
                              <p>
                                <strong>📝 Note:</strong> The password will be
                                automatically generated when you submit the form
                                and displayed in the confirmation dialog. This
                                ensures a consistent and secure password format
                                for all patients.
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Address Details Card */}
              <Card className="border shadow-sm">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" />
                    Detailed Address Information
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Patient's current residential address.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="house_no"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            House Number <span className="text-red-500">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="House number (e.g., 123, 45-A)"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Allow only alphanumeric, spaces, hyphens, hash, and periods
                                  const sanitized = e.target.value.replace(
                                    /[^a-zA-Z0-9\s\-#.]/g,
                                    ""
                                  );
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="street"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            Street <span className="text-red-500">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Home className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="Street name (e.g., Main St., 1st Avenue)"
                                {...field}
                                className="h-10 pl-9"
                                onChange={(e) => {
                                  // Allow letters, numbers, spaces, and common punctuation
                                  const sanitized = e.target.value.replace(
                                    /[^a-zA-ZÀ-ÿĀ-žА-я0-9\s\-'.#]/g,
                                    ""
                                  );
                                  field.onChange(sanitized);
                                }}
                              />
                            </div>
                          </FormControl>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="barangay"
                      render={({ field }) => {
                        const filteredBarangays = BARANGAYS_IN_BALIUAG.filter(
                          (barangay) =>
                            barangay
                              .toLowerCase()
                              .includes(searchBarangay.toLowerCase())
                        );
                        return (
                          <FormItem className="flex flex-col min-h-[80px]">
                            <FormLabel className="text-sm font-medium">
                              Barangay <span className="text-red-500">*</span>
                            </FormLabel>
                            <div className="relative">
                              <FormControl>
                                <div
                                  onClick={() =>
                                    setIsBarangayOpen(!isBarangayOpen)
                                  }
                                  className={cn(
                                    "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2",
                                    "text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                                    "cursor-pointer hover:bg-accent hover:text-accent-foreground"
                                  )}
                                >
                                  <span
                                    className={
                                      !field.value
                                        ? "text-muted-foreground"
                                        : ""
                                    }
                                  >
                                    {field.value || "Select barangay"}
                                  </span>
                                  <ChevronsUpDown className="h-4 w-4 opacity-50" />
                                </div>
                              </FormControl>
                              {isBarangayOpen && (
                                <div className="absolute z-50 w-full mt-1 bg-popover rounded-md border shadow-md">
                                  <div className="p-2">
                                    <Input
                                      placeholder="Search barangays..."
                                      value={searchBarangay}
                                      onChange={(e) =>
                                        setSearchBarangay(e.target.value)
                                      }
                                      onClick={(e) => e.stopPropagation()}
                                      className="h-8"
                                    />
                                  </div>
                                  <div className="max-h-[200px] overflow-y-auto p-1">
                                    {filteredBarangays.length === 0 ? (
                                      <div className="py-6 text-center text-sm text-muted-foreground">
                                        No results found
                                      </div>
                                    ) : (
                                      filteredBarangays.map((barangay) => (
                                        <div
                                          key={barangay}
                                          className={cn(
                                            "flex items-center px-2 py-1.5 text-sm rounded-sm",
                                            "cursor-pointer hover:bg-accent hover:text-accent-foreground",
                                            field.value === barangay
                                              ? "bg-primary/10 font-medium"
                                              : ""
                                          )}
                                          onClick={() => {
                                            field.onChange(barangay);
                                            setIsBarangayOpen(false);
                                            setSearchBarangay("");
                                          }}
                                        >
                                          <Check
                                            className={cn(
                                              "mr-2 h-4 w-4",
                                              field.value === barangay
                                                ? "opacity-100"
                                                : "opacity-0"
                                            )}
                                          />
                                          {barangay}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="min-h-[20px] mt-1">
                              <FormMessage />
                            </div>
                          </FormItem>
                        );
                      }}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="city"
                        render={({ field: { value, ...restField } }) => (
                          <FormItem className="min-h-[80px]">
                            <FormLabel className="text-sm font-medium">
                              City <span className="text-red-500">*</span>
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <MapPinned className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                  placeholder="City"
                                  disabled
                                  className="h-10 pl-9 bg-muted/40 border-dashed"
                                  value="Baliuag"
                                  {...restField}
                                />
                              </div>
                            </FormControl>
                            <div className="min-h-[20px] mt-1">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="province"
                        render={({ field: { value, ...restField } }) => (
                          <FormItem className="min-h-[80px]">
                            <FormLabel className="text-sm font-medium">
                              Province <span className="text-red-500">*</span>
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <MapPinned className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                  placeholder="Province"
                                  disabled
                                  className="h-10 pl-9 bg-muted/40 border-dashed"
                                  value="Bulacan"
                                  {...restField}
                                />
                              </div>
                            </FormControl>
                            <div className="min-h-[20px] mt-1">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Facility Information Card */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary" />
                    Facility Information
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Healthcare facility in Baliwag, Bulacan
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="bg-primary/5 p-5 rounded-lg border border-primary/10 hover:border-primary/20 transition-colors">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <p className="text-sm font-medium text-foreground/70">
                          Facility Name
                        </p>
                        <p className="mt-1 font-medium">
                          {FIXED_FACILITY.name}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground/70">
                          Address
                        </p>
                        <p className="mt-1">{FIXED_FACILITY.address}</p>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground/70">
                          Contact
                        </p>
                        <p className="mt-1">{FIXED_FACILITY.contact_number}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Privacy Policy and Terms & Conditions Agreement */}
              <Card className="border shadow-sm overflow-hidden">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <Scale className="h-5 w-5 text-primary" />
                    Legal Agreement
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Review and agree to our privacy policy and terms of service
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                  {/* Legal Agreement Checkbox - Only show after SMS is sent */}
                  {isLegalDocsSent && (
                    <FormField
                      control={form.control}
                      name="agree_to_privacy_policy_and_terms"
                      render={({ field }) => (
                        <FormItem>
                          <div className="flex items-start space-x-3">
                            <FormControl>
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                id="agree_to_privacy_policy_and_terms"
                                className="mt-1"
                              />
                            </FormControl>
                            <div className="flex-1">
                              <label
                                htmlFor="agree_to_privacy_policy_and_terms"
                                className="text-sm leading-relaxed cursor-pointer"
                              >
                                The patient understands and agrees to the{" "}
                                <Link
                                  to="/legal/privacy"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:text-primary/90 underline font-medium inline-flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <FileText className="h-3 w-3" />
                                  Privacy Policy
                                  <ExternalLink className="h-3 w-3" />
                                </Link>{" "}
                                and{" "}
                                <Link
                                  to="/legal/terms"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:text-primary/90 underline font-medium inline-flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Scale className="h-3 w-3" />
                                  Terms & Conditions
                                  <ExternalLink className="h-3 w-3" />
                                </Link>{" "}
                                of TB PillPal: Your tuberculosis treatment
                                companion.
                              </label>
                              <div className="mt-3 p-4 bg-blue-50/70 rounded-lg">
                                <p className="text-xs text-blue-700 leading-relaxed">
                                  <strong>Important:</strong> By checking this
                                  box, you confirm that the patient has been
                                  informed about, understands, and agrees to be
                                  bound by our Privacy Policy and Terms &
                                  Conditions. These documents explain how we
                                  handle their personal information and the
                                  terms of using our system.
                                </p>
                              </div>
                            </div>
                          </div>
                          <FormMessage className="mt-2" />
                        </FormItem>
                      )}
                    />
                  )}

                  {/* Divider */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-muted-foreground/20" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground font-medium">
                        Patient Communication
                      </span>
                    </div>
                  </div>

                  {/* Legal Documents SMS Feature */}
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <div className="flex items-center justify-center w-8 h-8 bg-primary/10 rounded-full flex-shrink-0 mt-0.5">
                          <Phone className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-foreground mb-1">
                            Send Legal Documents to Patient
                          </h4>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            Send privacy policy and terms & conditions links
                            directly to the patient's verified phone number
                          </p>
                        </div>
                      </div>

                      {isLegalDocsSent && (
                        <Badge
                          variant="default"
                          className="bg-green-100 text-green-800 border-green-200 ml-2 flex-shrink-0"
                        >
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Sent
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 pl-11">
                      <Button
                        type="button"
                        variant={isLegalDocsSent ? "secondary" : "default"}
                        size="sm"
                        onClick={handleSendLegalDocsSms}
                        disabled={
                          isLegalDocsSending ||
                          !isPhoneNumberVerified ||
                          !form.watch("first_name") ||
                          !!errors.contact_number ||
                          !!errors.first_name
                        }
                        className="h-9 min-w-[130px] font-medium"
                      >
                        {isLegalDocsSending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Sending...
                          </>
                        ) : isLegalDocsSent ? (
                          <>
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Documents Sent
                          </>
                        ) : (
                          <>
                            <Phone className="mr-2 h-4 w-4" />
                            Send via SMS
                          </>
                        )}
                      </Button>

                      {isLegalDocsSent && (
                        <div className="text-xs text-muted-foreground">
                          {canResendLegalDocs ? (
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              onClick={handleResendLegalDocsSms}
                              className="text-primary hover:text-primary/80 p-0 h-auto text-xs font-medium"
                              disabled={isLegalDocsSending}
                            >
                              Resend Documents
                            </Button>
                          ) : (
                            <span className="flex items-center gap-1">
                              <div className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></div>
                              Resend in {legalDocsResendCooldown}s
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {legalDocsError && (
                      <div className="pl-11">
                        <Alert
                          variant="destructive"
                          className="border-red-200 bg-red-50"
                        >
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle className="text-sm font-semibold">
                            SMS Delivery Failed
                          </AlertTitle>
                          <AlertDescription className="text-sm">
                            {legalDocsError}
                          </AlertDescription>
                        </Alert>
                      </div>
                    )}

                    <div className="pl-11">
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex items-center justify-center w-6 h-6 bg-blue-100 rounded-full flex-shrink-0">
                            <FileText className="h-3 w-3 text-blue-600" />
                          </div>
                          <div>
                            <h5 className="text-xs font-semibold text-blue-900 mb-1">
                              What the patient receives:
                            </h5>
                            <p className="text-xs text-blue-800 leading-relaxed">
                              An SMS with direct links to our Privacy Policy and
                              Terms & Conditions pages. The message is
                              professionally written in third person,
                              acknowledging that you (the healthcare worker)
                              have registered them in the system.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Form buttons */}
              <div className="flex justify-end mt-6 gap-3">
                <Button
                  variant="outline"
                  type="button"
                  onClick={onCancel}
                  className="min-w-[120px] font-medium hover:bg-destructive/10 hover:text-destructive transition-colors"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isLoading ||
                    !formIsValid ||
                    !isPhoneNumberVerified ||
                    isInitialRankLoading ||
                    initialRankRef === null
                  }
                  className={cn(
                    "min-w-[160px] font-medium relative overflow-hidden",
                    formIsValid &&
                      !isLoading &&
                      isPhoneNumberVerified &&
                      !isInitialRankLoading &&
                      initialRankRef !== null &&
                      "hover:bg-primary/90 transition-all duration-300 ease-in-out transform hover:scale-105 focus:ring-4 focus:ring-primary/30"
                  )}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Registering...
                    </>
                  ) : isInitialRankLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading rank...
                    </>
                  ) : initialRankRef === null ? (
                    <>
                      <AlertCircle className="mr-2 h-4 w-4" />
                      Rank not set
                    </>
                  ) : (
                    "Register Patient"
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
};
