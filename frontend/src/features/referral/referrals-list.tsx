import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  limit,
  startAfter,
  DocumentData,
  QueryDocumentSnapshot,
  getDoc,
  doc,
  DocumentReference,
  Timestamp,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import { useToast } from "@/components/ui/use-toast";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  ChevronRight,
  Loader2,
  Search,
  FileWarning,
  Calendar,
  RefreshCw,
  MoreVertical,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface PatientReferral {
  id: string;
  name: string;
  tb_code: string;
  testDate: string;
  resultId: string;
}

interface PatientData {
  tb_code?: string;
  user_ref?: DocumentReference;
  referral_status?: string;
  [key: string]: any;
}

interface UserData {
  first_name?: string;
  last_name?: string;
  [key: string]: any;
}

interface LabResultData {
  patient_ref?: DocumentReference;
  test_type?: string;
  result?: string;
  test_date?: Timestamp;
  [key: string]: any;
}

interface ReferralData {
  id: string;
  patient_ref?: DocumentReference;
  tb_code?: string;
  patientName?: string;
  referral_date?: Timestamp;
  referralDate?: Timestamp;
  referralFacility?: string;
  status?: string;
  [key: string]: any;
}

export function ReferralsList() {
  const [referrals, setReferrals] = useState<ReferralData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [lastVisible, setLastVisible] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [showPotentialReferralsDialog, setShowPotentialReferralsDialog] =
    useState(false);
  const [potentialReferrals, setPotentialReferrals] = useState<
    PatientReferral[]
  >([]);
  const [loadingPotentialReferrals, setLoadingPotentialReferrals] =
    useState(false);
  const [potentialReferralFilter, setPotentialReferralFilter] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const pageSize = 10;

  // Load referrals
  useEffect(() => {
    const fetchReferrals = async () => {
      try {
        setIsLoading(true);
        console.log("Fetching referrals from:", COLLECTIONS.DR_TB_REFERRALS);

        // Create base query
        let referralsQuery = query(
          collection(db, COLLECTIONS.DR_TB_REFERRALS),
          orderBy("date_referred", "desc"),
          limit(pageSize)
        );
        console.log("Query created with orderBy date_referred");

        // Execute query
        const snapshot = await getDocs(referralsQuery);
        console.log("Query returned docs:", snapshot.docs.length);

        // Update last visible document for pagination
        if (snapshot.docs.length > 0) {
          console.log("First document data:", snapshot.docs[0].data());
          setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
          setHasMore(snapshot.docs.length === pageSize);
        } else {
          console.log("No documents found in collection");
          setHasMore(false);
        }

        // Process results
        const referralsData: ReferralData[] = [];

        for (const doc of snapshot.docs) {
          const referralData = doc.data();
          const referral: ReferralData = {
            id: doc.id,
            ...referralData,
            referralDate:
              referralData.date_referred || referralData.referral_date,
          };

          // Fetch patient data
          try {
            if (referral.patient_ref) {
              const patientDoc = await getDoc(referral.patient_ref);
              if (patientDoc.exists()) {
                const patientData = patientDoc.data() as PatientData;

                // Fetch user data for patient name
                if (patientData.user_ref) {
                  const userDoc = await getDoc(patientData.user_ref);
                  if (userDoc.exists()) {
                    const userData = userDoc.data() as UserData;
                    referral.patientName = `${userData.first_name || ""} ${
                      userData.last_name || ""
                    }`;
                  }
                }

                referral.tb_code = patientData.tb_code;
              }
            }
          } catch (error) {
            console.error("Error fetching patient data:", error);
          }

          referralsData.push(referral);
        }

        setReferrals(referralsData);
      } catch (error) {
        console.error("Error fetching referrals:", error);
        toast({
          title: "Error",
          description: "Failed to load referrals",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchReferrals();
  }, [toast]);

  // Handle search
  const handleSearch = async () => {
    try {
      setIsLoading(true);

      // First, we need to find patients matching the search criteria
      const usersQuery = query(
        collection(db, COLLECTIONS.USERS),
        where("last_name", ">=", searchQuery),
        where("last_name", "<=", searchQuery + "\uf8ff"),
        limit(10)
      );

      const usersSnapshot = await getDocs(usersQuery);
      const userRefs = usersSnapshot.docs.map((doc) => doc.ref);

      // Find patients with these user references
      const matchingReferrals: ReferralData[] = [];

      for (const userRef of userRefs) {
        const patientsQuery = query(
          collection(db, COLLECTIONS.PATIENTS),
          where("user_ref", "==", userRef)
        );

        const patientsSnapshot = await getDocs(patientsQuery);

        for (const patientDoc of patientsSnapshot.docs) {
          // Now find referrals for these patients
          const referralsQuery = query(
            collection(db, COLLECTIONS.DR_TB_REFERRALS),
            where("patient_ref", "==", patientDoc.ref)
          );

          const referralsSnapshot = await getDocs(referralsQuery);

          for (const referralDoc of referralsSnapshot.docs) {
            const referralData = referralDoc.data();
            const referral: ReferralData = {
              id: referralDoc.id,
              ...referralData,
              referralDate: referralData.referral_date,
            };

            // Add patient and user info
            const patientData = patientDoc.data() as PatientData;
            referral.tb_code = patientData.tb_code;

            const userDoc = await getDoc(userRef);
            if (userDoc.exists()) {
              const userData = userDoc.data() as UserData;
              referral.patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`;
            }

            matchingReferrals.push(referral);
          }
        }
      }

      // Also search by TB code
      const patientsWithCodeQuery = query(
        collection(db, COLLECTIONS.PATIENTS),
        where("tb_code", ">=", searchQuery),
        where("tb_code", "<=", searchQuery + "\uf8ff")
      );

      const patientsWithCodeSnapshot = await getDocs(patientsWithCodeQuery);

      for (const patientDoc of patientsWithCodeSnapshot.docs) {
        // Find referrals for these patients
        const referralsQuery = query(
          collection(db, COLLECTIONS.DR_TB_REFERRALS),
          where("patient_ref", "==", patientDoc.ref)
        );

        const referralsSnapshot = await getDocs(referralsQuery);

        for (const referralDoc of referralsSnapshot.docs) {
          const referralData = referralDoc.data();
          const referral: ReferralData = {
            id: referralDoc.id,
            ...referralData,
            referralDate: referralData.referral_date,
          };

          // Add patient info
          const patientData = patientDoc.data() as PatientData;
          referral.tb_code = patientData.tb_code;

          // Add user info if available
          if (patientData.user_ref) {
            const userDoc = await getDoc(patientData.user_ref);
            if (userDoc.exists()) {
              const userData = userDoc.data() as UserData;
              referral.patientName = `${userData.first_name || ""} ${
                userData.last_name || ""
              }`;
            }
          }

          // Only add if not already in the list
          if (!matchingReferrals.find((r) => r.id === referral.id)) {
            matchingReferrals.push(referral);
          }
        }
      }

      setReferrals(matchingReferrals);
      setHasMore(false); // Disable pagination for search results
    } catch (error) {
      console.error("Error searching referrals:", error);
      toast({
        title: "Search Error",
        description: "Failed to search referrals",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Load more referrals
  const loadMore = async () => {
    if (!lastVisible || isLoadingMore) return;

    try {
      setIsLoadingMore(true);

      const referralsQuery = query(
        collection(db, COLLECTIONS.DR_TB_REFERRALS),
        orderBy("date_referred", "desc"),
        startAfter(lastVisible),
        limit(pageSize)
      );

      const snapshot = await getDocs(referralsQuery);

      if (snapshot.docs.length > 0) {
        setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
        setHasMore(snapshot.docs.length === pageSize);

        // Process results
        const referralsData: ReferralData[] = [];

        for (const doc of snapshot.docs) {
          const referralData = doc.data();
          const referral: ReferralData = {
            id: doc.id,
            ...referralData,
            referralDate:
              referralData.date_referred || referralData.referral_date,
          };

          // Fetch patient data
          try {
            if (referral.patient_ref) {
              const patientDoc = await getDoc(referral.patient_ref);
              if (patientDoc.exists()) {
                const patientData = patientDoc.data() as PatientData;

                // Fetch user data for patient name
                if (patientData.user_ref) {
                  const userDoc = await getDoc(patientData.user_ref);
                  if (userDoc.exists()) {
                    const userData = userDoc.data() as UserData;
                    referral.patientName = `${userData.first_name || ""} ${
                      userData.last_name || ""
                    }`;
                  }
                }

                referral.tb_code = patientData.tb_code;
              }
            }
          } catch (error) {
            console.error("Error fetching patient data:", error);
          }

          referralsData.push(referral);
        }

        setReferrals((prev) => [...prev, ...referralsData]);
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error("Error loading more referrals:", error);
      toast({
        title: "Error",
        description: "Failed to load more referrals",
        variant: "destructive",
      });
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Load patients who need DR-TB referrals
  const loadPotentialReferrals = async () => {
    try {
      setLoadingPotentialReferrals(true);

      // First, find lab results with Rifampicin resistance
      const labResultsQuery = query(
        collection(db, COLLECTIONS.LAB_RESULTS),
        where("test_type", "==", "GeneXpert"),
        where("result", "==", "MTB Detected, Rifampicin Resistance Detected"),
        orderBy("test_date", "desc")
      );

      const labResultsSnapshot = await getDocs(labResultsQuery);

      if (labResultsSnapshot.empty) {
        setPotentialReferrals([]);
        return;
      }

      // Get unique patient references
      const patientRefs = new Map<
        string,
        {
          ref: DocumentReference;
          result: LabResultData;
          resultId: string;
        }
      >();

      labResultsSnapshot.docs.forEach((doc) => {
        const data = doc.data() as LabResultData;
        if (data.patient_ref) {
          patientRefs.set(data.patient_ref.path, {
            ref: data.patient_ref,
            result: data,
            resultId: doc.id,
          });
        }
      });

      // Prepare list of patients who need referrals
      const potentialPatients: PatientReferral[] = [];

      for (const [path, data] of patientRefs.entries()) {
        try {
          // Get patient document
          const patientDoc = await getDoc(data.ref);

          if (patientDoc.exists()) {
            const patientData = patientDoc.data() as PatientData;

            // Skip patients who are already referred - explicitly check for both referral_status and status
            if (
              patientData.referral_status === "referred_to_dr_tb" ||
              patientData.status === "Referred"
            ) {
              console.log(
                `Patient ${patientDoc.id} already referred, skipping`
              );
              continue;
            }

            // Check if patient already has an existing referral
            const existingReferralsQuery = query(
              collection(db, COLLECTIONS.DR_TB_REFERRALS),
              where("patient_ref", "==", data.ref)
            );

            const existingReferralsSnapshot = await getDocs(
              existingReferralsQuery
            );
            if (!existingReferralsSnapshot.empty) {
              console.log(
                `Patient ${patientDoc.id} has existing referral, skipping`
              );
              continue;
            }

            // Get user data
            let patientName = "Unknown Patient";
            if (patientData.user_ref) {
              const userDoc = await getDoc(patientData.user_ref);
              if (userDoc.exists()) {
                const userData = userDoc.data() as UserData;
                patientName = `${userData.first_name || ""} ${
                  userData.last_name || ""
                }`;
              }
            }

            potentialPatients.push({
              id: patientDoc.id,
              name: patientName,
              tb_code: patientData.tb_code || "Unknown",
              testDate: data.result.test_date?.toDate
                ? format(data.result.test_date.toDate(), "MMM d, yyyy")
                : "Unknown",
              resultId: data.resultId,
            });
          }
        } catch (error) {
          console.error("Error processing patient data:", error);
        }
      }

      setPotentialReferrals(potentialPatients);
    } catch (error) {
      console.error("Error loading potential referrals:", error);
      toast({
        title: "Error",
        description: "Failed to load potential referrals",
        variant: "destructive",
      });
    } finally {
      setLoadingPotentialReferrals(false);
    }
  };

  // Function to go to referral form for a specific patient
  const createReferralForPatient = (patientId: string) => {
    navigate(`/dashboard/refer-patient/${patientId}`);
    setShowPotentialReferralsDialog(false);
  };

  // View referral details
  const viewReferral = (referralId: string) => {
    navigate(`/dashboard/referrals/view/${referralId}`);
  };

  // Edit referral
  const editReferral = (referralId: string) => {
    console.log(`[ReferralsList] Navigating to edit with ID: ${referralId}`);
    if (referralId) {
      // Extra safety check
      navigate(`/dashboard/referrals/edit/${referralId}`);
    } else {
      console.error(
        "[ReferralsList] Attempted to navigate to edit with undefined ID!"
      );
    }
  };

  // Clear search and reload all referrals
  const clearSearch = () => {
    setSearchQuery("");
    // Reset pagination and reload
    setLastVisible(null);
    setReferrals([]);
    setIsLoading(true);

    const fetchReferrals = async () => {
      try {
        const referralsQuery = query(
          collection(db, COLLECTIONS.DR_TB_REFERRALS),
          orderBy("date_referred", "desc"),
          limit(pageSize)
        );

        const snapshot = await getDocs(referralsQuery);

        if (snapshot.docs.length > 0) {
          setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
          setHasMore(snapshot.docs.length === pageSize);
        } else {
          setHasMore(false);
        }

        const referralsData: ReferralData[] = [];

        for (const doc of snapshot.docs) {
          const referralData = doc.data();
          const referral: ReferralData = {
            id: doc.id,
            ...referralData,
            referralDate:
              referralData.date_referred || referralData.referral_date,
          };

          // Fetch patient data
          try {
            if (referral.patient_ref) {
              const patientDoc = await getDoc(referral.patient_ref);
              if (patientDoc.exists()) {
                const patientData = patientDoc.data() as PatientData;

                // Fetch user data for patient name
                if (patientData.user_ref) {
                  const userDoc = await getDoc(patientData.user_ref);
                  if (userDoc.exists()) {
                    const userData = userDoc.data() as UserData;
                    referral.patientName = `${userData.first_name || ""} ${
                      userData.last_name || ""
                    }`;
                  }
                }

                referral.tb_code = patientData.tb_code;
              }
            }
          } catch (error) {
            console.error("Error fetching patient data:", error);
          }

          referralsData.push(referral);
        }

        setReferrals(referralsData);
      } catch (error) {
        console.error("Error reloading referrals:", error);
        toast({
          title: "Error",
          description: "Failed to reload referrals",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchReferrals();
  };

  // Filter potential referrals
  const filteredPotentialReferrals = useMemo(() => {
    if (!potentialReferralFilter) return potentialReferrals;

    const searchTermLower = potentialReferralFilter.toLowerCase();
    return potentialReferrals.filter(
      (patient) =>
        patient.name.toLowerCase().includes(searchTermLower) ||
        patient.tb_code.toLowerCase().includes(searchTermLower)
    );
  }, [potentialReferrals, potentialReferralFilter]);

  // Update referral status
  const updateReferralStatus = async (
    referralId: string,
    newStatus: string
  ) => {
    try {
      setUpdatingStatus(referralId);

      // Update the referral document
      const referralRef = doc(db, COLLECTIONS.DR_TB_REFERRALS, referralId);
      await updateDoc(referralRef, {
        status: newStatus,
        updated_at: serverTimestamp(),
      });

      // Update in the local state
      setReferrals((prevReferrals) =>
        prevReferrals.map((ref) =>
          ref.id === referralId ? { ...ref, status: newStatus } : ref
        )
      );

      toast({
        title: "Status Updated",
        description: `Referral status changed to ${newStatus}`,
      });
    } catch (error) {
      console.error("Error updating referral status:", error);
      toast({
        title: "Update Failed",
        description: "Could not update referral status",
        variant: "destructive",
      });
    } finally {
      setUpdatingStatus(null);
    }
  };

  return (
    <>
      <div className="container mx-auto py-8 px-4">
        <Card>
          <CardHeader className="flex flex-col md:flex-row md:items-center justify-between space-y-2 md:space-y-0 pb-2">
            <div>
              <CardTitle className="text-xl font-bold">
                Patient Referrals
              </CardTitle>
              <CardDescription>
                Manage and track patient referrals to facilities
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setShowPotentialReferralsDialog(true);
                  loadPotentialReferrals();
                }}
                className="flex items-center gap-2"
              >
                <AlertTriangle className="h-4 w-4 text-red-500" />
                Find Patients Needing Referral
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4">
              <div className="relative w-full md:w-96">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search by name, TB code, or facility..."
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSearch();
                    }
                  }}
                />
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto">
                <Button
                  disabled={searchQuery.trim() === ""}
                  variant="outline"
                  onClick={handleSearch}
                >
                  Search
                </Button>
                {searchQuery && (
                  <Button
                    variant="ghost"
                    onClick={clearSearch}
                    size="icon"
                    className="px-0"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : referrals.length === 0 ? (
              <div className="text-center py-8 border rounded-lg bg-muted/50">
                <FileWarning className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <h3 className="text-lg font-medium">No Referrals Found</h3>
                <p className="text-muted-foreground mt-1">
                  {searchQuery
                    ? "No referrals match your search criteria"
                    : "No referrals have been recorded yet"}
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>TB Code</TableHead>
                        <TableHead>Patient Name</TableHead>
                        <TableHead>Referral Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {referrals.map((referral) => (
                        <TableRow key={referral.id}>
                          <TableCell className="font-medium">
                            {referral.tb_code || "Unknown"}
                          </TableCell>
                          <TableCell>
                            {referral.patientName || "Unknown"}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center">
                              <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
                              {referral.referralDate?.toDate
                                ? format(
                                    referral.referralDate.toDate(),
                                    "MMM d, yyyy"
                                  )
                                : "Unknown"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                referral.status === "Completed"
                                  ? "success"
                                  : referral.status === "In Progress"
                                  ? "warning"
                                  : "secondary"
                              }
                            >
                              {referral.status || "Pending"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => viewReferral(referral.id)}
                              >
                                View
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => editReferral(referral.id)}
                              >
                                Edit
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={updatingStatus === referral.id}
                                  >
                                    {updatingStatus === referral.id ? (
                                      <RefreshCw className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <MoreVertical className="h-4 w-4" />
                                    )}
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    disabled={referral.status === "Pending"}
                                    onClick={() =>
                                      updateReferralStatus(
                                        referral.id,
                                        "Pending"
                                      )
                                    }
                                  >
                                    Set as Pending
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={referral.status === "In Progress"}
                                    onClick={() =>
                                      updateReferralStatus(
                                        referral.id,
                                        "In Progress"
                                      )
                                    }
                                  >
                                    Set as In Progress
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={referral.status === "Completed"}
                                    onClick={() =>
                                      updateReferralStatus(
                                        referral.id,
                                        "Completed"
                                      )
                                    }
                                  >
                                    Set as Completed
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={referral.status === "Rejected"}
                                    onClick={() =>
                                      updateReferralStatus(
                                        referral.id,
                                        "Rejected"
                                      )
                                    }
                                  >
                                    Set as Rejected
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {hasMore && (
                  <div className="flex justify-center mt-4">
                    <Button
                      variant="outline"
                      onClick={loadMore}
                      disabled={isLoadingMore}
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        <>
                          Load More
                          <ChevronRight className="ml-2 h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Dialog for showing potential referrals */}
        <Dialog
          open={showPotentialReferralsDialog}
          onOpenChange={setShowPotentialReferralsDialog}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center">
                <AlertTriangle className="text-red-500 mr-2 h-5 w-5" />
                Patients Needing Referral
              </DialogTitle>
              <DialogDescription>
                These patients have Rifampicin-resistant TB results and need
                referral to a DR-TB center.
              </DialogDescription>
            </DialogHeader>

            <div className="my-4">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search by name or TB code..."
                  className="pl-8"
                  value={potentialReferralFilter}
                  onChange={(e) => setPotentialReferralFilter(e.target.value)}
                />
              </div>
            </div>

            <ScrollArea className="max-h-[400px] mt-4">
              {loadingPotentialReferrals ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : potentialReferrals.length === 0 ? (
                <div className="text-center py-8">
                  <FileWarning className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                  <h3 className="font-medium mb-1">No Patients Found</h3>
                  <p className="text-sm text-muted-foreground">
                    No patients with Rifampicin-resistant TB results need
                    referral at this time.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredPotentialReferrals.map((patient) => (
                    <div
                      key={patient.id}
                      className="border rounded-md p-3 bg-red-50"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h4 className="font-medium">{patient.name}</h4>
                          <p className="text-sm text-muted-foreground">
                            TB Code: {patient.tb_code}
                          </p>
                        </div>
                        <Badge variant="destructive">
                          Rifampicin Resistant
                        </Badge>
                      </div>
                      <p className="text-xs mb-3">
                        <Calendar className="inline h-3 w-3 mr-1" />
                        GeneXpert Result: {patient.testDate}
                      </p>
                      <Button
                        onClick={() => createReferralForPatient(patient.id)}
                        className="w-full"
                        size="sm"
                      >
                        Create Referral
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            <div className="flex justify-between mt-4">
              <Button
                variant="outline"
                onClick={() => setShowPotentialReferralsDialog(false)}
              >
                Close
              </Button>
              <Button
                variant="secondary"
                onClick={() => navigate("/dashboard/patients")}
              >
                View All Patients
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}
