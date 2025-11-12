import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  limit,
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
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { NTPReferralForm } from "./components/ntp-referral-form";

function DebugPanel({
  patientId,
  patientData,
  geneXpertResult,
}: {
  patientId: string | undefined;
  patientData: any;
  geneXpertResult: any;
}) {
  // Only show in development mode
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="mb-4 border border-yellow-400 bg-yellow-50 rounded-md p-3 text-xs">
      <div
        className="font-medium text-yellow-800 cursor-pointer flex items-center justify-between"
        onClick={() => setIsOpen(!isOpen)}
      >
        Developer Debug Panel
        <span>{isOpen ? "▲" : "▼"}</span>
      </div>

      {isOpen && (
        <div className="mt-3 space-y-3">
          <div>
            <h4 className="font-medium">Patient ID</h4>
            <pre className="bg-white p-2 rounded overflow-auto">
              {JSON.stringify(patientId, null, 2)}
            </pre>
          </div>

          <div>
            <h4 className="font-medium">Patient Data</h4>
            <pre className="bg-white p-2 rounded overflow-auto max-h-[200px]">
              {JSON.stringify(patientData, null, 2)}
            </pre>
          </div>

          <div>
            <h4 className="font-medium">GeneXpert Result</h4>
            <pre className="bg-white p-2 rounded overflow-auto max-h-[200px]">
              {JSON.stringify(geneXpertResult, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReferPatientPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [patientData, setPatientData] = useState<any>(null);
  const [geneXpertResult, setGeneXpertResult] = useState<any>(null);
  const [facilityData, setFacilityData] = useState<any>(null);
  const [healthcareWorkerData, setHealthcareWorkerData] = useState<any>(null);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  // Load patient data, healthcare worker data, and facility data
  useEffect(() => {
    // Log the FACILITY collection name for debugging
    console.log("FACILITY collection name:", COLLECTIONS.FACILITY);

    const fetchData = async () => {
      if (!patientId) {
        console.error("Patient ID is missing");
        toast({
          title: "Missing Patient ID",
          description: "No patient was selected for referral",
          variant: "destructive",
        });
        navigate("/dashboard/patients");
        return;
      }

      try {
        setIsLoading(true);
        console.log("Fetching patient data for ID:", patientId);

        // Fetch patient data
        const patientRef = doc(db, COLLECTIONS.PATIENTS, patientId);
        const patientDoc = await getDoc(patientRef);

        if (!patientDoc.exists()) {
          console.error("Patient document not found");
          toast({
            title: "Patient not found",
            description: "Could not find patient data for the provided ID",
            variant: "destructive",
          });
          navigate("/dashboard/patients");
          return;
        }

        // Get the patient data
        const patientData = patientDoc.data();

        // Check if patient is already referred - if so, show message and redirect
        if (patientData.status === "Referred") {
          console.error("Patient is already referred");
          toast({
            title: "Patient Already Referred",
            description:
              "This patient has already been referred to another facility",
            variant: "destructive",
          });
          navigate("/dashboard/patients");
          return;
        }

        // Check if patient already has existing referral records
        const existingReferralsQuery = query(
          collection(db, COLLECTIONS.DR_TB_REFERRALS),
          where("patient_ref", "==", patientRef)
        );

        const existingReferralsSnapshot = await getDocs(existingReferralsQuery);
        if (!existingReferralsSnapshot.empty) {
          console.error("Patient already has existing referral records");
          toast({
            title: "Existing Referral Found",
            description: "This patient already has an existing referral record",
            variant: "destructive",
          });
          navigate("/dashboard/patients");
          return;
        }

        const patientInfo = {
          id: patientDoc.id,
          ...patientData,
        };

        console.log("Patient data loaded:", patientInfo);
        setPatientData(patientInfo);

        // Get user info - safely access user_ref
        if (patientData?.user_ref) {
          console.log("Fetching associated user data");
          try {
            const userDoc = await getDoc(patientData.user_ref);
            if (userDoc.exists()) {
              const userData = userDoc.data();
              setPatientData((prev: any) => ({
                ...prev,
                user: userData,
              }));
            } else {
              console.warn("User document referenced by patient doesn't exist");
            }
          } catch (userError) {
            console.error("Error fetching user data:", userError);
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
          const labResultData = labResultsSnapshot.docs[0].data();
          const labResult = {
            id: labResultsSnapshot.docs[0].id,
            ...labResultData,
          };

          console.log("GeneXpert result found:", labResult);
          setGeneXpertResult(labResult);
        }

        // Fetch the facilities data - try both possible collection names
        try {
          console.log("Attempting to fetch facility data...");
          // First try COLLECTIONS.FACILITY
          let facilitiesCollection = collection(db, COLLECTIONS.FACILITY);
          let facilitiesSnapshot = await getDocs(facilitiesCollection);

          // If empty, try "facilities" directly
          if (facilitiesSnapshot.empty) {
            console.log(
              "No facilities found in COLLECTIONS.FACILITY, trying 'facilities' collection..."
            );
            facilitiesCollection = collection(db, "facilities");
            facilitiesSnapshot = await getDocs(facilitiesCollection);
          }

          if (!facilitiesSnapshot.empty) {
            const facilityDoc = facilitiesSnapshot.docs[0]; // Get the first facility document
            console.log("Facility document found:", facilityDoc.id);
            console.log("Raw facility data:", facilityDoc.data());

            const facilityDocData = facilityDoc.data();

            const facilityInfo = {
              id: facilityDoc.id,
              name: facilityDocData.name || "",
              address: facilityDocData.address || "",
              city: facilityDocData.city || "",
              province: facilityDocData.province || "",
              contact_number: facilityDocData.contact_number || "",
              email_address:
                facilityDocData.email_address || facilityDocData.email || "",
            };

            console.log("Processed facility info:", facilityInfo);
            setFacilityData(facilityInfo);

            // Store the facility data directly in localStorage for debugging purposes
            localStorage.setItem(
              "debug_facility_data",
              JSON.stringify(facilityInfo)
            );
          } else {
            console.warn("No facility documents found in either collection");
          }
        } catch (facilityError) {
          console.error("Error fetching facility data:", facilityError);
        }

        // Get healthcare worker data
        if (user?.uid) {
          try {
            const healthcareWorkerQuery = query(
              collection(db, COLLECTIONS.HEALTHCARE_WORKER),
              where("user_ref", "==", doc(db, COLLECTIONS.USERS, user.uid))
            );
            const healthcareWorkerSnapshot = await getDocs(
              healthcareWorkerQuery
            );

            if (!healthcareWorkerSnapshot.empty) {
              const docData = healthcareWorkerSnapshot.docs[0].data();
              const hcwInfo = {
                id: healthcareWorkerSnapshot.docs[0].id,
                facility_ref: docData.facility_ref,
                user_ref: docData.user_ref,
                created_at: docData.created_at,
                updated_at: docData.updated_at,
              };

              setHealthcareWorkerData(hcwInfo);

              // Get facility data if there's a facility reference
              if (docData?.facility_ref) {
                const facilityDoc = await getDoc(docData.facility_ref);
                if (facilityDoc.exists()) {
                  // Type assertion for facility data
                  const facilityDocData = facilityDoc.data() as {
                    name?: string;
                    address?: string;
                    contact_number?: string;
                    email?: string;
                  };

                  setFacilityData({
                    id: facilityDoc.id,
                    name: facilityDocData.name || "",
                    address: facilityDocData.address || "",
                    contact_number: facilityDocData.contact_number || "",
                    email: facilityDocData.email || "",
                  });
                }
              }
            }
          } catch (hcwError) {
            console.error("Error fetching healthcare worker data:", hcwError);
          }
        }
      } catch (error) {
        console.error("Error loading data:", error);
        toast({
          title: "Failed to load data",
          description: "An error occurred while fetching information",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [patientId, toast, navigate, user]);

  // Handle form submission - this will be passed to NTPReferralForm
  const handleSuccess = () => {
    setIsSuccess(true);
    toast({
      title: "Referral Successful",
      description: "Patient has been referred successfully",
    });
  };

  // Cancel button handler
  const handleCancel = () => {
    navigate(`/dashboard/patients/${patientId}`);
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-5xl">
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

  if (isSuccess) {
    return (
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        <Card>
          <CardHeader className="bg-green-50 border-b">
            <div className="flex items-center gap-3">
              <div className="bg-green-100 rounded-full p-2">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <CardTitle>Referral Successful</CardTitle>
                <CardDescription>
                  Patient has been referred successfully
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <Alert className="mb-6">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Referral Completed</AlertTitle>
              <AlertDescription>
                The patient has been successfully referred for management.
              </AlertDescription>
            </Alert>

            <div className="grid gap-4 mt-4">
              <div className="bg-muted p-4 rounded-lg">
                <h3 className="font-medium mb-2">Next Steps</h3>
                <ul className="list-disc list-inside space-y-2 text-sm">
                  <li>
                    Contact the patient to arrange transportation to the
                    facility
                  </li>
                  <li>
                    Ensure all test results are forwarded to the referral
                    facility
                  </li>
                  <li>
                    Follow up with the patient within 1 week to confirm they
                    reached the center
                  </li>
                  <li>Document the referral outcome in the patient's record</li>
                </ul>
              </div>

              <div className="flex justify-between mt-6">
                <Button
                  variant="outline"
                  onClick={() => navigate(`/dashboard/patients/${patientId}`)}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Return to Patient Profile
                </Button>
                <Button onClick={() => navigate("/dashboard/patients")}>
                  View Patients List
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Prepare initial data for the NTPReferralForm
  const initialReferralData = {
    date_referred: new Date(),
    tb_tpt_case_number: patientData?.tb_code || "",
    patient: {
      full_name: {
        surname: patientData?.user?.last_name || "",
        given_name: patientData?.user?.first_name || "",
        middle_name: patientData?.user?.middle_name || "",
        name_extension: patientData?.user?.suffix || "",
      },
      age: patientData?.user?.birth_date
        ? Math.floor(
            (new Date().getTime() -
              new Date(patientData.user.birth_date).getTime()) /
              (365.25 * 24 * 60 * 60 * 1000)
          )
        : 0,
      sex: (patientData?.user?.sex === "Female" ? "F" : "M") as "F" | "M",
      weight: patientData?.weight || 0,
      address: {
        type: "Permanent" as const,
        address: [
          patientData?.user?.house_no,
          patientData?.user?.street,
          patientData?.user?.barangay,
          patientData?.user?.city,
          patientData?.user?.province,
        ]
          .filter(Boolean)
          .join(", "),
      },
    },
    referring_facility: {
      name: facilityData?.name || "Baliwag RHU", // Fallback to known value if not found
      telephone_no: facilityData?.contact_number || "09421113213", // Fallback to known value if not found
      email_address: facilityData?.email_address || facilityData?.email || "",
      address: [
        facilityData?.address || "Baliuag, Bulacan", // Fallback to known value if not found
        facilityData?.city || "Baliuag",
        facilityData?.province || "Bulacan",
      ]
        .filter(Boolean)
        .join(", "),
    },
    referring_dots_staff: {
      name: user?.displayName || "",
      cellphone_email: user?.email || "",
      designation: "Healthcare Worker",
    },
    referral_type: "For screening" as const,
    patient_consent: false,
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-5xl">
      <DebugPanel
        patientId={patientId}
        patientData={patientData}
        geneXpertResult={geneXpertResult}
      />

      <div className="mb-6">
        <Button variant="outline" onClick={handleCancel} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Patient
        </Button>

        <h1 className="text-2xl font-bold mb-2">Patient Referral Form</h1>
        <p className="text-muted-foreground">
          Complete the National TB Program (NTP) referral form below
        </p>
      </div>

      <NTPReferralForm
        initialData={initialReferralData}
        patientId={patientId}
      />
    </div>
  );
}
