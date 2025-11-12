import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import {
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Shield,
  ArrowLeft,
  ClipboardList,
  Pill,
  Activity,
  FileText,
  Clock,
  BadgeAlert,
  Weight,
  RefreshCcw,
} from "lucide-react";
import { Patient, PatientWithUser } from "../patient/patient-schema";
import {
  getPatientById,
  initiateRelapseAssessment,
} from "../patient/patient-service";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TreatmentProgress } from "../common/types/models";
import { labResultsService } from "../lab-results/lab-results-service";
import { medicationIntakeService } from "../medication-intake/medication-intake-service";
import { adverseReactionService } from "../adverse-reactions/adverse-reaction-service";
import { monthlyCheckupService } from "../monthly-checkups/monthly-checkup-service";
import { getPatientWeightsByTbCode } from "../patient/patient-weights-service";
import { treatmentProgressService } from "../treatment-plan/treatment-progress-service";
import { useToast } from "@/components/ui/use-toast";
import { tbCaseHistoryService } from "../tb-case-history/tb-case-history-service";

export function PatientProfilePage() {
  const navigate = useNavigate();
  const { patientId } = useParams<{ patientId: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [patient, setPatient] = useState<Patient | null>(null);
  const [treatmentProgress, setTreatmentProgress] =
    useState<TreatmentProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [canInitiateRelapse, setCanInitiateRelapse] = useState(false);
  const [isInitiatingRelapse, setIsInitiatingRelapse] = useState(false);
  const [stats, setStats] = useState({
    labResults: 0,
    medicationIntakes: 0,
    adverseReactions: 0,
    monthlyCheckups: 0,
    patientWeights: 0,
  });

  useEffect(() => {
    const fetchPatientData = async () => {
      if (!patientId) return;

      try {
        setLoading(true);
        setCanInitiateRelapse(false);
        const patientData = await getPatientById(patientId);

        if (patientData && patientData.tb_code) {
          setPatient(patientData);

          if (patientData.user_ref) {
            try {
              const caseHistory =
                await tbCaseHistoryService.getCaseHistoryForPatient(
                  patientData.user_ref
                );
              const hasCompletedTreatment = caseHistory.some(
                (entry) =>
                  entry.outcome === "Cured" ||
                  entry.outcome === "Treatment Completed"
              );
              if (hasCompletedTreatment && patientData.status !== "deceased") {
                setCanInitiateRelapse(true);
              }
            } catch (historyError) {
              console.error(
                "Error fetching case history for relapse check:",
                historyError
              );
            }
          }

          // Fetch treatment progress
          try {
            const progressDataArray =
              await treatmentProgressService.getTreatmentProgressByTbCode(
                patientData.tb_code
              );
            if (progressDataArray && progressDataArray.length > 0) {
              const progressEntry = progressDataArray[0];
              setTreatmentProgress({
                ...progressEntry,
                treatment_plan_ref: progressEntry.treatment_plan_ref || null,
              } as TreatmentProgress);
            }
          } catch (error) {
            console.error("Error fetching treatment progress:", error);
          }

          // Fetch stats (count only)
          try {
            const [
              labResults,
              medicationIntakes,
              adverseReactions,
              monthlyCheckups,
              weights,
            ] = await Promise.all([
              labResultsService.getLabResultsByTbCode(patientData.tb_code),
              medicationIntakeService.getMedicationIntakesByTbCode(
                patientData.tb_code
              ),
              adverseReactionService.getAdverseReactionsByTbCode(
                patientData.tb_code
              ),
              monthlyCheckupService.getMonthlyCheckupsByTbCode(
                patientData.tb_code
              ),
              getPatientWeightsByTbCode(patientData.tb_code),
            ]);

            setStats({
              labResults: labResults?.length || 0,
              medicationIntakes: medicationIntakes?.length || 0,
              adverseReactions: adverseReactions?.length || 0,
              monthlyCheckups: monthlyCheckups?.length || 0,
              patientWeights: weights?.length || 0,
            });
          } catch (error) {
            console.error("Error fetching patient stats:", error);
          }
        }
      } catch (error) {
        console.error("Error fetching patient data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPatientData();
  }, [patientId]);

  const handleInitiateRelapse = async () => {
    if (!patient || !patient.id || !patient.tb_code) {
      toast({
        title: "Error",
        description: "Patient data is missing.",
        variant: "destructive",
      });
      return;
    }

    const confirmed = window.confirm(
      `You are about to initiate a relapse assessment protocol for ${patient.first_name} ${patient.last_name} (TB Code: ${patient.tb_code}). This will require a new GeneXpert test. Proceed?`
    );

    if (confirmed) {
      setIsInitiatingRelapse(true);
      try {
        const hcwName = user?.displayName || "Healthcare Worker";
        await initiateRelapseAssessment(patient.id, patient.tb_code, hcwName);
        toast({
          title: "Relapse Assessment Initiated",
          description:
            "Please record a new GeneXpert lab result for this patient.",
          duration: 7000,
        });
        console.log(
          `Navigate to lab results form for patient ${patient.id} with assessmentContext=relapse`
        );
      } catch (error) {
        console.error("Error initiating relapse assessment:", error);
        toast({
          title: "Error",
          description: "Failed to initiate relapse assessment.",
          variant: "destructive",
        });
      } finally {
        setIsInitiatingRelapse(false);
      }
    }
  };

  // Helper function to get user initials
  const getPatientInitials = () => {
    if (!patient?.first_name && !patient?.last_name) return "P";
    return `${patient?.first_name?.[0] || ""}${patient?.last_name?.[0] || ""}`;
  };

  // Format date function
  const formatDate = (date: any) => {
    if (!date) return "N/A";
    try {
      if (typeof date === "string") {
        return format(new Date(date), "PPP");
      } else if (date.toDate) {
        return format(date.toDate(), "PPP");
      }
      return "N/A";
    } catch (error) {
      return "N/A";
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-6">
        <div className="flex items-center mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/dashboard/patients")}
            className="mr-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Patients
          </Button>
          <h1 className="text-2xl font-bold">Patient Profile</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center">
                <Skeleton className="h-24 w-24 rounded-full" />
                <Skeleton className="h-6 w-40 mt-4" />
                <Skeleton className="h-4 w-20 mt-2" />
                <div className="w-full mt-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="lg:col-span-3">
            <Card>
              <CardContent className="pt-6">
                <Skeleton className="h-8 w-full" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <div className="flex items-center mb-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/dashboard/patients")}
          className="mr-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Patients
        </Button>
        <h1 className="text-3xl font-bold">Patient Profile</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar with patient info */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Patient Details
              {canInitiateRelapse &&
                patient?.status !== "deceased" &&
                patient?.status !== "active" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleInitiateRelapse}
                    disabled={isInitiatingRelapse}
                    title="Initiate Relapse Assessment"
                  >
                    <RefreshCcw className="h-4 w-4 mr-2" />
                    {isInitiatingRelapse ? "Initiating..." : "Assess Relapse"}
                  </Button>
                )}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center">
              <Avatar className="h-24 w-24 mb-4">
                <AvatarFallback className="text-xl bg-primary/10 text-primary">
                  {getPatientInitials()}
                </AvatarFallback>
              </Avatar>
              <h2 className="text-xl font-semibold">
                {patient?.first_name} {patient?.last_name}
              </h2>
              <p className="text-sm text-muted-foreground capitalize mt-1">
                Patient
              </p>

              {patient?.tb_code && (
                <Badge variant="outline" className="mt-2">
                  {patient.tb_code}
                </Badge>
              )}

              <div className="w-full mt-6 space-y-4">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {patient?.email_address || "N/A"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {patient?.contact_number || "N/A"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {formatDate(patient?.birth_date)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm truncate">
                    {[
                      patient?.house_no,
                      patient?.street,
                      patient?.barangay,
                      patient?.city,
                      patient?.province,
                    ]
                      .filter(Boolean)
                      .join(", ") || "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() =>
                navigate(`/dashboard/patient-timeline/${patientId}`)
              }
            >
              <ClipboardList className="h-4 w-4 mr-2" />
              View Timeline
            </Button>
            {treatmentProgress && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() =>
                  navigate(`/dashboard/recovery-journey?patientId=${patientId}`)
                }
              >
                <Activity className="h-4 w-4 mr-2" />
                View Recovery Journey
              </Button>
            )}
          </CardFooter>
        </Card>

        {/* Main content area */}
        <div className="lg:col-span-3 space-y-6">
          <Tabs
            defaultValue="overview"
            className="w-full"
            onValueChange={setActiveTab}
          >
            <TabsList className="grid grid-cols-3 mb-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="health">Health Information</TabsTrigger>
              <TabsTrigger value="treatment">Treatment Status</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Patient Overview</CardTitle>
                  <CardDescription>
                    Basic information about the patient
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Full Name
                        </h3>
                        <p>
                          {patient?.first_name}{" "}
                          {patient?.middle_name
                            ? `${patient.middle_name} `
                            : ""}
                          {patient?.last_name} {patient?.suffix || ""}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          TB Code
                        </h3>
                        <p>{patient?.tb_code || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Email Address
                        </h3>
                        <p>{patient?.email_address || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Contact Number
                        </h3>
                        <p>{patient?.contact_number || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Sex
                        </h3>
                        <p>{patient?.sex || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Birth Date
                        </h3>
                        <p>{formatDate(patient?.birth_date)}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Patient Type
                        </h3>
                        <p className="capitalize">
                          {patient?.patient_type || "N/A"}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Registration Date
                        </h3>
                        <p>{formatDate(patient?.created_at)}</p>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t">
                      <h3 className="text-sm font-medium text-muted-foreground mb-2">
                        Address
                      </h3>
                      <p>
                        {[
                          patient?.house_no,
                          patient?.street,
                          patient?.barangay,
                          patient?.city,
                          patient?.province,
                        ]
                          .filter(Boolean)
                          .join(", ") || "N/A"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Quick Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-4 flex flex-col justify-center items-center text-center">
                    <FileText className="h-8 w-8 mb-2 text-primary" />
                    <p className="text-2xl font-bold">{stats.labResults}</p>
                    <p className="text-sm text-muted-foreground">Lab Results</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 flex flex-col justify-center items-center text-center">
                    <Pill className="h-8 w-8 mb-2 text-primary" />
                    <p className="text-2xl font-bold">
                      {stats.medicationIntakes}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Medication Intakes
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 flex flex-col justify-center items-center text-center">
                    <Clock className="h-8 w-8 mb-2 text-primary" />
                    <p className="text-2xl font-bold">
                      {stats.monthlyCheckups}
                    </p>
                    <p className="text-sm text-muted-foreground">Checkups</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4 flex flex-col justify-center items-center text-center">
                    <Weight className="h-8 w-8 mb-2 text-primary" />
                    <p className="text-2xl font-bold">{stats.patientWeights}</p>
                    <p className="text-sm text-muted-foreground">
                      Weight Records
                    </p>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="health" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Health Information</CardTitle>
                  <CardDescription>
                    Detailed health information and records
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    {/* Lab Results Summary */}
                    <div>
                      <h3 className="text-lg font-medium mb-3">
                        Lab Results ({stats.labResults})
                      </h3>
                      {stats.labResults > 0 ? (
                        <Button
                          variant="outline"
                          onClick={() =>
                            navigate(
                              `/dashboard/lab-results?tbCode=${patient?.tb_code}`
                            )
                          }
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          View Lab Results
                        </Button>
                      ) : (
                        <p className="text-muted-foreground">
                          No lab results available
                        </p>
                      )}
                    </div>

                    {/* Adverse Reactions */}
                    <div className="pt-4 border-t">
                      <h3 className="text-lg font-medium mb-3">
                        Adverse Reactions ({stats.adverseReactions})
                      </h3>
                      {stats.adverseReactions > 0 ? (
                        <Button
                          variant="outline"
                          onClick={() =>
                            navigate(
                              `/dashboard/adverse-reactions?tbCode=${patient?.tb_code}`
                            )
                          }
                        >
                          <BadgeAlert className="h-4 w-4 mr-2" />
                          View Adverse Reactions
                        </Button>
                      ) : (
                        <p className="text-muted-foreground">
                          No adverse reactions reported
                        </p>
                      )}
                    </div>

                    {/* Weight History */}
                    <div className="pt-4 border-t">
                      <h3 className="text-lg font-medium mb-3">
                        Weight History ({stats.patientWeights})
                      </h3>
                      {stats.patientWeights > 0 ? (
                        <Button
                          variant="outline"
                          onClick={() =>
                            navigate(
                              `/dashboard/monthly-checkups?tbCode=${patient?.tb_code}`
                            )
                          }
                        >
                          <Weight className="h-4 w-4 mr-2" />
                          View Weight History
                        </Button>
                      ) : (
                        <p className="text-muted-foreground">
                          No weight records available
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="treatment" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Treatment Status</CardTitle>
                  <CardDescription>
                    Current treatment progress and medication adherence
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {treatmentProgress ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Current Phase
                          </h3>
                          <p>
                            {treatmentProgress.current_phase || "Not started"}
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Days Completed
                          </h3>
                          <p>{treatmentProgress.days_completed || 0} days</p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Expected Duration
                          </h3>
                          <p>
                            {treatmentProgress.total_expected_duration || 0}{" "}
                            days
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Adherence Rate
                          </h3>
                          <p>
                            {Math.round(
                              (treatmentProgress.adherence_rate || 0) * 100
                            )}
                            %
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Weight Gain
                          </h3>
                          <p>
                            {treatmentProgress.weight_gain > 0
                              ? `+${treatmentProgress.weight_gain}`
                              : treatmentProgress.weight_gain}{" "}
                            kg
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Lab Conversion
                          </h3>
                          <p>
                            {treatmentProgress.lab_conversion
                              ? "Converted"
                              : "Not converted"}
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Last Updated
                          </h3>
                          <p>{formatDate(treatmentProgress.last_updated)}</p>
                        </div>
                        <div>
                          <h3 className="text-sm font-medium text-muted-foreground">
                            Recovery Progress
                          </h3>
                          <p>
                            {Math.round(
                              (treatmentProgress.recovery_percentage || 0) * 100
                            )}
                            %
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-2 mt-6">
                        <Button
                          onClick={() =>
                            navigate(
                              `/dashboard/treatment-plans?tbCode=${patient?.tb_code}`
                            )
                          }
                        >
                          <ClipboardList className="h-4 w-4 mr-2" />
                          View Treatment Plan
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() =>
                            navigate(
                              `/dashboard/medication-intake?tbCode=${patient?.tb_code}`
                            )
                          }
                        >
                          <Pill className="h-4 w-4 mr-2" />
                          View Medication Intake
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-6">
                      <Shield className="mx-auto h-12 w-12 text-muted-foreground opacity-50 mb-3" />
                      <h3 className="text-lg font-medium">No Treatment Data</h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        This patient doesn't have an active treatment plan yet
                      </p>
                      <Button
                        className="mt-4"
                        onClick={() =>
                          navigate(
                            `/dashboard/treatment-plans/new?patientId=${patientId}`
                          )
                        }
                      >
                        Create Treatment Plan
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
