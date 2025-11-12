import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import {
  doc,
  getDoc,
  updateDoc,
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
import { Button } from "@/components/ui/button";
import { Loader2, FileWarning, AlertTriangle, ArrowLeft } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { NTPReferralForm } from "./components/ntp-referral-form";

// Define the form schema
const referralFormSchema = z.object({
  referralFacility: z.string().min(1, "Referral facility is required"),
  reason: z.string().min(1, "Reason for referral is required"),
  additionalNotes: z.string().optional(),
  status: z.string().optional(),
  statusNotes: z.string().optional(),
});

// Local type definition - this should be the source of truth if not importing
type ReferralFormValues = z.infer<typeof referralFormSchema>;

// Interface for data fetched from Firestore for editing
interface ReferralEditDocFirestoreData {
  referralFacility?: string; // Assuming Firestore field might be referral_facility, adjust if needed
  reason?: string;
  additionalNotes?: string;
  status?: string;
  statusNotes?: string;
  patient_ref?: DocumentReference;
  // Add any other fields fetched that are needed for form logic or display, even if not directly in the form
  [key: string]: any; // Allow other fields for now, but try to be specific
}

interface ReferralEditDisplayData extends ReferralEditDocFirestoreData {
  id: string;
}

export function ReferralEdit() {
  const { referralId } = useParams<{ referralId: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [referralData, setReferralData] = useState<any>(null);
  const [patientId, setPatientId] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

  // Fetch referral data
  useEffect(() => {
    const fetchReferralData = async () => {
      if (!referralId) {
        setError("Missing referral ID");
        setIsLoading(false);
        toast({
          title: "Error",
          description: "Missing referral ID parameter",
          variant: "destructive",
        });
        return;
      }

      try {
        setIsLoading(true);
        setError(null);
        console.log(`Fetching referral with ID: ${referralId}`);

        // Get referral document
        const referralDocRef = doc(db, COLLECTIONS.DR_TB_REFERRALS, referralId);
        console.log(`Referral document path: ${referralDocRef.path}`);
        const referralDoc = await getDoc(referralDocRef);

        if (!referralDoc.exists()) {
          console.error(`Referral document not found with ID: ${referralId}`);
          setError(`Referral record not found (ID: ${referralId})`);
          toast({
            title: "Referral not found",
            description: "Could not find the referral record",
            variant: "destructive",
          });
          setIsLoading(false);
          return;
        }

        console.log(
          `Successfully fetched referral document:`,
          referralDoc.data()
        );

        const data = referralDoc.data();
        setReferralData(data);

        // Extract patient ID from patient_ref if available
        if (data.patient_ref && data.patient_ref instanceof DocumentReference) {
          setPatientId(data.patient_ref.id);
        }
      } catch (error) {
        console.error("Error fetching referral data:", error);
        setError("Failed to load referral data");
        toast({
          title: "Error",
          description: "There was a problem loading the referral data",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchReferralData();
  }, [referralId, navigate, toast]);

  // Return to list
  const goToList = () => {
    navigate("/dashboard/referrals");
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        <Card>
          <CardHeader>
            <CardTitle>Loading Referral Data</CardTitle>
            <CardDescription>
              Please wait while we retrieve the referral information...
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center py-10">
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        <Alert variant="destructive" className="mb-4">
          <AlertTriangle className="h-5 w-5 mr-2" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button onClick={goToList} variant="outline" className="mt-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Return to Referrals List
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex justify-between mb-6">
        <Button onClick={goToList} variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Referrals
        </Button>
      </div>

      {/* Use the NTP Referral Form for editing */}
      <NTPReferralForm initialData={referralData} patientId={patientId} />
    </div>
  );
}
