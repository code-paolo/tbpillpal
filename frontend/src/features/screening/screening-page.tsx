import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  getDocs,
  query,
  where,
  getDoc,
  doc,
  orderBy,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ScreeningForm } from "./components/screening-form";
import { screeningService, ScreeningRecord } from "./screening-service";
import { useToast } from "@/components/ui/use-toast";
import { User } from "@/features/patient/patient-schema";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Skull,
  Filter as FilterIcon,
  Printer,
  Users,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Search } from "lucide-react";

export function ScreeningPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [patients, setPatients] = useState<any[]>([]);
  const [filteredPatients, setFilteredPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [hasExistingScreening, setHasExistingScreening] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);

  // Actual filter states
  const [screeningStatusFilter, setScreeningStatusFilter] = useState("all");
  const [vitalStatusFilter, setVitalStatusFilter] = useState("all");

  // Temporary states for dialog selections
  const [tempScreeningStatusFilter, setTempScreeningStatusFilter] =
    useState("all");
  const [tempVitalStatusFilter, setTempVitalStatusFilter] = useState("all");

  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);

  const navigate = useNavigate();
  const { toast } = useToast();
  const [existingScreeningId, setExistingScreeningId] = useState("");

  // State for patient treatment status
  const [patientTreatmentStatus, setPatientTreatmentStatus] = useState<
    string | null
  >(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);

  // Function to open dialog and set initial temporary states
  const handleOpenFilterDialog = () => {
    setTempScreeningStatusFilter(screeningStatusFilter);
    setTempVitalStatusFilter(vitalStatusFilter);
    setIsFilterDialogOpen(true);
  };

  // Function to apply filters from dialog
  const handleApplyFilters = () => {
    setScreeningStatusFilter(tempScreeningStatusFilter);
    setVitalStatusFilter(tempVitalStatusFilter);
    setIsFilterDialogOpen(false);
  };

  // Function to clear filters
  const handleClearFilters = () => {
    setTempScreeningStatusFilter("all");
    setTempVitalStatusFilter("all");
    // Optionally apply immediately or wait for user to click "Apply"
    setScreeningStatusFilter("all");
    setVitalStatusFilter("all");
    setIsFilterDialogOpen(false); // Or keep open if apply is separate
  };

  // Function to reset form for new screening
  const handleResetForNewScreening = () => {
    setSelectedPatient(null);
    setHasExistingScreening(false);
    setExistingScreeningId("");
    setPatientTreatmentStatus(null);
    setIsPatientDeceased(false);
    toast({
      title: "Form Reset",
      description: "Ready for a new screening. Please select a patient.",
      variant: "default",
    });
  };

  // Fetch patients on component mount
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        setIsLoading(true);
        const patientsQuery = query(collection(db, "patients"));
        const querySnapshot = await getDocs(patientsQuery);

        if (querySnapshot.empty) {
          toast({
            title: "No patients found",
            description:
              "Please register a patient first before proceeding with screening.",
            variant: "destructive",
          });
          return;
        }

        const patientData = await Promise.all(
          querySnapshot.docs.map(async (patientDoc) => {
            const data = patientDoc.data();
            // Get user data
            const userRef = data.user_ref;
            if (!userRef) return null;

            try {
              const userDoc = await getDoc(userRef);
              if (!userDoc.exists()) return null;

              const userData = userDoc.data() as User;

              // Check for existing screening for this patient
              const screeningQuery = query(
                collection(db, "screening"),
                where("patient_ref", "==", patientDoc.ref)
              );
              const screeningSnapshot = await getDocs(screeningQuery);
              const hasScreening = !screeningSnapshot.empty;
              const isDeceased = data.status === "deceased";

              return {
                id: patientDoc.id,
                tb_code: data.tb_code,
                name: `${userData.first_name || ""} ${
                  userData.last_name || ""
                } (${data.tb_code})`,
                status: data.status,
                isDeceased,
                hasScreening,
                ...data,
              };
            } catch (err) {
              console.error(
                `Error fetching user/screening data for patient ${patientDoc.id}:`,
                err
              );
              return null;
            }
          })
        );

        const validPatients = patientData.filter((p) => p !== null);
        setPatients(validPatients);
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          title: "Error",
          description: "Failed to fetch patient data.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchPatients();
  }, [toast]);

  // Filter patients based on search term and active filters
  useEffect(() => {
    let results = patients;

    if (searchTerm) {
      results = results.filter(
        (patient) =>
          patient.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          patient.tb_code.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply new screening status filter
    if (screeningStatusFilter === "screened") {
      results = results.filter((patient) => patient.hasScreening);
    } else if (screeningStatusFilter === "not_screened") {
      results = results.filter((patient) => !patient.hasScreening);
    }

    // Apply new vital status filter
    if (vitalStatusFilter === "living") {
      results = results.filter((patient) => !patient.isDeceased);
    } else if (vitalStatusFilter === "deceased") {
      results = results.filter((patient) => patient.isDeceased);
    }

    setFilteredPatients(results);
  }, [patients, searchTerm, screeningStatusFilter, vitalStatusFilter]);

  // Check if patient already has a screening and fetch treatment status
  useEffect(() => {
    const fetchDataForSelectedPatient = async () => {
      if (!selectedPatient) {
        setHasExistingScreening(false);
        setExistingScreeningId("");
        setPatientTreatmentStatus(null);
        setIsPatientDeceased(false);
        return;
      }

      setIsLoading(true);
      try {
        const patientRef = doc(db, "patients", selectedPatient);
        const patientSnap = await getDoc(patientRef);

        if (patientSnap.exists()) {
          const patientRecord = patientSnap.data();
          // Directly check patient status for deceased
          if (patientRecord.status === "deceased") {
            setIsPatientDeceased(true);
            setPatientTreatmentStatus("Deceased");
            toast({
              title: "Patient Deceased",
              description:
                "This patient is marked as deceased. Screening is not permitted.",
              variant: "default",
              duration: 7000,
            });
          } else {
            setIsPatientDeceased(false);
            // If not deceased, check treatment plan status as before
            const planQuery = query(
              collection(db, "treatment_plan"),
              where("patient_ref", "==", patientRef),
              orderBy("created_at", "desc"),
              limit(1)
            );
            const planSnapshot = await getDocs(planQuery);
            if (!planSnapshot.empty) {
              const latestPlan = planSnapshot.docs[0].data();
              setPatientTreatmentStatus(latestPlan.status as string);
            } else {
              setPatientTreatmentStatus("No Plan");
            }
          }
        } else {
          // Patient not found
          setPatientTreatmentStatus("Patient Not Found");
          setIsPatientDeceased(false);
        }

        // Check existing screening (can proceed regardless of deceased status for info purposes)
        const screeningQuery = query(
          collection(db, "screening"),
          where("patient_ref", "==", patientRef)
        );
        const screeningSnapshot = await getDocs(screeningQuery);
        setHasExistingScreening(!screeningSnapshot.empty);
        if (!screeningSnapshot.empty) {
          setExistingScreeningId(screeningSnapshot.docs[0].id);
        } else {
          setExistingScreeningId("");
        }
      } catch (error) {
        console.error("Error fetching data for selected patient:", error);
        setHasExistingScreening(false);
        setExistingScreeningId("");
        setPatientTreatmentStatus("Error");
        setIsPatientDeceased(false);
        toast({
          title: "Error",
          description: "Failed to fetch patient details.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchDataForSelectedPatient();
  }, [selectedPatient, toast]);

  const handleSubmit = async (
    data: Omit<ScreeningRecord, "created_at" | "updated_at">,
    isUpdate: boolean = false,
    existingDocId: string = ""
  ) => {
    if (!selectedPatient) {
      toast({
        title: "No patient selected",
        description:
          "Please select a patient before submitting screening information.",
        variant: "destructive",
      });
      return;
    }

    // Service-level check reminder (actual implementation in service file)
    // if (isPatientDeceased) { /* screeningService.createScreening should check this */ }

    try {
      setIsSubmitting(true);
      // Get TB code for the selected patient
      const patient = patients.find((p) => p.id === selectedPatient);

      if (!patient) {
        toast({
          title: "Invalid patient",
          description: "The selected patient information is invalid.",
          variant: "destructive",
        });
        return;
      }

      // Use the document ID passed from the form if provided, otherwise use the one detected earlier
      const documentId = existingDocId || existingScreeningId;
      const shouldUpdate = isUpdate || !!documentId;

      console.log(
        `${shouldUpdate ? "Updating" : "Creating"} screening with data:`,
        {
          ...data,
          patient_ref: doc(db, "patients", selectedPatient),
          tb_code: patient.tb_code,
        }
      );

      if (shouldUpdate) {
        console.log("Using existing document ID:", documentId);
      }

      // Add patient reference and TB code to the data
      const screeningData = {
        ...data,
        patient_ref: doc(db, "patients", selectedPatient),
        tb_code: patient.tb_code,
      };

      console.log("Data before service call:", screeningData);
      console.log("is_presumptive_tb value:", screeningData.is_presumptive_tb);

      const result = await screeningService.createScreening(
        screeningData,
        shouldUpdate,
        documentId
      );

      // Handle the result which can be either a string or an object with id
      const screeningId = typeof result === "string" ? result : result.id;
      console.log(
        `Screening ${shouldUpdate ? "updated" : "created"} with ID:`,
        screeningId
      );

      // Show a simple success toast as backup
      toast({
        title: shouldUpdate ? "Screening Updated" : "Screening Created",
        description: "Operation completed successfully",
        variant: "default",
      });

      // Update the patient list to reflect the new screening status
      setPatients((prevPatients) =>
        prevPatients.map((p) =>
          p.id === selectedPatient ? { ...p, hasScreening: true } : p
        )
      );

      // Update the existing screening status
      setHasExistingScreening(true);
      setExistingScreeningId(screeningId);

      // Optional: Clear the selected patient to force user to select again for new screening
      // setSelectedPatient(null);
    } catch (error: any) {
      console.error(
        `Error ${hasExistingScreening ? "updating" : "creating"} screening:`,
        error
      );
      toast({
        title: "Error",
        description: `Failed to ${
          hasExistingScreening ? "update" : "create"
        } screening record: ${error.message || "Unknown error"}`,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const patientObject = patients.find((p) => p.id === selectedPatient) || null;

  // Add the print function
  const handlePrintScreening = () => {
    // Add print class to body
    document.body.classList.add("print-screening-active");
    setIsPrinting(true);

    // Delay to allow state to update
    setTimeout(() => {
      window.print();
      // Reset after print
      setTimeout(() => {
        document.body.classList.remove("print-screening-active");
        setIsPrinting(false);
      }, 500);
    }, 100);
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-6 sm:py-10 flex justify-center items-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="text-sm sm:text-base text-muted-foreground">
            Loading patient data...
          </span>
        </div>
      </div>
    );
  }

  const activeFilterCount = [screeningStatusFilter, vitalStatusFilter].filter(
    (f) => f !== "all"
  ).length;

  return (
    <div className="container mx-auto py-4 sm:py-6 lg:py-10 px-3 sm:px-4 lg:px-8">
      {/* Mobile-First Responsive Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6 lg:gap-8">
        {/* Left Column - Patient List - Responsive Sidebar */}
        <div className="xl:col-span-1 print-hidden">
          <Card className="shadow-sm border border-border/50 h-full">
            <CardHeader className="border-b space-y-3 sm:space-y-4 p-4 sm:p-6">
              <CardTitle className="text-lg sm:text-xl lg:text-2xl font-semibold">
                Patients
              </CardTitle>

              {/* Enhanced Search and Filter Controls */}
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                <div className="relative flex-grow">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name or TB code"
                    className="pl-10 h-10 sm:h-9 text-sm"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <Dialog
                  open={isFilterDialogOpen}
                  onOpenChange={setIsFilterDialogOpen}
                >
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      onClick={handleOpenFilterDialog}
                      className="relative min-w-[44px] h-10 sm:h-9 px-3"
                      size="sm"
                    >
                      <FilterIcon className="h-4 w-4" />
                      {activeFilterCount > 0 && (
                        <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-medium">
                          {activeFilterCount}
                        </span>
                      )}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="w-[95%] sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle className="text-lg">
                        Filter Patients
                      </DialogTitle>
                      <DialogDescription className="text-sm">
                        Apply filters to narrow down the patient list.
                      </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                      {/* Screening Status Filter */}
                      <div>
                        <Label className="text-sm font-medium">
                          Screening Status
                        </Label>
                        <RadioGroup
                          value={tempScreeningStatusFilter}
                          onValueChange={setTempScreeningStatusFilter}
                          className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3"
                        >
                          {["all", "screened", "not_screened"].map((value) => (
                            <div
                              key={value}
                              className="flex items-center space-x-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                            >
                              <RadioGroupItem
                                value={value}
                                id={`screen-${value}`}
                                className="min-w-[16px]"
                              />
                              <Label
                                htmlFor={`screen-${value}`}
                                className="capitalize cursor-pointer flex-1 text-sm"
                              >
                                {value.replace("_", " ")}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </div>

                      {/* Vital Status Filter */}
                      <div>
                        <Label className="text-sm font-medium">
                          Vital Status
                        </Label>
                        <RadioGroup
                          value={tempVitalStatusFilter}
                          onValueChange={setTempVitalStatusFilter}
                          className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3"
                        >
                          {["all", "living", "deceased"].map((value) => (
                            <div
                              key={value}
                              className="flex items-center space-x-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
                            >
                              <RadioGroupItem
                                value={value}
                                id={`vital-${value}`}
                                className="min-w-[16px]"
                              />
                              <Label
                                htmlFor={`vital-${value}`}
                                className="capitalize cursor-pointer flex-1 text-sm"
                              >
                                {value}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </div>
                    </div>

                    <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:gap-0 sm:justify-between">
                      <Button
                        variant="ghost"
                        onClick={handleClearFilters}
                        className="w-full sm:w-auto order-2 sm:order-1"
                      >
                        Clear All Filters
                      </Button>
                      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto order-1 sm:order-2">
                        <Button
                          variant="outline"
                          onClick={() => setIsFilterDialogOpen(false)}
                          className="w-full sm:w-auto"
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={handleApplyFilters}
                          className="w-full sm:w-auto"
                        >
                          Apply Filters
                        </Button>
                      </div>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredPatients.length > 0 ? (
                <div className="divide-y divide-border">
                  {filteredPatients.map((patient) => (
                    <div
                      key={patient.id}
                      className={`p-3 sm:p-4 hover:bg-muted/50 cursor-pointer transition-colors relative group ${
                        selectedPatient === patient.id
                          ? "bg-muted border-l-4 border-l-primary"
                          : "border-l-4 border-l-transparent"
                      }`}
                      onClick={() => setSelectedPatient(patient.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPatient(patient.id);
                        }
                      }}
                      aria-label={`Select patient ${patient.name}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm sm:text-base truncate">
                            <span className="text-foreground">
                              {patient.name}
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm text-muted-foreground mt-1">
                            TB Code:{" "}
                            <span className="font-medium text-emerald-700">
                              {patient.tb_code}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {patient.isDeceased ? (
                              <Badge
                                variant="destructive"
                                className="text-xs px-2 py-1"
                              >
                                Deceased
                              </Badge>
                            ) : patient.hasScreening ? (
                              <Badge className="bg-green-600 text-white hover:bg-green-700 text-xs px-2 py-1">
                                Screening Complete
                              </Badge>
                            ) : (
                              <Badge className="bg-yellow-400 text-black hover:bg-yellow-500 text-xs px-2 py-1">
                                No Screening Yet
                              </Badge>
                            )}
                          </div>
                        </div>
                        {selectedPatient === patient.id && (
                          <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full mt-2"></div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-muted-foreground">
                  <Search className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                  <p className="text-sm font-medium">No patients found</p>
                  <p className="text-xs mt-1">
                    Try adjusting your search or filters
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Screening Form */}
        <div className="xl:col-span-2 print-container">
          <Card className="shadow-sm border border-border/50 h-full">
            <CardHeader className="border-b p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-lg sm:text-xl lg:text-2xl font-semibold">
                    TB Screening
                  </CardTitle>
                  <CardDescription className="text-sm sm:text-base mt-1">
                    Record screening information for selected patient
                  </CardDescription>
                </div>

                {/* Print button - Mobile optimized */}
                {selectedPatient && patientObject && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePrintScreening}
                    className="print-hidden w-full sm:w-auto"
                    disabled={isSubmitting || isLoading}
                  >
                    <Printer className="mr-2 h-4 w-4" />
                    Print Screening
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6">
              {selectedPatient && patientObject ? (
                <>
                  {/* Print Header - Only visible when printing */}
                  <div className="hidden print:block mb-8">
                    <div className="text-center">
                      <h1 className="text-2xl font-bold">
                        TB Screening Record
                      </h1>
                      <p className="text-muted-foreground mt-2">
                        Patient:{" "}
                        {`${patientObject.first_name || ""} ${
                          patientObject.last_name || ""
                        }`}
                        {patientObject.tb_code
                          ? ` (TB Code: ${patientObject.tb_code})`
                          : ""}
                      </p>
                      <p className="text-muted-foreground">
                        Screening Date: {new Date().toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Enhanced warning alert for existing screening */}
                  {hasExistingScreening && !isPatientDeceased && (
                    <Alert
                      className="mb-4 sm:mb-6 print-hidden border-amber-200 bg-amber-50"
                      variant="default"
                    >
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      <AlertTitle className="text-amber-800">
                        Warning
                      </AlertTitle>
                      <AlertDescription className="text-amber-700 text-sm">
                        This patient already has a screening record. Creating a
                        new one will overwrite the existing data.
                      </AlertDescription>
                    </Alert>
                  )}

                  {/* Enhanced deceased patient alert */}
                  {isPatientDeceased && (
                    <Alert
                      className="mb-4 sm:mb-6 print-hidden"
                      variant="destructive"
                    >
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Patient Deceased</AlertTitle>
                      <AlertDescription className="text-sm">
                        This patient is marked as deceased. Screening is not
                        permitted.
                      </AlertDescription>
                    </Alert>
                  )}

                  {/* Enhanced form container */}
                  <div className="bg-gradient-to-br from-gray-50 to-gray-100/50 p-4 sm:p-6 rounded-xl border border-gray-200/50 print:border-none print:bg-white print:p-0">
                    {selectedPatient ? (
                      <ScreeningForm
                        onSubmit={handleSubmit}
                        isSubmitting={isSubmitting}
                        patient={patientObject}
                        isPatientDeceased={isPatientDeceased}
                        existingScreeningId={existingScreeningId}
                        isPrinting={isPrinting}
                      />
                    ) : (
                      <div className="p-6 sm:p-8 border border-dashed border-gray-300 rounded-xl bg-muted/40 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <Users className="h-12 w-12 text-muted-foreground/50" />
                          <div>
                            <p className="text-muted-foreground text-base sm:text-lg font-medium">
                              Please select a patient to continue with screening
                            </p>
                            <p className="text-xs sm:text-sm text-gray-500 mt-2">
                              Select a patient from the list to view or create
                              screening records
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Enhanced empty state */
                <div className="p-6 sm:p-8 lg:p-12 border border-dashed border-gray-300 rounded-xl bg-muted/40 text-center min-h-[400px] flex items-center justify-center">
                  <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
                    <div className="p-4 rounded-full bg-primary/10">
                      <Users className="h-12 w-12 text-primary/60" />
                    </div>
                    <div className="text-center">
                      <p className="text-muted-foreground text-base sm:text-lg font-medium mb-2">
                        Please select a patient to continue with screening
                      </p>
                      <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                        Select a patient from the list on the left to view or
                        create screening records. Use the search bar to quickly
                        find specific patients.
                      </p>
                    </div>
                    {/* Helpful hint for mobile users */}
                    <div className="xl:hidden mt-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <p className="text-xs text-blue-700 text-center">
                        💡 Tip: Scroll up to see the patient list on mobile
                        devices
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Enhanced print styles for better mobile print support */}
      <style>{`
        @media print {
          body.print-screening-active {
            margin: 0;
            padding: 0;
            background: white;
            font-size: 12pt;
            line-height: 1.4;
          }
          
          body.print-screening-active * {
            visibility: hidden;
          }
          
          body.print-screening-active .print-container,
          body.print-screening-active .print-container * {
            visibility: visible;
          }
          
          body.print-screening-active .print-hidden {
            display: none !important;
          }
          
          body.print-screening-active .print-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 15mm;
            box-shadow: none;
          }
          
          body.print-screening-active .print-container .Card {
            box-shadow: none;
            border: none;
          }
          
          /* Better print typography */
          body.print-screening-active h1 {
            font-size: 18pt;
            margin-bottom: 10pt;
          }
          
          body.print-screening-active h2 {
            font-size: 14pt;
            margin-bottom: 8pt;
          }
          
          body.print-screening-active p {
            margin-bottom: 6pt;
          }
        }
        
        /* Mobile-specific styles */
        @media (max-width: 640px) {
          .container {
            padding-left: 12px;
            padding-right: 12px;
          }
        }
      `}</style>
    </div>
  );
}
