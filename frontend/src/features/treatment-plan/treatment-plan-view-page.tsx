import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { treatmentPlanService, TreatmentPlan } from "./treatment-plan-service";
import { Timestamp, DocumentReference, getDoc } from "firebase/firestore";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  AlertCircle,
  UserX,
  User,
  Calendar,
  Weight,
  Pill,
  Stethoscope,
  FileCheck,
  Info,
  CheckCircle,
  ArrowLeft,
  Activity,
  MapPin,
  Phone,
  Mail,
  Scale,
  Calculator,
  FileText,
  Download,
  Eye,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useNavigate } from "react-router-dom";
import { formatDate } from "./utils/date-utils";
import { useEffect, useState, useMemo, useCallback, memo } from "react";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";

// Comprehensive interface with all treatment plan fields
interface TreatmentPlanView {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  regimen_ref: DocumentReference;
  prescribed_by: DocumentReference;
  status: string;
  notes?: string;
  current_weight?: number;
  is_adult_dosing?: boolean;
  start_date: Date | null;
  end_date: Date | null;
  created_at: Date | null;

  // Missing fields from form
  prescribed_by_name?: string; // Separate field for prescribing physician name
  prescription_proof_url?: string; // URL to prescription proof document
  healthcare_worker_ref?: DocumentReference; // Reference to healthcare worker who prepared the plan
  relapse_reference_ref?: DocumentReference; // Reference to previous plan if this is a relapse case

  // Enriched data
  patient_name?: string;
  patient_contact?: string;
  patient_age?: number;
  patient_sex?: string;
  patient_address?: string;
  regimen_name?: string;
  regimen_description?: string;
  regimen_duration_days?: number;
  healthcare_worker_name?: string; // Name of healthcare worker who prepared the plan
  progress?: number;
  days_remaining?: number;
  duration_days?: number;
  isPatientDeceased?: boolean;
  dosing_info?: string;
  weight_band?: string; // Weight category information
}

// Memoized components for better performance
const StatusBadge = memo(
  ({ status, isDeceased }: { status: string; isDeceased: boolean }) => {
    const config = useMemo(() => {
      if (isDeceased && status.toLowerCase() === "ongoing") {
        return {
          label: "Ongoing (Patient Deceased)",
          className: "bg-orange-100 text-orange-800 border-orange-200",
          icon: <UserX className="h-3 w-3" />,
        };
      }

      const statusMap = {
        ongoing: {
          label: "Ongoing",
          className: "bg-green-100 text-green-800 border-green-200",
          icon: <CheckCircle className="h-3 w-3" />,
        },
        completed: {
          label: "Completed",
          className: "bg-blue-100 text-blue-800 border-blue-200",
          icon: <CheckCircle className="h-3 w-3" />,
        },
        abandoned: {
          label: "Abandoned",
          className: "bg-yellow-100 text-yellow-800 border-yellow-200",
          icon: <AlertCircle className="h-3 w-3" />,
        },
        failed: {
          label: "Failed",
          className: "bg-red-100 text-red-800 border-red-200",
          icon: <AlertCircle className="h-3 w-3" />,
        },
      };

      return (
        statusMap[status.toLowerCase()] || {
          label: status,
          className: "bg-gray-100 text-gray-800 border-gray-200",
          icon: <FileText className="h-3 w-3" />,
        }
      );
    }, [status, isDeceased]);

    return (
      <Badge
        className={cn(
          "text-sm px-3 py-1 border flex items-center gap-1",
          config.className
        )}
      >
        {config.icon}
        {config.label}
      </Badge>
    );
  }
);

