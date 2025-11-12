import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Printer,
  AlertTriangle,
  Sparkles,
  Loader2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { aiInterpretationService } from "@/services/ai-interpretation-service";
import { format, isValid } from "date-fns";
import "./printable-lab-result.css";
import { doc, getDoc, DocumentReference } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { labResultsService } from "../lab-results-service";

// Define a serializable version of lab result that doesn't contain DocumentReference objects
interface SerializableLabResult {
  id?: string;
  tb_code?: string;
  test_type?: string;
  result?: string;
  test_date?: any; // Allow any type for test_date to handle different Firestore timestamp formats
  patient_ref?: any; // Added to store the patient reference
  patient_name?: string;
  patient_sex?: string; // Added to store patient's sex
  prepared_by?: any; // Reference to healthcare worker who prepared the result
  prepared_by_name?: string; // This will store the full name we retrieve
  tested_by?: string; // Legacy field - This is just the ID
  tested_by_name?: string; // Legacy field - This will store the full name we retrieve
  facility_name?: string; // Laboratory facility name
  interpreting_physician?: string; // Physician who interpreted the results
  medical_technologist_name?: string; // Medical technologist name
  medical_technologist_license?: string; // Medical technologist license number
  file_upload?: string; // Lab result file/image URL
  lab_facility?: string; // Legacy field
  notes?: string;
}

// Update the formatDate utility function with better Firestore timestamp handling
const formatDate = (date: any): string => {
  if (!date) return "Unknown date";

  try {
    // Handle Firebase Timestamp objects
    if (date && typeof date === "object") {
      // Firestore timestamp check (has seconds and nanoseconds)
      if ("seconds" in date && "nanoseconds" in date) {
        return new Date(date.seconds * 1000).toLocaleDateString();
      }

      // Firebase server timestamp (has _seconds and _nanoseconds)
      if ("_seconds" in date && "_nanoseconds" in date) {
        return new Date(date._seconds * 1000).toLocaleDateString();
      }

      // Handle Date objects
      if (date instanceof Date) {
        return isValid(date) ? date.toLocaleDateString() : "Invalid date";
      }
    }

    // Handle string or number representations
    const parsedDate = new Date(date);
    return isValid(parsedDate)
      ? parsedDate.toLocaleDateString()
      : "Invalid date";
  } catch (error) {
    console.error("Error formatting date:", error);
    return "Invalid date";
  }
};

// Helper function to safely convert various date formats to a Date object
const safelyParseDate = (dateValue: any): Date | null => {
  if (!dateValue) return null;

  try {
    // Handle Firebase Timestamp
    if (typeof dateValue === "object") {
      // Regular Firestore timestamp
      if ("seconds" in dateValue && "nanoseconds" in dateValue) {
        return new Date(dateValue.seconds * 1000);
      }

      // Firebase server timestamp
      if ("_seconds" in dateValue && "_nanoseconds" in dateValue) {
        return new Date(dateValue._seconds * 1000);
      }

      // Already a Date object
      if (dateValue instanceof Date) {
        return isValid(dateValue) ? dateValue : null;
      }
    }

    // String, number, or other format
    const parsedDate = new Date(dateValue);
    return isValid(parsedDate) ? parsedDate : null;
  } catch (error) {
    console.error("Error parsing date:", error);
    return null;
  }
};

