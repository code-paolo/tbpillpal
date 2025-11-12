import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  Activity,
  Stethoscope,
  Loader2,
  Users,
  Database,
  Shield,
  FileText,
  Settings,
  Building2,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./page-loading-animations.css";

/**
 * PageLoading Component with Framer Motion Animations
 *
 * Usage Examples:
 *
 * // Basic usage with automatic fade animations
 * const [isLoading, setIsLoading] = useState(true);
 *
 * // To trigger fade out, set isVisible to false
 * <PageLoading isVisible={isLoading} />
 *
 * // Complete example with enhanced fade animations:
 * const MyComponent = () => {
 *   const [isLoading, setIsLoading] = useState(true);
 *
 *   useEffect(() => {
 *     // Simulate loading completion after 4 seconds to see full animation
 *     const timer = setTimeout(() => {
 *       setIsLoading(false); // Triggers smooth fade out with delays
 *     }, 4000);
 *     return () => clearTimeout(timer);
 *   }, []);
 *
 *   return (
 *     <div>
 *       <PageLoading
 *         isVisible={isLoading}
 *         variant="medical"
 *         message="Loading your health data..."
 *         showProgress={true}
 *         lively={true}
 *       />
 *       {!isLoading && <div>Your app content here...</div>}
 *     </div>
 *   );
 * };
 *
 * // APPROACH 1: AnimatePresence (Default - Full Exit Animations)
 * <PageLoading isVisible={isLoading} variant="medical" />
 *
 * // APPROACH 2: Persistent Mount (Alternative - Stays Mounted)
 * <PageLoading isVisible={isLoading} persistMounted={true} variant="medical" />
 *
 * // Animation Features (Default Approach):
 * // ✓ Proper exit animations with AnimatePresence
 * // ✓ Unique keys for animation persistence
 * // ✓ Layout IDs for cross-component transitions
 * // ✓ Instant appearance (no fade-in delays)
 * // ✓ Smooth fade-out animations on unmount
 * // ✓ Backdrop fades out (600ms)
 * // ✓ Main card slides up with scale down (700ms)
 * // ✓ All elements fade out with coordinated timing
 *
 * // Persistent Mount Features:
 * // ✓ Component stays mounted, no unmount/remount
 * // ✓ Instant appearance, fade-out only when hidden
 * // ✓ Uses opacity and pointerEvents for show/hide
 * // ✓ Faster toggling without full animation sequence
 * // ✓ Preserves component state between visibility changes
 */

interface PageLoadingProps {
  /**
   * Optional custom message to display during loading
   */
  message?: string;
  /**
   * Loading variant - determines the icon, color scheme, and animation
   */
  variant?:
    | "default"
    | "medical"
    | "heartbeat"
    | "pulse"
    | "users"
    | "database"
    | "admin"
    | "facility"
    | "documents";
  /**
   * Size of the loading component
   */
  size?: "sm" | "md" | "lg";
  /**
   * Show progress bar animation
   */
  showProgress?: boolean;
  /**
   * Custom loading tips/messages that rotate
   */
  tips?: string[];
  /**
   * Animation speed
   */
  speed?: "slow" | "normal" | "fast";
  /**
   * Enable particle effects
   */
  lively?: boolean;
  /**
   * Control visibility for fade animations
   */
  isVisible?: boolean;
  /**
   * Keep component mounted and use opacity/pointer-events instead of unmounting
   * This provides alternative persistence without AnimatePresence
   */
  persistMounted?: boolean;
}