const PatientInfoCard = memo(({ plan }: { plan: TreatmentPlanView }) => (
  <Card className="shadow-sm">
    <CardHeader className="pb-4">
      <div className="flex items-center gap-2">
        <User className="h-5 w-5 text-primary" />
        <CardTitle className="text-lg">Patient Information</CardTitle>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Patient Name
            </label>
            <p className="text-base font-semibold text-foreground">
              {plan.patient_name || "Not available"}
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              TB Code
            </label>
            <p className="text-base text-foreground font-mono bg-muted px-2 py-1 rounded">
              {plan.tb_code}
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Age
            </label>
            <p className="text-base text-foreground">
              {plan.patient_age ? `${plan.patient_age} years` : "Not available"}
            </p>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Sex
            </label>
            <p className="text-base text-foreground">
              {plan.patient_sex || "Not specified"}
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              <Phone className="h-3 w-3 inline mr-1" />
              Contact
            </label>
            <p className="text-base text-foreground">
              {plan.patient_contact || "Not available"}
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              <MapPin className="h-3 w-3 inline mr-1" />
              Address
            </label>
            <p className="text-base text-foreground">
              {plan.patient_address || "Not available"}
            </p>
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
));

const TreatmentDetailsCard = memo(({ plan }: { plan: TreatmentPlanView }) => (
  <Card className="shadow-sm">
    <CardHeader className="pb-4">
      <div className="flex items-center gap-2">
        <Pill className="h-5 w-5 text-primary" />
        <CardTitle className="text-lg">Treatment Protocol</CardTitle>
      </div>
    </CardHeader>
    <CardContent className="space-y-6">
      {/* Regimen Information */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b">
          <Pill className="h-4 w-4 text-primary" />
          <h4 className="font-medium">Treatment Regimen</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Regimen Name
            </label>
            <p className="text-lg font-semibold text-foreground">
              {plan.regimen_name}
            </p>
          </div>
          {plan.regimen_duration_days && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Recommended Duration
              </label>
              <p className="text-base text-foreground">
                {plan.regimen_duration_days} days (~
                {Math.round(plan.regimen_duration_days / 30)} months)
              </p>
            </div>
          )}
        </div>
        {plan.regimen_description && (
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Description
            </label>
            <p className="text-sm text-foreground bg-muted/30 p-3 rounded-lg">
              {plan.regimen_description}
            </p>
          </div>
        )}
      </div>

      {/* Clinical Measurements */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b">
          <Weight className="h-4 w-4 text-primary" />
          <h4 className="font-medium">Clinical Measurements</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plan.current_weight && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Current Weight
              </label>
              <p className="text-base font-semibold text-foreground">
                {plan.current_weight} kg
              </p>
            </div>
          )}
          {plan.weight_band && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Weight Category
              </label>
              <div className="inline-flex items-center gap-1 bg-primary/10 text-primary px-2 py-1 rounded text-sm">
                <Info className="h-3 w-3" />
                {plan.weight_band}
              </div>
            </div>
          )}
          {plan.dosing_info && (
            <div className="md:col-span-2">
              <label className="text-sm font-medium text-muted-foreground">
                Dosing Information
              </label>
              <p className="text-base text-foreground">{plan.dosing_info}</p>
            </div>
          )}
        </div>
      </div>

      {/* Prescription Information */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b">
          <FileCheck className="h-4 w-4 text-primary" />
          <h4 className="font-medium">Prescription Details</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Prescribed By
            </label>
            <p className="text-base font-semibold text-foreground">
              {plan.prescribed_by_name || "Not specified"}
            </p>
          </div>
          {plan.healthcare_worker_name && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Prepared By (Healthcare Worker)
              </label>
              <p className="text-base text-foreground">
                {plan.healthcare_worker_name}
              </p>
            </div>
          )}
          {plan.prescription_proof_url && (
            <div className="md:col-span-2">
              <label className="text-sm font-medium text-muted-foreground">
                Prescription Proof
              </label>
              <div className="mt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    window.open(plan.prescription_proof_url, "_blank")
                  }
                  className="flex items-center gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View Document
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </CardContent>
  </Card>
));

