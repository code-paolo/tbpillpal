import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  userSchema,
  UserType,
  validatePasswordStrength,
} from "../../patient/patient-schema";
import Swal from "sweetalert2";
import { userService } from "../../user/services/user-service";
import { UserFormData } from "../../user/user-types";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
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
  Shield,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PasswordStrengthIndicator } from "@/components/ui/password-strength-indicator";

// Constants
const SUFFIX_OPTIONS = ["Jr.", "Sr.", "I", "II", "III", "IV", "V"] as const;

const BARANGAYS_IN_BALIUAG = [
  "Concepcion",
  "Virgen delas Flores",
  "Bagong Nayon",
  "Sto Cristo",
] as const;

// Fixed facility information
const FIXED_FACILITY = {
  id: "baliwag-rhu",
  name: "Baliwag RHU 1",
  address: "329 Benigno S. Aquino Ave, Baliwag, Bulacan",
  city: "Baliuag",
  province: "Bulacan",
  contact_number: "+63 975 797 237 09",
};

// Add reCAPTCHA site key
const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;

// Helper function to validate names (only letters, spaces, hyphens, apostrophes, and periods)
const nameRegex = /^[a-zA-ZÀ-ÿĀ-žА-я\s\-'.]+$/;
const validateName = (name: string) => {
  if (!name || name.trim().length === 0) return false;
  if (name.trim().length < 2) return false;
  if (name.trim().length > 50) return false;
  if (!nameRegex.test(name.trim())) return false;
  // Check for consecutive spaces or special characters
  if (/\s{2,}/.test(name) || /[-'.]{2,}/.test(name)) return false;
  // Name shouldn't start or end with special characters
  if (/^[-'.\s]|[-'.\s]$/.test(name.trim())) return false;
  return true;
};

// Create edit mode schema with optional passwords
const editUserSchema = z
  .object({
    first_name: z
      .string()
      .min(1, "First name is required")
      .refine(validateName, {
        message:
          "First name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
      }),
    middle_name: z
      .string()
      .optional()
      .refine(
        (val) => {
          if (!val || val.trim() === "") return true; // Optional field
          return validateName(val);
        },
        {
          message:
            "Middle name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
        }
      ),
    last_name: z.string().min(1, "Last name is required").refine(validateName, {
      message:
        "Last name must contain only letters, spaces, hyphens, apostrophes, and periods (2-50 characters)",
    }),
    suffix: z.string().optional(),
    sex: z.enum(["Male", "Female"]),
    birth_date: z.string().refine(
      (date) => {
        if (!date || date.trim() === "") return false;
        const parsedDate = new Date(date);
        if (isNaN(parsedDate.getTime())) return false;
        // Check if birth date is in the future
        if (parsedDate > new Date()) return false;
        // Check if birth date is reasonable (not more than 150 years ago)
        const minDate = new Date();
        minDate.setFullYear(minDate.getFullYear() - 150);
        if (parsedDate < minDate) return false;
        return true;
      },
      {
        message: "Please enter a valid birth date that is not in the future",
      }
    ),
    email_address: z
      .string()
      .email("Invalid email address")
      .min(5, "Email address is too short")
      .max(254, "Email address is too long")
      .refine(
        (email) => {
          // Additional email validation
          const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
          return emailRegex.test(email);
        },
        {
          message: "Please enter a valid email address",
        }
      ),
    contact_number: z
      .string()
      .min(1, "Contact number is required")
      .max(11, "Contact number must not exceed 11 characters"),
    password: z.string().optional(),
    confirm_password: z.string().optional(),
    house_no: z
      .string()
      .min(1, "House number is required")
      .refine(
        (val) => {
          return (
            /^[a-zA-Z0-9\s\-#.]+$/.test(val.trim()) && val.trim().length <= 20
          );
        },
        {
          message:
            "House number can only contain letters, numbers, spaces, hyphens, hash, and periods (max 20 characters)",
        }
      ),
    street: z
      .string()
      .min(1, "Street is required")
      .refine(
        (val) => {
          return (
            /^[a-zA-ZÀ-ÿĀ-žА-я0-9\s\-'.#]+$/.test(val.trim()) &&
            val.trim().length >= 2 &&
            val.trim().length <= 100
          );
        },
        {
          message:
            "Street must contain only letters, numbers, spaces, and common punctuation (2-100 characters)",
        }
      ),
    barangay: z.string().min(1, "Barangay is required"),
    city: z.string().min(1, "City is required"),
    province: z.string().min(1, "Province is required"),
    user_type: z.enum(["admin", "healthcare_worker", "patient"]),
  })
  .refine(
    (data) => {
      // If password is provided, it must be valid
      if (data.password && data.password.trim() !== "") {
        return validatePasswordStrength(data.password).isValid;
      }
      return true;
    },
    {
      message: "Password does not meet security requirements",
      path: ["password"],
    }
  )
  .refine(
    (data) => {
      // If password is provided, confirm_password must match
      if (data.password && data.password.trim() !== "") {
        return data.password === data.confirm_password;
      }
      return true;
    },
    {
      message: "Passwords don't match",
      path: ["confirm_password"],
    }
  );

// Add this at the top of the file, or in a global .d.ts file
declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    confirmationResult?: ConfirmationResult;
  }
}

// Helper function for Philippine phone number validation
const isValidPhilippinePhoneNumber = (
  phoneNumber: string | undefined
): boolean => {
  if (!phoneNumber) return false;
  const phMobileRegex = /^(09\d{9})$/; // Starts with 09, followed by 9 digits
  return phMobileRegex.test(phoneNumber);
};

interface UserFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  mode?: "create" | "edit";
  userId?: string;
  initialData?: Partial<UserType>;
  embedded?: boolean;
}

// Utility function to convert user table data to form data
export const convertUserTableDataToFormData = (
  userData: any
): Partial<UserType> => {
  // Helper function to normalize sex value for display
  const normalizeSexForDisplay = (
    sex: string | undefined
  ): "Male" | "Female" => {
    if (!sex) return "Male";
    const lowerSex = sex.toLowerCase();
    if (lowerSex === "male") return "Male";
    if (lowerSex === "female") return "Female";
    return "Male"; // fallback to Male for invalid values
  };

  return {
    first_name: userData.first_name || "",
    middle_name: userData.middle_name || "",
    last_name: userData.last_name || "",
    suffix: userData.suffix || "",
    sex: normalizeSexForDisplay(userData.sex),
    birth_date: userData.birth_date || "",
    email_address: userData.email_address || "",
    contact_number: userData.contact_number || "",
    house_no: userData.house_no || "",
    street: userData.street || "",
    barangay: userData.barangay || "",
    city: userData.city || "Baliuag",
    province: userData.province || "Bulacan",
    user_type: userData.user_type || undefined,
  };
};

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

export const UserForm = ({
  onSuccess,
  onCancel,
  mode = "create",
  userId,
  initialData,
  embedded = false,
}: UserFormProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [openBarangay, setOpenBarangay] = useState(false);
  const [searchBarangay, setSearchBarangay] = useState("");
  const [isBarangayOpen, setIsBarangayOpen] = useState(false);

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
  const [originalPhoneNumber, setOriginalPhoneNumber] = useState<string>("");

  // State for resend code functionality
  const [canResendCode, setCanResendCode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const resendTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Add a ref to store and track the RecaptchaVerifier instance
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Add a ref for the send code button
  const sendCodeButtonRef = useRef<HTMLButtonElement | null>(null);

  const isEditMode = mode === "edit";

  const form = useForm<UserType>({
    resolver: zodResolver(isEditMode ? editUserSchema : userSchema),
    defaultValues: {
      first_name: initialData?.first_name || "",
      middle_name: initialData?.middle_name || "",
      last_name: initialData?.last_name || "",
      suffix: initialData?.suffix || "",
      sex: initialData?.sex
        ? initialData.sex.toLowerCase() === "male"
          ? "Male"
          : initialData.sex.toLowerCase() === "female"
          ? "Female"
          : "Male"
        : "Male",
      birth_date: initialData?.birth_date || "",
      email_address: initialData?.email_address || "",
      contact_number: initialData?.contact_number || "",
      password: "",
      confirm_password: "",
      house_no: initialData?.house_no || "",
      street: initialData?.street || "",
      barangay: initialData?.barangay || "",
      city: initialData?.city || "Baliuag",
      province: initialData?.province || "Bulacan",
      user_type: initialData?.user_type || undefined,
    },
    mode: "onChange",
  });

  const { formState } = form;
  const { errors, dirtyFields } = formState;

  // Get the current contact number value for dynamic checks
  const contactNumberValue = form.watch("contact_number");
  const isContactNumberValidForSendingCode =
    isValidPhilippinePhoneNumber(contactNumberValue);

  // Check if current number is same as original
  const isSameAsOriginal =
    isEditMode &&
    originalPhoneNumber &&
    contactNumberValue === originalPhoneNumber;

  // Watch password field for real-time strength checking
  const passwordValue = form.watch("password") || "";

  // Cleanup effect for reCAPTCHA
  useEffect(() => {
    return () => {
      console.log("UserForm unmounting, cleaning up reCAPTCHA.");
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
    };
  }, []);

  // Auto-verify phone in edit mode (existing users don't need to re-verify)
  useEffect(() => {
    if (isEditMode && initialData?.contact_number) {
      setIsPhoneNumberVerified(true);
      setOriginalPhoneNumber(initialData.contact_number);
    }
  }, [isEditMode, initialData?.contact_number]);

  // Check password validity for form submission
  const isPasswordValid = passwordValue
    ? validatePasswordStrength(passwordValue).isValid
    : isEditMode; // In edit mode, empty password is valid

  // Instead, use a single validation check for the submit button
  const formIsValid = isEditMode
    ? // Edit mode: only check for required fields and any changed fields (no password required)
      !errors.first_name &&
      !errors.last_name &&
      !errors.email_address &&
      !errors.user_type &&
      !errors.contact_number &&
      (dirtyFields.first_name ||
        dirtyFields.last_name ||
        dirtyFields.email_address ||
        dirtyFields.user_type ||
        dirtyFields.contact_number ||
        dirtyFields.middle_name ||
        dirtyFields.sex ||
        dirtyFields.birth_date ||
        dirtyFields.house_no ||
        dirtyFields.street ||
        dirtyFields.barangay)
    : // Create mode: all required fields must be filled
      !errors.first_name &&
      !errors.middle_name &&
      !errors.last_name &&
      !errors.sex &&
      !errors.birth_date &&
      !errors.email_address &&
      !errors.contact_number &&
      !errors.password &&
      !errors.confirm_password &&
      !errors.house_no &&
      !errors.street &&
      !errors.barangay &&
      !errors.user_type &&
      dirtyFields.first_name &&
      dirtyFields.last_name &&
      dirtyFields.birth_date &&
      dirtyFields.email_address &&
      dirtyFields.contact_number &&
      dirtyFields.password &&
      dirtyFields.confirm_password &&
      dirtyFields.house_no &&
      dirtyFields.street &&
      dirtyFields.user_type &&
      isPasswordValid &&
      isPhoneNumberVerified; // Add password strength validation and phone verification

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
    try {
      // Clear any existing reCAPTCHA verifier
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        console.log("Successfully cleared existing reCAPTCHA verifier");
        recaptchaVerifierRef.current = null;
      }
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        console.log("Successfully cleared window.recaptchaVerifier");
        window.recaptchaVerifier = undefined;
      }

      // Force cleanup of all reCAPTCHA DOM elements
      const allRecaptchaElements = document.querySelectorAll(
        '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"], iframe[src*="recaptcha"]'
      );
      allRecaptchaElements.forEach((el) => {
        try {
          el.remove();
          console.log("Removed reCAPTCHA DOM element during retry");
        } catch (e) {
          console.warn("Error removing reCAPTCHA element during retry:", e);
        }
      });

      // Clear button state
      if (sendCodeButtonRef.current) {
        sendCodeButtonRef.current.innerHTML =
          sendCodeButtonRef.current.textContent || "";
      }
    } catch (e) {
      console.warn("Error during retry verification cleanup:", e);
    }

    // Reset verification states
    setPhoneVerificationError(null);
    setIsCodeSent(false);
    setIsCodeSending(false);
    setConfirmationResult(null);

    // Reset verification code if it was already sent
    setVerificationCode("");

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

    // Check if user entered the same number as original (smart UX)
    if (checkAndHandleSamePhoneNumber(phoneNumber)) {
      return; // Same number handled, no need to proceed with verification
    }

    setIsCodeSending(true);
    setPhoneVerificationError(null);
    setIsCodeSent(false);

    try {
      let appVerifier = recaptchaVerifierRef.current;

      if (!appVerifier) {
        if (!sendCodeButtonRef.current) {
          console.error(
            "Send code button reference (sendCodeButtonRef.current) is null."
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
            "VITE_RECAPTCHA_SITE_KEY is undefined or not loaded from .env file."
          );
          setPhoneVerificationError(
            "Security configuration error. Site key missing. Please contact support."
          );
          setIsCodeSending(false);
          return;
        }

        console.log("Creating new invisible reCAPTCHA verifier...");
        try {
          // Enhanced cleanup before creating new verifier
          if (sendCodeButtonRef.current) {
            // Remove all possible reCAPTCHA elements
            const allRecaptchaElements =
              sendCodeButtonRef.current.querySelectorAll(
                '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"], iframe[src*="recaptcha"]'
              );
            allRecaptchaElements.forEach((el) => {
              try {
                el.remove();
                console.log(
                  "Removed existing reCAPTCHA element before creation"
                );
              } catch (e) {
                console.warn("Error removing reCAPTCHA element:", e);
              }
            });

            // Also check for any child containers that might have reCAPTCHA
            const childDivs = sendCodeButtonRef.current.querySelectorAll("div");
            childDivs.forEach((div) => {
              if (
                div.innerHTML.includes("grecaptcha") ||
                div.className.includes("grecaptcha")
              ) {
                try {
                  div.remove();
                  console.log("Removed reCAPTCHA container div");
                } catch (e) {
                  console.warn("Error removing reCAPTCHA container:", e);
                }
              }
            });
          }

          // Create new verifier
          appVerifier = new RecaptchaVerifier(auth, sendCodeButtonRef.current, {
            size: "invisible",
            callback: (responseToken: string) => {
              console.log("reCAPTCHA solved. Token received.");
            },
            "expired-callback": () => {
              console.warn("reCAPTCHA token expired.");
              setPhoneVerificationError(
                "Security verification expired. Please try again."
              );
            },
          });
          console.log("reCAPTCHA verifier created successfully!");
        } catch (recaptchaError: any) {
          console.error("Error creating reCAPTCHA verifier:", recaptchaError);

          // Handle specific "reCAPTCHA has already been rendered" error
          if (
            recaptchaError.message &&
            recaptchaError.message.includes(
              "reCAPTCHA has already been rendered"
            )
          ) {
            console.log(
              "reCAPTCHA already rendered error detected, attempting cleanup and retry..."
            );

            // Force cleanup of any existing reCAPTCHA elements globally
            const allRecaptchaElements = document.querySelectorAll(
              '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"], iframe[src*="recaptcha"]'
            );
            allRecaptchaElements.forEach((el) => {
              try {
                el.remove();
              } catch (e) {
                console.warn("Error removing element during cleanup:", e);
              }
            });

            // Also clear any potential reCAPTCHA state in the button
            if (sendCodeButtonRef.current) {
              sendCodeButtonRef.current.innerHTML =
                sendCodeButtonRef.current.textContent || "";
            }

            // Wait a bit and try creating the verifier again
            setTimeout(async () => {
              try {
                appVerifier = new RecaptchaVerifier(
                  auth,
                  sendCodeButtonRef.current!,
                  {
                    size: "invisible",
                    callback: (responseToken: string) => {
                      console.log("reCAPTCHA solved on retry. Token received.");
                    },
                    "expired-callback": () => {
                      console.warn("reCAPTCHA token expired on retry.");
                      setPhoneVerificationError(
                        "Security verification expired. Please try again."
                      );
                    },
                  }
                );
                recaptchaVerifierRef.current = appVerifier;
                window.recaptchaVerifier = appVerifier;
                console.log(
                  "reCAPTCHA verifier created successfully on retry!"
                );

                // Continue with the verification process
                const formattedPhoneNumber =
                  formatPhoneNumberToE164(phoneNumber);
                const confirmation = await signInWithPhoneNumber(
                  auth,
                  formattedPhoneNumber,
                  appVerifier
                );
                setConfirmationResult(confirmation);
                window.confirmationResult = confirmation;
                setIsCodeSent(true);
                toast.success("Verification code sent successfully!");

                // Start cooldown for resend
                setCanResendCode(false);
                setResendCooldown(30);
                if (resendTimerRef.current)
                  clearInterval(resendTimerRef.current);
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
              } catch (retryError) {
                console.error("Error on reCAPTCHA retry:", retryError);
                setPhoneVerificationError(
                  "Failed to initialize security verification after cleanup. Please refresh the page."
                );
              } finally {
                setIsCodeSending(false);
              }
            }, 500);

            return; // Exit early, the retry logic will handle the rest
          } else {
            setPhoneVerificationError(
              "Failed to initialize security verification. Please try again or refresh the page."
            );
          }
          setIsCodeSending(false);
          return;
        }
        recaptchaVerifierRef.current = appVerifier;
        window.recaptchaVerifier = appVerifier;
      } else {
        console.log("Using existing invisible reCAPTCHA verifier.");
      }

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

      const confirmation = await signInWithPhoneNumber(
        auth,
        formattedPhoneNumber,
        appVerifier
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
      console.error("Error sending verification code:", error);
      let errorMessage =
        error.message || "Failed to send verification code. Please try again.";

      // Specific error handling for common authentication errors
      if (error.code === "auth/invalid-app-credential") {
        errorMessage =
          "Firebase authentication setup issue. Please contact support.";
      } else if (error.code === "auth/captcha-check-failed") {
        errorMessage = "Security verification failed. Please try again.";
      } else if (error.code === "auth/invalid-phone-number") {
        errorMessage =
          "The phone number format is incorrect. Please use format: 09XXXXXXXXX";
      } else if (error.code === "auth/quota-exceeded") {
        errorMessage = "Text message quota exceeded. Please try again later.";
      } else if (error.code === "auth/too-many-requests") {
        errorMessage =
          "Too many verification attempts. Please wait a while before trying again.";
      }

      // Cleanup on any error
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
    await handleSendVerificationCode();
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
      setSuccess("Phone number verified successfully!");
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

  // Function to handle phone number change (reset verification state)
  const handlePhoneNumberChange = () => {
    console.log("Phone number changed, resetting verification state...");

    // Enhanced reCAPTCHA cleanup
    try {
      // Clear the ref-based verifier
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        console.log("Successfully cleared recaptchaVerifierRef.current");
        recaptchaVerifierRef.current = null;
      }

      // Clear the window-based verifier
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        console.log("Successfully cleared window.recaptchaVerifier");
        window.recaptchaVerifier = undefined;
      }

      // Force cleanup of any existing reCAPTCHA DOM elements
      if (sendCodeButtonRef.current) {
        const existingRecaptchaElements =
          sendCodeButtonRef.current.querySelectorAll(
            '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"]'
          );
        existingRecaptchaElements.forEach((el) => {
          try {
            el.remove();
            console.log("Removed existing reCAPTCHA DOM element");
          } catch (e) {
            console.warn("Error removing reCAPTCHA DOM element:", e);
          }
        });
      }

      // Also clean up any global reCAPTCHA elements
      const globalRecaptchaElements = document.querySelectorAll(
        '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"]'
      );
      globalRecaptchaElements.forEach((el) => {
        try {
          el.remove();
          console.log("Removed global reCAPTCHA DOM element");
        } catch (e) {
          console.warn("Error removing global reCAPTCHA DOM element:", e);
        }
      });
    } catch (e) {
      console.warn("Error during comprehensive reCAPTCHA cleanup:", e);
    }

    // Reset all verification states
    setIsPhoneNumberVerified(false);
    setPhoneVerificationError(null);
    setIsCodeSent(false);
    setIsCodeSending(false);
    setIsVerifyingCode(false);
    setConfirmationResult(null);
    setVerificationCode("");

    // Clear resend timer
    if (resendTimerRef.current) {
      clearInterval(resendTimerRef.current);
      resendTimerRef.current = null;
    }
    setResendCooldown(0);
    setCanResendCode(false);

    toast.info(
      "Phone number verification reset. Please verify your new number."
    );
  };

  // Function to check if phone number is the same as original
  const checkAndHandleSamePhoneNumber = (newPhoneNumber: string) => {
    if (
      isEditMode &&
      originalPhoneNumber &&
      newPhoneNumber === originalPhoneNumber
    ) {
      // Same number entered, restore verified state
      setIsPhoneNumberVerified(true);
      setPhoneVerificationError(null);
      setIsCodeSent(false);
      setIsCodeSending(false);
      setIsVerifyingCode(false);
      setConfirmationResult(null);
      setVerificationCode("");

      // Clear resend timer
      if (resendTimerRef.current) {
        clearInterval(resendTimerRef.current);
        resendTimerRef.current = null;
      }
      setResendCooldown(0);
      setCanResendCode(false);

      toast.success("Original phone number restored. No verification needed.");
      return true; // Indicates same number was handled
    }
    return false; // Different number, proceed with verification
  };

  // Function to handle change number with SweetAlert2 confirmation
  const handleChangeNumber = async () => {
    const result = await Swal.fire({
      title: "Change Phone Number",
      text: "Are you sure you want to change your phone number? You will need to verify the new number.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, change it",
      cancelButtonText: "Cancel",
      allowOutsideClick: false,
      allowEscapeKey: false,
    });

    if (result.isConfirmed) {
      handlePhoneNumberChange();
      await Swal.fire({
        title: "Phone Number Reset",
        text: "You can now enter a new phone number and verify it.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
        allowOutsideClick: false,
        allowEscapeKey: false,
      });
    }
  };

  const onSubmit = async (data: UserType) => {
    try {
      setIsLoading(true);
      setError(null);

      if (isEditMode && userId) {
        // Update existing user - password fields are not included since they're hidden
        const updateData: any = {
          first_name: data.first_name,
          middle_name: data.middle_name,
          last_name: data.last_name,
          suffix: data.suffix,
          sex: data.sex.toLowerCase(),
          birth_date: new Date(data.birth_date),
          email_address: data.email_address,
          user_type: data.user_type,
          contact_number: data.contact_number,
          house_no: data.house_no,
          street: data.street,
          barangay: data.barangay,
          city: data.city,
          province: data.province,
        };

        await userService.updateUser(userId, updateData);
        setSuccess("User updated successfully!");
        toast.success("User updated successfully!");
      } else {
        // Check if phone number is verified before proceeding
        if (!isPhoneNumberVerified) {
          const errMsg =
            "Phone number has not been verified. Please complete the verification process.";
          setError(errMsg);
          toast.error(errMsg);
          setIsLoading(false);
          return;
        }

        // Validate birth date
        const birthDateValidation = validateBirthDate(data.birth_date);
        if (typeof birthDateValidation === "string") {
          setError(birthDateValidation);
          setIsLoading(false);
          return;
        }

        // Add facility information to submitted data
        const formattedData: UserFormData = {
          first_name: data.first_name!,
          middle_name: data.middle_name || "",
          last_name: data.last_name!,
          suffix: data.suffix || "",
          sex: data.sex!.toLowerCase() as "male" | "female",
          birth_date: new Date(data.birth_date),
          email_address: data.email_address!,
          contact_number: data.contact_number!,
          house_no: data.house_no!,
          street: data.street!,
          barangay: data.barangay!,
          city: data.city!,
          province: data.province!,
          user_type: data.user_type!,
          password: data.password!,
        };

        // Create new user
        const newUserId = await userService.createUser(formattedData);

        setSuccess(`User created successfully! User ID: ${newUserId}`);
        toast.success("User created successfully!");
        form.reset();
      }

      if (onSuccess) {
        onSuccess();
      }
    } catch (error: any) {
      const errorMessage =
        error.message ||
        `An error occurred during user ${isEditMode ? "update" : "creation"}`;
      setError(errorMessage);
      toast.error(errorMessage);
      console.error(`User ${isEditMode ? "update" : "creation"} error:`, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={embedded ? "" : "container mx-auto py-8 px-4"}>
      <div
        className={
          embedded
            ? ""
            : "max-w-6xl mx-auto bg-white dark:bg-gray-900 rounded-xl shadow-lg"
        }
      >
        {!embedded && (
          <div className="bg-primary/5 border-b px-6 py-4 rounded-t-xl">
            <div className="mb-0">
              <p className="text-base opacity-90 text-muted-foreground">
                {isEditMode
                  ? "Update user information below. Make changes to any field as needed."
                  : "Complete the user registration form below. Fields with"}{" "}
                {!isEditMode && <span className="text-red-500">*</span>}{" "}
                {!isEditMode && "are required."}
              </p>
              <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <p className="text-sm text-blue-700">
                  <strong>Note:</strong> Names must contain only letters,
                  spaces, hyphens, apostrophes, and periods. Numbers and special
                  symbols are not allowed in name fields.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Global Loading Overlay START - Fixed to cover entire screen */}
        {isLoading && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="flex flex-col items-center gap-2 p-6 bg-background rounded-lg shadow-xl">
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <p className="text-lg font-medium text-primary">Processing...</p>
              <p className="text-sm text-muted-foreground">
                Please wait while we {isEditMode ? "update" : "create"} the
                user.
              </p>
            </div>
          </div>
        )}
        {/* Global Loading Overlay END */}

        <div className={embedded ? "" : "p-6"}>
          {error && (
            <Alert
              variant="destructive"
              className="mb-6 animate-in slide-in-from-top-5 duration-300"
            >
              <AlertCircle className="h-4 w-4" />
              <AlertTitle className="font-semibold">
                {isEditMode ? "Update Error" : "Registration Error"}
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
                    Basic identifying information for the user.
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

              {/* Section heading for Account Information */}
              <div className="text-lg font-semibold text-primary flex items-center gap-2 mt-8 mb-2">
                <Shield className="h-5 w-5" />
                Account Information
              </div>

              {/* Account Information Card */}
              <Card className="border shadow-sm">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Account Settings
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    Email, user type, and contact information.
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
                                disabled={isEditMode}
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
                    <FormField
                      control={form.control}
                      name="user_type"
                      render={({ field }) => (
                        <FormItem className="min-h-[80px]">
                          <FormLabel className="text-sm font-medium">
                            User Type <span className="text-red-500">*</span>
                          </FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            value={field.value || undefined}
                          >
                            <FormControl>
                              <div className="relative">
                                <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                                <SelectTrigger className="h-10 pl-9">
                                  <SelectValue placeholder="Select user type" />
                                </SelectTrigger>
                              </div>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="healthcare_worker">
                                Healthcare Worker
                              </SelectItem>
                              <SelectItem value="patient">Patient</SelectItem>
                            </SelectContent>
                          </Select>
                          <div className="min-h-[20px] mt-1">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    {/* Phone Number Verification Section */}
                    <div className="md:col-span-2 p-4 border rounded-lg bg-muted/10 space-y-4 shadow-sm">
                      <p className="text-sm font-semibold text-primary mb-1">
                        Phone Number Verification{" "}
                        {!isEditMode && "(Required for new users)"}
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
                                (Philippine mobile: +639XXXXXXXXX or
                                09XXXXXXXXX)
                              </span>
                              {isPhoneNumberVerified && (
                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant="default"
                                    className="bg-green-600"
                                  >
                                    <CheckCircle className="h-3 w-3 mr-1" />
                                    Verified
                                  </Badge>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleChangeNumber}
                                    className="h-6 px-2 text-xs"
                                  >
                                    Change Number
                                  </Button>
                                </div>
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
                                    onChange={(e) => {
                                      const oldValue = field.value;
                                      const newValue = e.target.value;
                                      field.onChange(e);

                                      // If user changes phone number after verification
                                      if (
                                        isPhoneNumberVerified &&
                                        newValue !== oldValue
                                      ) {
                                        // Check if they entered the same number as original
                                        if (
                                          !checkAndHandleSamePhoneNumber(
                                            newValue
                                          )
                                        ) {
                                          // Different number, reset verification state
                                          handlePhoneNumberChange();
                                        }
                                      }
                                    }}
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
                              {isSameAsOriginal && !isPhoneNumberVerified && (
                                <div className="flex items-center gap-1 text-xs text-blue-600 mt-1">
                                  <CheckCircle className="h-3 w-3" />
                                  <span>
                                    This is your original number - already
                                    verified
                                  </span>
                                </div>
                              )}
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
                                    disabled={isCodeSending}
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
                                  isVerifyingCode ||
                                  verificationCode.length !== 6
                                }
                                className="h-10 min-w-[120px]"
                              >
                                {isVerifyingCode ? (
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                  <Check className="mr-2 h-4 w-4" />
                                )}
                                {isVerifyingCode
                                  ? "Verifying..."
                                  : "Verify Code"}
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
                  </div>
                </CardContent>
              </Card>

              {/* Account Credentials Card - Hidden in edit mode */}
              {!isEditMode && (
                <Card className="border shadow-sm overflow-hidden">
                  <CardHeader className="bg-muted/30 pb-4 relative border-b">
                    <CardTitle className="text-lg font-medium flex items-center gap-2">
                      <Lock className="h-5 w-5 text-primary" />
                      Set Account Credentials
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground pt-1">
                      Secure login details for the user's account.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-6">
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <FormField
                          control={form.control}
                          name="password"
                          render={({ field }) => (
                            <FormItem className="min-h-[80px]">
                              <FormLabel className="text-sm font-medium">
                                Password <span className="text-red-500">*</span>
                              </FormLabel>
                              <FormControl>
                                <Input
                                  type="password"
                                  placeholder="Create a strong password"
                                  {...field}
                                  className="h-10"
                                />
                              </FormControl>
                              <div className="min-h-[20px] mt-1">
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="confirm_password"
                          render={({ field }) => (
                            <FormItem className="min-h-[80px]">
                              <FormLabel className="text-sm font-medium">
                                Confirm Password{" "}
                                <span className="text-red-500">*</span>
                              </FormLabel>
                              <FormControl>
                                <Input
                                  type="password"
                                  placeholder="Confirm password"
                                  {...field}
                                  className="h-10"
                                />
                              </FormControl>
                              <div className="min-h-[20px] mt-1">
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />
                      </div>

                      {/* Password Strength Indicator - Always show */}
                      <div className="md:col-span-2">
                        <PasswordStrengthIndicator
                          password={passwordValue}
                          className="max-w-md"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Address Details Card */}
              <Card className="border shadow-sm">
                <CardHeader className="bg-muted/30 pb-4 relative border-b">
                  <CardTitle className="text-lg font-medium flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" />
                    Detailed Address Information
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground pt-1">
                    User's current residential address.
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
                                            field.value === barangay &&
                                              "bg-primary/10 font-medium"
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
                  disabled={isLoading || !formIsValid}
                  className={cn(
                    "min-w-[160px] font-medium relative overflow-hidden",
                    formIsValid &&
                      !isLoading &&
                      "hover:bg-primary/90 transition-all duration-300 ease-in-out transform hover:scale-105 focus:ring-4 focus:ring-primary/30"
                  )}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {isEditMode ? "Updating..." : "Creating..."}
                    </>
                  ) : (
                    `${isEditMode ? "Update User" : "Create User"}`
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

// Keep the modal component for backward compatibility
interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: Partial<UserType> | null;
  onSubmitAction: (data: UserType) => Promise<void>;
  isLoadingExternally: boolean;
}

export const UserFormModal: React.FC<UserFormModalProps> = ({
  isOpen,
  onClose,
  user,
  onSubmitAction,
  isLoadingExternally,
}) => {
  const handleFormSubmit = async (data: UserType) => {
    try {
      await onSubmitAction(data);
      onClose();
    } catch (error) {
      console.error("Submission error in modal:", error);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-background rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-y-auto m-4">
        <UserForm
          initialData={user || undefined}
          mode={user ? "edit" : "create"}
          onSuccess={onClose}
          onCancel={onClose}
        />
      </div>
    </div>
  );
};
