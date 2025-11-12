import React, { useState, useEffect, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  limit,
  addDoc,
  serverTimestamp,
  updateDoc,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";

// Add this import for print styles
import "@/styles/print-styles.css";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/use-toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, X, Pencil, Printer } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { getAuth } from "firebase/auth";
import { useNavigate, useLocation } from "react-router-dom";

// Import lab results and treatment plan related services
import { fetchPatientLabResults } from "@/features/lab-results/lab-results-service";
import { treatmentPlanService } from "@/features/treatment-plan/treatment-plan-service";
import { getTreatmentPhases } from "@/features/treatment-phase/components/treatment-phase-service";

// Zod schema for NTP Referral Form
const ntpReferralSchema = z.object({
  // Add a 'to' field for the referral destination
  to: z
    .object({
      facility_name: z.string().optional(),
      address: z.string().optional(),
    })
    .optional(),

  // TB/TPT Case Number
  tb_tpt_case_number: z.string().optional(),

  // Referring Facility Information
  referring_facility: z
    .object({
      name: z.string().optional(),
      telephone_no: z.string().optional(),
      email_address: z.string().email("Invalid email address").optional(),
      address: z.string().optional(),
    })
    .optional(),

  // Date Referred
  date_referred: z.date().optional(),

  // Patient Information
  patient: z
    .object({
      full_name: z
        .object({
          surname: z.string().optional(),
          given_name: z.string().optional(),
          middle_name: z.string().optional(),
          name_extension: z.string().optional(),
        })
        .optional(),
      age: z.number().optional(),
      sex: z.enum(["M", "F"]).optional(),
      weight: z.number().optional(),
      address: z
        .object({
          type: z.enum(["Permanent", "Temporary"]).optional(),
          address: z.string().optional(),
        })
        .optional(),
    })
    .optional(),

  // Referral Reasons
  referral_type: z
    .enum([
      "For screening",
      "For start of TB treatment",
      "For continuation of treatment/transfer out",
      "For continuation of treatment decentralize",
      "Contact of a confirmed DS/DR-TB case",
      "Retreatment",
      "For start of TPT",
      "Others",
    ])
    .optional(),

  // High Risk Information
  high_risk: z
    .object({
      clinical_group: z.string().optional(),
      population: z.string().optional(),
      other_factors: z.string().optional(),
    })
    .optional(),

  // Bacteriological Information
  bacteriological: z
    .object({
      status: z.enum(["BC", "EP"]).optional(),
      site: z.enum(["P", "EP"]).optional(),
      drug_susceptibility: z.enum(["DS", "DR", "Unk"]).optional(),
    })
    .optional(),

  // Treatment History
  treatment_history: z.enum(["New", "Retreatment"]).optional(),

  // Treatment Details
  treatment_details: z
    .object({
      date_started: z.date().optional(),
      unit_drugs: z.string().optional(),
      duration_outcome: z.string().optional(),
      regimen: z.string().optional(),
      current_phase: z.string().optional(),
      phase_start_date: z.date().optional(),
      phase_end_date: z.date().optional(),
    })
    .optional(),

  // International Referral (Optional)
  international_referral: z
    .object({
      patient_address: z.string().optional(),
      country: z.string().optional(),
      patient_contact_number: z.string().optional(),
      other_contact_info: z.string().optional(),
      contact_person: z.string().optional(),
      contact_person_info: z.string().optional(),
    })
    .optional(),

  // Laboratory Test Results (Optional)
  lab_results: z
    .array(
      z.object({
        date: z.date().optional(),
        test: z.string().optional(),
        results: z.string().optional(),
      })
    )
    .optional(),

  // Patient Consent
  patient_consent: z.boolean().optional(),

  // Referring DOTS Staff
  referring_dots_staff: z
    .object({
      name: z.string().optional(),
      signature: z.string().optional(),
      cellphone_email: z.string().optional(),
      designation: z.string().optional(),
    })
    .optional(),

  // New Return Slip Section
  return_slip: z
    .object({
      referring_unit: z
        .object({
          name: z.string().optional(),
          address: z.string().optional(),
        })
        .optional(),
      receiving_unit: z
        .object({
          name: z.string().optional(),
          date_received: z.date().optional(),
          contact_number: z.string().optional(),
          address: z.string().optional(),
        })
        .optional(),
      patient_full_name: z.string().optional(),
      receiving_dots_staff: z
        .object({
          name: z.string().optional(),
          signature: z.string().optional(),
          contact: z.string().optional(),
          designation: z.string().optional(),
        })
        .optional(),
      action_taken: z
        .object({
          lab_test: z.boolean().optional(),
          lab_test_date: z.date().optional(),
          lab_test_results: z.string().optional(),
          treatment_started_resumed: z.boolean().optional(),
          treatment_date: z.date().optional(),
          treatment_regimen: z.string().optional(),
          not_treated_reasons: z.string().optional(),
          other_actions: z.string().optional(),
        })
        .optional(),
      remarks: z.string().optional(),
    })
    .optional(),
});

export type NTPReferralFormData = z.infer<typeof ntpReferralSchema>;

// Props for the component
interface NTPReferralFormProps {
  initialData?: Partial<NTPReferralFormData>;
  patientId?: string; // Added patientId prop to fetch related lab results and treatment plans
  readOnly?: boolean; // Add readOnly prop
}

// Add type definitions at the top of the file
// These type definitions will help with the TypeScript errors
interface LabResult {
  id: string;
  test_date: any; // Could be Date, Timestamp, or string
  test_type: string;
  result: string;
  [key: string]: any; // Allow other properties
}

interface TreatmentPhase {
  id: string;
  phase_name: string;
  treatment_status: string;
  start_date: any; // Could be Date, Timestamp, or string
  end_date: any;
  [key: string]: any; // Allow other properties
}

