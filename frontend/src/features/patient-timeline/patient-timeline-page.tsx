import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  orderBy,
  limit,
  startAfter,
  DocumentSnapshot,
  DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";
import {
  Activity,
  Calendar,
  Info,
  AlertTriangle,
  FileCheck,
  Pill,
  ClipboardCheck,
  ChevronDown,
  Check,
  ChevronsUpDown,
  Search,
  Loader2,
  User,
  MapPin,
  Tag,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { cn } from "@/lib/utils";

import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export function PatientTimelinePage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(
    () => patientId || null
  );
  const [timeline, setTimeline] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastVisible, setLastVisible] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 20;
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectDialogOpen, setSelectDialogOpen] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [filteredPatients, setFilteredPatients] = useState<any[]>([]);

  // Fetch patients for dropdown
  useEffect(() => {
    const fetchPatients = async () => {
      if (loading) return;

      try {
        setLoading(true);
        const patientsQuery = query(collection(db, "patients"));
        const querySnapshot = await getDocs(patientsQuery);

        const patientData = await Promise.all(
          querySnapshot.docs.map(async (patientDoc) => {
            const data = patientDoc.data();
            // Get user data - ensure we're using document reference properly
            const userRef = data.user_ref as DocumentReference;

            // Query users collection by reference path
            const userSnapshot = await getDocs(
              query(
                collection(db, "users"),
                where("__name__", "==", userRef.id)
              )
            );
            const userData = userSnapshot.docs[0]?.data() || {};

            return {
              id: patientDoc.id,
              docRef: patientDoc.ref, // Store document reference
              tb_code: data.tb_code,
              name: `${userData.first_name || ""} ${userData.last_name || ""}`,
              firstName: userData.first_name || "",
              lastName: userData.last_name || "",
              city: userData.city || "",
              barangay: userData.barangay || "",
              patientType: data.patient_type || "Unknown",
              created_at: data.created_at?.toDate() || new Date(),
              ...data,
            };
          })
        );

        setPatients(patientData);
        setFilteredPatients(patientData);

        // Set initial selected patient from URL param
        if (patientId && !selectedPatient) {
          setSelectedPatient(patientId);
        }
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          title: "Error",
          description: "Failed to fetch patient data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchPatients();
  }, [patientId, toast]);

  // Fetch initial timeline data when patient is selected
  useEffect(() => {
    const fetchTimeline = async () => {
      if (!selectedPatient) {
        console.log("No patient selected, skipping timeline fetch");
        return;
      }

      // Prevent refetching if we're already loading
      if (loading) {
        console.log("Already loading data, skipping duplicate fetch");
        return;
      }

      try {
        setLoading(true);
        console.log("Fetching timeline for patient:", selectedPatient);

        // Create proper document reference
        const patientRef = doc(db, "patients", selectedPatient);

        // Initial query with limit for pagination
        const timelineQuery = query(
          collection(db, "patient_timeline"),
          where("patient_ref", "==", patientRef),
          orderBy("created_at", "desc"),
          limit(PAGE_SIZE)
        );

        const querySnapshot = await getDocs(timelineQuery);

        if (querySnapshot.empty) {
          setTimeline([]);
          setHasMore(false);
          console.log(
            "No timeline entries found for patient:",
            selectedPatient
          );
          return;
        }

        // Process timeline entries
        const timelineData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          created_at: doc.data().created_at?.toDate() || new Date(),
        }));

        // Set the last document for pagination
        setLastVisible(querySnapshot.docs[querySnapshot.docs.length - 1]);

        // Check if there might be more entries
        setHasMore(querySnapshot.docs.length === PAGE_SIZE);

        console.log(`Found ${timelineData.length} timeline entries`);

        // Set timeline data
        setTimeline(timelineData);
      } catch (error) {
        console.error("Error fetching timeline:", error);
        toast({
          title: "Error",
          description: "Failed to fetch patient timeline.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    // When patient changes, reset timeline and fetch new data
    setTimeline([]);
    setLastVisible(null);
    setHasMore(true);
    fetchTimeline();
  }, [selectedPatient, toast, PAGE_SIZE]);

  // Load more timeline entries
  const loadMoreTimeline = async () => {
    if (!selectedPatient || !hasMore || !lastVisible) return;

    try {
      setLoading(true);

      // Create proper document reference
      const patientRef = doc(db, "patients", selectedPatient);

      // Query more entries starting after the last visible document
      const timelineQuery = query(
        collection(db, "patient_timeline"),
        where("patient_ref", "==", patientRef),
        orderBy("created_at", "desc"),
        startAfter(lastVisible),
        limit(PAGE_SIZE)
      );

      const querySnapshot = await getDocs(timelineQuery);

      if (querySnapshot.empty) {
        setHasMore(false);
        return;
      }

      // Process new timeline entries
      const timelineData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        created_at: doc.data().created_at?.toDate() || new Date(),
      }));

      // Update the last document for pagination
      setLastVisible(querySnapshot.docs[querySnapshot.docs.length - 1]);

      // Check if there might be more entries
      setHasMore(querySnapshot.docs.length === PAGE_SIZE);

      // Append new entries to timeline
      setTimeline((prevTimeline) => [...prevTimeline, ...timelineData]);
    } catch (error) {
      console.error("Error loading more timeline entries:", error);
      toast({
        title: "Error",
        description: "Failed to load more timeline entries.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Get appropriate icon based on timeline entry content
  const getTimelineIcon = (info: string | undefined) => {
    // Add null check to prevent error when info is undefined
    if (!info) return <Info className="h-5 w-5 text-gray-500" />;

    const lowerInfo = info.toLowerCase();

    if (lowerInfo.includes("medication") || lowerInfo.includes("dose")) {
      return <Pill className="h-5 w-5 text-blue-500" />;
    } else if (lowerInfo.includes("checkup") || lowerInfo.includes("visit")) {
      return <ClipboardCheck className="h-5 w-5 text-green-500" />;
    } else if (lowerInfo.includes("test") || lowerInfo.includes("lab")) {
      return <FileCheck className="h-5 w-5 text-purple-500" />;
    } else if (
      lowerInfo.includes("adverse") ||
      lowerInfo.includes("reaction")
    ) {
      return <AlertTriangle className="h-5 w-5 text-red-500" />;
    } else if (
      lowerInfo.includes("recovery") ||
      lowerInfo.includes("milestone")
    ) {
      return <Activity className="h-5 w-5 text-green-500" />;
    } else {
      return <Info className="h-5 w-5 text-gray-500" />;
    }
  };

  // Get patient type badge color
  const getPatientTypeBadge = (type: string) => {
    switch (type?.toLowerCase()) {
      case "new":
        return <Badge variant="default">New</Badge>;
      case "returning":
        return <Badge variant="secondary">Returning</Badge>;
      case "referred":
        return <Badge variant="outline">Referred</Badge>;
      default:
        return <Badge variant="outline">{type || "Unknown"}</Badge>;
    }
  };

  // Enhanced patient search functionality
  const handleSearch = useCallback(
    (query: string, filter: string) => {
      setIsSearching(true);
      if (!query || query.length < 2) {
        // If no query but filter is set, apply only the filter
        if (filter !== "all") {
          const filteredByType = patients.filter(
            (patient) => patient.patientType?.toLowerCase() === filter
          );
          setFilteredPatients(filteredByType);
        } else {
          setFilteredPatients(patients);
        }
        setIsSearching(false);
        return;
      }

      const lowercaseQuery = query.toLowerCase();
      let results = patients;

      // Apply type filter if not "all"
      if (filter !== "all") {
        results = results.filter(
          (patient) => patient.patientType?.toLowerCase() === filter
        );
      }

      // Then apply search filter
      results = results.filter((patient) => {
        const fullName = patient.name ? patient.name.toLowerCase() : "";
        const firstName = patient.firstName?.toLowerCase() || "";
        const lastName = patient.lastName?.toLowerCase() || "";
        const tbCode = patient.tb_code?.toLowerCase() || "";
        const city = patient.city?.toLowerCase() || "";
        const barangay = patient.barangay?.toLowerCase() || "";

        return (
          fullName.includes(lowercaseQuery) ||
          firstName.includes(lowercaseQuery) ||
          lastName.includes(lowercaseQuery) ||
          tbCode.includes(lowercaseQuery) ||
          city.includes(lowercaseQuery) ||
          barangay.includes(lowercaseQuery)
        );
      });

      setFilteredPatients(results);
      setIsSearching(false);
    },
    [patients]
  );

  useEffect(() => {
    handleSearch(searchQuery, selectedFilter);
  }, [searchQuery, selectedFilter, handleSearch]);

  const handlePatientSelect = (patientId: string) => {
    console.log("Selecting patient:", patientId);

    // Only update if the patient has changed to prevent unnecessary state updates
    if (selectedPatient !== patientId) {
      setSelectedPatient(patientId);

      // Update URL when patient is selected for bookmarking and sharing
      navigate(`/dashboard/patient-timeline/${patientId}`, { replace: true });
    }

    setSelectDialogOpen(false);
    setSearchQuery("");
  };

  return (
    <div className="container mx-auto py-6">
      <h1 className="text-3xl font-bold mb-6">Patient Timeline</h1>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>View Patient Timeline</CardTitle>
          <CardDescription>
            Select a patient to view their complete timeline of care events
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6">
            <div className="flex flex-col gap-2 mb-4">
              <Label>Select Patient</Label>
              <div className="flex flex-col space-y-4">
                <Button
                  variant="outline"
                  className="w-full justify-between border-2"
                  onClick={() => setSelectDialogOpen(true)}
                >
                  {selectedPatient ? (
                    <div className="flex items-center gap-2 text-left overflow-hidden">
                      <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="truncate">
                        <span className="font-medium">
                          {patients.find((p) => p.id === selectedPatient)
                            ?.name || "Unknown Patient"}
                        </span>
                        <span className="text-xs text-muted-foreground ml-1">
                          (TB:{" "}
                          {patients.find((p) => p.id === selectedPatient)
                            ?.tb_code || "No TB Code"}
                          )
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Search className="h-4 w-4" />
                      <span>Search patients...</span>
                    </div>
                  )}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>

                <Dialog
                  open={selectDialogOpen}
                  onOpenChange={setSelectDialogOpen}
                >
                  <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                      <DialogTitle>Select Patient</DialogTitle>
                      <DialogDescription>
                        Search for a patient by name, TB code, or location
                      </DialogDescription>
                    </DialogHeader>

                    <div className="flex flex-col gap-4">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center border rounded-md flex-1 overflow-hidden bg-background">
                          <Search className="h-4 w-4 ml-2 shrink-0 text-muted-foreground" />
                          <Input
                            placeholder="Search by name, TB code, location..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                          />
                          {searchQuery && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => setSearchQuery("")}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                        <Select
                          value={selectedFilter}
                          onValueChange={setSelectedFilter}
                        >
                          <SelectTrigger className="w-fit bg-background">
                            <SelectValue placeholder="Filter" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Patients</SelectItem>
                            <SelectItem value="new">New Patients</SelectItem>
                            <SelectItem value="returning">
                              Returning Patients
                            </SelectItem>
                            <SelectItem value="referred">
                              Referred Patients
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="border rounded-md overflow-hidden">
                        <ScrollArea className="h-[320px]">
                          {filteredPatients.length === 0 && !isSearching ? (
                            <div className="p-6 text-center text-muted-foreground">
                              No patients found matching your criteria
                            </div>
                          ) : isSearching ? (
                            <div className="flex items-center justify-center p-6">
                              <Loader2 className="h-6 w-6 mr-2 animate-spin" />
                              <span>Searching...</span>
                            </div>
                          ) : (
                            <div>
                              {filteredPatients.map((patient) => (
                                <div
                                  key={patient.id}
                                  className={cn(
                                    "flex items-start px-4 py-3 cursor-pointer hover:bg-accent active:bg-accent/70",
                                    selectedPatient === patient.id &&
                                      "bg-accent/50"
                                  )}
                                  onClick={() =>
                                    handlePatientSelect(patient.id)
                                  }
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="font-medium truncate">
                                        {patient.name}
                                      </span>
                                      {getPatientTypeBadge(patient.patientType)}
                                      {selectedPatient === patient.id && (
                                        <Check className="h-4 w-4 text-primary ml-auto" />
                                      )}
                                    </div>
                                    <div className="flex flex-col sm:flex-row gap-1 sm:gap-3 text-xs text-muted-foreground">
                                      <div className="flex items-center">
                                        <Tag className="h-3 w-3 mr-1 shrink-0" />
                                        <span className="truncate">
                                          TB Code: {patient.tb_code}
                                        </span>
                                      </div>
                                      {(patient.city || patient.barangay) && (
                                        <div className="flex items-center">
                                          <MapPin className="h-3 w-3 mr-1 shrink-0" />
                                          <span className="truncate">
                                            {[patient.barangay, patient.city]
                                              .filter(Boolean)
                                              .join(", ")}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </ScrollArea>
                      </div>

                      {filteredPatients.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {filteredPatients.length} patient
                          {filteredPatients.length !== 1 ? "s" : ""} found.
                          Click to select.
                        </div>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedPatient && (
        <div className="mb-6">
          <h2 className="text-xl font-semibold mb-4">
            Timeline for{" "}
            {patients.find((p) => p.id === selectedPatient)?.name || "Patient"}
          </h2>

          {loading && timeline.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-10 h-10 rounded-full bg-muted animate-pulse"></div>
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-muted animate-pulse rounded"></div>
                    <div className="h-3 bg-muted animate-pulse rounded w-1/3"></div>
                  </div>
                </div>
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-10 h-10 rounded-full bg-muted animate-pulse"></div>
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-muted animate-pulse rounded"></div>
                    <div className="h-3 bg-muted animate-pulse rounded w-1/4"></div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-muted animate-pulse"></div>
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-muted animate-pulse rounded"></div>
                    <div className="h-3 bg-muted animate-pulse rounded w-2/5"></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : timeline.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center">
                <Info className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
                <p>No timeline entries found for this patient.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="relative">
              {/* Timeline line */}
              <div className="absolute left-[31px] top-6 bottom-10 w-0.5 bg-border"></div>

              {/* Timeline entries */}
              <div className="space-y-6">
                {timeline.map((entry, index) => (
                  <div key={entry.id} className="flex gap-4 relative">
                    <div className="mt-2 w-10 h-10 rounded-full bg-background border flex items-center justify-center flex-shrink-0">
                      {getTimelineIcon(entry.info)}
                    </div>
                    <div className="flex-1 bg-muted/30 rounded-lg p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm">{entry.info}</p>
                          <div className="flex items-center text-xs text-muted-foreground">
                            <Calendar className="h-3 w-3 mr-1" />
                            <span>
                              {format(entry.created_at, "PPP 'at' p")}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Load more button */}
              {hasMore && (
                <div className="flex justify-center mt-6">
                  <Button
                    variant="outline"
                    onClick={loadMoreTimeline}
                    disabled={loading}
                    className="gap-2"
                  >
                    {loading ? "Loading..." : "Load More"}
                    {!loading && <ChevronDown className="h-4 w-4" />}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
