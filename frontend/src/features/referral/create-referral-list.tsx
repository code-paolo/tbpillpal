import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Loader2, FileWarning } from "lucide-react";
import {
  ReferralFormValues,
  DrTbReferralForm,
} from "./components/dr-tb-referral-form";

export function CreateDrTbReferral() {
  const { patientId } = useParams<{ patientId: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [patientData, setPatientData] = useState<any>(null);
  const [geneXpertResult, setGeneXpertResult] = useState<any>(null);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  // Define a more specific type for patient data loaded in this component
  interface FormPatientData {
    id: string;
    tb_code?: string;
    user_ref?: DocumentReference; // Ensure user_ref is explicitly typed
    // Add any other fields from the patient document you might use directly
    [key: string]: any; // Allow other fields, but try to be specific
  }

  // Load patient data
  useEffect(() => {
    const fetchData = async () => {
      if (!patientId) return;

      try {
        setIsLoading(true);

        // Fetch patient data
        const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        const patientDoc = await getDoc(patientRef);

        if (!patientDoc.exists()) {
          toast({
            title: "Patient not found",
            description: "Could not find patient data",
            variant: "destructive",
          });
          navigate("/dashboard/patients");
          return;
        }

        const patientInfo = {
          id: patientDoc.id,
          ...patientDoc.data(),
        } as FormPatientData; // Cast to the more specific type
        setPatientData(patientInfo);

        // Get user info
        if (
          patientInfo.user_ref &&
          patientInfo.user_ref instanceof DocumentReference
        ) {
          // Type guard
          const userDoc = await getDoc(patientInfo.user_ref);
          if (userDoc.exists()) {
            setPatientData((prev) => ({
              ...prev,
              user: userDoc.data(),
            }));
          }
        }

        // Find the rifampicin resistant GeneXpert result
        const labResultsQuery = query(
          collection(db, COLLECTIONS.LAB_RESULTS),
          where("patient_ref", "==", patientRef),
          where("test_type", "==", "GeneXpert"),
          orderBy("test_date", "desc"),
          limit(1)
        );

        const labResultsSnapshot = await getDocs(labResultsQuery);
        if (!labResultsSnapshot.empty) {
          const labResult = {
            id: labResultsSnapshot.docs[0].id,
            ...labResultsSnapshot.docs[0].data(),
          };
          setGeneXpertResult(labResult);
        }
      } catch (error) {
        console.error("Error loading patient data:", error);
        toast({
          title: "Failed to load data",
          description: "An error occurred while fetching patient information",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [patientId, toast, navigate]);

  // Handle form submission
  const handleSubmit = async (values: ReferralFormValues) => {
    if (!patientId || !patientData?.tb_code || !user?.uid) {
      toast({
        title: "Missing data",
        description: "Some required information is missing",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);

      // 1. Get the current user's ID (from Firebase Auth)
      const currentUserId = user.uid;

      // 2. Construct the DocumentReference to the user in the 'users' collection
      const userDocRef = doc(db, COLLECTIONS.USERS, currentUserId);

      // 3. Query the 'healthcare_worker' collection
      const q = query(
        collection(db, COLLECTIONS.HEALTHCARE_WORKER),
        where("user_ref", "==", userDocRef)
      );
      const healthcareWorkerSnapshot = await getDocs(q);

      let referringHealthcareWorkerRef = null;

      if (!healthcareWorkerSnapshot.empty) {
        // 4. Get the first matching healthcare_worker document
        const healthcareWorkerDoc = healthcareWorkerSnapshot.docs[0];
        referringHealthcareWorkerRef = doc(
          db,
          COLLECTIONS.HEALTHCARE_WORKER,
          healthcareWorkerDoc.id
        );
        console.log(
          "Found healthcare worker ref for referring_healthcare_worker:",
          referringHealthcareWorkerRef.path
        );
      } else {
        console.warn(
          "No healthcare_worker record found for the current user:",
          currentUserId,
          ". Saving referral without referring_healthcare_worker."
        );
        // Optionally, you could prevent referral creation here if a HCW record is strictly required
        // toast({ title: "Error", description: "Healthcare worker record not found for current user.", variant: "destructive" });
        // setIsSubmitting(false);
        // return;
      }

      // Prepare the data
      const referralData: any = {
        patient_ref: doc(db, COLLECTIONS.PATIENTS, patientId),
        tb_code: patientData.tb_code,
        referral_facility: values.referralFacility,
        reason: values.reason,
        referral_date: serverTimestamp(),
        referring_healthcare_worker: referringHealthcareWorkerRef,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        status: values.status || "Pending",
        additionalNotes: values.additionalNotes || "",
        statusNotes: values.statusNotes || "",
      };

      if (geneXpertResult?.id) {
        referralData.genexpert_result_id = geneXpertResult.id;
      }

      // Add the document
      const referralRef = await addDoc(
        collection(db, COLLECTIONS.DR_TB_REFERRALS),
        referralData
      );

      toast({
        title: "Referral Created",
        description: "DR-TB referral has been successfully created",
      });

      // Navigate to the view page
      navigate(`/dashboard/dr-tb-referrals/view/${referralRef.id}`);
    } catch (error) {
      console.error("Error creating referral:", error);
      toast({
        title: "Error",
        description: "Failed to create DR-TB referral",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancel and go back
  const handleCancel = () => {
    navigate(`/dashboard/patients/${patientId}`);
  };

  // Generate default form values based on GeneXpert result
  const getDefaultValues = () => {
    const defaultReason = "Rifampicin-resistant TB detected by GeneXpert";

    if (geneXpertResult) {
      return {
        referralFacility: "",
        reason: `${defaultReason} on ${
          geneXpertResult.test_date?.toDate?.()?.toLocaleDateString() ||
          "recent test"
        }: ${geneXpertResult.result}`,
        additionalNotes: "",
        status: "Pending",
        statusNotes: "",
      };
    }

    return {
      referralFacility: "",
      reason: defaultReason,
      additionalNotes: "",
      status: "Pending",
      statusNotes: "",
    };
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle>Loading Patient Data</CardTitle>
            <CardDescription>
              Please wait while we retrieve the patient information...
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center py-10">
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-3xl">
      <Card>
        <CardHeader className="bg-red-50 border-b">
          <div className="flex items-center gap-3">
            <div className="bg-red-100 rounded-full p-2">
              <FileWarning className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <CardTitle>Create DR-TB Referral</CardTitle>
              <CardDescription>
                Refer patient with Rifampicin-resistant TB to specialized
                treatment center
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <DrTbReferralForm
            defaultValues={getDefaultValues()}
            onSubmit={handleSubmit}
            isSubmitting={isSubmitting}
            onCancel={handleCancel}
            patientData={patientData}
            showStatusFields={false}
            mode="create"
            redirectOnCancel={true}
          />
        </CardContent>
        <CardFooter className="flex justify-center border-t pt-4 text-sm text-muted-foreground">
          <p>
            According to the National TB Control Program guidelines, all
            patients with Rifampicin-resistant TB must be referred to a PMDT
            facility.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