const ProgressCard = memo(({ plan }: { plan: TreatmentPlanView }) => (
  <Card className="shadow-sm">
    <CardHeader className="pb-4">
      <div className="flex items-center gap-2">
        <Activity className="h-5 w-5 text-primary" />
        <CardTitle className="text-lg">Progress</CardTitle>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {plan.progress !== undefined && (
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-muted-foreground">
              Overall Progress
            </span>
            <span className="text-lg font-bold text-primary">
              {plan.progress}%
            </span>
          </div>
          <Progress value={plan.progress} className="w-full h-3" />
        </div>
      )}
      {plan.days_remaining !== undefined && (
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-muted-foreground">
            Days Remaining
          </span>
          <span className="text-lg font-bold text-blue-600">
            {plan.days_remaining} days
          </span>
        </div>
      )}
      {plan.duration_days && (
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-muted-foreground">
            Total Duration
          </span>
          <span className="text-base text-foreground">
            {plan.duration_days} days
          </span>
        </div>
      )}
    </CardContent>
  </Card>
));

const ScheduleCard = memo(({ plan }: { plan: TreatmentPlanView }) => {
  const calculateTreatmentDuration = () => {
    if (plan.start_date && plan.end_date) {
      const diffTime = Math.abs(
        plan.end_date.getTime() - plan.start_date.getTime()
      );
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const months = Math.round(diffDays / 30);
      return { days: diffDays, months };
    }
    return null;
  };

  const duration = calculateTreatmentDuration();

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Treatment Schedule</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Start Date
            </label>
            <p className="text-base font-semibold text-foreground">
              {plan.start_date ? formatDate(plan.start_date) : "Not set"}
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              End Date
            </label>
            <p className="text-base font-semibold text-foreground">
              {plan.end_date ? formatDate(plan.end_date) : "Not set"}
            </p>
          </div>
          {duration && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Treatment Duration
              </label>
              <div className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-1 rounded text-sm">
                <Info className="h-3 w-3" />
                {duration.days} days (~{duration.months} months)
              </div>
            </div>
          )}
          {plan.regimen_duration_days && (
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Recommended Duration
              </label>
              <p className="text-sm text-muted-foreground">
                {plan.regimen_duration_days} days (~
                {Math.round(plan.regimen_duration_days / 30)} months)
              </p>
            </div>
          )}
          <Separator />
          <div>
            <label className="text-sm font-medium text-muted-foreground">
              Plan Created
            </label>
            <p className="text-sm text-muted-foreground">
              {plan.created_at ? formatDate(plan.created_at) : "N/A"}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

// Ultra-fast date conversion
const toDateOrNull = (dateInput: any): Date | null => {
  if (!dateInput) return null;
  if (dateInput instanceof Timestamp) return dateInput.toDate();
  if (typeof dateInput === "string") {
    const parsedDate = new Date(dateInput);
    return isNaN(parsedDate.getTime()) ? null : parsedDate;
  }
  if (dateInput instanceof Date && !isNaN(dateInput.getTime()))
    return dateInput;
  return null;
};

// Ultra-fast progress calculation
const calculateProgress = (
  startDate: Date | null,
  endDate: Date | null,
  status: string
) => {
  if (!startDate || !endDate || startDate >= endDate) {
    return ["completed", "failed", "abandoned"].includes(status.toLowerCase())
      ? { progress: 100, daysRemaining: 0, duration: 0 }
      : { progress: 0, daysRemaining: 0, duration: 0 };
  }

  const durationMs = endDate.getTime() - startDate.getTime();
  const duration = Math.ceil(durationMs / (1000 * 60 * 60 * 24));
  const today = new Date();
  const remainingMs = endDate.getTime() - today.getTime();
  const daysRemaining = Math.max(
    0,
    Math.ceil(remainingMs / (1000 * 60 * 60 * 24))
  );
  const elapsedMs = today.getTime() - startDate.getTime();
  const elapsedDays = Math.max(0, Math.ceil(elapsedMs / (1000 * 60 * 60 * 24)));
  const progress =
    duration > 0
      ? Math.min(100, Math.max(0, Math.round((elapsedDays / duration) * 100)))
      : 0;

  return { progress, daysRemaining, duration };
};

// Ultra-fast concurrent data fetching with comprehensive field extraction
const enrichTreatmentPlan = async (
  rawPlan: TreatmentPlan
): Promise<TreatmentPlanView> => {
  const jsStartDate = toDateOrNull(rawPlan.start_date);
  const jsEndDate = toDateOrNull(rawPlan.end_date);
  const jsCreatedAt = toDateOrNull(rawPlan.created_at);

  // Concurrent data fetching - all operations run in parallel
  const [patientResult, regimenResult, healthcareWorkerResult] =
    await Promise.allSettled([
      rawPlan.patient_ref ? getDoc(rawPlan.patient_ref) : Promise.resolve(null),
      rawPlan.regimen_ref ? getDoc(rawPlan.regimen_ref) : Promise.resolve(null),
      rawPlan.healthcare_worker_ref
        ? getDoc(rawPlan.healthcare_worker_ref)
        : Promise.resolve(null),
    ]);

  // Fast data extraction with minimal processing
  let patientName = rawPlan.tb_code || "Unknown";
  let patientContact = "";
  let patientAge: number | undefined;
  let patientSex = "";
  let patientAddress = "";
  let isPatientDeceased = false;

  if (patientResult.status === "fulfilled" && patientResult.value?.exists()) {
    const patientData = patientResult.value.data();
    isPatientDeceased =
      patientData.date_of_death || patientData.status === "deceased";
    patientContact = patientData.contact_number || "";
    patientSex = patientData.sex || "";

    // Fast user data fetch if needed
    if (patientData.user_ref) {
      try {
        const userDoc = await getDoc(patientData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as any;
          const nameParts = [userData.first_name, userData.last_name].filter(
            Boolean
          );
          patientName = nameParts.length
            ? `${nameParts.join(" ")} (${rawPlan.tb_code})`
            : patientName;
          patientContact = userData.contact_number || patientContact;
          patientSex = userData.sex || patientSex;

          if (userData.birth_date) {
            const birthDate = toDateOrNull(userData.birth_date);
            if (birthDate) {
              patientAge = new Date().getFullYear() - birthDate.getFullYear();
            }
          }

          // Combine address fields: house_no, street, barangay, city, province
          // Check if address fields are nested in userData.address or directly on userData
          const addressFields = userData.address || userData;
          const addressParts = [
            addressFields?.house_no,
            addressFields?.street,
            addressFields?.barangay,
            addressFields?.city,
            addressFields?.province,
          ].filter(Boolean); // Remove empty/null values

          patientAddress =
            addressParts.length > 0 ? addressParts.join(", ") : "";
        }
      } catch {
        // Silent fail for speed
      }
    }
  }

  let regimenName = "Standard Regimen";
  let regimenDescription = "";
  let regimenDurationDays: number | undefined;
  if (regimenResult.status === "fulfilled" && regimenResult.value?.exists()) {
    const regimenData = regimenResult.value.data();
    regimenName = regimenData.name || regimenName;
    regimenDescription = regimenData.description || "";
    regimenDurationDays = regimenData.recommended_duration_days;
  }

  let healthcareWorkerName = "Unknown";
  if (
    healthcareWorkerResult.status === "fulfilled" &&
    healthcareWorkerResult.value?.exists()
  ) {
    const hwData = healthcareWorkerResult.value.data();
    if (hwData?.user_ref) {
      try {
        const userDoc = await getDoc(hwData.user_ref);
        if (userDoc.exists()) {
          const userData = userDoc.data() as any;
          const nameParts = [userData.first_name, userData.last_name].filter(
            Boolean
          );
          healthcareWorkerName = nameParts.join(" ") || healthcareWorkerName;
        }
      } catch {
        // Silent fail for speed
      }
    }
  }

  // Fast progress calculation
  const { progress, daysRemaining, duration } = calculateProgress(
    jsStartDate,
    jsEndDate,
    rawPlan.status
  );

  // Fast dosing and weight band calculation
  let dosingInfo = "";
  let weightBand = "";
  if (rawPlan.current_weight) {
    const weight = rawPlan.current_weight;
    const isAdult = weight >= 30;
    dosingInfo = isAdult
      ? `Adult dosing (${weight}kg)`
      : `Pediatric dosing (${weight}kg)`;

    // Weight band calculation matching the form logic
    if (weight < 30) {
      weightBand = "Pediatric (< 30kg)";
    } else if (weight >= 30 && weight < 60) {
      weightBand = "Adult Light (30-59kg)";
    } else {
      weightBand = "Adult Standard (≥ 60kg)";
    }
  }

  return {
    id: rawPlan.id!,
    patient_ref: rawPlan.patient_ref,
    tb_code: rawPlan.tb_code,
    regimen_ref: rawPlan.regimen_ref,
    prescribed_by: rawPlan.healthcare_worker_ref,
    status: rawPlan.status,
    notes: rawPlan.notes,
    current_weight: rawPlan.current_weight,
    is_adult_dosing: rawPlan.is_adult_dosing,
    start_date: jsStartDate,
    end_date: jsEndDate,
    created_at: jsCreatedAt,

    // Missing fields from form
    prescribed_by_name: (rawPlan as any).prescribed_by_name || "Not specified",
    prescription_proof_url: (rawPlan as any).prescription_proof_url,
    healthcare_worker_ref: rawPlan.healthcare_worker_ref,
    relapse_reference_ref: (rawPlan as any).relapse_reference_ref,

    // Enriched data
    patient_name: patientName,
    patient_contact: patientContact,
    patient_age: patientAge,
    patient_sex: patientSex,
    patient_address: patientAddress,
    regimen_name: regimenName,
    regimen_description: regimenDescription,
    regimen_duration_days: regimenDurationDays,
    healthcare_worker_name: healthcareWorkerName,
    progress,
    days_remaining: daysRemaining,
    duration_days: duration,
    isPatientDeceased,
    dosing_info: dosingInfo,
    weight_band: weightBand,
  };
};

function TreatmentPlanViewPage() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const [enrichedPlan, setEnrichedPlan] = useState<TreatmentPlanView | null>(
    null
  );
  const [isEnriching, setIsEnriching] = useState(false);

  // Ultra-fast query with no caching
  const {
    data: rawPlan,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["treatmentPlan", planId],
    queryFn: () => treatmentPlanService.getTreatmentPlanById(planId!),
    enabled: !!planId,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    retry: 1,
    retryDelay: 100,
  });

  // Memoized navigation handlers
  const handleBack = useCallback(() => navigate(-1), [navigate]);
  const handleViewPatient = useCallback(() => {
    if (enrichedPlan?.patient_ref.id) {
      navigate(`/dashboard/patients/${enrichedPlan.patient_ref.id}`);
    }
  }, [navigate, enrichedPlan?.patient_ref.id]);

  // Ultra-fast enrichment effect
  useEffect(() => {
    if (!rawPlan) {
      setEnrichedPlan(null);
      return;
    }

    let isActive = true;
    setIsEnriching(true);

    // Use requestIdleCallback for non-blocking enrichment
    const enrichData = async () => {
      try {
        const enriched = await enrichTreatmentPlan(rawPlan);
        if (isActive) {
          setEnrichedPlan(enriched);
        }
      } catch (error) {
        console.error("Enrichment error:", error);
        if (isActive) {
          // Fallback with minimal data
          setEnrichedPlan({
            id: rawPlan.id!,
            patient_ref: rawPlan.patient_ref,
            tb_code: rawPlan.tb_code,
            regimen_ref: rawPlan.regimen_ref,
            prescribed_by: rawPlan.healthcare_worker_ref,
            status: rawPlan.status,
            start_date: toDateOrNull(rawPlan.start_date),
            end_date: toDateOrNull(rawPlan.end_date),
            created_at: toDateOrNull(rawPlan.created_at),
            patient_name: rawPlan.tb_code,
            regimen_name: "Standard Regimen",
            prescribed_by_name: "Unknown",
            isPatientDeceased: false,
          });
        }
      } finally {
        if (isActive) {
          setIsEnriching(false);
        }
      }
    };

    if (window.requestIdleCallback) {
      window.requestIdleCallback(() => enrichData());
    } else {
      setTimeout(() => enrichData(), 0);
    }

    return () => {
      isActive = false;
    };
  }, [rawPlan]);

  // Loading state
  if (isLoading || isEnriching) {
    return (
      <div className="container mx-auto p-4 flex justify-center items-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading treatment plan...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="container mx-auto p-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            Could not load treatment plan details.
          </AlertDescription>
        </Alert>
        <Button onClick={handleBack} className="mt-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
      </div>
    );
  }

  // Not found state
  if (!enrichedPlan) {
    return (
      <div className="container mx-auto p-4 text-center">
        <div className="flex flex-col items-center gap-4 py-8">
          <FileText className="h-16 w-16 text-muted-foreground" />
          <div>
            <h2 className="text-xl font-semibold">Treatment Plan Not Found</h2>
            <p className="text-muted-foreground">
              The treatment plan could not be found.
            </p>
          </div>
          <Button onClick={handleBack}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <Separator orientation="vertical" className="h-6" />
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Stethoscope className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Treatment Plan Details</h1>
              <p className="text-sm text-muted-foreground">
                Plan ID: {enrichedPlan.id}
              </p>
            </div>
          </div>
        </div>
        <StatusBadge
          status={enrichedPlan.status}
          isDeceased={enrichedPlan.isPatientDeceased || false}
        />
      </div>

      {/* Patient Deceased Alert */}
      {enrichedPlan.isPatientDeceased &&
        enrichedPlan.status.toLowerCase() === "ongoing" && (
          <Alert variant="destructive" className="border-red-500 bg-red-50">
            <UserX className="h-5 w-5 text-red-700" />
            <AlertTitle className="text-red-700 font-semibold">
              Patient Deceased
            </AlertTitle>
            <AlertDescription className="text-red-600">
              This treatment plan was ongoing, but the patient has been marked
              as deceased.
            </AlertDescription>
          </Alert>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          <PatientInfoCard plan={enrichedPlan} />
          <TreatmentDetailsCard plan={enrichedPlan} />
          {(enrichedPlan.notes || enrichedPlan.relapse_reference_ref) && (
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">
                    Additional Information
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {enrichedPlan.notes && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      Clinical Notes
                    </label>
                    <p className="text-sm whitespace-pre-wrap bg-muted/30 p-3 rounded-lg mt-2">
                      {enrichedPlan.notes}
                    </p>
                  </div>
                )}
                {enrichedPlan.relapse_reference_ref && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">
                      <AlertCircle className="h-3 w-3 inline mr-1" />
                      Relapse Reference
                    </label>
                    <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <p className="text-sm text-amber-700 font-medium">
                        This is a relapse case
                      </p>
                      <p className="text-xs text-amber-600 mt-1">
                        Previous treatment plan:{" "}
                        {enrichedPlan.relapse_reference_ref.id}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() =>
                          navigate(
                            `/dashboard/treatment-plans/${
                              enrichedPlan.relapse_reference_ref!.id
                            }`
                          )
                        }
                      >
                        <Eye className="h-3 w-3 mr-1" />
                        View Previous Plan
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <ProgressCard plan={enrichedPlan} />
          <ScheduleCard plan={enrichedPlan} />
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full justify-start"
                variant="outline"
                onClick={handleViewPatient}
                disabled={!enrichedPlan.patient_ref.id}
              >
                <User className="h-4 w-4 mr-2" />
                View Patient Profile
              </Button>
              <Button
                className="w-full justify-start"
                variant="outline"
                onClick={() => navigate("/dashboard/treatment-plans")}
              >
                <Stethoscope className="h-4 w-4 mr-2" />
                All Treatment Plans
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default TreatmentPlanViewPage;