interface TreatmentPlan {
  id: string;
  regimen?: {
    name: string;
    [key: string]: any;
  };
  start_date: any;
  [key: string]: any; // Allow other properties
}

// Add facility data array after the schema
const facilityList = [
  {
    facility_name: "149 Lying-In and Health Center - IDOTS",
    address: "Pioneer St., Brgy. Hall, Caloocan City, Metro Manila",
  },
  {
    facility_name: "A. H. Lacson Health Center - IDOTS",
    address: "Plaza Hugo, Sta. Ana, Manila, Metro Manila",
  },
  {
    facility_name: "A. Samson Health Center - TML",
    address: "150 Kaingin Rd., Apolonio Samson, Quezon City, Metro Manila",
  },
  {
    facility_name: "Quezon Institute (PTSI)",
    address: "E. Rodriguez Sr. Avenue, Quezon City, Metro Manila",
  },
  {
    facility_name: "PTSI – Albay Chest Clinic and Dispensary",
    address: "EM's Barrio 1, Legazpi City, Albay",
  },
  {
    facility_name: "PTSI – Cagayan Chest Clinic and Dispensary",
    address: "Maharlika Highway, Carig Sur, Tuguegarao City, Cagayan",
  },
  {
    facility_name:
      "Far North Luzon General Hospital and Training Center - TB DOTS",
    address: "Abulug-Luna-Pudtol-Kabugao Rd, Luna, Apayao",
  },
  {
    facility_name:
      "Saint Louis University – Sacred Heart Medical Center – PPMD TB DOTS Center",
    address: "Assumption Rd, Baguio City, Benguet",
  },
  {
    facility_name: "Kalinga Provincial Hospital - TB DOTS",
    address: "Kalinga – Cagayan Rd, Tabuk City, Kalinga",
  },
  {
    facility_name: "Renmar Specialist Hospital & TB DOTS Center",
    address:
      "Maharlika Highway Corner Patul Road, Plaridel, Santiago City, Isabela",
  },
  {
    facility_name:
      "Binangonan Municipal Community Health Center (BMCHC) TB DOTS",
    address:
      "Circumferential Rd. via J.P. Rizal St. & Osmeña St., Libis, Binangonan, Rizal",
  },
  {
    facility_name: "Calamba Medical Center TB-DOTS Clinic",
    address: "National Highway Crossing, Calamba City, Laguna",
  },
  {
    facility_name: "La Paz Health Center - IDOTS",
    address: "815 Archimedes Street, Makati City, Metro Manila",
  },
];