const loadingVariants = {
  default: {
    icon: Loader2,
    iconColor: "text-blue-600",
    iconBg: "bg-white/60",
    bgGradient: "from-blue-50 via-white to-indigo-50",
    borderColor: "border-blue-200",
    animation: "animate-spin",
    progressGradient: "from-blue-400 via-blue-500 to-indigo-500",
    glowColor: "shadow-blue-200",
    particleColor: "bg-blue-400",
  },
  medical: {
    icon: Stethoscope,
    iconColor: "text-primary-foreground",
    iconBg: "bg-primary",
    bgGradient: "from-primary/5 via-white to-primary/10",
    borderColor: "border-primary/20",
    animation: "animate-bounce",
    progressGradient: "from-primary/60 via-primary to-primary",
    glowColor: "shadow-primary/20",
    particleColor: "bg-primary/60",
  },
  heartbeat: {
    icon: Heart,
    iconColor: "text-red-500",
    iconBg: "bg-white/60",
    bgGradient: "from-red-50 via-pink-50 to-rose-50",
    borderColor: "border-red-200",
    animation: "animate-pulse",
    progressGradient: "from-red-400 via-pink-500 to-rose-500",
    glowColor: "shadow-red-200",
    particleColor: "bg-red-400",
  },
  pulse: {
    icon: Zap,
    iconColor: "text-purple-600",
    iconBg: "bg-white/60",
    bgGradient: "from-purple-50 via-white to-violet-50",
    borderColor: "border-purple-200",
    animation: "animate-pulse",
    progressGradient: "from-purple-400 via-purple-500 to-violet-500",
    glowColor: "shadow-purple-200",
    particleColor: "bg-purple-400",
  },
  users: {
    icon: Users,
    iconColor: "text-orange-600",
    iconBg: "bg-white/60",
    bgGradient: "from-orange-50 via-amber-50 to-yellow-50",
    borderColor: "border-orange-200",
    animation: "animate-bounce",
    progressGradient: "from-orange-400 via-amber-500 to-yellow-500",
    glowColor: "shadow-orange-200",
    particleColor: "bg-orange-400",
  },
  database: {
    icon: Database,
    iconColor: "text-cyan-600",
    iconBg: "bg-white/60",
    bgGradient: "from-cyan-50 via-sky-50 to-blue-50",
    borderColor: "border-cyan-200",
    animation: "animate-pulse",
    progressGradient: "from-cyan-400 via-sky-500 to-blue-500",
    glowColor: "shadow-cyan-200",
    particleColor: "bg-cyan-400",
  },
  admin: {
    icon: Shield,
    iconColor: "text-slate-700",
    iconBg: "bg-white/60",
    bgGradient: "from-slate-50 via-gray-50 to-zinc-50",
    borderColor: "border-slate-200",
    animation: "animate-spin",
    progressGradient: "from-slate-400 via-gray-500 to-zinc-500",
    glowColor: "shadow-slate-200",
    particleColor: "bg-slate-400",
  },
  facility: {
    icon: Building2,
    iconColor: "text-green-600",
    iconBg: "bg-white/60",
    bgGradient: "from-green-50 via-lime-50 to-emerald-50",
    borderColor: "border-green-200",
    animation: "animate-bounce",
    progressGradient: "from-green-400 via-lime-500 to-emerald-500",
    glowColor: "shadow-green-200",
    particleColor: "bg-green-400",
  },
  documents: {
    icon: FileText,
    iconColor: "text-indigo-600",
    iconBg: "bg-white/60",
    bgGradient: "from-indigo-50 via-blue-50 to-purple-50",
    borderColor: "border-indigo-200",
    animation: "animate-pulse",
    progressGradient: "from-indigo-400 via-blue-500 to-purple-500",
    glowColor: "shadow-indigo-200",
    particleColor: "bg-indigo-400",
  },
};

const sizeConfig = {
  sm: {
    container: "w-[420px]",
    icon: "h-12 w-12",
    title: "text-xl",
    subtitle: "text-sm",
    padding: "p-6",
  },
  md: {
    container: "w-[520px]",
    icon: "h-16 w-16",
    title: "text-2xl",
    subtitle: "text-base",
    padding: "p-8",
  },
  lg: {
    container: "w-[640px]",
    icon: "h-20 w-20",
    title: "text-3xl",
    subtitle: "text-lg",
    padding: "p-10",
  },
};

const speedConfig = {
  slow: "duration-1200",
  normal: "duration-800",
  fast: "duration-400",
};

// Floating particle component
const FloatingParticle = ({
  delay,
  color,
  size = "w-2 h-2",
}: {
  delay: number;
  color: string;
  size?: string;
}) => (
  <div
    className={cn(
      "absolute rounded-full opacity-60",
      color,
      size,
      "animate-float"
    )}
    style={{
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      animationDelay: `${delay}s`,
      animationDuration: `${3 + Math.random() * 2}s`,
    }}
  />
);

