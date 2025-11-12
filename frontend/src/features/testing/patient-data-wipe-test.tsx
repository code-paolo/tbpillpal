import React, { useState, useEffect } from "react";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  doc,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { reminderCleanupService } from "../reminders/services/reminder-cleanup-service";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertTriangle,
  Trash2,
  Eye,
  RefreshCw,
  CheckCircle,
  XCircle,
  Users,
  Database,
  FileText,
  Calendar,
  Pill,
  TestTube,
  Weight,
  TrendingUp,
  Clock,
  CheckSquare,
  Square,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { patientServiceRBAC } from "../patient/patient-service-rbac";
import { UserRole } from "../../lib/roles";
import { useAuthorization } from "../../lib/rbac";
import { Patient } from "../patient/patient-types";
import { useToast } from "@/components/ui/use-toast";

interface TreatmentPlan {
  id: string;
  tb_code: string;
  status: string;
  start_date: any;
  end_date?: any;
}

// Add interface for data type selection
interface DataTypeSelection {
  coreData: boolean; // Combined: treatmentPlans, treatmentPhases, reminders, medicationIntakes, monthlyCheckups
  labResults: boolean;
  patientWeights: boolean;
  treatmentProgress: boolean;
}

interface WipeResult {
  success: boolean;
  deletedCounts: {
    treatmentPlans: number;
    treatmentPhases: number;
    reminders: number;
    medicationIntakes: number;
    monthlyCheckups: number;
    labResults: number;
    patientWeights: number;
    treatmentProgress: number;
  };
  errors: string[];
}

// Define data type configurations with icons and descriptions
const DATA_TYPE_CONFIG = [
  {
    key: "coreData" as keyof DataTypeSelection,
    label: "Core Treatment Data",
    description:
      "Treatment plans, phases, reminders, medication intakes, and monthly checkups (all work together)",
    icon: FileText,
    color: "text-blue-600",
    critical: true,
    subTypes: [
      { label: "Treatment Plans", icon: FileText },
      { label: "Treatment Phases", icon: Calendar },
      { label: "Reminders", icon: Clock },
      { label: "Medication Intakes", icon: Pill },
      { label: "Monthly Checkups", icon: Calendar },
    ],
  },
  {
    key: "labResults" as keyof DataTypeSelection,
    label: "Lab Results",
    description: "Laboratory test results (independent)",
    icon: TestTube,
    color: "text-red-600",
    critical: false,
  },
  {
    key: "patientWeights" as keyof DataTypeSelection,
    label: "Patient Weights",
    description: "Weight measurement records (independent)",
    icon: Weight,
    color: "text-orange-600",
    critical: false,
  },
  {
    key: "treatmentProgress" as keyof DataTypeSelection,
    label: "Treatment Progress",
    description: "Progress tracking entries (independent)",
    icon: TrendingUp,
    color: "text-emerald-600",
    critical: false,
  },
];

// Update or add interface for wipePatientTreatmentData parameters
interface WipePatientDataParams {
  patientRef: DocumentReference;
  tbCode?: string;
  dryRun?: boolean;
  selectedDataTypes?: any;
  deleteOrphanedData?: boolean;
}