// New component for AI Explanations
const ExplanationSection = ({
  title,
  content,
  isLoading = false,
  onChange,
  isApproved,
  isPrinting,
}: {
  title: string;
  content: string | null;
  isLoading?: boolean;
  onChange?: (value: string) => void;
  isApproved?: boolean;
  isPrinting?: boolean;
}) => {
  // Create a ref for the textarea to handle auto-resize
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  // Function to adjust the height of textarea based on content
  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight}px`;
    }
  };

  // Auto-resize on content change
  React.useEffect(() => {
    if (content && isApproved === false) {
      adjustTextareaHeight();
    }
  }, [content, isApproved]);

  return (
    <div className="explanation-section">
      <h3 className="text-sm font-semibold mb-1">{title}</h3>
      {isLoading ? (
        <p className="text-gray-600 italic text-xs">
          Generating explanation...
        </p>
      ) : content ? (
        isApproved === true || isPrinting === true ? (
          <div className="w-full min-h-[60px] text-gray-800 text-xs p-2 border border-gray-200 rounded-md bg-white">
            <p className="whitespace-pre-wrap">{content}</p>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            className="w-full min-h-[100px] text-gray-800 text-xs p-2 border border-gray-200 rounded-md"
            value={content}
            onChange={(e) => {
              onChange && onChange(e.target.value);
              adjustTextareaHeight();
            }}
            style={{ overflow: "hidden" }}
          />
        )
      ) : (
        <p className="text-gray-500 italic text-xs">No explanation available</p>
      )}
    </div>
  );
};

const PrintableLabResult: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { resultId } = useParams<{ resultId: string }>();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Ensure labResult is initialized properly, especially patient_ref
  const initialLabResult =
    (location.state?.labResult as Partial<SerializableLabResult>) || {};
  const [labResult, setLabResult] =
    useState<Partial<SerializableLabResult>>(initialLabResult);

  const [aiInterpretation, setAiInterpretation] = useState<string | null>(null);
  const [isLoadingAi, setIsLoadingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [isInterpretationApproved, setIsInterpretationApproved] =
    useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  // State for patient details fetched from user_ref
  const [patientName, setPatientName] = useState<string>("Fetching name...");
  const [patientSex, setPatientSex] = useState<string>("Fetching sex...");

  // State for healthcare worker details fetched from prepared_by
  const [preparedByName, setPreparedByName] =
    useState<string>("Fetching name...");

  // Fetch lab result data if we have a resultId but no data from location.state
  useEffect(() => {
    const fetchLabResultData = async () => {
      if (resultId && !labResult.id) {
        setIsLoading(true);
        try {
          console.log("🔍 Fetching lab result data for ID:", resultId);
          const labResultData = await labResultsService.getLabResult(resultId);

          console.log("📄 Lab result data fetched:", labResultData);
          console.log(
            "📄 Prepared by field specifically:",
            (labResultData as any).prepared_by
          );
          console.log(
            "📄 Prepared by field type:",
            typeof (labResultData as any).prepared_by
          );
          console.log(
            "📄 Is DocumentReference?",
            (labResultData as any).prepared_by instanceof DocumentReference
          );

          setLabResult(labResultData as Partial<SerializableLabResult>);
        } catch (fetchError) {
          console.error("❌ Error fetching lab result:", fetchError);
          setError("Failed to load lab result data. Please try again.");
        } finally {
          setIsLoading(false);
        }
      }
    };

    fetchLabResultData();
  }, [resultId, labResult.id]);

  useEffect(() => {
    const fetchPatientData = async () => {
      if (labResult?.patient_ref) {
        try {
          let patientDocRefPath: string | undefined;
          if (typeof labResult.patient_ref === "string") {
            patientDocRefPath = labResult.patient_ref;
          } else if (labResult.patient_ref instanceof DocumentReference) {
            patientDocRefPath = labResult.patient_ref.path;
          } else if (
            labResult.patient_ref &&
            typeof labResult.patient_ref.path === "string"
          ) {
            patientDocRefPath = labResult.patient_ref.path;
          }

          if (!patientDocRefPath) {
            console.error(
              "Patient reference path could not be determined from:",
              labResult.patient_ref
            );
            setPatientName("Error: Invalid patient reference structure");
            setPatientSex("Error: Invalid patient reference structure");
            return;
          }
          const patientDocRef = doc(db, patientDocRefPath);
          const patientSnap = await getDoc(patientDocRef);

          if (patientSnap.exists()) {
            const patientData = patientSnap.data();
            if (patientData?.user_ref) {
              let userDocRefPath: string | undefined;
              if (typeof patientData.user_ref === "string") {
                userDocRefPath = patientData.user_ref;
              } else if (patientData.user_ref instanceof DocumentReference) {
                userDocRefPath = patientData.user_ref.path;
              } else if (
                patientData.user_ref &&
                typeof patientData.user_ref.path === "string"
              ) {
                userDocRefPath = patientData.user_ref.path;
              }

              if (!userDocRefPath) {
                console.error(
                  "User reference path could not be determined from:",
                  patientData.user_ref
                );
                setPatientName("Error: Invalid user reference structure");
                setPatientSex("Error: Invalid user reference structure");
                return;
              }
              const userDocRef = doc(db, userDocRefPath);
              const userSnap = await getDoc(userDocRef);

              if (userSnap.exists()) {
                const userData = userSnap.data();
                const { first_name, middle_name, last_name, suffix, sex } =
                  userData || {};

                const nameParts = [
                  first_name,
                  middle_name,
                  last_name,
                  suffix,
                ].filter(Boolean);
                setPatientName(nameParts.join(" ") || "Name not found");
                setPatientSex(sex || "Sex not specified");

                // Update labResult state with fetched name and sex for consistency if needed elsewhere
                setLabResult((prev) => ({
                  ...prev,
                  patient_name: nameParts.join(" ") || "Name not found",
                  patient_sex: sex || "Sex not specified",
                }));
              } else {
                setPatientName("User data not found");
                setPatientSex("User data not found");
              }
            } else {
              setPatientName("User reference not found in patient data");
              setPatientSex("User reference not found in patient data");
            }
          } else {
            setPatientName("Patient data not found");
            setPatientSex("Patient data not found");
          }
        } catch (e) {
          console.error("Error fetching patient details:", e);
          setPatientName("Error fetching name");
          setPatientSex("Error fetching sex");
          setError(
            "Failed to fetch patient details. Please check the console for more information."
          );
        }
      } else {
        setPatientName("Patient reference not available");
        setPatientSex("Patient sex not available");
      }
    };

    fetchPatientData();
  }, [labResult?.patient_ref]); // Dependency on labResult.patient_ref

  // Fetch healthcare worker data from prepared_by reference
  useEffect(() => {
    const fetchHealthcareWorkerData = async () => {
      // Debug: Log all available fields in labResult
      console.log("labResult data for healthcare worker debugging:", labResult);
      console.log("labResult.prepared_by:", labResult?.prepared_by);
      console.log("labResult.prepared_by type:", typeof labResult?.prepared_by);
      console.log(
        "labResult.prepared_by stringified:",
        JSON.stringify(labResult?.prepared_by, null, 2)
      );
      console.log("labResult.tested_by:", labResult?.tested_by);

      // Check if it's a serialized DocumentReference with _path
      if (
        labResult?.prepared_by &&
        typeof labResult.prepared_by === "object" &&
        labResult.prepared_by._path
      ) {
        console.log("Found _path in prepared_by:", labResult.prepared_by._path);
        if (labResult.prepared_by._path.segments) {
          console.log("_path.segments:", labResult.prepared_by._path.segments);
        }
      }

      // The prepared_by field is missing from the fetched data, fetch it directly from Firestore
      if (!labResult?.prepared_by && resultId) {
        console.log(
          "⚠️ prepared_by field is missing - fetching directly from Firestore"
        );

        try {
          const directDocRef = doc(db, "lab_results", resultId);
          const directDocSnap = await getDoc(directDocRef);

          if (directDocSnap.exists()) {
            const directData = directDocSnap.data();
            console.log("🔍 Direct prepared_by:", directData.prepared_by);

            if (directData.prepared_by instanceof DocumentReference) {
              console.log(
                "✅ Found DocumentReference, fetching healthcare worker..."
              );

              const healthcareWorkerSnap = await getDoc(directData.prepared_by);
              if (healthcareWorkerSnap.exists()) {
                const healthcareWorkerData = healthcareWorkerSnap.data() as any;

                if (
                  healthcareWorkerData?.user_ref instanceof DocumentReference
                ) {
                  const userSnap = await getDoc(healthcareWorkerData.user_ref);
                  if (userSnap.exists()) {
                    const userData = userSnap.data() as any;
                    const { first_name, middle_name, last_name, suffix } =
                      userData || {};
                    const nameParts = [
                      first_name,
                      middle_name,
                      last_name,
                      suffix,
                    ].filter(Boolean);
                    setPreparedByName(nameParts.join(" ") || "Name not found");
                    return;
                  }
                }
              }
            }
          }
        } catch (directFetchError) {
          console.error(
            "❌ Error with direct Firestore fetch:",
            directFetchError
          );
        }

        setPreparedByName("Healthcare worker reference not available");
        return;
      }

      // Check multiple possible field names for healthcare worker reference
      const healthcareWorkerRef =
        labResult?.prepared_by || labResult?.tested_by;

      console.log("healthcareWorkerRef:", healthcareWorkerRef);
      console.log("healthcareWorkerRef type:", typeof healthcareWorkerRef);

      if (healthcareWorkerRef) {
        try {
          let healthcareWorkerDocRef;

          // Check if it's already a DocumentReference (the expected type from Firestore)
          if (healthcareWorkerRef instanceof DocumentReference) {
            healthcareWorkerDocRef = healthcareWorkerRef;
            console.log(
              "Using DocumentReference directly:",
              healthcareWorkerRef.path
            );
          } else if (typeof healthcareWorkerRef === "string") {
            // Fallback for string format
            if (healthcareWorkerRef.includes("/")) {
              // Remove leading slash if present and split the path
              const cleanPath = healthcareWorkerRef.startsWith("/")
                ? healthcareWorkerRef.substring(1)
                : healthcareWorkerRef;
              healthcareWorkerDocRef = doc(db, cleanPath);
              console.log("Using string path:", cleanPath);
            } else {
              // Just an ID, construct the full path
              healthcareWorkerDocRef = doc(
                db,
                COLLECTIONS.HEALTHCARE_WORKER,
                healthcareWorkerRef
              );
              console.log(
                "Using string ID with collection:",
                COLLECTIONS.HEALTHCARE_WORKER,
                healthcareWorkerRef
              );
            }
          } else if (
            healthcareWorkerRef &&
            typeof healthcareWorkerRef === "object" &&
            healthcareWorkerRef._path &&
            healthcareWorkerRef._path.segments
          ) {
            // Handle serialized DocumentReference with _path.segments
            const segments = healthcareWorkerRef._path.segments;
            if (segments.length >= 2) {
              healthcareWorkerDocRef = doc(db, segments[0], segments[1]);
              console.log(
                "Using serialized DocumentReference segments:",
                segments
              );
            } else {
              console.error(
                "Invalid segments in serialized DocumentReference:",
                segments
              );
              setPreparedByName("Error: Invalid serialized reference");
              return;
            }
          } else {
            console.error(
              "Healthcare worker reference is not a DocumentReference or string:",
              healthcareWorkerRef,
              "Type:",
              typeof healthcareWorkerRef
            );
            setPreparedByName(
              "Error: Invalid healthcare worker reference type"
            );
            return;
          }
          const healthcareWorkerSnap = await getDoc(healthcareWorkerDocRef);

          if (healthcareWorkerSnap.exists()) {
            const healthcareWorkerData = healthcareWorkerSnap.data() as any;
            if (healthcareWorkerData?.user_ref) {
              let userDocRef;

              // Check if it's already a DocumentReference (the expected type from Firestore)
              if (healthcareWorkerData.user_ref instanceof DocumentReference) {
                userDocRef = healthcareWorkerData.user_ref;
                console.log(
                  "Using user DocumentReference directly:",
                  healthcareWorkerData.user_ref.path
                );
              } else if (typeof healthcareWorkerData.user_ref === "string") {
                // Fallback for string format
                if (healthcareWorkerData.user_ref.includes("/")) {
                  // Remove leading slash if present
                  const cleanPath = healthcareWorkerData.user_ref.startsWith(
                    "/"
                  )
                    ? healthcareWorkerData.user_ref.substring(1)
                    : healthcareWorkerData.user_ref;
                  userDocRef = doc(db, cleanPath);
                  console.log("Using user string path:", cleanPath);
                } else {
                  // Just an ID, construct the full path
                  userDocRef = doc(
                    db,
                    COLLECTIONS.USERS,
                    healthcareWorkerData.user_ref
                  );
                  console.log(
                    "Using user string ID with collection:",
                    COLLECTIONS.USERS,
                    healthcareWorkerData.user_ref
                  );
                }
              } else if (
                healthcareWorkerData.user_ref &&
                typeof healthcareWorkerData.user_ref === "object" &&
                healthcareWorkerData.user_ref._path &&
                healthcareWorkerData.user_ref._path.segments
              ) {
                // Handle serialized DocumentReference with _path.segments for user_ref
                const userSegments =
                  healthcareWorkerData.user_ref._path.segments;
                if (userSegments.length >= 2) {
                  userDocRef = doc(db, userSegments[0], userSegments[1]);
                  console.log(
                    "Using serialized user DocumentReference segments:",
                    userSegments
                  );
                } else {
                  console.error(
                    "Invalid user segments in serialized DocumentReference:",
                    userSegments
                  );
                  setPreparedByName("Error: Invalid serialized user reference");
                  return;
                }
              } else {
                console.error(
                  "User reference is not a DocumentReference or string:",
                  healthcareWorkerData.user_ref,
                  "Type:",
                  typeof healthcareWorkerData.user_ref
                );
                setPreparedByName("Error: Invalid user reference type");
                return;
              }
              const userSnap = await getDoc(userDocRef);

              if (userSnap.exists()) {
                const userData = userSnap.data() as any;
                const { first_name, middle_name, last_name, suffix } =
                  userData || {};

                const nameParts = [
                  first_name,
                  middle_name,
                  last_name,
                  suffix,
                ].filter(Boolean);
                setPreparedByName(nameParts.join(" ") || "Name not found");
              } else {
                setPreparedByName("User data not found");
              }
            } else {
              setPreparedByName(
                "User reference not found in healthcare worker data"
              );
            }
          } else {
            setPreparedByName("Healthcare worker data not found");
          }
        } catch (e) {
          console.error("Error fetching healthcare worker details:", e);
          setPreparedByName("Error fetching name");
          setError(
            "Failed to fetch healthcare worker details. Please check the console for more information."
          );
        }
      } else {
        console.log("No healthcare worker reference found in labResult");
        setPreparedByName("Healthcare worker reference not available");
      }
    };

    fetchHealthcareWorkerData();
  }, [labResult?.prepared_by, labResult?.tested_by]); // Dependency on both prepared_by and tested_by

  // Log for button disabled state - runs when these dependencies change
  useEffect(() => {
    const buttonDisabled =
      isLoadingAi || (!isInterpretationApproved && aiInterpretation);
    const reasons = [];
    if (isLoadingAi) reasons.push("AI is loading");
    if (!isInterpretationApproved && aiInterpretation)
      reasons.push("AI interpretation needs approval");

    console.log("Print Button State Debug:", {
      isDisabled: buttonDisabled,
      isLoadingAi,
      isInterpretationApproved,
      hasAiInterpretation: !!aiInterpretation,
      reason:
        reasons.length > 0 ? reasons.join("; ") : "Button should be enabled",
    });
  }, [isLoadingAi, isInterpretationApproved, aiInterpretation]);

  // Use effect to initialize notes from labResult
  useEffect(() => {
    if (labResult?.notes) {
      setNotes(labResult.notes);
    } else {
      // Only set default if not loading AI and AI interpretation is not already present
      if (!isLoadingAi && !aiInterpretation) {
        setNotes("No additional notes provided.");
      }
    }
  }, [labResult?.notes, isLoadingAi, aiInterpretation]); // Ensure this runs after AI interpretation might modify notes

  // Condition for showing debug info for prepared_by/tested_by field
  const showDebugTestInfoCondition =
    !preparedByName ||
    (typeof preparedByName === "string" &&
      (preparedByName.toLowerCase().includes("unknown") ||
        preparedByName.toLowerCase().includes("error") ||
        preparedByName.toLowerCase().includes("fetching"))); // Added fetching check
  const shouldShowDebugTestInfo =
    process.env.NODE_ENV === "development" && showDebugTestInfoCondition;

  // Helper function to extract ID from various reference formats
  const extractId = (value: any): string => {
    if (!value) return "";

    // Handle various types
    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "object") {
      // Handle DocumentReference object
      if (value.id) {
        return value.id;
      }

      // Handle path string
      if (value.path) {
        const pathParts = value.path.split("/");
        return pathParts[pathParts.length - 1];
      }

      // Handle Firebase serialized reference {type: "document", path: "..."}
      if (value.type === "document" && value.path) {
        const pathParts = value.path.split("/");
        return pathParts[pathParts.length - 1];
      }

      // Handle stringified object
      if (
        JSON.stringify(value).includes('"id"') ||
        JSON.stringify(value).includes('"path"')
      ) {
        try {
          const parsed = typeof value === "string" ? JSON.parse(value) : value;
          if (parsed.id) return parsed.id;
          if (parsed.path) {
            const pathParts = parsed.path.split("/");
            return pathParts[pathParts.length - 1];
          }
        } catch (e) {
          console.error("Error parsing reference:", e);
        }
      }
    }

    return String(value);
  };

  // Debug the date format
  useEffect(() => {
    if (labResult?.test_date) {
      console.log("Test date value:", labResult.test_date);
      console.log("Test date type:", typeof labResult.test_date);
      if (typeof labResult.test_date === "object") {
        console.log("Test date object keys:", Object.keys(labResult.test_date));
      }
    }
  }, [labResult]);

  useEffect(() => {
    // Validate lab result data
    if (labResult) {
      try {
        // Try to access test_date to see if it causes an error
        if (labResult.test_date) {
          console.log("Validating test_date format");
          // Try converting it - this will throw an error if format is invalid
          const testParse = safelyParseDate(labResult.test_date);
          if (!testParse) {
            console.warn(
              "Could not parse test_date value:",
              labResult.test_date
            );
          }
        }
      } catch (dateError) {
        console.error("Date validation error:", dateError);
        setError(
          "There may be an issue with the date format in this lab result. Some information might not display correctly."
        );
      }

      if (!labResult.tb_code || !labResult.test_type || !labResult.result) {
        setError(
          "The lab result data is incomplete. Some information may be missing from the printout."
        );
      }
    }

    // Set the document title
    document.title = `Lab Result - ${labResult?.test_type || "Details"}`;

    // Get AI interpretation if lab result is available - but don't print automatically
    const fetchAiInterpretation = async () => {
      if (labResult?.test_type && labResult?.result) {
        setIsLoadingAi(true);
        try {
          const interpretation =
            await aiInterpretationService.interpretLabResult(
              labResult.test_type,
              labResult.result
            );
          setAiInterpretation(interpretation);
        } catch (error) {
          console.error("Error fetching AI interpretation:", error);
          setAiError(
            error instanceof Error
              ? error.message
              : "AI interpretation service is unavailable."
          );
        } finally {
          setIsLoadingAi(false);
        }
      }
    };

    fetchAiInterpretation();
  }, [labResult]);

  // Add a print function to handle printing when the button is clicked
  const handlePrint = () => {
    console.log("handlePrint called");
    setIsPrinting(true);

    // Use a short timeout to allow print-specific styles to apply before printing
    setTimeout(() => {
      console.log("Attempting to call window.print()");
      window.print();
      // Reset isPrinting state after print dialog is closed (or cancelled)
      // Note: The exact timing of this might need adjustment if there are issues
      // with styles reverting too quickly.
      setIsPrinting(false);
      console.log("isPrinting state reset to false");
    }, 100); // 100ms delay, can be adjusted
  };

  // Redirect if no lab result is available
  // Show loading state while fetching lab result data
  if (isLoading) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <div className="flex items-center mb-6">
          <Button
            variant="outline"
            onClick={() => navigate("/dashboard/lab-results")}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Lab Results
          </Button>
        </div>

        <div className="text-center py-12">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <h2 className="text-xl font-semibold">Loading Lab Result</h2>
          <p className="mt-2 text-muted-foreground">
            Please wait while we fetch the lab result data...
          </p>
        </div>
      </div>
    );
  }

  if (!labResult) {
    return (
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <div className="flex items-center mb-6">
          <Button
            variant="outline"
            onClick={() => navigate("/dashboard/lab-results")}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Lab Results
          </Button>
        </div>

        <div className="text-center py-12">
          <h2 className="text-xl font-semibold">
            No lab result data available
          </h2>
          <p className="mt-2 text-muted-foreground">
            Please select a lab result to print from the lab results page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="printable-page">
      {/* Go Back button at the top - only visible on screen */}

      {/* Controls - Only visible on screen, not when printing */}
      <div className="print:hidden container max-w-4xl mx-auto py-6 px-4">
        <div className="flex items-center justify-between mb-6">
          <Button
            variant="outline"
            onClick={() => navigate("/dashboard/lab-results")}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Lab Results
          </Button>

          <Button
            onClick={handlePrint}
            disabled={
              isLoadingAi || (!isInterpretationApproved && !!aiInterpretation)
            }
          >
            <Printer className="h-4 w-4 mr-2" />
            {isLoadingAi ? "Preparing Document..." : "Print"}
          </Button>
        </div>

        {/* Show error alert if there's an error */}
        {error && (
          <Alert className="mb-4 print:hidden">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Print Warning</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Interpretation approval section */}
        {aiInterpretation && !isLoadingAi && (
          <div className="mb-4 p-3 border rounded-md bg-background print:hidden">
            <div className="flex items-center mb-2">
              <h3 className="font-medium text-sm">
                Do you approve this interpretation?
              </h3>
            </div>
            <div className="flex items-center gap-4 mb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="interpretationApproval"
                  checked={isInterpretationApproved}
                  onChange={() => setIsInterpretationApproved(true)}
                  className="h-4 w-4 text-primary"
                />
                <span>Yes, I approve</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="interpretationApproval"
                  checked={!isInterpretationApproved}
                  onChange={() => setIsInterpretationApproved(false)}
                  className="h-4 w-4 text-primary"
                />
                <span>No, I'll provide my own</span>
              </label>
            </div>
            {!isInterpretationApproved && (
              <p className="text-xs text-muted-foreground mt-1">
                Please edit the interpretation below before printing.
              </p>
            )}
          </div>
        )}

        {/* Show AI loading or error state */}
        {isLoadingAi && (
          <Alert className="mb-4 print:hidden">
            <Loader2 className="h-4 w-4 animate-spin" />
            <AlertTitle>Generating AI Interpretation</AlertTitle>
            <AlertDescription>
              Please wait while we generate an AI-powered interpretation...
            </AlertDescription>
          </Alert>
        )}

        {aiError && (
          <Alert className="mb-4 print:hidden">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>AI Interpretation Error</AlertTitle>
            <AlertDescription>{aiError}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Printable content */}
      <div className="printable-lab-result p-4 max-w-4xl mx-auto print:p-2">
        {/* Header with logo - more compact for one-page fit */}
        <div className="header mb-2" style={{ minHeight: "80px" }}>
          <div className="text-center">
            <h1 className="text-xl mb-1">
              TBPillPal: Your Tuberculosis Treatment Companion
            </h1>
          </div>

          <div
            className="flex justify-center items-center my-2"
            style={{ minHeight: "130px" }}
          >
            <img
              src="https://firebasestorage.googleapis.com/v0/b/pillpal2nd-a1hmj9.firebasestorage.app/o/assets%2Fpilly_logo.png?alt=media&token=1d1971d5-f7ac-49a2-8e6f-16e54c5d60ea"
              alt="TB Treatment Companion Logo"
              className="mx-auto"
              style={{ width: "400px", height: "400px" }}
            />
          </div>

          <div className="text-center">
            <p className="text-sm">Laboratory Test Result</p>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6 no-print">
            <p className="text-yellow-700">{error}</p>
          </div>
        )}

        {/* Patient Information - more compact */}
        <div className="patient-info mb-3 border-b pb-2">
          <h2 className="text-base font-semibold border-b pb-1 mb-2">
            Patient Information
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 print:grid-cols-2">
            <div>
              <span className="font-semibold">Patient Name:</span>
              <span className="ml-2">{patientName}</span>
            </div>
            <div>
              <span className="font-semibold">Sex:</span>
              <span className="ml-2">{patientSex}</span>
            </div>
            <div>
              <span className="font-semibold">TB Code:</span>
              <span className="ml-2">{labResult?.tb_code || "N/A"}</span>
            </div>
            <div>
              <span className="font-semibold">Test Date:</span>
              <span className="ml-2">
                {labResult?.test_date
                  ? (() => {
                      // Very defensive approach for all possible Firebase timestamp formats
                      try {
                        // Handle various timestamp formats
                        if (
                          typeof labResult.test_date === "object" &&
                          labResult.test_date !== null
                        ) {
                          // Standard Firestore timestamp
                          if (
                            "seconds" in labResult.test_date &&
                            "nanoseconds" in labResult.test_date
                          ) {
                            const date = new Date(
                              (labResult.test_date as any).seconds * 1000
                            );
                            return format(date, "MMMM d, yyyy");
                          }

                          // Server timestamp
                          if (
                            "_seconds" in labResult.test_date &&
                            "_nanoseconds" in labResult.test_date
                          ) {
                            const date = new Date(
                              (labResult.test_date as any)._seconds * 1000
                            );
                            return format(date, "MMMM d, yyyy");
                          }

                          // Date object
                          if (labResult.test_date instanceof Date) {
                            return format(
                              labResult.test_date as Date,
                              "MMMM d, yyyy"
                            );
                          }

                          // Serialized timestamp (from JSON)
                          if (
                            "toDate" in labResult.test_date &&
                            typeof (labResult.test_date as any).toDate ===
                              "function"
                          ) {
                            return format(
                              (labResult.test_date as any).toDate(),
                              "MMMM d, yyyy"
                            );
                          }

                          // Fall back to toString for debugging
                          return `${labResult.test_date}`;
                        }

                        // String or number timestamp
                        if (
                          typeof labResult.test_date === "string" ||
                          typeof labResult.test_date === "number"
                        ) {
                          const date = new Date(labResult.test_date);
                          if (isValid(date)) {
                            return format(date, "MMMM d, yyyy");
                          }
                        }

                        // Last resort fallback
                        return "Date format unknown";
                      } catch (error) {
                        console.error("Date rendering error:", error);
                        return "Invalid date format";
                      }
                    })()
                  : "N/A"}
              </span>
            </div>
            <div>
              <span className="font-semibold">Result ID:</span>
              <span className="ml-2">{labResult?.id || "N/A"}</span>
            </div>
            <div>
              <span className="font-semibold">Laboratory Facility:</span>
              <span className="ml-2">
                {labResult?.facility_name ||
                  labResult?.lab_facility ||
                  "Hi-Precision Diagnostics Center"}
              </span>
            </div>
          </div>
        </div>

        {/* Healthcare Workers Information */}
        <div className="healthcare-workers-info mb-3 border-b pb-2">
          <h2 className="text-base font-semibold border-b pb-1 mb-2">
            Healthcare Workers
          </h2>
          <div className="grid grid-cols-1 gap-y-1 text-sm">
            <div>
              <span className="font-semibold">Prepared By:</span>
              <span className="ml-2">
                {preparedByName ||
                  labResult?.prepared_by_name ||
                  labResult?.tested_by_name ||
                  "Unknown"}
                {shouldShowDebugTestInfo && (
                  <span className="text-gray-500 text-xs ml-1">
                    (Debug - ID:{" "}
                    {labResult?.prepared_by || labResult?.tested_by || "none"})
                  </span>
                )}
              </span>
            </div>
            {labResult?.interpreting_physician && (
              <div>
                <span className="font-semibold">Interpreting Physician:</span>
                <span className="ml-2">{labResult.interpreting_physician}</span>
              </div>
            )}
            <div>
              <span className="font-semibold">Medical Technologist:</span>
              <span className="ml-2">
                {labResult?.medical_technologist_name || "N/A"}
                {labResult?.medical_technologist_license && (
                  <span className="text-gray-600">
                    {" "}
                    (License: {labResult.medical_technologist_license})
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Test Information - more compact */}
        <div className="test-info mb-3 border-b pb-2">
          <h2 className="text-base font-semibold border-b pb-1 mb-2">
            Test Information
          </h2>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div>
              <p>
                <span className="font-semibold">Test Type:</span>{" "}
                {labResult.test_type || "N/A"}
              </p>
            </div>
            <div>
              <p>
                <span className="font-semibold">Result:</span>{" "}
                <span className="font-mono">{labResult.result || "N/A"}</span>
              </p>
            </div>
          </div>

          {/* Updated Interpretation Section - more compact */}
          <div className="interpretation mt-2">
            <h3 className="text-sm font-semibold mb-1">Interpretation</h3>

            {/* AI Interpretation - more compact */}
            <div className="bg-blue-50 p-2 rounded-md mb-2">
              <ExplanationSection
                title="Result:"
                content={
                  aiError
                    ? "The AI system experienced a problem generating an interpretation. Please consult with a healthcare professional for proper interpretation of these results."
                    : aiInterpretation
                }
                isLoading={isLoadingAi}
                onChange={setAiInterpretation}
                isApproved={isInterpretationApproved}
                isPrinting={isPrinting}
              />

              {aiError && (
                <div className="text-red-600 text-xs mt-1">{aiError}</div>
              )}

              <div className="text-xs text-gray-500 mt-1">
                Powered by Pilly AI.
              </div>
            </div>

            {/* Error message - more compact */}
            {aiError && (
              <div className="mt-2 p-2 border border-yellow-200 bg-yellow-50 rounded-md">
                <p className="text-yellow-800 text-xs">
                  The AI interpretation service is temporarily unavailable.
                  Please consult with your healthcare provider for
                  interpretation of these test results.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Additional Notes - more compact */}
        <div className="notes mb-3">
          <h2 className="text-base font-semibold border-b pb-1 mb-2">
            Additional Notes
          </h2>
          {isPrinting ? (
            <div className="w-full min-h-[60px] text-sm p-2 border border-gray-200 rounded-md">
              <p className="whitespace-pre-wrap">{notes}</p>
            </div>
          ) : (
            <textarea
              className="w-full min-h-[60px] text-sm p-2 border border-gray-200 rounded-md"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </div>

        {/* Footer - more compact */}
        <div className="footer mt-3 pt-2 border-t text-xs text-gray-600">
          <p>
            This is an automatically generated report from the TBPillPal: Your
            Tuberculosis Treatment Companion.
          </p>
          <p>
            Generated on:{" "}
            {(() => {
              try {
                const now = new Date();
                return isValid(now)
                  ? format(now, "MMMM d, yyyy 'at' h:mm a")
                  : now.toLocaleString();
              } catch (error) {
                console.error("Error formatting date:", error);
                return new Date().toLocaleString();
              }
            })()}
          </p>
        </div>
      </div>
    </div>
  );
};

export default PrintableLabResult;
