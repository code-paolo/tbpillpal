import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  orderBy,
  DocumentReference,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Search, Plus, Edit, Calendar } from "lucide-react";

interface TreatmentPhase {
  id: string;
  treatment_plan_ref: DocumentReference;
  patient_ref: DocumentReference;
  tb_code: string;
  phase_name: string;
  phase_number: number;
  start_date: Timestamp;
  end_date: Timestamp;
  treatment_status: string;
  description?: string;
  outcome?: string;
  outcome_definition?: string;
  created_at: Timestamp;
  updated_at: Timestamp;
  // Additional fields for display
  patient_name?: string;
  plan_name?: string;
}

interface TreatmentPhaseListProps {
  initialPatientId?: string;
  initialPlanId?: string;
}

export function TreatmentPhaseList({
  initialPatientId,
  initialPlanId,
}: TreatmentPhaseListProps) {
  const [phases, setPhases] = useState<TreatmentPhase[]>([]);
  const [filteredPhases, setFilteredPhases] = useState<TreatmentPhase[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(
    initialPatientId || null
  );
  const [selectedPlan, setSelectedPlan] = useState<string | null>(
    initialPlanId || null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Fetch patients
  useEffect(() => {
    const fetchPatients = async () => {
      try {
        setLoading(true);
        const patientsQuery = query(collection(db, "patients"));
        const patientsSnapshot = await getDocs(patientsQuery);

        const patientData = await Promise.all(
          patientsSnapshot.docs.map(async (patientDoc) => {
            const data = patientDoc.data();
            // Get user data
            const userRef = data.user_ref as DocumentReference;

            try {
              const userDoc = await getDoc(userRef);
              if (!userDoc.exists()) return null;

              const userData = userDoc.data();
              return {
                id: patientDoc.id,
                docRef: patientDoc.ref,
                tb_code: data.tb_code,
                name: `${userData.first_name || ""} ${
                  userData.last_name || ""
                }`,
                ...data,
              };
            } catch (err) {
              console.error("Error fetching user data:", err);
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
        setLoading(false);
      }
    };

    fetchPatients();
  }, [toast]);

  // Fetch treatment plans
  useEffect(() => {
    const fetchTreatmentPlans = async () => {
      try {
        setLoading(true);
        const plansQuery = query(collection(db, "treatment_plans"));
        const plansSnapshot = await getDocs(plansQuery);

        const planData = await Promise.all(
          plansSnapshot.docs.map(async (planDoc) => {
            const data = planDoc.data();
            // Get patient data
            const patientRef = data.patient_ref as DocumentReference;

            try {
              const patientDoc = await getDoc(patientRef);
              if (!patientDoc.exists()) return null;

              const patientData = patientDoc.data();
              const userRef = patientData.user_ref as DocumentReference;

              let patientName = "Unknown Patient";
              if (userRef) {
                try {
                  const userDoc = await getDoc(userRef);
                  if (userDoc.exists()) {
                    const userData = userDoc.data();
                    patientName = `${userData.first_name || ""} ${
                      userData.last_name || ""
                    }`;
                  }
                } catch (err) {
                  console.error("Error fetching user data:", err);
                }
              }

              return {
                id: planDoc.id,
                docRef: planDoc.ref,
                patient_ref: patientRef,
                patient_id: patientRef.id,
                patient_name: patientName,
                regimen_name: data.regimen_name || "Treatment Plan",
                ...data,
              };
            } catch (err) {
              console.error("Error fetching patient data:", err);
              return null;
            }
          })
        );

        const validPlans = planData.filter((p) => p !== null);
        setTreatmentPlans(validPlans);

        // If initialPlanId is set, filter patients to match the plan
        if (initialPlanId) {
          const plan = validPlans.find((p) => p.id === initialPlanId);
          if (plan) {
            setSelectedPatient(plan.patient_id);
          }
        }
      } catch (error) {
        console.error("Error fetching treatment plans:", error);
        toast({
          title: "Error",
          description: "Failed to fetch treatment plan data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchTreatmentPlans();
  }, [initialPlanId, toast]);

  // Fetch treatment phases
  useEffect(() => {
    const fetchTreatmentPhases = async () => {
      try {
        setLoading(true);

        // Build the query based on filters
        let phasesQuery;

        if (selectedPlan) {
          // If a specific plan is selected
          const planRef = doc(db, "treatment_plans", selectedPlan);
          phasesQuery = query(
            collection(db, "treatment_phases"),
            where("treatment_plan_ref", "==", planRef),
            orderBy("phase_number", "asc")
          );
        } else if (selectedPatient) {
          // If only a patient is selected
          const patientRef = doc(db, "patients", selectedPatient);
          phasesQuery = query(
            collection(db, "treatment_phases"),
            where("patient_ref", "==", patientRef),
            orderBy("phase_number", "asc")
          );
        } else {
          // No filters, get all phases
          phasesQuery = query(
            collection(db, "treatment_phases"),
            orderBy("created_at", "desc")
          );
        }

        const phasesSnapshot = await getDocs(phasesQuery);

        if (phasesSnapshot.empty) {
          setPhases([]);
          setFilteredPhases([]);
          return;
        }

        // Process phase data with plan and patient info
        const phaseData = await Promise.all(
          phasesSnapshot.docs.map(async (phaseDoc) => {
            const data = phaseDoc.data() as TreatmentPhase;

            // Get treatment plan info
            let planName = "Unknown Plan";
            let patientName = "Unknown Patient";

            try {
              const planRef = data.treatment_plan_ref;
              const planDoc = await getDoc(planRef);

              if (planDoc.exists()) {
                const planData = planDoc.data();
                planName = planData.regimen_name || "Treatment Plan";

                // Get patient info
                const patientRef = data.patient_ref;
                const patientDoc = await getDoc(patientRef);

                if (patientDoc.exists()) {
                  const patientData = patientDoc.data();
                  const userRef = patientData.user_ref as DocumentReference;

                  if (userRef) {
                    const userDoc = await getDoc(userRef);
                    if (userDoc.exists()) {
                      const userData = userDoc.data();
                      patientName = `${userData.first_name || ""} ${
                        userData.last_name || ""
                      }`;
                    }
                  }
                }
              }
            } catch (err) {
              console.error("Error fetching related data:", err);
            }

            return {
              id: phaseDoc.id,
              ...data,
              patient_name: patientName,
              plan_name: planName,
            };
          })
        );

        setPhases(phaseData);
        applyFilters(phaseData, searchQuery, statusFilter);
      } catch (error) {
        console.error("Error fetching treatment phases:", error);
        toast({
          title: "Error",
          description: "Failed to fetch treatment phase data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchTreatmentPhases();
  }, [selectedPatient, selectedPlan, toast]);

  // Apply filters to phases
  const applyFilters = (
    data: TreatmentPhase[],
    query: string,
    status: string | null
  ) => {
    let filtered = [...data];

    // Apply search query
    if (query) {
      const lowerQuery = query.toLowerCase();
      filtered = filtered.filter(
        (phase) =>
          phase.phase_name.toLowerCase().includes(lowerQuery) ||
          phase.tb_code.toLowerCase().includes(lowerQuery) ||
          phase.patient_name?.toLowerCase().includes(lowerQuery) ||
          phase.plan_name?.toLowerCase().includes(lowerQuery) ||
          phase.description?.toLowerCase().includes(lowerQuery)
      );
    }

    // Apply status filter
    if (status) {
      filtered = filtered.filter((phase) => phase.treatment_status === status);
    }

    setFilteredPhases(filtered);
  };

  // Handle search input change
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    applyFilters(phases, query, statusFilter);
  };

  // Handle status filter change
  const handleStatusFilterChange = (value: string) => {
    const status = value === "all" ? null : value;
    setStatusFilter(status);
    applyFilters(phases, searchQuery, status);
  };

  // Handle patient selection
  const handlePatientChange = (patientId: string) => {
    setSelectedPatient(patientId === "all" ? null : patientId);
    // Reset plan selection if patient changes
    setSelectedPlan(null);
  };

  // Handle plan selection
  const handlePlanChange = (planId: string) => {
    setSelectedPlan(planId === "all" ? null : planId);

    // If a plan is selected, also set the patient
    if (planId !== "all") {
      const plan = treatmentPlans.find((p) => p.id === planId);
      if (plan) {
        setSelectedPatient(plan.patient_id);
      }
    }
  };

  // Navigate to create new phase
  const handleCreatePhase = () => {
    const url = selectedPlan
      ? `/dashboard/treatment-phases/create/${selectedPlan}`
      : "/dashboard/treatment-phases/create";
    navigate(url);
  };

  // Navigate to edit phase
  const handleEditPhase = (phaseId: string) => {
    navigate(`/dashboard/treatment-phases/edit/${phaseId}`);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Treatment Phases</CardTitle>
        <CardDescription>
          Manage and track patient treatment phases
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Filters and search */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Search phases..."
                  className="pl-8"
                  value={searchQuery}
                  onChange={handleSearchChange}
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Select
                value={selectedPatient || "all"}
                onValueChange={handlePatientChange}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Select Patient" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Patients</SelectItem>
                  {patients.map((patient) => (
                    <SelectItem key={patient.id} value={patient.id}>
                      {patient.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={selectedPlan || "all"}
                onValueChange={handlePlanChange}
                disabled={!selectedPatient}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Select Plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Plans</SelectItem>
                  {treatmentPlans
                    .filter(
                      (plan) =>
                        !selectedPatient || plan.patient_id === selectedPatient
                    )
                    .map((plan) => (
                      <SelectItem key={plan.id} value={plan.id}>
                        {plan.regimen_name || "Treatment Plan"}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter || "all"}
                onValueChange={handleStatusFilterChange}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Ongoing">Ongoing</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button onClick={handleCreatePhase}>
              <Plus className="h-4 w-4 mr-2" />
              New Phase
            </Button>
          </div>

          {/* Treatment phases table */}
          {loading ? (
            <div className="text-center py-10">Loading treatment phases...</div>
          ) : filteredPhases.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              No treatment phases found.
              {selectedPatient || selectedPlan || searchQuery || statusFilter
                ? " Try adjusting your filters."
                : " Create a new phase to get started."}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead>
                    <TableHead>TB Code</TableHead>
                    <TableHead>Phase</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPhases.map((phase) => (
                    <TableRow key={phase.id}>
                      <TableCell className="font-medium">
                        {phase.patient_name}
                      </TableCell>
                      <TableCell>{phase.tb_code}</TableCell>
                      <TableCell>
                        {phase.phase_name} (Phase {phase.phase_number})
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            phase.treatment_status === "Completed"
                              ? "bg-green-100 text-green-800"
                              : phase.treatment_status === "Ongoing"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-yellow-100 text-yellow-800"
                          }`}
                        >
                          {phase.treatment_status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center">
                          <Calendar className="h-4 w-4 mr-1 text-muted-foreground" />
                          <span className="text-xs">
                            {phase.start_date &&
                              format(
                                phase.start_date.toDate(),
                                "MMM d, yyyy"
                              )}{" "}
                            -
                            {phase.end_date &&
                              format(phase.end_date.toDate(), "MMM d, yyyy")}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditPhase(phase.id)}
                        >
                          <Edit className="h-4 w-4 mr-1" />
                          Edit
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