// @ts-ignore -- TODO: Add proper type definitions for lab results and treatment data
export function NTPReferralForm({
  initialData,
  patientId,
  readOnly = false, // Default to editable
}: NTPReferralFormProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [treatmentPlan, setTreatmentPlan] = useState<TreatmentPlan | null>(
    null
  );
  const [treatmentPhases, setTreatmentPhases] = useState<TreatmentPhase[]>([]);
  const [isLoadingExtras, setIsLoadingExtras] = useState(false);
  const [showInternationalReferral, setShowInternationalReferral] =
    useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Add state for confirm modal
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [formDataToSubmit, setFormDataToSubmit] =
    useState<NTPReferralFormData | null>(null);
  const [currentUserRef, setCurrentUserRef] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Utility function to safely handle dates
  const safeFormatDate = (date: any): string => {
    if (!date) return "";

    // Handle Firestore Timestamp
    if (date && typeof date.toDate === "function") {
      try {
        const jsDate = date.toDate();
        return jsDate.toISOString().split("T")[0];
      } catch (error) {
        console.error("Error converting Firestore timestamp:", error);
        return "";
      }
    }

    // Handle standard Date or date string
    try {
      const jsDate = new Date(date);
      if (isNaN(jsDate.getTime())) return ""; // Invalid date
      return jsDate.toISOString().split("T")[0];
    } catch (error) {
      console.error("Error parsing date:", error);
      return "";
    }
  };

  // Utility function to safely display dates
  const safeDisplayDate = (date: any): string => {
    if (!date) return "N/A";

    // Handle Firestore Timestamp
    if (date && typeof date.toDate === "function") {
      try {
        return date.toDate().toLocaleDateString();
      } catch (error) {
        console.error(
          "Error converting Firestore timestamp for display:",
          error
        );
        return "Invalid date";
      }
    }

    // Handle standard Date or date string
    try {
      const jsDate = new Date(date);
      if (isNaN(jsDate.getTime())) return "Invalid date"; // Invalid date
      return jsDate.toLocaleDateString();
    } catch (error) {
      console.error("Error parsing date for display:", error);
      return "Invalid date";
    }
  };

  // Add debugging for facility data
  useEffect(() => {
    if (initialData?.referring_facility) {
      console.log(
        "Facility data in NTPReferralForm:",
        initialData.referring_facility
      );
    }
  }, [initialData]);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
    reset,
    watch,
  } = useForm<NTPReferralFormData>({
    resolver: zodResolver(ntpReferralSchema),
    defaultValues: {
      ...initialData,
      date_referred: initialData?.date_referred || new Date(),
      patient: {
        sex: initialData?.patient?.sex || "M",
        address: {
          type: initialData?.patient?.address?.type || "Permanent",
          address: initialData?.patient?.address?.address || "",
        },
        ...initialData?.patient,
      },
      referring_facility: {
        ...initialData?.referring_facility,
      },
      referring_dots_staff: {
        ...initialData?.referring_dots_staff,
      },
      lab_results:
        initialData?.lab_results ||
        Array(5).fill({ date: undefined, test: "", results: "" }),
      patient_consent: initialData?.patient_consent || false,
      return_slip: {
        referring_unit: {
          name:
            initialData?.return_slip?.referring_unit?.name ||
            initialData?.referring_facility?.name ||
            "",
          address:
            initialData?.return_slip?.referring_unit?.address ||
            initialData?.referring_facility?.address ||
            "",
        },
        receiving_unit: {
          name: initialData?.return_slip?.receiving_unit?.name || "",
          date_received:
            initialData?.return_slip?.receiving_unit?.date_received ||
            undefined,
          contact_number:
            initialData?.return_slip?.receiving_unit?.contact_number || "",
          address: initialData?.return_slip?.receiving_unit?.address || "",
        },
        patient_full_name: initialData?.patient?.full_name
          ? `${initialData.patient.full_name.surname}, ${
              initialData.patient.full_name.given_name
            } ${initialData.patient.full_name.middle_name || ""}`.trim()
          : initialData?.return_slip?.patient_full_name || "",
        receiving_dots_staff: {
          name: initialData?.return_slip?.receiving_dots_staff?.name || "",
          signature:
            initialData?.return_slip?.receiving_dots_staff?.signature || "",
          contact:
            initialData?.return_slip?.receiving_dots_staff?.contact || "",
          designation:
            initialData?.return_slip?.receiving_dots_staff?.designation || "",
        },
        action_taken: {
          lab_test: initialData?.return_slip?.action_taken?.lab_test || false,
          lab_test_date:
            initialData?.return_slip?.action_taken?.lab_test_date || undefined,
          lab_test_results:
            initialData?.return_slip?.action_taken?.lab_test_results || "",
          treatment_started_resumed:
            initialData?.return_slip?.action_taken?.treatment_started_resumed ||
            false,
          treatment_date:
            initialData?.return_slip?.action_taken?.treatment_date || undefined,
          treatment_regimen:
            initialData?.return_slip?.action_taken?.treatment_regimen || "",
          not_treated_reasons:
            initialData?.return_slip?.action_taken?.not_treated_reasons || "",
          other_actions:
            initialData?.return_slip?.action_taken?.other_actions || "",
        },
        remarks: initialData?.return_slip?.remarks || "",
      },
    },
  });

  // Effect to reset form when initialData changes
  useEffect(() => {
    if (initialData) {
      reset({
        ...initialData,
        date_referred: initialData?.date_referred || new Date(),
        patient: {
          sex: initialData?.patient?.sex || "M",
          address: {
            type: initialData?.patient?.address?.type || "Permanent",
            address: initialData?.patient?.address?.address || "",
          },
          ...initialData?.patient,
        },
        referring_facility: {
          ...initialData?.referring_facility,
        },
        referring_dots_staff: {
          ...initialData?.referring_dots_staff,
        },
        lab_results:
          initialData?.lab_results ||
          Array(5).fill({ date: undefined, test: "", results: "" }),
        patient_consent: initialData?.patient_consent || false,
        return_slip: {
          referring_unit: {
            name:
              initialData?.return_slip?.referring_unit?.name ||
              initialData?.referring_facility?.name ||
              "",
            address:
              initialData?.return_slip?.referring_unit?.address ||
              initialData?.referring_facility?.address ||
              "",
          },
          receiving_unit: {
            name: initialData?.return_slip?.receiving_unit?.name || "",
            date_received:
              initialData?.return_slip?.receiving_unit?.date_received ||
              undefined,
            contact_number:
              initialData?.return_slip?.receiving_unit?.contact_number || "",
            address: initialData?.return_slip?.receiving_unit?.address || "",
          },
          patient_full_name: initialData?.patient?.full_name
            ? `${initialData.patient.full_name.surname}, ${
                initialData.patient.full_name.given_name
              } ${initialData.patient.full_name.middle_name || ""}`.trim()
            : initialData?.return_slip?.patient_full_name || "",
          receiving_dots_staff: {
            name: initialData?.return_slip?.receiving_dots_staff?.name || "",
            signature:
              initialData?.return_slip?.receiving_dots_staff?.signature || "",
            contact:
              initialData?.return_slip?.receiving_dots_staff?.contact || "",
            designation:
              initialData?.return_slip?.receiving_dots_staff?.designation || "",
          },
          action_taken: {
            lab_test: initialData?.return_slip?.action_taken?.lab_test || false,
            lab_test_date:
              initialData?.return_slip?.action_taken?.lab_test_date ||
              undefined,
            lab_test_results:
              initialData?.return_slip?.action_taken?.lab_test_results || "",
            treatment_started_resumed:
              initialData?.return_slip?.action_taken
                ?.treatment_started_resumed || false,
            treatment_date:
              initialData?.return_slip?.action_taken?.treatment_date ||
              undefined,
            treatment_regimen:
              initialData?.return_slip?.action_taken?.treatment_regimen || "",
            not_treated_reasons:
              initialData?.return_slip?.action_taken?.not_treated_reasons || "",
            other_actions:
              initialData?.return_slip?.action_taken?.other_actions || "",
          },
          remarks: initialData?.return_slip?.remarks || "",
        },
      });
    }
  }, [initialData, reset]);

  // Add a useEffect to compute age from birth_date if available
  useEffect(() => {
    // Check if we have patient data with birth_date
    if (patientId) {
      const fetchPatientBirthDate = async () => {
        try {
          const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
          const patientDoc = await getDoc(patientRef);

          if (patientDoc.exists() && patientDoc.data().user_ref) {
            const userData = await getDoc(patientDoc.data().user_ref);

            if (userData.exists()) {
              // Add type assertion for userData
              const userDataObj = userData.data() as {
                birth_date?: any;
                // Add other potential fields if needed
              };

              if (userDataObj.birth_date) {
                const birthDate = userDataObj.birth_date;
                // Convert to Date object if it's a Firestore timestamp
                const birthDateObj = birthDate?.toDate
                  ? birthDate.toDate()
                  : new Date(birthDate);

                // Calculate age
                const ageInYears = Math.floor(
                  (new Date().getTime() - birthDateObj.getTime()) /
                    (365.25 * 24 * 60 * 60 * 1000)
                );

                console.log("Calculated age from birth_date:", ageInYears);
                setValue("patient.age", ageInYears);
              }
            }
          }
        } catch (error) {
          console.error("Error fetching birth_date:", error);
        }
      };

      fetchPatientBirthDate();
    }
  }, [patientId, setValue]);

  // Fetch lab results, treatment plan, and treatment phase data if patientId is provided
  useEffect(() => {
    const fetchPatientData = async () => {
      if (!patientId) return;

      setIsLoadingExtras(true);
      try {
        // Fetch lab results
        const results = await fetchPatientLabResults(patientId);
        if (results && results.length > 0) {
          setLabResults(results as LabResult[]);

          // Populate the first 5 lab results (if available) into the form
          const formattedResults = (results as LabResult[])
            .slice(0, 5)
            .map((result) => ({
              date: result.test_date?.toDate?.() || new Date(result.test_date),
              test: result.test_type || "",
              results: result.result || "",
            }));

          // Pad array with empty entries if less than 5 results
          while (formattedResults.length < 5) {
            formattedResults.push({ date: undefined, test: "", results: "" });
          }

          setValue("lab_results", formattedResults);
        }

        // Fetch active treatment plan
        const activePlan = await treatmentPlanService.getActiveTreatmentPlan(
          patientId
        );
        if (activePlan) {
          setTreatmentPlan(activePlan as TreatmentPlan);

          // Update treatment details in the form
          setValue(
            "treatment_details.date_started",
            (activePlan as TreatmentPlan).start_date?.toDate?.() ||
              new Date((activePlan as TreatmentPlan).start_date)
          );
          setValue(
            "treatment_details.regimen",
            (activePlan as TreatmentPlan).regimen?.name || "2HRZE/4HR"
          );

          // Fetch treatment phases for this plan
          if (activePlan.id) {
            const phases = await getTreatmentPhases(activePlan.id);
            if (phases && phases.length > 0) {
              setTreatmentPhases(phases as TreatmentPhase[]);

              // Find the current phase (status === "Ongoing")
              const currentPhase = (phases as TreatmentPhase[]).find(
                (phase) => phase.treatment_status === "Ongoing"
              );
              if (currentPhase) {
                setValue(
                  "treatment_details.current_phase",
                  currentPhase.phase_name
                );
                setValue(
                  "treatment_details.phase_start_date",
                  currentPhase.start_date?.toDate?.() ||
                    new Date(currentPhase.start_date)
                );
                setValue(
                  "treatment_details.phase_end_date",
                  currentPhase.end_date?.toDate?.() ||
                    new Date(currentPhase.end_date)
                );
              }
            }
          }
        }
      } catch (error) {
        console.error("Error fetching patient related data:", error);
      } finally {
        setIsLoadingExtras(false);
      }
    };

    fetchPatientData();
  }, [patientId, setValue]);

  // Add an effect to get the current user reference
  useEffect(() => {
    const getCurrentUser = async () => {
      try {
        // This would need to be replaced with your actual auth logic
        const auth = getAuth();
        if (auth.currentUser) {
          const userDocRef = doc(db, COLLECTIONS.USERS, auth.currentUser.uid);

          // Find if the user is a healthcare worker
          const healthcareWorkerQuery = query(
            collection(db, COLLECTIONS.HEALTHCARE_WORKER),
            where("user_ref", "==", userDocRef),
            limit(1)
          );

          const healthcareWorkerSnapshot = await getDocs(healthcareWorkerQuery);

          if (!healthcareWorkerSnapshot.empty) {
            // Get the healthcare worker reference
            setCurrentUserRef(healthcareWorkerSnapshot.docs[0].ref);
          }
        }
      } catch (error) {
        console.error("Error getting current user:", error);
      }
    };

    getCurrentUser();
  }, []);

  // Handle adverse reaction referral from monthly checkup
  useEffect(() => {
    const referralData = location.state;
    if (
      referralData?.referralReason &&
      (referralData?.adverseReactions || referralData?.severeSymptoms)
    ) {
      console.log("Referral data:", referralData);

      // Pre-fill form for referral
      setValue("referral_type", referralData.referralType || "Others");

      // Handle adverse reactions
      if (referralData.adverseReactions) {
        setValue(
          "high_risk.other_factors",
          `Severe adverse reactions: ${referralData.adverseReactions.join(
            ", "
          )}`
        );
      }

      // Handle severe symptoms
      if (referralData.severeSymptoms) {
        setValue("high_risk.clinical_group", "TB patient with severe symptoms");
        setValue(
          "high_risk.other_factors",
          `Severe TB symptoms: ${referralData.severeSymptoms.join(", ")}`
        );
      }

      // Show toast notification
      toast({
        title: referralData.severeSymptoms
          ? "Severe Symptoms Referral"
          : "Adverse Reaction Referral",
        description: "Form pre-filled with patient details",
        duration: 5000,
      });
    }
  }, [location.state, setValue]);

  // Clear the signature canvas
  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  // Initialize the canvas
  useEffect(() => {
    if (isSignatureModalOpen) {
      const canvas = canvasRef.current;
      if (canvas) {
        // Set canvas dimensions
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.strokeStyle = "black";

          // Clear canvas
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    }
  }, [isSignatureModalOpen]);

  // Drawing functions
  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        let clientX, clientY;

        if ("touches" in e) {
          // Touch event
          clientX = e.touches[0].clientX;
          clientY = e.touches[0].clientY;
        } else {
          // Mouse event
          clientX = e.clientX;
          clientY = e.clientY;
        }

        const rect = canvas.getBoundingClientRect();
        // Calculate the coordinates with higher precision
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (clientX - rect.left) * scaleX;
        const y = (clientY - rect.top) * scaleY;

        ctx.beginPath();
        ctx.moveTo(x, y);
      }
    }
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        let clientX, clientY;

        if ("touches" in e) {
          // Touch event
          clientX = e.touches[0].clientX;
          clientY = e.touches[0].clientY;
          e.preventDefault(); // Prevent scrolling on touch devices
        } else {
          // Mouse event
          clientX = e.clientX;
          clientY = e.clientY;
        }

        const rect = canvas.getBoundingClientRect();
        // Calculate the coordinates with higher precision
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const x = (clientX - rect.left) * scaleX;
        const y = (clientY - rect.top) * scaleY;

        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }
  };

  const endDrawing = () => {
    setIsDrawing(false);
  };

  // Save signature from canvas
  const saveSignature = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      // Convert canvas to data URL
      const dataUrl = canvas.toDataURL("image/png");
      setSignature(dataUrl);
      setValue("referring_dots_staff.signature", dataUrl);
      setIsSignatureModalOpen(false);
    }
  };

  // Add this print function
  const handlePrint = () => {
    // Add a print-specific class to the form
    if (formRef.current) {
      formRef.current.classList.add("printing");

      // Fix rendering of select values for print
      const selectValues = formRef.current.querySelectorAll(
        '[class*="select-value"]'
      );
      selectValues.forEach((el) => {
        if (
          el.textContent !== "Select Receiving Facility" &&
          el.textContent !== "Select Referral Type" &&
          el.textContent !== "Select Treatment History" &&
          el.textContent !== "Select Status" &&
          el.textContent !== "Select Site" &&
          el.textContent !== "Select Susceptibility" &&
          el.textContent !== "Address Type" &&
          el.textContent !== "Select Microscopy Result" &&
          el.textContent !== "Select Sex"
        ) {
          (el as HTMLElement).setAttribute("data-print-value", "true");
        }
      });

      // Add event listener to remove the class after printing
      window.onafterprint = () => {
        if (formRef.current) {
          formRef.current.classList.remove("printing");

          // Reset data attributes
          const markedValues = formRef.current.querySelectorAll(
            '[data-print-value="true"]'
          );
          markedValues.forEach((el) => {
            el.removeAttribute("data-print-value");
          });
        }
        window.onafterprint = null;
      };

      window.print();
    }
  };

  // Add this function before removeUndefinedValues
  const onSubmit = async (data: NTPReferralFormData) => {
    // Save the form data to state and open the confirmation modal
    setFormDataToSubmit(data);
    setIsConfirmModalOpen(true);
  };

  // Update the removeUndefinedValues function to handle invalid dates
  const removeUndefinedValues = (obj: any): any => {
    if (obj === undefined) return null;
    if (obj === null) return null;
    if (typeof obj !== "object") return obj;

    // Handle Date objects
    if (obj instanceof Date) {
      // Check if it's a valid date
      return isNaN(obj.getTime()) ? null : obj;
    }

    // Handle arrays
    if (Array.isArray(obj)) {
      return obj
        .map((item) => removeUndefinedValues(item))
        .filter((item) => item !== undefined && item !== null);
    }

    // Handle objects
    const result: Record<string, any> = {};
    for (const key in obj) {
      const value = removeUndefinedValues(obj[key]);
      if (value !== undefined && value !== null) {
        result[key] = value;
      }
    }
    return result;
  };

  // Add the updatePatientStatus function before handleConfirmedSubmit
  const updatePatientStatus = async (patientRef: DocumentReference) => {
    try {
      // Update the patient's status to "Referred"
      await updateDoc(patientRef, {
        status: "Referred",
        updated_at: serverTimestamp(),
      });
      console.log("Patient status updated to Referred");
    } catch (error) {
      console.error("Error updating patient status:", error);
      // Don't block the overall success if this fails
    }
  };

  // Update the handleConfirmedSubmit function to call updatePatientStatus
  const handleConfirmedSubmit = async () => {
    if (!formDataToSubmit) return;

    try {
      setIsSubmitting(true);

      // Create a reference to the patient document
      const patientRef = patientId
        ? doc(db, COLLECTIONS.PATIENTS, patientId)
        : null;

      // Clean the data by removing undefined values
      const cleanedFormData = removeUndefinedValues(formDataToSubmit);

      // Prepare data for Firestore - add fields in format expected by ReferralsList component
      const referralData = {
        ...cleanedFormData,
        patient_ref: patientRef,
        healthcare_worker_ref: currentUserRef || null,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        status: "Pending", // Initial status
        // Add these critical fields needed by the referrals list view
        referral_date: serverTimestamp(),
        date_referred: serverTimestamp(),
        referralFacility:
          cleanedFormData.to?.facility_name || "Unknown Facility",
        referral_facility:
          cleanedFormData.to?.facility_name || "Unknown Facility", // Add both snake_case and camelCase for compatibility
      };

      // Submit to Firestore
      const docRef = await addDoc(
        collection(db, COLLECTIONS.DR_TB_REFERRALS),
        referralData
      );

      console.log("Referral document created with ID:", docRef.id);

      // Update the patient's status to "Referred"
      if (patientRef) {
        await updatePatientStatus(patientRef);
      }

      // Close the confirmation modal
      setIsConfirmModalOpen(false);
      setIsSubmitting(false);

      // Show success message
      toast({
        title: "Referral Submitted Successfully",
        description: "The patient has been referred to the selected facility",
      });

      // Navigate to referrals list page
      navigate("/dashboard/referrals");
    } catch (error) {
      setIsSubmitting(false);
      setIsConfirmModalOpen(false);
      console.error("Referral submission error:", error);
      toast({
        title: "Error Submitting Referral",
        description: "There was a problem submitting the referral form",
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <Button
          variant="outline"
          className="print-hide flex items-center gap-2"
          onClick={handlePrint}
        >
          <Printer className="h-4 w-4" />
          Print Form
        </Button>
      </div>

      <Card className="w-full max-w-5xl mx-auto">
        {/* Title for both screen and print */}
        <div className="w-full text-center py-4 print-preserve">
          <h1 className="text-xl font-bold print-preserve print-title-text">
            NATIONAL TUBERCULOSIS CONTROL PROGRAM (NTP)
          </h1>
          <h2 className="text-lg print-preserve">REFERRAL FORM</h2>
        </div>

        <CardContent>
          <form
            ref={formRef}
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6 print-form-content"
          >
            {/* Top Section: TB/TPT Case Number and Date */}
            <div className="grid grid-cols-2 gap-4 border-b pb-4">
              <div>
                <Label className="font-semibold">TB/TPT Case Number</Label>
                <Input
                  {...register("tb_tpt_case_number")}
                  placeholder="Enter case number"
                  className="bg-blue-50"
                  readOnly={readOnly}
                />
              </div>
              <div>
                <Label className="font-semibold">Date Referred</Label>
                <Controller
                  name="date_referred"
                  control={control}
                  render={({ field }) => (
                    <Input
                      type="date"
                      value={safeFormatDate(field.value)}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value ? new Date(e.target.value) : null
                        )
                      }
                      readOnly={readOnly}
                    />
                  )}
                />
              </div>
            </div>

            {/* To: Section */}
            <div className="border-b pb-4 mb-4">
              <h3 className="text-lg font-semibold border-b pb-2">To:</h3>
              <div className="space-y-4">
                <div>
                  <Label>Receiving Facility</Label>
                  <Controller
                    name="to.facility_name"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={(value) => {
                          // Find the selected facility to get both name and address
                          const selectedFacility = facilityList.find(
                            (facility) => facility.facility_name === value
                          );

                          if (selectedFacility) {
                            // Update both facility name and address
                            field.onChange(selectedFacility.facility_name);
                            setValue("to.address", selectedFacility.address);
                          }
                        }}
                        value={field.value || ""}
                        disabled={readOnly}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select Receiving Facility" />
                        </SelectTrigger>
                        <SelectContent>
                          {facilityList.map((facility, index) => (
                            <SelectItem
                              key={index}
                              value={facility.facility_name}
                            >
                              {facility.facility_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div>
                  <Label>Address</Label>
                  <Input
                    {...register("to.address")}
                    placeholder="Address of Receiving Facility"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                </div>
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Kindly inform the Referring DOTS Staff as soon as patient has
                been evaluated by calling, sending SMS/email or sending back the
                Return Slip below.
              </p>
            </div>

            {/* Referring Facility Information */}
            <div className="space-y-4 border-b pb-4">
              <h3 className="text-lg font-semibold border-b pb-2">
                Referring Facility Information
              </h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Name of Facility/Unit</Label>
                  <Input
                    {...register("referring_facility.name")}
                    placeholder="Facility Name"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                  {errors.referring_facility?.name && (
                    <p className="text-red-500 text-sm">
                      {errors.referring_facility.name.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Telephone No.</Label>
                  <Input
                    {...register("referring_facility.telephone_no")}
                    placeholder="Telephone Number"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                </div>
                <div>
                  <Label>E-Mail Address</Label>
                  <Input
                    {...register("referring_facility.email_address")}
                    placeholder="Email Address"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                  {errors.referring_facility?.email_address && (
                    <p className="text-red-500 text-sm">
                      {errors.referring_facility.email_address.message}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <Label>Facility Address</Label>
                <Input
                  {...register("referring_facility.address")}
                  placeholder="Facility Address"
                  className="bg-blue-50"
                  readOnly={readOnly}
                />
              </div>
            </div>

            {/* Patient Information */}
            <div className="space-y-4 border-b pb-4">
              <h3 className="text-lg font-semibold border-b pb-2">
                Patient Information
              </h3>
              <div className="grid grid-cols-4 gap-4">
                <div>
                  <Label>Surname</Label>
                  <Input
                    {...register("patient.full_name.surname")}
                    placeholder="Surname"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                  {errors.patient?.full_name?.surname && (
                    <p className="text-red-500 text-sm">
                      {errors.patient.full_name.surname.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Given Name</Label>
                  <Input
                    {...register("patient.full_name.given_name")}
                    placeholder="Given Name"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                  {errors.patient?.full_name?.given_name && (
                    <p className="text-red-500 text-sm">
                      {errors.patient.full_name.given_name.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Middle Name</Label>
                  <Input
                    {...register("patient.full_name.middle_name")}
                    placeholder="Middle Name"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                </div>
                <div>
                  <Label>Name Extension</Label>
                  <Input
                    {...register("patient.full_name.name_extension")}
                    placeholder="Jr, Sr, III"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Age</Label>
                  <Input
                    type="number"
                    {...register("patient.age", { valueAsNumber: true })}
                    placeholder="Age"
                    className="bg-blue-50"
                    readOnly={readOnly}
                  />
                  {errors.patient?.age && (
                    <p className="text-red-500 text-sm">
                      {errors.patient.age.message}
                    </p>
                  )}
                </div>
                <div>
                  <Label>Sex</Label>
                  <Controller
                    name="patient.sex"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger className="bg-blue-50">
                          <SelectValue placeholder="Select Sex" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="M">Male</SelectItem>
                          <SelectItem value="F">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div>
                  <Label>Weight (kg)</Label>
                  <Input
                    type="number"
                    {...register("patient.weight", { valueAsNumber: true })}
                    placeholder="Weight"
                    readOnly={readOnly}
                  />
                </div>
              </div>
              <div>
                <Label>Patient Address</Label>
                <div className="flex items-center space-x-4">
                  <Controller
                    name="patient.address.type"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger className="w-[180px] bg-blue-50">
                          <SelectValue placeholder="Address Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Permanent">Permanent</SelectItem>
                          <SelectItem value="Temporary">Temporary</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <Textarea
                    {...register("patient.address.address")}
                    placeholder="Enter address"
                    className="flex-grow bg-blue-50 print-preserve"
                    readOnly={readOnly}
                  />
                </div>
              </div>
            </div>

            {/* Referral Reasons */}
            <div className="space-y-4 border-b pb-4">
              <h3 className="text-lg font-semibold border-b pb-2">
                Referral Information
              </h3>
              <div>
                <Label>Reason for Referral</Label>
                <Controller
                  name="referral_type"
                  control={control}
                  render={({ field }) => (
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={readOnly}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select Referral Type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="For screening">
                          For screening
                        </SelectItem>
                        <SelectItem value="For start of TB treatment">
                          For start of TB treatment
                        </SelectItem>
                        <SelectItem value="For continuation of treatment/transfer out">
                          For continuation of treatment/transfer out
                        </SelectItem>
                        <SelectItem value="For continuation of treatment decentralize">
                          For continuation of treatment decentralize
                        </SelectItem>
                        <SelectItem value="Contact of a confirmed DS/DR-TB case">
                          Contact of a confirmed DS/DR-TB case
                        </SelectItem>
                        <SelectItem value="Retreatment">Retreatment</SelectItem>
                        <SelectItem value="For start of TPT">
                          For start of TPT
                        </SelectItem>
                        <SelectItem value="Others">Others</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>High Risk Clinical Group</Label>
                  <Input
                    {...register("high_risk.clinical_group")}
                    placeholder="High Risk Clinical Group"
                    readOnly={readOnly}
                  />
                </div>
                <div>
                  <Label>High Risk Population</Label>
                  <Input
                    {...register("high_risk.population")}
                    placeholder="High Risk Population"
                    readOnly={readOnly}
                  />
                </div>
              </div>
              <div>
                <Label>Other Risk Factors</Label>
                <Input
                  {...register("high_risk.other_factors")}
                  placeholder="Other Risk Factors"
                  readOnly={readOnly}
                />
              </div>
            </div>

            {/* Treatment Details Section */}
            <div className="space-y-4 border-b pb-4">
              <h3 className="text-lg font-semibold border-b pb-2">
                Treatment Details
              </h3>

              {isLoadingExtras ? (
                <div className="flex justify-center p-6">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : treatmentPlan ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label>Regimen</Label>
                      <Input
                        {...register("treatment_details.regimen")}
                        placeholder="e.g., 2HRZE/4HR"
                        className="bg-blue-50"
                        readOnly={readOnly}
                      />
                    </div>
                    <div>
                      <Label>Date Treatment Started</Label>
                      <Controller
                        name="treatment_details.date_started"
                        control={control}
                        render={({ field }) => (
                          <Input
                            type="date"
                            value={safeFormatDate(field.value)}
                            onChange={(e) =>
                              field.onChange(
                                e.target.value ? new Date(e.target.value) : null
                              )
                            }
                            className="bg-blue-50"
                            readOnly={readOnly}
                          />
                        )}
                      />
                    </div>
                    <div>
                      <Label>Current Phase</Label>
                      <Input
                        {...register("treatment_details.current_phase")}
                        placeholder="Current Phase"
                        className="bg-blue-50"
                        readOnly={readOnly}
                      />
                    </div>
                  </div>

                  {treatmentPhases.length > 0 && (
                    <div>
                      <Label>Treatment Phases</Label>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Phase</TableHead>
                            <TableHead>Start Date</TableHead>
                            <TableHead>End Date</TableHead>
                            <TableHead>Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {treatmentPhases.map((phase: any, index) => (
                            <TableRow key={index}>
                              <TableCell>{phase.phase_name}</TableCell>
                              <TableCell>
                                {safeDisplayDate(phase.start_date)}
                              </TableCell>
                              <TableCell>
                                {safeDisplayDate(phase.end_date)}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    phase.treatment_status === "Ongoing"
                                      ? "default"
                                      : "outline"
                                  }
                                >
                                  {phase.treatment_status}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground">
                  No active treatment plan found
                </div>
              )}

              <div className="grid grid-cols-3 gap-4 mt-4">
                <div>
                  <Label>Unit-Anti-TB Drugs</Label>
                  <Input
                    {...register("treatment_details.unit_drugs")}
                    placeholder="Unit-Anti-TB Drugs"
                    readOnly={readOnly}
                  />
                </div>
                <div>
                  <Label>Duration/Outcome</Label>
                  <Input
                    {...register("treatment_details.duration_outcome")}
                    placeholder="Duration/Outcome"
                    readOnly={readOnly}
                  />
                </div>
                <div>
                  <Label>Treatment History</Label>
                  <Controller
                    name="treatment_history"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select Treatment History" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="New">New</SelectItem>
                          <SelectItem value="Retreatment">
                            Retreatment
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Bacteriological Status</Label>
                  <Controller
                    name="bacteriological.status"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="BC">BC</SelectItem>
                          <SelectItem value="EP">EP</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div>
                  <Label>Anatomical Site</Label>
                  <Controller
                    name="bacteriological.site"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select Site" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="P">Pulmonary</SelectItem>
                          <SelectItem value="EP">Extra-Pulmonary</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div>
                  <Label>Drug Susceptibility</Label>
                  <Controller
                    name="bacteriological.drug_susceptibility"
                    control={control}
                    render={({ field }) => (
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={readOnly}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select Susceptibility" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DS">DS</SelectItem>
                          <SelectItem value="DR">DR</SelectItem>
                          <SelectItem value="Unk">Unknown</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>
            </div>

            {/* Checkbox to toggle International Referral section */}
            <div className="flex items-center space-x-2 mb-4 print-hide">
              <Checkbox
                id="showInternationalReferral"
                checked={showInternationalReferral}
                onCheckedChange={(checked) => {
                  if (typeof checked === "boolean") {
                    setShowInternationalReferral(checked);
                  }
                }}
                disabled={readOnly}
              />
              <Label
                htmlFor="showInternationalReferral"
                className="font-medium cursor-pointer"
              >
                This is an international referral
              </Label>
            </div>

            {/* For International Referrals Section - Toggleable */}
            {showInternationalReferral && (
              <div className="space-y-4 border-b pb-4 print-page-break">
                <h3 className="text-lg font-semibold border-b pb-2">
                  International Referral Details
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Patient's Address (Planned Destination)</Label>
                    <Textarea
                      {...register("international_referral.patient_address")}
                      placeholder="Patient's address abroad"
                      readOnly={readOnly}
                    />
                  </div>
                  <div>
                    <Label>Country</Label>
                    <Input
                      {...register("international_referral.country")}
                      placeholder="Destination country"
                      readOnly={readOnly}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>
                      Patient's Contact Number (include country and area code)
                    </Label>
                    <Input
                      {...register(
                        "international_referral.patient_contact_number"
                      )}
                      placeholder="Contact number with country code"
                      readOnly={readOnly}
                    />
                  </div>
                  <div>
                    <Label>
                      Other Contact Information (E-mail, Social Media, Instant
                      Messaging)
                    </Label>
                    <Input
                      {...register("international_referral.other_contact_info")}
                      placeholder="Other contact information"
                      readOnly={readOnly}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Contact Person in Destination</Label>
                    <Input
                      {...register("international_referral.contact_person")}
                      placeholder="Contact person name"
                      readOnly={readOnly}
                    />
                  </div>
                  <div>
                    <Label>
                      Contact Information of Contact Person (include country and
                      area code)
                    </Label>
                    <Input
                      {...register(
                        "international_referral.contact_person_info"
                      )}
                      placeholder="Contact information"
                      readOnly={readOnly}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Patient Consent Section from Image */}
            <div className="space-y-4 border-b pb-4 print-page-break">
              <h3 className="text-lg font-semibold border-b pb-2 text-center">
                PATIENT CONSENT
              </h3>
              <div className="p-4 bg-gray-50 rounded-md">
                <p className="mb-4">
                  I, ______________________________, understand that the
                  Department of Health-National TB Control (NTP) is required to
                  collect information regarding my health, treatment, and
                  location for the purpose of proper clinical management. I
                  hereby authorize the NTP to share my information with other
                  health agencies in order to ensure my continuous care. It has
                  been explained to me that all information provided will be
                  treated confidentially, and may be stored and transmitted in
                  both paper and electronic form.
                </p>
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div>
                    <div className="border-b border-black pb-1 mb-1"></div>
                    <Label className="block text-center">
                      Patient's Signature over Printed Name
                    </Label>
                    <div className="mt-4">
                      <Label className="mr-2">Date:</Label>
                      <span className="border-b border-black inline-block w-32"></span>
                    </div>
                  </div>
                  <div>
                    <div className="border-b border-black pb-1 mb-1"></div>
                    <Label className="block text-center">
                      Parent's Signature over Printed Name (if patient is minor)
                    </Label>
                    <div className="mt-4">
                      <Label className="mr-2">Date:</Label>
                      <span className="border-b border-black inline-block w-32"></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Laboratory Test Results Section from Image */}
            <div className="space-y-4 border-b pb-4">
              <h3 className="text-lg font-semibold border-b pb-2 text-center">
                LABORATORY TEST RESULTS
              </h3>
              {isLoadingExtras ? (
                <div className="flex justify-center p-6">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-1/4">Date</TableHead>
                      <TableHead className="w-1/3">Test</TableHead>
                      <TableHead className="w-5/12">Results</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {labResults.length > 0 ? (
                      labResults.map((result, index) => (
                        <TableRow key={result.id || index}>
                          <TableCell>
                            {safeDisplayDate(result.test_date)}
                          </TableCell>
                          <TableCell>{result.test_type || "N/A"}</TableCell>
                          <TableCell>{result.result || "N/A"}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="text-center text-muted-foreground"
                        >
                          No laboratory results available
                        </TableCell>
                      </TableRow>
                    )}
                    {/* Add empty rows to fill space if less than 15 results */}
                    {labResults.length > 0 &&
                      labResults.length < 15 &&
                      Array.from({ length: 15 - labResults.length }).map(
                        (_, index) => (
                          <TableRow key={`empty-${index}`}>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                        )
                      )}
                  </TableBody>
                </Table>
              )}
            </div>

            {/* Submit Button - Only show if not readOnly */}
            {!readOnly && (
              <Button
                type="submit"
                className="w-full print-hide"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Submitting..." : "Submit NTP Referral"}
              </Button>
            )}

            {/* Back button if in readOnly mode */}
            {readOnly && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="outline"
                  className="print-hide"
                  onClick={() => navigate("/dashboard/referrals")}
                >
                  Return to Referrals List
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Add Confirmation Modal */}
      <Dialog open={isConfirmModalOpen} onOpenChange={setIsConfirmModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Referral Submission</DialogTitle>
            <DialogDescription>
              Are you sure you want to submit this TB referral? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-2">
              <h4 className="font-medium">Referral Details</h4>
              <p>
                Patient: {formDataToSubmit?.patient?.full_name?.surname},{" "}
                {formDataToSubmit?.patient?.full_name?.given_name}
              </p>
              <p>Referral Type: {formDataToSubmit?.referral_type}</p>
              <p>
                Date Referred:{" "}
                {safeDisplayDate(formDataToSubmit?.date_referred)}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsConfirmModalOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleConfirmedSubmit} disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : "Confirm Submission"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
