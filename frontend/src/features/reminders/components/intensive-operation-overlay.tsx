import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { IntensiveOperationState } from "../types/reminder-types";
import { useLoadingStore } from "../stores/loading-store";

interface IntensiveOperationOverlayProps {
  // We'll keep these props for backward compatibility
  isActive?: boolean;
  operation?: string;
  step?: number;
  totalSteps?: number;
}

export const IntensiveOperationOverlay: React.FC<
  IntensiveOperationOverlayProps
> = ({
  // Legacy props for backward compatibility
  isActive: propIsActive,
  operation: propOperation,
  step: propStep,
  totalSteps: propTotalSteps,
}) => {
  // Use the Zustand store for loading state
  const { intensiveOperation } = useLoadingStore();

  // Use store values, falling back to props for backward compatibility
  const isActive =
    propIsActive !== undefined ? propIsActive : intensiveOperation.isActive;
  const operation = propOperation || intensiveOperation.operation;
  const step = propStep !== undefined ? propStep : intensiveOperation.step;
  const totalSteps = propTotalSteps || intensiveOperation.totalSteps;

  // Enhanced body scroll prevention with better CSS
  useEffect(() => {
    if (isActive) {
      // Save current scroll position
      const scrollY = window.scrollY;
      const scrollX = window.scrollX;

      // Store original body styles
      const originalStyles = {
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        width: document.body.style.width,
        height: document.body.style.height,
        overflow: document.body.style.overflow,
        margin: document.body.style.margin,
        padding: document.body.style.padding,
      };

      // Apply comprehensive scroll lock
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = `-${scrollX}px`;
      document.body.style.width = "100vw";
      document.body.style.height = "100vh";
      document.body.style.overflow = "hidden";
      document.body.style.margin = "0";
      document.body.style.padding = "0";

      // Also prevent scrolling on document element
      document.documentElement.style.overflow = "hidden";
      document.documentElement.style.height = "100vh";

      return () => {
        // Restore all original styles
        Object.entries(originalStyles).forEach(([prop, value]) => {
          if (value !== null && value !== undefined) {
            (document.body.style as any)[prop] = value;
          } else {
            (document.body.style as any)[prop] = "";
          }
        });

        // Restore document element styles
        document.documentElement.style.overflow = "";
        document.documentElement.style.height = "";

        // Restore scroll position
        window.scrollTo(scrollX, scrollY);
      };
    }
  }, [isActive]);

  if (!isActive) return null;

  const getLoadingMessages = (operation: string): string[] => {
    switch (operation) {
      case "status_update":
        return [
          "Updating reminder status...",
          "Syncing with server...",
          "Updating linked documents...",
          "Finalizing changes...",
        ];
      case "video_upload":
        return [
          "Preparing video upload...",
          "Uploading to storage...",
          "Processing video...",
          "Updating records...",
        ];
      case "refill_submission":
        return [
          "Processing refill request...",
          "Updating medication records...",
          "Sending notifications...",
          "Completing submission...",
        ];
      case "monthly_checkup":
        return [
          "Preparing checkup data...",
          "Creating checkup record...",
          "Updating patient timeline...",
          "Finalizing checkup...",
        ];
      case "generating_treatment_plan":
        return [
          "Initializing checkup submission...",
          "Creating checkup record...",
          "Recording patient data...",
          "Updating reminder status...",
          "Processing phase transitions...",
        ];
      case "extending_intensive_phase":
        return [
          "Updating treatment plan records...",
          "Completing current phase...",
          "Cleaning up existing schedules...",
          "Creating intensive extension phase...",
          "Generating medication schedule...",
          "Creating monthly checkups...",
          "Recording progress...",
          "Finalizing changes...",
        ];
      case "starting_continuation_phase":
        return [
          "Completing intensive phase...",
          "Calculating continuation phase start date...",
          "Creating continuation phase...",
          "Generating medication schedule...",
          "Scheduling monthly checkups...",
          "Updating treatment plan...",
          "Recording progress...",
          "Finalizing transition...",
        ];
      case "treatment_completion":
        return [
          "Analyzing sputum results...",
          "Verifying treatment completion criteria...",
          "Updating treatment plan status...",
          "Marking continuation phase as completed...",
          "Generating treatment completion certificate...",
          "Updating patient records...",
          "Recording treatment outcome...",
          "Finalizing treatment completion...",
        ];
      case "treatment_failure":
        return [
          "Analyzing sputum results...",
          "Detecting treatment failure...",
          "Updating treatment plan status...",
          "Creating drug resistance testing request...",
          "Generating specialist referral...",
          "Updating patient records...",
          "Recording treatment outcome...",
          "Finalizing treatment failure process...",
        ];
      case "processing_continuation_phase":
        return [
          "Evaluating sputum results...",
          "Updating treatment records...",
          "Processing continuation phase...",
          "Updating medication schedule...",
          "Recording progress...",
          "Finalizing changes...",
        ];
      case "completing_treatment":
        return [
          "Verifying treatment completion criteria...",
          "Processing final sputum results...",
          "Completing continuation phase...",
          "Finalizing treatment plan...",
          "Recording treatment outcome...",
          "Generating completion report...",
          "Closing patient record...",
        ];
      case "processing_phase_transition":
        return [
          "Analyzing checkup results...",
          "Processing sputum analysis...",
          "Updating treatment plan...",
          "Generating medication schedule...",
          "Creating reminder schedule...",
          "Recording progress...",
          "Finalizing changes...",
          "Completing transition...",
        ];
      case "analyzing_sputum_results":
        return [
          "Analyzing sputum test results...",
          "Determining treatment direction...",
          "Preparing phase transition...",
        ];
      case "updating_medication_schedule":
        return [
          "Updating medication schedules...",
          "Adjusting dosages...",
          "Finalizing medication plan...",
        ];
      case "creating_reminders":
        return [
          "Creating medication reminders...",
          "Scheduling checkup appointments...",
          "Setting up notifications...",
        ];
      case "recording_progress":
        return [
          "Recording patient progress...",
          "Updating treatment timeline...",
          "Finalizing records...",
        ];
      case "finalizing_changes":
        return [
          "Finalizing all changes...",
          "Syncing with database...",
          "Completing operation...",
        ];
      default:
        return [
          "Initializing operation...",
          "Processing data...",
          "Updating records...",
          "Finalizing changes...",
        ];
    }
  };

  const messages = getLoadingMessages(operation);
  const currentMessage = messages[step] || messages[0];
  const progress = Math.min((step / Math.max(totalSteps - 1, 1)) * 100, 100);

  // Create the overlay content
  const overlayContent = (
    <>
      {/* Main backdrop with enhanced coverage */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100vw",
          height: "100vh",
          margin: 0,
          padding: 0,
          zIndex: 99998,
          overflow: "hidden",
        }}
      />

      {/* Content container */}
      <div
        className="fixed inset-0 flex items-center justify-center p-4"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 99999,
          pointerEvents: "none",
        }}
      >
        <div
          className="bg-white shadow-2xl rounded-2xl overflow-hidden border border-slate-200 p-8 w-[400px] max-w-[90vw] max-h-[90vh]"
          style={{ pointerEvents: "auto" }}
        >
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-slate-800 mb-2">
              Processing...
            </h3>
            <p className="text-sm text-slate-600 mb-6">{currentMessage}</p>
            <div className="w-full bg-slate-200 rounded-full h-2 mb-4">
              <div
                className="bg-primary h-2 rounded-full transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              Step {step + 1} of {totalSteps}
              <br />
              Do not close or refresh this page.
            </p>
          </div>
        </div>
      </div>
    </>
  );

  // Render the overlay using createPortal to ensure it's at the top level
  return createPortal(overlayContent, document.body);
};

/*
  ALTERNATIVE SOLUTION 2: CSS-Only Approach
  If you prefer a CSS-only solution without portal, add this CSS to your global styles:
  
  .intensive-overlay-backdrop {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    bottom: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    margin: 0 !important;
    padding: 0 !important;
    z-index: 999999 !important;
    background: rgba(0, 0, 0, 0.5) !important;
    backdrop-filter: blur(4px) !important;
    overflow: hidden !important;
    -webkit-overflow-scrolling: touch !important;
  }
  
  .intensive-overlay-content {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    bottom: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    padding: 1rem !important;
    z-index: 1000000 !important;
    pointer-events: none !important;
  }
  
  .intensive-overlay-modal {
    pointer-events: auto !important;
    max-width: 90vw !important;
    max-height: 90vh !important;
  }
  
  Then replace the overlayContent with:
  <div className="intensive-overlay-backdrop">
    <div className="intensive-overlay-content">
      <div className="intensive-overlay-modal bg-white shadow-2xl rounded-2xl overflow-hidden border border-slate-200 p-8 w-[400px]">
        // ... content
      </div>
    </div>
  </div>
*/