export function PatientDataWipeTest() {
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [selectedTbCode, setSelectedTbCode] = useState<string>("all");
  const [treatmentPlans, setTreatmentPlans] = useState<TreatmentPlan[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  const [wipeResult, setWipeResult] = useState<WipeResult | null>(null);
  const [confirmationText, setConfirmationText] = useState("");
  const [deleteOrphanedData, setDeleteOrphanedData] = useState<boolean>(false);

  // Add state for data type selection
  const [selectedDataTypes, setSelectedDataTypes] = useState<DataTypeSelection>(
    {
      coreData: false,
      labResults: false,
      patientWeights: false,
      treatmentProgress: false,
    }
  );

  const { user } = useAuth();
  const { canAccess: canListPatients } = useAuthorization("patient", "list");
  const { toast } = useToast();

  // Data fetching with React Query - same pattern as patients-selection-page.tsx
  const {
    data: patients,
    isLoading: isLoadingPatients,
    refetch,
    isError,
    error: queryError,
  } = useQuery({
    queryKey: ["patients"],
    queryFn: () => {
      if (!user?.uid || !user?.userType) {
        return [];
      }
      return patientServiceRBAC.getPatients(
        user.uid,
        user.userType as UserRole
      );
    },
    enabled: !!user && canListPatients,
  });

  // Handle query errors similar to patients-selection-page.tsx
  useEffect(() => {
    if (isError && queryError) {
      console.error("Error fetching patients:", queryError);
      toast({
        title: "Error",
        description: "Failed to load patients. Please try again later.",
        variant: "destructive",
      });
    }
  }, [isError, queryError, toast]);

  // Load treatment plans when patient is selected
  useEffect(() => {
    if (selectedPatientId) {
      loadTreatmentPlans(selectedPatientId);
    } else {
      setTreatmentPlans([]);
      setSelectedTbCode("all");
    }
  }, [selectedPatientId]);

  const loadTreatmentPlans = async (patientId: string) => {
    try {
      const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
      const treatmentPlansQuery = query(
        collection(db, COLLECTIONS.TREATMENT_PLAN),
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc")
      );

      const treatmentPlansSnap = await getDocs(treatmentPlansQuery);
      const plans = treatmentPlansSnap.docs.map((doc) => ({
        id: doc.id,
        tb_code: doc.data().tb_code,
        status: doc.data().status,
        start_date: doc.data().start_date,
        end_date: doc.data().end_date,
      }));

      setTreatmentPlans(plans);
    } catch (error) {
      console.error("Error loading treatment plans:", error);
    }
  };

  // Helper functions for data type selection
  const handleDataTypeToggle = (dataType: keyof DataTypeSelection) => {
    setSelectedDataTypes((prev) => ({
      ...prev,
      [dataType]: !prev[dataType],
    }));
  };

  const selectAllDataTypes = () => {
    const allSelected = Object.keys(selectedDataTypes).reduce(
      (acc, key) => ({
        ...acc,
        [key]: true,
      }),
      {} as DataTypeSelection
    );
    setSelectedDataTypes(allSelected);
  };

  const deselectAllDataTypes = () => {
    const allDeselected = Object.keys(selectedDataTypes).reduce(
      (acc, key) => ({
        ...acc,
        [key]: false,
      }),
      {} as DataTypeSelection
    );
    setSelectedDataTypes(allDeselected);
  };

  const getSelectedDataTypeCount = () => {
    return Object.values(selectedDataTypes).filter(Boolean).length;
  };

  // Convert the new selection format to the service format
  const convertToServiceFormat = () => {
    return {
      treatmentPlans: selectedDataTypes.coreData,
      treatmentPhases: selectedDataTypes.coreData,
      reminders: selectedDataTypes.coreData,
      medicationIntakes: selectedDataTypes.coreData,
      monthlyCheckups: selectedDataTypes.coreData,
      labResults: selectedDataTypes.labResults,
      patientWeights: selectedDataTypes.patientWeights,
      treatmentProgress: selectedDataTypes.treatmentProgress,
    };
  };

  const selectedPatient = patients?.find((p) => p.id === selectedPatientId);
  const canExecute =
    (selectedPatientId || deleteOrphanedData) &&
    getSelectedDataTypeCount() > 0 &&
    (!dryRun ? confirmationText.trim() === "DELETE ALL DATA" : true);

  const executeWipe = async () => {
    if (!selectedPatientId && !deleteOrphanedData) return;

    // Check if any data types are selected
    if (getSelectedDataTypeCount() === 0) {
      toast({
        title: "No Data Types Selected",
        description: "Please select at least one data type to delete.",
        variant: "destructive",
      });
      return;
    }

    // Require confirmation for actual wipes
    if (!dryRun && confirmationText.trim() !== "DELETE ALL DATA") {
      alert(
        'Please type "DELETE ALL DATA" in the confirmation field to proceed with actual deletion.'
      );
      return;
    }

    setIsLoading(true);
    setWipeResult(null);

    try {
      // Create a special dummy reference for orphaned data mode
      // This avoids the null.id error in the service
      let patientRef;

      if (selectedPatientId) {
        patientRef = doc(db, COLLECTIONS.PATIENTS, selectedPatientId);
      } else if (deleteOrphanedData) {
        // Use a special document ID that won't match any real patient
        // The service should check this ID to know we're looking for orphaned data
        patientRef = doc(db, COLLECTIONS.PATIENTS, "ORPHANED_DATA_MODE");
      } else {
        throw new Error(
          "Either a patient or orphaned data mode must be selected"
        );
      }

      const params: WipePatientDataParams = {
        patientRef,
        tbCode: selectedTbCode === "all" ? undefined : selectedTbCode,
        dryRun,
        selectedDataTypes: convertToServiceFormat(),
        deleteOrphanedData,
      };

      const result = await reminderCleanupService.wipePatientTreatmentData(
        params
      );

      setWipeResult(result);

      // Reload treatment plans after wipe if we had a selected patient
      if (!dryRun && result.success && selectedPatientId) {
        await loadTreatmentPlans(selectedPatientId);
      }
    } catch (error) {
      console.error("Error executing wipe:", error);
      setWipeResult({
        success: false,
        deletedCounts: {
          treatmentPlans: 0,
          treatmentPhases: 0,
          reminders: 0,
          medicationIntakes: 0,
          monthlyCheckups: 0,
          labResults: 0,
          patientWeights: 0,
          treatmentProgress: 0,
        },
        errors: [error.message || "Unknown error occurred"],
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Loading state
  if (isLoadingPatients) {
    return (
      <div className="flex justify-center items-center p-8 h-[70vh]">
        <div className="text-center">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
            <RefreshCw className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
          </div>
          <h3 className="text-lg font-medium mb-2">Loading patients</h3>
          <p className="text-muted-foreground">
            Please wait while we retrieve patient data...
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (isError && !patients) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-red-800">
              <AlertTriangle className="h-6 w-6" />
              ⚠️ DANGER: Patient Treatment Data Wipe Tool
            </CardTitle>
            <CardDescription className="text-red-700">
              This tool completely deletes ALL treatment-related data for a
              patient. Use only for testing purposes. This action cannot be
              undone.
            </CardDescription>
          </CardHeader>
        </Card>

        <div className="p-8 border border-red-300 bg-red-50/50 rounded-md flex flex-col items-center">
          <h2 className="text-xl font-semibold text-red-700 mb-2">
            Error Loading Patients
          </h2>
          <p className="text-center text-muted-foreground mb-4">
            We encountered an issue retrieving patient data. Please try again.
          </p>
          <Button onClick={() => refetch()} className="mt-2" variant="outline">
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-3 text-red-800">
            <AlertTriangle className="h-6 w-6" />
            ⚠️ DANGER: Patient Treatment Data Wipe Tool
          </CardTitle>
          <CardDescription className="text-red-700">
            This tool completely deletes ALL treatment-related data for a
            patient. Use only for testing purposes. This action cannot be
            undone.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Patient Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Patient Selection
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="patient-select">Select Patient</Label>
              <Select
                value={selectedPatientId}
                onValueChange={setSelectedPatientId}
                disabled={
                  isLoadingPatients || !patients || patients.length === 0
                }
              >
                <SelectTrigger id="patient-select">
                  <SelectValue
                    placeholder={
                      isLoadingPatients
                        ? "Loading patients..."
                        : !patients || patients.length === 0
                        ? "No patients available"
                        : "Choose a patient"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {patients && patients.length > 0 ? (
                    patients.map((patient) => (
                      <SelectItem key={patient.id} value={patient.id}>
                        {patient.last_name}, {patient.first_name}
                        {patient.tb_code && (
                          <span className="ml-2 text-xs text-gray-500">
                            ({patient.tb_code})
                          </span>
                        )}
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="no-patients" disabled>
                      No patients available
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="tb-code-select">TB Code (Optional)</Label>
              <Select
                value={selectedTbCode}
                onValueChange={setSelectedTbCode}
                disabled={!selectedPatientId || treatmentPlans.length === 0}
              >
                <SelectTrigger id="tb-code-select">
                  <SelectValue placeholder="All TB codes (leave empty)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All TB codes</SelectItem>
                  {treatmentPlans.map((plan) => (
                    <SelectItem
                      key={`${plan.id}-${plan.tb_code}`}
                      value={plan.tb_code}
                    >
                      {plan.tb_code}
                      <Badge
                        variant={
                          plan.status === "Ongoing" ? "default" : "secondary"
                        }
                        className="ml-2 text-xs"
                      >
                        {plan.status}
                      </Badge>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {selectedPatient && (
            <Alert>
              <AlertDescription>
                <strong>Selected Patient:</strong> {selectedPatient.first_name}{" "}
                {selectedPatient.last_name}
                {selectedPatient.contact_number && (
                  <span className="ml-2">
                    ({selectedPatient.contact_number})
                  </span>
                )}
                <br />
                <strong>Treatment Plans:</strong> {treatmentPlans.length}{" "}
                plan(s)
                {selectedTbCode && selectedTbCode !== "all" && (
                  <>
                    <br />
                    <strong>Scope:</strong> Only TB Code "{selectedTbCode}"
                  </>
                )}
              </AlertDescription>
            </Alert>
          )}{" "}
        </CardContent>
      </Card>

      {/* Orphaned Data Option */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Orphaned Data
          </CardTitle>
          <CardDescription>
            Delete data that has no associated patient reference
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="orphaned-data"
              checked={deleteOrphanedData}
              onCheckedChange={(checked) => {
                setDeleteOrphanedData(checked === true);
                // Deselect patient when orphaned data mode is selected
                if (checked === true) {
                  setSelectedPatientId("");
                }
              }}
            />
            <Label htmlFor="orphaned-data" className="font-medium">
              Delete orphaned data (data with no associated patient)
            </Label>
          </div>
          {deleteOrphanedData && (
            <Alert className="mt-4 border-orange-300 bg-orange-50">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-orange-800">
                <strong>Warning:</strong> This will find and delete all
                treatment data that does not have a valid patient reference. You
                still need to select which data types to include below.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Data Type Selection - Only show when a patient is selected or deleteOrphanedData is true */}
      {(selectedPatientId || deleteOrphanedData) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckSquare className="h-5 w-5" />
              Select Data Types to Delete
            </CardTitle>
            <CardDescription>
              Choose which types of data you want to delete. You can select
              multiple types. Selected: {getSelectedDataTypeCount()} of{" "}
              {DATA_TYPE_CONFIG.length}
              {deleteOrphanedData && (
                <span className="block mt-1 text-orange-600 font-medium">
                  Orphaned data mode: Will only delete data with no valid
                  patient reference
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Select All / Deselect All Buttons */}
            <div className="flex gap-2 pb-4 border-b">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={selectAllDataTypes}
                className="flex items-center gap-2"
              >
                <CheckSquare className="h-4 w-4" />
                Select All
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={deselectAllDataTypes}
                className="flex items-center gap-2"
              >
                <Square className="h-4 w-4" />
                Deselect All
              </Button>
              <div className="ml-auto text-sm text-muted-foreground flex items-center">
                {getSelectedDataTypeCount() > 0 && (
                  <span className="text-orange-600 font-medium">
                    {getSelectedDataTypeCount()} data type
                    {getSelectedDataTypeCount() !== 1 ? "s" : ""} selected for
                    deletion
                  </span>
                )}
              </div>
            </div>
            {/* Data Type Checkboxes Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {DATA_TYPE_CONFIG.map((dataType) => {
                const IconComponent = dataType.icon;
                const isSelected = selectedDataTypes[dataType.key];

                return (
                  <div
                    key={dataType.key}
                    className={`
                    p-4 border rounded-lg cursor-pointer transition-all
                    ${
                      isSelected
                        ? "border-red-300 bg-red-50 shadow-sm"
                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                    }
                    ${dataType.critical ? "ring-1 ring-orange-200" : ""}
                    ${dataType.key === "coreData" ? "md:col-span-2" : ""}
                  `}
                    onClick={() => handleDataTypeToggle(dataType.key)}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        checked={isSelected}
                        onChange={() => handleDataTypeToggle(dataType.key)}
                        className="mt-1"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <IconComponent
                            className={`h-5 w-5 ${dataType.color}`}
                          />
                          <span
                            className={`font-semibold text-base ${
                              isSelected ? "text-red-800" : "text-gray-900"
                            }`}
                          >
                            {dataType.label}
                          </span>
                          {dataType.critical && (
                            <Badge
                              variant="destructive"
                              className="text-xs px-2 py-0"
                            >
                              Critical
                            </Badge>
                          )}
                        </div>
                        <p
                          className={`text-sm leading-relaxed mb-3 ${
                            isSelected ? "text-red-600" : "text-gray-600"
                          }`}
                        >
                          {dataType.description}
                        </p>

                        {/* Show sub-types for core data */}
                        {dataType.subTypes && (
                          <div className="space-y-2">
                            <div className="text-xs font-medium text-gray-700 uppercase tracking-wide">
                              Includes:
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {dataType.subTypes.map((subType, index) => {
                                const SubIcon = subType.icon;
                                return (
                                  <div
                                    key={index}
                                    className={`flex items-center gap-2 text-xs p-2 rounded border ${
                                      isSelected
                                        ? "bg-red-100 border-red-200 text-red-700"
                                        : "bg-gray-50 border-gray-200 text-gray-600"
                                    }`}
                                  >
                                    <SubIcon className="h-3 w-3" />
                                    <span>{subType.label}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Critical Data Warning */}
            {selectedDataTypes.coreData && (
              <Alert className="border-orange-300 bg-orange-50">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-orange-800">
                  <strong>Core Treatment Data Selected:</strong> You have
                  selected the complete treatment workflow. This includes all
                  treatment plans, phases, reminders, medication intakes, and
                  monthly checkups. Deleting this will remove the entire
                  treatment structure and all related tracking data.
                </AlertDescription>
              </Alert>
            )}
            {/* No Selection Warning */}
            {getSelectedDataTypeCount() === 0 && (
              <Alert className="border-blue-300 bg-blue-50">
                <AlertDescription className="text-blue-800">
                  <strong>No Data Types Selected:</strong> Please select at
                  least one data type to delete before proceeding.
                </AlertDescription>
              </Alert>
            )}
            {/* Selection Summary */}
            {getSelectedDataTypeCount() > 0 && (
              <Alert className="border-gray-300 bg-gray-50">
                <AlertDescription className="text-gray-800">
                  <strong>Selection Summary:</strong> You have selected{" "}
                  {getSelectedDataTypeCount()} data type
                  {getSelectedDataTypeCount() !== 1 ? "s" : ""} for deletion.
                  {selectedDataTypes.coreData && (
                    <span className="block mt-1 text-sm">
                      • Core Treatment Data (5 sub-types: Plans, Phases,
                      Reminders, Medication Intakes, Monthly Checkups)
                    </span>
                  )}
                  {selectedDataTypes.labResults && (
                    <span className="block mt-1 text-sm">• Lab Results</span>
                  )}
                  {selectedDataTypes.patientWeights && (
                    <span className="block mt-1 text-sm">
                      • Patient Weights
                    </span>
                  )}
                  {selectedDataTypes.treatmentProgress && (
                    <span className="block mt-1 text-sm">
                      • Treatment Progress
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}{" "}
          </CardContent>
        </Card>
      )}

      {/* Wipe Configuration - Only show when a patient is selected or orphaned data mode is enabled */}
      {(selectedPatientId || deleteOrphanedData) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Wipe Configuration
            </CardTitle>
            {deleteOrphanedData && (
              <CardDescription className="font-medium text-orange-700">
                Orphaned Data Mode: Will find and delete data with no valid
                patient reference
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="dry-run"
                checked={dryRun}
                onCheckedChange={(checked) => setDryRun(checked === true)}
              />
              <Label htmlFor="dry-run" className="font-medium">
                Dry Run Mode (Preview only - no actual deletion)
              </Label>
            </div>

            {!dryRun && (
              <div className="space-y-2">
                <Label
                  htmlFor="confirmation"
                  className="font-medium text-red-700"
                >
                  Confirmation Required - Type "DELETE ALL DATA" to proceed:
                </Label>
                <Input
                  id="confirmation"
                  type="text"
                  placeholder="Type exactly: DELETE ALL DATA"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  className="border-red-300 focus:border-red-500"
                />
                {/* Debug info to help troubleshoot */}
                <div className="text-xs text-gray-600 space-y-1">
                  <div>Debug Info:</div>
                  <div>
                    • Patient selected: {selectedPatientId ? "✅" : "❌"}
                  </div>
                  <div>
                    • Data types selected:{" "}
                    {getSelectedDataTypeCount() > 0 ? "✅" : "❌"} (
                    {getSelectedDataTypeCount()})
                  </div>
                  <div>
                    • Dry run mode: {dryRun ? "✅ (enabled)" : "❌ (disabled)"}
                  </div>
                  <div>
                    • Confirmation text: "{confirmationText}" (length:{" "}
                    {confirmationText.length})
                  </div>
                  <div>
                    • Text matches:{" "}
                    {confirmationText.trim() === "DELETE ALL DATA"
                      ? "✅"
                      : "❌"}
                  </div>
                  <div>
                    • Button enabled: {canExecute && !isLoading ? "✅" : "❌"}
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <Button
                onClick={executeWipe}
                disabled={!canExecute || isLoading}
                variant={dryRun ? "outline" : "destructive"}
                className="flex items-center gap-2"
              >
                {isLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : dryRun ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {isLoading
                  ? "Processing..."
                  : dryRun
                  ? `Preview Deletion (${getSelectedDataTypeCount()} types)`
                  : `Execute Deletion (${getSelectedDataTypeCount()} types)`}
              </Button>
              <Button
                onClick={() => {
                  setWipeResult(null);
                  setConfirmationText("");
                }}
                variant="outline"
                disabled={isLoading}
              >
                Clear Results
              </Button>{" "}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {wipeResult && (
        <Card
          className={
            wipeResult.success
              ? "border-green-200 bg-green-50"
              : "border-red-200 bg-red-50"
          }
        >
          <CardHeader>
            <CardTitle
              className={`flex items-center gap-2 ${
                wipeResult.success ? "text-green-800" : "text-red-800"
              }`}
            >
              {wipeResult.success ? (
                <CheckCircle className="h-5 w-5" />
              ) : (
                <XCircle className="h-5 w-5" />
              )}
              {dryRun ? "Preview Results" : "Execution Results"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Core Data Results (Special handling for the grouped data) */}
            {selectedDataTypes.coreData && (
              <div className="mb-6">
                <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  Core Treatment Data Results
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {[
                    {
                      key: "treatmentPlans",
                      label: "Treatment Plans",
                      icon: FileText,
                      color: "text-blue-600",
                    },
                    {
                      key: "treatmentPhases",
                      label: "Treatment Phases",
                      icon: Calendar,
                      color: "text-green-600",
                    },
                    {
                      key: "reminders",
                      label: "Reminders",
                      icon: Clock,
                      color: "text-yellow-600",
                    },
                    {
                      key: "medicationIntakes",
                      label: "Medication Intakes",
                      icon: Pill,
                      color: "text-purple-600",
                    },
                    {
                      key: "monthlyCheckups",
                      label: "Monthly Checkups",
                      icon: Calendar,
                      color: "text-indigo-600",
                    },
                  ].map(({ key, label, icon: IconComponent, color }) => {
                    const count =
                      wipeResult.deletedCounts[
                        key as keyof typeof wipeResult.deletedCounts
                      ];
                    return (
                      <div
                        key={key}
                        className="text-center p-3 rounded-lg border bg-red-50 border-red-200"
                      >
                        <div className="flex items-center justify-center gap-2 mb-1">
                          <IconComponent className={`h-4 w-4 ${color}`} />
                          <div className="text-lg font-bold text-red-800">
                            {count}
                          </div>
                        </div>
                        <div className="text-xs text-gray-600">{label}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Independent Data Results */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              {[
                {
                  key: "labResults",
                  label: "Lab Results",
                  icon: TestTube,
                  color: "text-red-600",
                  selected: selectedDataTypes.labResults,
                },
                {
                  key: "patientWeights",
                  label: "Patient Weights",
                  icon: Weight,
                  color: "text-orange-600",
                  selected: selectedDataTypes.patientWeights,
                },
                {
                  key: "treatmentProgress",
                  label: "Treatment Progress",
                  icon: TrendingUp,
                  color: "text-emerald-600",
                  selected: selectedDataTypes.treatmentProgress,
                },
              ].map(({ key, label, icon: IconComponent, color, selected }) => {
                const count =
                  wipeResult.deletedCounts[
                    key as keyof typeof wipeResult.deletedCounts
                  ];

                return (
                  <div
                    key={key}
                    className={`text-center p-3 rounded-lg border ${
                      selected && count > 0
                        ? "bg-red-50 border-red-200"
                        : count > 0
                        ? "bg-blue-50 border-blue-200"
                        : "bg-white border-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <IconComponent className={`h-4 w-4 ${color}`} />
                      <div
                        className={`text-xl font-bold ${
                          selected && count > 0
                            ? "text-red-800"
                            : "text-gray-800"
                        }`}
                      >
                        {count}
                      </div>
                    </div>
                    <div className="text-xs text-gray-600">{label}</div>
                    {!selected && count > 0 && (
                      <div className="text-xs text-blue-600 mt-1">
                        (Not selected)
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {wipeResult.errors.length > 0 && (
              <Alert className="border-red-300 bg-red-50">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  <strong>Errors:</strong>
                  <ul className="list-disc list-inside mt-1">
                    {wipeResult.errors.map((error, index) => (
                      <li key={index} className="text-red-700">
                        {error}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {dryRun && wipeResult.success && (
              <Alert className="border-blue-300 bg-blue-50">
                <AlertDescription>
                  <strong>Preview Complete:</strong> This was a dry run. No data
                  was actually deleted. Turn off "Dry Run Mode" and confirm to
                  execute the actual deletion for the selected data types.
                </AlertDescription>
              </Alert>
            )}

            {!dryRun && wipeResult.success && (
              <Alert className="border-green-300 bg-green-50">
                <AlertDescription>
                  <strong>Deletion Complete:</strong> Selected treatment data (
                  {getSelectedDataTypeCount()} data type
                  {getSelectedDataTypeCount() !== 1 ? "s" : ""}) has been
                  permanently deleted.
                  {deleteOrphanedData && (
                    <span className="block mt-1 text-sm font-medium">
                      Orphaned data mode: Only deleted data with no valid
                      patient reference.
                    </span>
                  )}
                  {selectedDataTypes.coreData && (
                    <span className="block mt-1 text-sm">
                      The entire treatment workflow has been removed, including
                      all plans, phases, reminders, intakes, and checkups.
                    </span>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
