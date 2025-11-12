import { useState, useEffect } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  DocumentReference,
  Timestamp,
  orderBy,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { format } from "date-fns";
import { Loader2, Skull, FileText, Layers, AlertCircle } from "lucide-react";
import { PatientPageData } from "../treatment-plan-page"; // Adjust path as needed
import { Regimen } from "../treatment-plan-service"; // Assuming Regimen type is accessible

// Define interfaces for the data this component will handle
interface HistoricalTreatmentPhase {
  id: string;
  phase_name: string;
  phase_number: number;
  start_date: Date | string;
  end_date: Date | string;
  treatment_status: string;
  description?: string;
  outcome?: string;
  // ... other relevant phase fields
}

interface HistoricalTreatmentPlan {
  id: string;
  patient_ref: DocumentReference;
  regimen_ref: DocumentReference;
  regimen_name?: string; // To be populated
  start_date: Date | string;
  end_date: Date | string;
  status: string; // Outcome of the plan
  notes?: string;
  phases?: HistoricalTreatmentPhase[]; // To be populated
  // ... other relevant plan fields
}

interface DeceasedPatientHistoryViewProps {
  patientId: string;
  patientData: PatientPageData; // Contains name, tb_code etc.
}

const DeceasedPatientHistoryView: React.FC<DeceasedPatientHistoryViewProps> = ({
  patientId,
  patientData,
}) => {
  const [historicalPlans, setHistoricalPlans] = useState<
    HistoricalTreatmentPlan[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHistoricalData = async () => {
      if (!patientId) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);

      try {
        const patientDocRef = doc(db, "patients", patientId);

        // 1. Fetch all treatment plans for the patient
        const plansQuery = query(
          collection(db, "treatment_plans"),
          where("patient_ref", "==", patientDocRef),
          orderBy("start_date", "desc") // Show most recent plans first
        );
        const plansSnapshot = await getDocs(plansQuery);

        if (plansSnapshot.empty) {
          setHistoricalPlans([]);
          setIsLoading(false);
          return;
        }

        const plansDataPromises = plansSnapshot.docs.map(async (planDoc) => {
          const plan = planDoc.data() as Omit<
            HistoricalTreatmentPlan,
            "id" | "regimen_name" | "phases"
          >;
          let regimenName = "Unknown Regimen";

          if (plan.regimen_ref) {
            try {
              const regimenDocSnap = await getDoc(plan.regimen_ref);
              if (regimenDocSnap.exists()) {
                regimenName =
                  (regimenDocSnap.data() as Regimen).name || regimenName;
              }
            } catch (regimenError) {
              console.error("Error fetching regimen name: ", regimenError);
            }
          }

          // TODO: Fetch phases for this plan (Step 1.3)

          return {
            id: planDoc.id,
            ...plan,
            regimen_name: regimenName,
            start_date:
              plan.start_date instanceof Timestamp
                ? plan.start_date.toDate()
                : String(plan.start_date),
            end_date:
              plan.end_date instanceof Timestamp
                ? plan.end_date.toDate()
                : String(plan.end_date),
            phases: [], // Placeholder for now
          } as HistoricalTreatmentPlan;
        });

        const resolvedPlans = await Promise.all(plansDataPromises);
        setHistoricalPlans(resolvedPlans);
      } catch (err) {
        console.error("Error fetching deceased patient history:", err);
        setError("Failed to load patient treatment history.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchHistoricalData();
  }, [patientId]);

  if (isLoading) {
    return (
      <Card className="mt-4">
        <CardHeader>
          <Skeleton className="h-6 w-3/4 mb-2" />
          <Skeleton className="h-4 w-1/2" />
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="space-y-2 p-4 border rounded-md">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-1/4 mt-2" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive" className="mt-4">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  // Basic rendering, will be expanded in Step 1.4
  return (
    <Card className="mt-6 shadow-lg border-2 border-gray-300 dark:border-gray-700">
      <CardHeader className="bg-gray-50 dark:bg-gray-800/50 pb-4">
        <div className="flex items-center mb-2">
          <Skull className="h-8 w-8 mr-3 text-gray-500" />
          <div>
            <CardTitle className="text-2xl text-gray-700 dark:text-gray-300">
              Patient Deceased: Treatment History
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-gray-400">
              Displaying all recorded treatment plans for{" "}
              {patientData.name ||
                patientData.user_data?.first_name ||
                "Patient"}{" "}
              ({patientData.tb_code}).
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 px-2 md:px-6">
        {historicalPlans.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No treatment plans found for this patient.</p>
          </div>
        ) : (
          <Accordion type="multiple" className="w-full">
            {historicalPlans.map((plan, index) => (
              <AccordionItem
                value={`plan-${index}`}
                key={plan.id}
                className="mb-3 border dark:border-gray-700 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-white dark:bg-gray-800"
              >
                <AccordionTrigger className="p-4 hover:no-underline rounded-t-lg data-[state=open]:bg-slate-50 dark:data-[state=open]:bg-slate-700/50 transition-colors">
                  <div className="flex-1 text-left">
                    <h3 className="text-lg font-semibold text-primary dark:text-primary-foreground">
                      Plan {historicalPlans.length - index}:{" "}
                      {plan.regimen_name || "Unnamed Plan"}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(plan.start_date), "MMM dd, yyyy")} -{" "}
                      {format(new Date(plan.end_date), "MMM dd, yyyy")}
                      <Badge
                        variant={
                          plan.status === "Completed" || plan.status === "Cured"
                            ? "success"
                            : "warning"
                        }
                        className="ml-3 capitalize"
                      >
                        {plan.status}
                      </Badge>
                    </p>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="p-4 border-t dark:border-gray-600 bg-slate-50/50 dark:bg-gray-700/30 rounded-b-lg">
                  <p className="text-sm text-muted-foreground mb-1">
                    <strong>Notes:</strong> {plan.notes || "N/A"}
                  </p>
                  {/* Placeholder for phases - Step 1.3 will populate this */}
                  {plan.phases && plan.phases.length > 0 ? (
                    <div className="mt-3">
                      <h4 className="text-md font-semibold mb-2 flex items-center">
                        <Layers className="h-4 w-4 mr-2" />
                        Phases:
                      </h4>
                      {/* Phases will be rendered here */}
                      <p className="text-xs text-muted-foreground italic">
                        Phase details will be loaded here.
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-2 italic">
                      No phases recorded for this plan or phases are still
                      loading.
                    </p>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </CardContent>
    </Card>
  );
};

export default DeceasedPatientHistoryView;
