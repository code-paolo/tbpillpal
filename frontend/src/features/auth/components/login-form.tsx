import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../../hooks/use-auth";
import {
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  Mail,
  Lock,
  Info,
  Shield,
  Send,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Fingerprint,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { sendPasswordResetEmail, RecaptchaVerifier } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { CustomModal } from "./custom-modal";
import { useLoadingStore } from "../../reminders/stores/loading-store";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const forgotPasswordSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

type LoginFormData = z.infer<typeof loginSchema>;
type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;

declare global {
  interface Window {
    loginRecaptchaVerifier?: RecaptchaVerifier;
  }
}

export function LoginForm() {
  const { signIn, loginError, isLoginLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Zustand store for managing login submission state
  const { startLoading, stopLoading } = useLoadingStore();
  const [forgotPasswordDialogOpen, setForgotPasswordDialogOpen] =
    useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // reCAPTCHA state and refs
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const [recaptchaError, setRecaptchaError] = useState<string | null>(null);
  const [isRecaptchaReady, setIsRecaptchaReady] = useState(false);
  const [isRecaptchaCompleted, setIsRecaptchaCompleted] = useState(false);

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const forgotPasswordForm = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  // Check URL for error parameters on mount
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlError = params.get("error");
    if (urlError) {
      setError(decodeURIComponent(urlError));
      navigate(location.pathname, { replace: true });
    }
  }, [location, navigate]);

  // Effect to handle login timeout
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    if (isSubmitting) {
      timeoutId = setTimeout(() => {
        if (isSubmitting) {
          setIsSubmitting(false);
          setError("Login request timed out. Please try again.");
        }
      }, 15000);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isSubmitting]);

  // Initialize reCAPTCHA on component mount
  useEffect(() => {
    const initializeRecaptcha = async () => {
      if (!RECAPTCHA_SITE_KEY) {
        setIsRecaptchaReady(true);
        return;
      }

      const waitForContainer = async () => {
        if (!recaptchaContainerRef.current) {
          setTimeout(() => waitForContainer(), 100);
          return;
        }

        try {
          if (recaptchaVerifierRef.current) {
            recaptchaVerifierRef.current.clear();
            recaptchaVerifierRef.current = null;
          }
          if (window.loginRecaptchaVerifier) {
            window.loginRecaptchaVerifier.clear();
            window.loginRecaptchaVerifier = undefined;
          }

          const existingBadges = document.querySelectorAll(
            '.grecaptcha-badge, [id^="rc-"], [class*="grecaptcha"]'
          );
          existingBadges.forEach((el) => el.remove());

          const verifier = new RecaptchaVerifier(
            auth,
            recaptchaContainerRef.current,
            {
              size: "normal",
              callback: () => {
                setRecaptchaError(null);
                setIsRecaptchaCompleted(true);
              },
              "expired-callback": () => {
                setRecaptchaError(
                  "Security verification expired. Please try again."
                );
                setIsRecaptchaCompleted(false);
              },
              "error-callback": () => {
                setRecaptchaError(
                  "Security verification failed. Please refresh and try again."
                );
                setIsRecaptchaCompleted(false);
              },
            }
          );

          recaptchaVerifierRef.current = verifier;
          window.loginRecaptchaVerifier = verifier;

          try {
            await verifier.render();
          } catch (renderError) {
            console.error("Failed to render reCAPTCHA widget:", renderError);
          }

          setIsRecaptchaReady(true);
        } catch (error) {
          console.error("Failed to initialize login reCAPTCHA:", error);
          setRecaptchaError(
            "Failed to initialize security verification. Please refresh the page."
          );
          setIsRecaptchaReady(true);
        }
      };

      waitForContainer();
    };

    initializeRecaptcha();
  }, []);

  // Cleanup reCAPTCHA on unmount
  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch (e) {
          console.warn("Error clearing login reCAPTCHA on unmount:", e);
        }
        recaptchaVerifierRef.current = null;
      }
      if (window.loginRecaptchaVerifier) {
        try {
          window.loginRecaptchaVerifier.clear();
        } catch (e) {
          console.warn(
            "Error clearing window.loginRecaptchaVerifier on unmount:",
            e
          );
        }
        window.loginRecaptchaVerifier = undefined;
      }
    };
  }, []);

  const onSubmit = async (data: LoginFormData) => {
    try {
      setError(null);
      setRecaptchaError(null);
      setIsSubmitting(true);

      // Start loading in Zustand store to prevent modal closure
      startLoading("login", "Signing in...");

      if (RECAPTCHA_SITE_KEY && !isRecaptchaCompleted) {
        setError(
          "Please complete the security verification by checking the 'I'm not a robot' box."
        );
        setIsSubmitting(false);
        stopLoading("login");
        return;
      }

      await signIn(data.email, data.password);
    } catch (err: any) {
      console.error("Full login error:", err);

      if (
        err?.message?.includes("401") ||
        err?.status === 401 ||
        err?.response?.status === 401
      ) {
        setError(
          "Authentication failed. Please verify your credentials or contact your administrator."
        );
      } else if (
        err?.message?.includes("Network Error") ||
        err?.name === "NetworkError"
      ) {
        setError(
          "Network error. The authentication server might be down. Please try again later."
        );
      } else if (
        err?.code === "auth/user-not-found" ||
        err?.code === "auth/wrong-password"
      ) {
        setError("Invalid email or password. Please try again.");
      } else if (err?.code === "auth/too-many-requests") {
        setError(
          "Too many unsuccessful login attempts. Please try again later or reset your password."
        );
      } else if (err?.code === "auth/network-request-failed") {
        setError(
          "Network error. Please check your internet connection and try again."
        );
      } else if (err?.message?.includes("patient")) {
        setError(
          "Access denied. This dashboard is for healthcare workers and administrators only."
        );
      } else {
        setError("Login failed. Please check your credentials and try again.");
      }
      form.reset();
    } finally {
      setIsSubmitting(false);
      // Stop loading in Zustand store to allow modal closure
      stopLoading("login");
    }
  };

  const handleForgotPassword = async (data: ForgotPasswordFormData) => {
    try {
      setIsSendingReset(true);
      setResetError(null);

      await sendPasswordResetEmail(auth, data.email);
      setResetEmailSent(true);
    } catch (err: any) {
      console.error("Password reset error:", err);

      if (err.code === "auth/user-not-found") {
        setResetError("No account found with this email address.");
      } else if (err.code === "auth/invalid-email") {
        setResetError("Please enter a valid email address.");
      } else if (err.code === "auth/too-many-requests") {
        setResetError(
          "Too many password reset requests. Please wait before trying again."
        );
      } else {
        setResetError("Failed to send reset email. Please try again.");
      }
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleForgotPasswordDialogClose = () => {
    setForgotPasswordDialogOpen(false);
    setResetEmailSent(false);
    setResetError(null);
    forgotPasswordForm.reset();
  };

  const handleBackToLogin = () => {
    handleForgotPasswordDialogClose();
    if (forgotPasswordForm.getValues("email")) {
      form.setValue("email", forgotPasswordForm.getValues("email"));
    }
  };

  const errorMessage = error || loginError || recaptchaError;

  return (
    <div className="w-full">
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4 sm:space-y-6"
      >
        {/* Email Field */}
        <div className="space-y-2">
          <label className="text-xs sm:text-sm font-medium text-foreground">
            Email Address
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="email"
              placeholder="hakeem@digital.com"
              value={form.watch("email")}
              onChange={(e) => form.setValue("email", e.target.value)}
              autoComplete="email"
              disabled={isSubmitting || isLoginLoading}
              className="w-full pl-10 pr-4 py-2.5 sm:py-3 bg-background border border-border rounded-lg text-sm sm:text-base text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 touch-manipulation"
            />
          </div>
          {form.formState.errors.email && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-destructive">
              <XCircle className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="leading-tight">
                {form.formState.errors.email.message}
              </span>
            </div>
          )}
        </div>

        {/* Password Field */}
        <div className="space-y-2">
          <label className="text-xs sm:text-sm font-medium text-foreground">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type={showPassword ? "text" : "password"}
              placeholder="****************"
              value={form.watch("password")}
              onChange={(e) => form.setValue("password", e.target.value)}
              autoComplete="current-password"
              disabled={isSubmitting || isLoginLoading}
              className="w-full pl-10 pr-12 py-2.5 sm:py-3 bg-background border border-border rounded-lg text-sm sm:text-base text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 touch-manipulation"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={isSubmitting || isLoginLoading}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-muted transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 touch-manipulation"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4 text-muted-foreground" />
              ) : (
                <Eye className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </div>
          {form.formState.errors.password && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-destructive">
              <XCircle className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="leading-tight">
                {form.formState.errors.password.message}
              </span>
            </div>
          )}
        </div>

        {/* Remember Me & Forgot Password */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0">
          <label className="flex items-center gap-2 cursor-pointer touch-manipulation">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary/20 focus:ring-2 touch-manipulation"
            />
            <span className="text-xs sm:text-sm text-muted-foreground">
              Remember Me
            </span>
          </label>

          <button
            type="button"
            onClick={() => setForgotPasswordDialogOpen(true)}
            className="text-xs sm:text-sm text-primary hover:text-primary/80 font-medium transition-colors focus:outline-none focus:underline text-left sm:text-right touch-manipulation"
          >
            Forgot Password?
          </button>
        </div>

        {/* Error Message */}
        {errorMessage && (
          <div className="flex items-start gap-2 sm:gap-3 p-3 sm:p-4 bg-destructive/5 border border-destructive/20 rounded-lg">
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm text-destructive font-medium">
                Authentication Error
              </p>
              <p className="text-xs sm:text-sm text-destructive/80 mt-1 leading-relaxed">
                {errorMessage}
              </p>
            </div>
          </div>
        )}

        {/* reCAPTCHA */}
        {RECAPTCHA_SITE_KEY && (
          <div className="flex justify-center py-2 sm:py-4">
            <div className="bg-muted/30 rounded-lg p-3 sm:p-4 w-full max-w-sm">
              <div
                ref={recaptchaContainerRef}
                id="login-recaptcha-container"
                className="flex justify-center"
              />
              {!isRecaptchaCompleted && isRecaptchaReady && (
                <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground justify-center">
                  <Fingerprint className="w-3 h-3" />
                  <span className="text-center">
                    Complete security verification to continue
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Login Button */}
        <button
          type="submit"
          disabled={
            isSubmitting ||
            isLoginLoading ||
            !isRecaptchaReady ||
            (RECAPTCHA_SITE_KEY && !isRecaptchaCompleted)
          }
          className="w-full h-11 sm:h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-medium rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 text-sm sm:text-base touch-manipulation"
        >
          {isSubmitting || isLoginLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : !isRecaptchaReady ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Initializing security...</span>
            </>
          ) : RECAPTCHA_SITE_KEY && !isRecaptchaCompleted ? (
            <>
              <Shield className="w-4 h-4" />
              <span>Complete security check</span>
            </>
          ) : (
            <>
              <Shield className="w-4 h-4" />
              <span>Login</span>
            </>
          )}
        </button>
      </form>

      {/* Forgot Password Modal */}
      <CustomModal
        isOpen={forgotPasswordDialogOpen}
        onClose={handleForgotPasswordDialogClose}
        title={!resetEmailSent ? "Reset Password" : "Check Your Email"}
        preventBackdropClose={true}
      >
        {!resetEmailSent ? (
          <div className="space-y-4 sm:space-y-6">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 rounded-xl mb-2">
                <Mail className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed px-2 sm:px-0">
                Enter your email address and we'll send you a secure link to
                reset your password.
              </p>
            </div>

            <form
              onSubmit={forgotPasswordForm.handleSubmit(handleForgotPassword)}
              className="space-y-3 sm:space-y-4"
            >
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs sm:text-sm font-medium text-foreground">
                  <Mail className="w-3 h-3 sm:w-4 sm:h-4 text-muted-foreground" />
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="Enter your email"
                  value={forgotPasswordForm.watch("email")}
                  onChange={(e) =>
                    forgotPasswordForm.setValue("email", e.target.value)
                  }
                  autoComplete="email"
                  disabled={isSendingReset}
                  className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-background border border-border rounded-lg shadow-sm placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-50 transition-all duration-200 text-sm sm:text-base touch-manipulation"
                />
                {forgotPasswordForm.formState.errors.email && (
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-destructive">
                    <XCircle className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
                    <span className="leading-tight">
                      {forgotPasswordForm.formState.errors.email.message}
                    </span>
                  </div>
                )}
              </div>

              {resetError && (
                <div className="flex items-start gap-2 sm:gap-3 p-3 bg-destructive/5 border border-destructive/20 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-destructive flex-shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-destructive leading-relaxed">
                    {resetError}
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2 sm:pt-4">
                <button
                  type="button"
                  onClick={handleForgotPasswordDialogClose}
                  disabled={isSendingReset}
                  className="order-2 sm:order-1 flex-1 h-10 sm:h-11 px-4 border border-border rounded-lg font-medium text-foreground hover:bg-muted disabled:opacity-50 transition-colors text-sm sm:text-base touch-manipulation"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingReset}
                  className="order-1 sm:order-2 flex-1 h-10 sm:h-11 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 text-sm sm:text-base touch-manipulation"
                >
                  {isSendingReset ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Reset Link</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6 text-center">
            <div className="space-y-3 sm:space-y-4">
              <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-primary/10 rounded-xl sm:rounded-2xl">
                <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8 text-primary" />
              </div>
              <div className="space-y-2">
                <h3 className="text-base sm:text-lg font-semibold text-foreground">
                  Email Sent Successfully
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed px-2 sm:px-0">
                  Password reset instructions have been sent to your email
                  address.
                </p>
              </div>
            </div>

            <div className="space-y-3 sm:space-y-4 p-3 sm:p-4 bg-muted/50 rounded-lg border border-border text-left">
              <div className="flex items-center gap-2">
                <Info className="w-3 h-3 sm:w-4 sm:h-4 text-primary" />
                <span className="font-medium text-xs sm:text-sm text-foreground">
                  Next Steps:
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                <li>Check your email inbox (and spam folder)</li>
                <li>Click the secure password reset link</li>
                <li>Create a new strong password</li>
                <li>Return here to sign in</li>
              </ol>
            </div>

            <button
              onClick={handleBackToLogin}
              className="w-full h-10 sm:h-11 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 text-sm sm:text-base touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Login</span>
            </button>
          </div>
        )}
      </CustomModal>
    </div>
  );
}
