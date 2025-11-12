import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  doc,
  getDoc,
  DocumentData,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ScreeningEditForm } from "./components/screening-edit-form";
import { screeningService, ScreeningRecord } from "./screening-service";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Skull } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";

interface ScreeningData extends DocumentData {
  id: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  healthcare_worker_ref?: DocumentReference;
  has_cough?: boolean;
  has_unexplained_fever?: boolean;
  has_unexplained_weightloss?: boolean;
  has_nightsweats?: boolean;
  additional_info?: string;
  tb_classification?: string;
  is_presumptive_tb?: boolean;
  created_at?: Date;
  updated_at?: Date;
}

interface PatientData extends DocumentData {
  id: string;
  user_ref?: DocumentReference;
  tb_code?: string;
  displayName?: string;
  user?: UserData;
  [key: string]: any;
}

interface UserData {
  first_name?: string;
  last_name?: string;
  [key: string]: any;
}

export function ScreeningEditPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [screeningData, setScreeningData] = useState<ScreeningData | null>(
    null
  );
  const [patientData, setPatientData] = useState<PatientData | null>(null);
  const [isPatientDeceased, setIsPatientDeceased] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { id } = useParams<{ id: string }>();
  const screeningId = id;
  const navigate = useNavigate();
  const { toast } = useToast();

  // Fetch screening and patient data
  useEffect(() => {
    const fetchData = async () => {
      if (!screeningId) {
        setError("Screening ID is required");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);

        // Get screening data
        const screeningRecord = (await screeningService.getScreeningById(
          screeningId
        )) as ScreeningData;
        setScreeningData(screeningRecord);

        // Get patient data
        if (screeningRecord.patient_ref) {
          const patientDoc = await getDoc(screeningRecord.patient_ref);
          if (patientDoc.exists()) {
            const patientInfo: PatientData = {
              id: patientDoc.id,
              ...patientDoc.data(),
            };
            setPatientData(patientInfo);

            // Check patient status for deceased
            if (patientInfo.status === "deceased") {
              setIsPatientDeceased(true);
              toast({
                title: "Patient Deceased",
                description:
                  "This patient is marked as deceased. Screening records are read-only.",
                variant: "default",
                duration: 7000,
              });
            } else {
              setIsPatientDeceased(false);
            }

            // If we have user_ref in patient, get user data for display
            if (patientInfo.user_ref) {
              const userDoc = await getDoc(patientInfo.user_ref);
              if (userDoc.exists()) {
                const userData = userDoc.data() as UserData;
                setPatientData((prevData: PatientData | null) => {
                  if (!prevData) return prevData;
                  return {
                    ...prevData,
                    user: userData,
                    displayName: `${userData.first_name || ""} ${
                      userData.last_name || ""
                    } (${patientInfo.tb_code || ""})`,
                  };
                });
              }
            }
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        setError("Failed to load screening data");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [screeningId]);

  const handleSubmit = async (
    screeningId: string,
    data: Partial<Omit<ScreeningRecord, "created_at" | "updated_at">>
  ) => {
    if (isPatientDeceased) {
      toast({
        title: "Action Denied",
        description: "Cannot update screening for a deceased patient.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    if (!screeningId) {
      toast({
        title: "Error",
        description: "Screening ID is required.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await screeningService.updateScreening(screeningId, data);

      toast({
        title: "Success",
        description: "Screening record updated successfully",
      });

      // Redirect back to the screening list or detail page
      navigate(-1);
    } catch (error) {
      console.error("Error updating screening:", error);
      toast({
        title: "Error",
        description: "Failed to update screening record. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-10 flex justify-center items-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-2">Loading screening data...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto py-10">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <div className="mt-4">
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-10">
      <div className="mb-6 flex items-center">
        <Button variant="outline" className="mr-4" onClick={() => navigate(-1)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        <h1 className="text-2xl font-bold">Edit Screening Record</h1>
      </div>

      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>
            {patientData?.displayName ||
              patientData?.tb_code ||
              "Unknown Patient"}
          </CardTitle>
          <CardDescription>
            Update screening information for this patient
          </CardDescription>
        </CardHeader>

        <CardContent>
          {screeningData && patientData ? (
            <ScreeningEditForm
              screeningId={screeningId || ""}
              initialData={screeningData}
              patient={patientData}
              onSubmit={handleSubmit}
              isSubmitting={isSubmitting}
              isPatientDeceased={isPatientDeceased}
            />
          ) : (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>No data</AlertTitle>
              <AlertDescription>
                No screening data available to edit.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>

        <CardFooter className="flex justify-between border-t bg-muted/50 p-6">
          <Button variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