export function PageLoading({
  message = "TB PillPal is Loading...",
  variant = "medical",
  size = "md",
  showProgress = true,
  tips = [
    "Securing your TB treatment data...",
    "Preparing your medication schedule...",
    "Loading health monitoring tools...",
    "Optimizing your treatment experience...",
    "Connecting to healthcare providers...",
    "Ensuring medication adherence tracking...",
  ],
  speed = "normal",
  lively = true,
  isVisible = true,
  persistMounted = false,
}: PageLoadingProps) {
  const [currentTip, setCurrentTip] = useState(0);
  const [progress, setProgress] = useState(0);
  const [pulseIntensity, setPulseIntensity] = useState(1);

  const config = loadingVariants[variant];
  const sizeStyles = sizeConfig[size];
  const IconComponent = config.icon;

  // Rotate loading tips with smoother transitions
  useEffect(() => {
    if (tips.length > 1) {
      const interval = setInterval(() => {
        setCurrentTip((prev) => (prev + 1) % tips.length);
      }, 1800);
      return () => clearInterval(interval);
    }
  }, [tips.length]);

  // Animate progress bar with more realistic progression
  useEffect(() => {
    if (showProgress) {
      const interval = setInterval(() => {
        setProgress((prev) => {
          const increment = Math.random() * 8 + 2;
          if (prev >= 85) return Math.min(prev + Math.random() * 3, 95);
          return Math.min(prev + increment, 85);
        });
      }, 200);
      return () => clearInterval(interval);
    }
  }, [showProgress]);

  // Dynamic pulse intensity for heartbeat
  useEffect(() => {
    if (variant === "heartbeat") {
      const interval = setInterval(() => {
        setPulseIntensity(0.5 + Math.random() * 0.8);
      }, 800);
      return () => clearInterval(interval);
    }
  }, [variant]);

  // Alternative approach: Keep mounted but hidden
  if (persistMounted) {
    return (
      <motion.div
        key="page-loading-persistent"
        initial={{ opacity: 1, scale: 1 }}
        animate={{
          opacity: isVisible ? 1 : 0,
          pointerEvents: isVisible ? "auto" : "none",
          scale: isVisible ? 1 : 0.95,
        }}
        transition={{
          duration: isVisible ? 0 : 0.6,
          ease: "easeInOut",
        }}
        className="fixed inset-0 bg-gradient-to-br from-black/20 via-black/10 to-transparent backdrop-blur-md z-50 flex flex-col items-center justify-center"
        style={{ display: isVisible ? "flex" : "none" }}
      >
        {/* All the existing content would go here, but simplified for persistence */}
        <div
          className={cn(
            "bg-gradient-to-br shadow-2xl rounded-3xl overflow-hidden border-2 backdrop-blur-sm bg-white/80",
            config.bgGradient,
            config.borderColor,
            sizeStyles.container,
            sizeStyles.padding,
            "max-w-[90vw]"
          )}
        >
          <div className="flex flex-col items-center justify-center text-center">
            <div className="mb-6">
              <div className="flex items-center justify-center space-x-3 mb-3">
                <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                  <span className="text-primary-foreground font-bold text-lg">
                    TB
                  </span>
                </div>
                <h2 className="text-2xl font-bold text-primary">PillPal</h2>
              </div>
            </div>
            <div className="mb-8">
              <IconComponent
                className={cn(
                  sizeStyles.icon,
                  config.iconColor,
                  config.animation
                )}
              />
            </div>
            <h3 className={cn(sizeStyles.title, "font-bold mb-3")}>
              {message}
            </h3>
            <p className={cn(sizeStyles.subtitle, "text-gray-600 mb-8")}>
              {tips[currentTip]}
            </p>
            {showProgress && (
              <div className="w-full">
                <div className="w-full bg-white/40 h-3 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full bg-gradient-to-r rounded-full",
                      config.progressGradient
                    )}
                    style={{ width: `${Math.min(progress, 95)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  // Default approach: AnimatePresence with proper exit animations
  return (
    <AnimatePresence mode="wait">
      {isVisible && (
        <motion.div
          key="page-loading-backdrop"
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{
            duration: 0.6,
            ease: "easeInOut",
          }}
          className="fixed inset-0 bg-gradient-to-br from-black/20 via-black/10 to-transparent backdrop-blur-md z-50 flex flex-col items-center justify-center"
        >
          {/* Animated background orbs */}
          {lively && (
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute top-1/4 left-1/4 w-32 h-32 bg-gradient-to-r from-blue-400/20 to-purple-400/20 rounded-full blur-xl animate-float-slow"></div>
              <div
                className="absolute top-3/4 right-1/4 w-24 h-24 bg-gradient-to-r from-pink-400/20 to-orange-400/20 rounded-full blur-xl animate-float-slow"
                style={{ animationDelay: "1s" }}
              ></div>
              <div
                className="absolute top-1/2 left-3/4 w-20 h-20 bg-gradient-to-r from-green-400/20 to-teal-400/20 rounded-full blur-xl animate-float-slow"
                style={{ animationDelay: "2s" }}
              ></div>
            </div>
          )}

          <motion.div
            key="page-loading-card"
            layoutId="loading-card"
            initial={{ opacity: 1, y: 0, scale: 1 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -30, scale: 0.85 }}
            transition={{
              duration: 0.7,
              ease: "easeOut",
            }}
            className={cn(
              "bg-gradient-to-br shadow-2xl rounded-3xl overflow-hidden border-2 transition-all relative",
              "backdrop-blur-sm bg-white/80",
              config.bgGradient,
              config.borderColor,
              config.glowColor,
              sizeStyles.container,
              sizeStyles.padding,
              "max-w-[90vw] transform hover:scale-105 animate-breathe",
              speedConfig[speed],
              lively && "shadow-xl animate-glow"
            )}
            style={{
              boxShadow: lively
                ? `0 0 40px rgba(59, 130, 246, 0.3), 0 0 80px rgba(59, 130, 246, 0.1)`
                : undefined,
            }}
          >
            {/* Floating particles inside the container */}
            {lively && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                {Array.from({ length: 6 }).map((_, i) => (
                  <FloatingParticle
                    key={i}
                    delay={i * 0.5}
                    color={config.particleColor}
                    size={i % 2 === 0 ? "w-1 h-1" : "w-2 h-2"}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-col items-center justify-center text-center relative z-10">
              {/* TB PillPal Branding */}
              <motion.div
                key="branding-section"
                className="mb-6"
                initial={{ opacity: 1, y: 0 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.5 }}
              >
                <motion.div
                  className="flex items-center justify-center space-x-3 mb-3"
                  initial={{ opacity: 1, scale: 1 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.6 }}
                >
                  <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                    <span className="text-primary-foreground font-bold text-lg">
                      TB
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-primary">PillPal</h2>
                </motion.div>
                <motion.p
                  className="text-sm text-gray-600 font-medium tracking-wide"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  Your Tuberculosis Treatment Companion
                </motion.p>
                <motion.div
                  className="mt-2 h-1 w-32 bg-primary rounded-full mx-auto"
                  initial={{ opacity: 1, scaleX: 1 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  exit={{ opacity: 0, scaleX: 0 }}
                  transition={{ duration: 0.5 }}
                ></motion.div>
              </motion.div>

              {/* Enhanced Animated Icon */}
              <motion.div
                key={`loading-icon-${variant}`}
                layoutId="loading-icon"
                className={cn(
                  "relative mb-8",
                  variant === "heartbeat" && "flex items-center justify-center"
                )}
                initial={{ opacity: 1, scale: 1, rotate: 0 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.5, rotate: 10 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              >
                {variant === "heartbeat" ? (
                  <div className="relative">
                    <Heart
                      className={cn(
                        sizeStyles.icon,
                        config.iconColor,
                        "animate-heartbeat transform-gpu filter drop-shadow-lg"
                      )}
                      strokeWidth={1.5}
                      style={{ transform: `scale(${pulseIntensity})` }}
                    />
                    <Activity
                      className="h-8 w-8 text-red-400 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 animate-ping"
                      strokeWidth={2}
                    />
                    {lively && (
                      <div className="absolute inset-0 animate-pulse">
                        <div className="w-full h-full rounded-full bg-red-400/20 animate-ping"></div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={cn(
                      "rounded-full backdrop-blur-sm p-5 shadow-xl relative",
                      variant === "medical" ? config.iconBg : "bg-white/60",
                      lively && "animate-float"
                    )}
                  >
                    <IconComponent
                      className={cn(
                        sizeStyles.icon,
                        config.iconColor,
                        config.animation,
                        "transform-gpu filter drop-shadow-lg",
                        lively && "animate-wiggle"
                      )}
                      strokeWidth={1.5}
                    />
                    {lively && (
                      <div className="absolute inset-0 rounded-full border-2 border-white/30 animate-ping"></div>
                    )}
                  </div>
                )}

                {/* Orbiting elements */}
                {lively && (
                  <div className="absolute inset-0 animate-spin-slow">
                    <div className="absolute -top-2 left-1/2 w-3 h-3 bg-white/60 rounded-full transform -translate-x-1/2"></div>
                    <div className="absolute top-1/2 -right-2 w-2 h-2 bg-white/40 rounded-full transform -translate-y-1/2"></div>
                    <div className="absolute -bottom-2 left-1/2 w-2 h-2 bg-white/50 rounded-full transform -translate-x-1/2"></div>
                  </div>
                )}
              </motion.div>

              {/* Enhanced Loading Message with typing effect */}
              <motion.h3
                className={cn(
                  sizeStyles.title,
                  "font-bold mb-3 bg-gradient-to-r from-gray-800 via-gray-700 to-gray-600 bg-clip-text text-transparent",
                  lively && "animate-bounce-subtle"
                )}
                initial={{ opacity: 1, y: 0 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.6 }}
              >
                {message}
              </motion.h3>

              {/* Enhanced Rotating Tips with slide transition */}
              <motion.div
                className="relative mb-8 h-6 overflow-hidden"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
              >
                <p
                  className={cn(
                    sizeStyles.subtitle,
                    "text-gray-600 transition-all duration-700 ease-in-out transform",
                    "animate-slide-up"
                  )}
                >
                  {tips[currentTip]}
                </p>
              </motion.div>

              {/* Enhanced Progress Bar */}
              {showProgress && (
                <motion.div
                  className="w-full space-y-3"
                  initial={{ opacity: 1, y: 0 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.5 }}
                >
                  <div className="w-full bg-white/40 h-3 rounded-full overflow-hidden backdrop-blur-sm border border-white/30 relative">
                    <div
                      className={cn(
                        "h-full bg-gradient-to-r rounded-full transition-all duration-500 ease-out relative overflow-hidden",
                        config.progressGradient,
                        lively && "animate-shimmer"
                      )}
                      style={{ width: `${Math.min(progress, 95)}%` }}
                    >
                      {lively && (
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-slide-right"></div>
                      )}
                    </div>
                    {lively && (
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-pulse"></div>
                    )}
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 font-medium">
                    <span className="animate-pulse">Please wait...</span>
                    <span className="tabular-nums font-mono">
                      {Math.round(Math.min(progress, 95))}%
                    </span>
                  </div>
                </motion.div>
              )}

              {/* Enhanced Decorative Elements */}
              <div className="absolute top-6 right-6 opacity-30">
                <div
                  className={cn(
                    "w-4 h-4 rounded-full animate-ping",
                    config.particleColor
                  )}
                ></div>
              </div>
              <div className="absolute bottom-6 left-6 opacity-30">
                <div
                  className={cn(
                    "w-3 h-3 rounded-full animate-pulse",
                    config.particleColor
                  )}
                ></div>
              </div>
              <div className="absolute top-8 left-8 opacity-20">
                <div
                  className={cn(
                    "w-2 h-2 rounded-full animate-bounce",
                    config.particleColor
                  )}
                ></div>
              </div>
            </div>

            {/* Animated border glow */}
            {lively && (
              <div className="absolute inset-0 rounded-3xl border-2 border-transparent bg-gradient-to-r from-blue-400/20 via-purple-400/20 to-pink-400/20 animate-border-glow"></div>
            )}
          </motion.div>

          {/* Enhanced Background Pattern */}
          <div className="absolute inset-0 opacity-10 pointer-events-none">
            <div className="h-full w-full bg-[radial-gradient(circle_at_25%_25%,rgba(120,119,198,0.2),transparent_50%),radial-gradient(circle_at_75%_75%,rgba(236,72,153,0.2),transparent_50%)]"></div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
