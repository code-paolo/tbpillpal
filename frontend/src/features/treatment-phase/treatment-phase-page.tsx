import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useParams, useNavigate, Routes, Route } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAutoFillTbCode } from "@/hooks/use-auto-fill-tb-code";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  addDoc,
  updateDoc,
  serverTimestamp,
  DocumentReference,
  Timestamp,
  query,
  where,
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
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { format, addDays } from "date-fns";
import { CalendarIcon, Plus } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TreatmentPhaseList } from "./components/treatment-phase-list";

// Define schema for treatment phase
const treatmentPhaseSchema = z.object({
  treatment_plan_ref: z.any(), // Will be converted to DocumentReference
  tb_code: z.string().min(1, "TB Code is required"),
  phase_name: z.string().min(1, "Phase name is required"),
  phase_number: z.coerce.number().min(1).max(10),
  start_date: z.date({
    required_error: "Start date is required",
  }),
  end_date: z.date({
    required_error: "End date is required",
  }),
  treatment_status: z.enum(["Pending", "Ongoing", "Completed"]),
  description: z.string().optional(),
  outcome: z.string().optional(),
  outcome_definition: z.string().optional(),
});

type TreatmentPhaseFormValues = z.infer<typeof treatmentPhaseSchema>;

// Main component that handles routing between list view and form views
export function TreatmentPhasePage() {
  const navigate = useNavigate();

  return (
    <div className="container mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Treatment Phases</h1>
        <Button onClick={() => navigate("/dashboard/treatment-phases/create")}>
          <Plus className="h-4 w-4 mr-2" />
          New Phase
        </Button>
      </div>

      <Routes>
        <Route path="/" element={<TreatmentPhaseListView />} />
        <Route path="/create" element={<TreatmentPhaseForm />} />
        <Route path="/create/:planId" element={<TreatmentPhaseForm />} />
        <Route path="/edit/:phaseId" element={<TreatmentPhaseForm />} />
      </Routes>
    </div>
  );
}

// List view component
function TreatmentPhaseListView() {
  const { planId, patientId } = useParams<{
    planId?: string;
    patientId?: string;
  }>();

  return (
    <TreatmentPhaseList initialPlanId={planId} initialPatientId={patientId} />
  );
}

// Form component for creating/editing treatment phases
function TreatmentPhaseForm() {
  const { phaseId, planId } = useParams<{
    phaseId?: string;
    planId?: string;
  }>();
  const [treatmentPlans, setTreatmentPlans] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Initialize form
  const form = useForm<TreatmentPhaseFormValues>({
    resolver: zodResolver(treatmentPhaseSchema),
    defaultValues: {
      treatment_plan_ref: planId
        ? doc(db, "treatment_plans", planId)
        : undefined,
      tb_code: "",
      phase_name: "Intensive",
      phase_number: 1,
      start_date: new Date(),
      end_date: addDays(new Date(), 60), // Default to 60 days (typical intensive phase)
      treatment_status: "Pending",
      description: "",
      outcome: "",
      outcome_definition: "",
    },
  });

  // Get the selected patient for auto-filling tb_code
  const [selectedPatientData, setSelectedPatientData] = useState<any>(null);

  // Use the auto-fill hook for tb_code
  useAutoFillTbCode(form, selectedPatientData);

  // Fetch patients and treatment plans with improved error handling
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        // Fetch patients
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
              return {
                id: patientDoc.id,
                docRef: patientDoc.ref,
                tb_code: data.tb_code,
                name: `Patient (${data.tb_code})`,
                ...data,
              };
            }
          })
        );

        const validPatients = patientData.filter((p) => p !== null);
        setPatients(validPatients);

        // Fetch treatment plans
        const plansQuery = query(collection(db, "treatment_plans"));
        const plansSnapshot = await getDocs(plansQuery);

        const planData = await Promise.all(
          plansSnapshot.docs.map(async (planDoc) => {
            const data = planDoc.data();
            // Get patient data
            const patientRef = data.patient_ref as DocumentReference;

            try {
              const patientDoc = await getDoc(patientRef);
              if (!patientDoc.exists()) {
                return {
                  id: planDoc.id,
                  docRef: planDoc.ref,
                  patient_name: "Unknown Patient",
                  patient_id: patientRef.id,
                  ...data,
                };
              }

              const patientData = patientDoc.data();
              const userRef = patientData.user_ref as DocumentReference;

              let patientName = `Patient (${patientData.tb_code || "Unknown"})`;
              if (userRef) {
                try {
                  const userDoc = await getDoc(userRef);
                  if (userDoc.exists()) {
                    const userData = userDoc.data();
                    patientName =
                      `${userData.first_name || ""} ${
                        userData.last_name || ""
                      }`.trim() || patientName;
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
                tb_code: patientData.tb_code || data.tb_code,
                regimen_name: data.regimen_name || "Treatment Plan",
                ...data,
              };
            } catch (err) {
              console.error("Error fetching patient data:", err);
              return {
                id: planDoc.id,
                docRef: planDoc.ref,
                patient_name: "Unknown Patient",
                patient_id: patientRef.id,
                ...data,
              };
            }
          })
        );

        setTreatmentPlans(planData);

        // If planId is specified, set form values
        if (planId) {
          const plan = planData.find((p) => p.id === planId);
          if (plan) {
            // Create a document reference to the treatment plan
            const planRef = doc(db, "treatment_plans", planId);
            form.setValue("treatment_plan_ref", planRef);
            if ("tb_code" in plan && plan.tb_code) {
              form.setValue("tb_code", plan.tb_code || "");
            }
            setSelectedPlan(planId);
            setSelectedPatient(plan.patient_id);
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        toast({
          title: "Error",
          description: "Failed to fetch data. Please try again.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [planId, form, toast]);

  // Load phase by ID if provided
  useEffect(() => {
    const loadPhase = async () => {
      try {
        setLoading(true);
        const phaseDoc = await getDoc(doc(db, "treatment_phases", phaseId!));

        if (phaseDoc.exists()) {
          const phaseData = phaseDoc.data();
          // Ensure all required fields exist in the data
          const safePhaseData = {
            id: phaseId,
            tb_code: phaseData.tb_code || "",
            phase_name: phaseData.phase_name || "",
            phase_number: phaseData.phase_number || 1,
            start_date: phaseData.start_date
              ? phaseData.start_date.toDate()
              : new Date(),
            end_date: phaseData.end_date
              ? phaseData.end_date.toDate()
              : new Date(),
            treatment_status: phaseData.treatment_status || "Pending",
            description: phaseData.description || "",
            outcome: phaseData.outcome || "",
            outcome_definition: phaseData.outcome_definition || "",
            treatment_plan_ref: phaseData.treatment_plan_ref || null,
          };

          // Reset form with the phase data
          form.reset(safePhaseData);

          // If we have a treatment plan reference, fetch its details
          if (phaseData.treatment_plan_ref) {
            const planRef = phaseData.treatment_plan_ref;
            const planDoc = await getDoc(planRef);

            if (planDoc.exists()) {
              const planData = planDoc.data() as {
                patient_ref?: DocumentReference;
                tb_code?: string;
              };
              setSelectedPlan(planDoc.id);

              // Fetch patient data if available
              if (planData.patient_ref) {
                const patientDoc = await getDoc(planData.patient_ref);
                if (patientDoc.exists()) {
                  setSelectedPatientData({
                    id: patientDoc.id,
                    tb_code: patientDoc.data().tb_code || "",
                  });
                }
              }
            }
          }

          setIsEditing(true);
        } else {
          toast({
            title: "Error",
            description: "Treatment phase not found",
            variant: "destructive",
          });
          navigate("/dashboard/treatment-phases");
        }
      } catch (error) {
        console.error("Error loading treatment phase:", error);
        toast({
          title: "Error",
          description: "Failed to load treatment phase",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    loadPhase();
  }, [phaseId, form, toast, navigate]);

  // Handle treatment plan selection
  const handlePlanChange = async (planId: string) => {
    const plan = treatmentPlans.find((p) => p.id === planId);
    if (plan) {
      // Set the treatment plan reference
      const planRef = doc(db, "treatment_plan", planId);
      form.setValue("treatment_plan_ref", planRef);
      // Get patient data for the selected plan
      try {
        const planDoc = await getDoc(planRef);
        if (planDoc.exists()) {
          const planData = planDoc.data() as {
            patient_ref?: DocumentReference;
          };
          const patientRef = planData?.patient_ref;
          if (patientRef) {
            const patientDoc = await getDoc(patientRef);
            if (patientDoc.exists()) {
              const patientData = patientDoc.data() as { tb_code?: string };
              setSelectedPatientData(patientData);
              // The tb_code will be auto-filled by the useAutoFillTbCode hook
            }
          }
        }
      } catch (error) {
        console.error("Error fetching patient data:", error);
      }
    }
  };

  // Form submission handler
  const onSubmit = async (data: TreatmentPhaseFormValues) => {
    try {
      setLoading(true);
      // Create proper document reference for treatment plan
      const planRef = data.treatment_plan_ref;

      // Get patient reference from the plan
      const planDoc = await getDoc(planRef);
      if (!planDoc.exists()) {
        toast({
          title: "Error",
          description: "Treatment plan not found.",
          variant: "destructive",
        });
        return;
      }

      const planData = planDoc.data() as { patient_ref?: DocumentReference };
      const patientRef = planData?.patient_ref;

      if (isEditing && phaseId) {
        // Update existing phase
        const phaseRef = doc(db, "treatment_phase", phaseId);
        await updateDoc(phaseRef, {
          phase_name: data.phase_name,
          phase_number: data.phase_number,
          start_date: Timestamp.fromDate(data.start_date),
          end_date: Timestamp.fromDate(data.end_date),
          treatment_status: data.treatment_status,
          description: data.description || "",
          outcome: data.outcome || "",
          outcome_definition: data.outcome_definition || "",
          // updated_at will be handled by serverTimestamp()
        });

        toast({
          title: "Success",
          description: "Treatment phase updated successfully.",
        });
      } else {
        // Create new phase
        await addDoc(collection(db, "treatment_phase"), {
          treatment_plan_ref: planRef,
          tb_code: data.tb_code,
          phase_name: data.phase_name,
          phase_number: data.phase_number,
          start_date: Timestamp.fromDate(data.start_date),
          end_date: Timestamp.fromDate(data.end_date),
          treatment_status: data.treatment_status,
          description: data.description || "",
          outcome: data.outcome || "",
          outcome_definition: data.outcome_definition || "",
          // No need to include created_at/updated_at as they're handled by serverTimestamp()
        });

        // Add to patient timeline
        await addDoc(collection(db, "patient_timeline"), {
          patient_ref: patientRef,
          tb_code: data.tb_code,
          info: `New treatment phase created: ${data.phase_name} (Phase ${data.phase_number})`,
          created_at: serverTimestamp(),
        });

        toast({
          title: "Success",
          description: "Treatment phase created successfully.",
        });
      }

      // Navigate back to treatment plan view
      const planId = (data.treatment_plan_ref as DocumentReference).id;
      navigate(`/dashboard/treatment-plans/view/${planId}`);
    } catch (error) {
      console.error("Error with treatment phase:", error);
      toast({
        title: "Error",
        description: isEditing
          ? "Failed to update treatment phase."
          : "Failed to create treatment phase.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h2 className="text-2xl font-bold mb-6">
        {isEditing ? "Edit Treatment Phase" : "Create Treatment Phase"}
      </h2>

      <Card>
        <CardHeader>
          <CardTitle>
            {isEditing ? "Edit Treatment Phase" : "Create Treatment Phase"}
          </CardTitle>
          <CardDescription>
            {isEditing
              ? "Update details of an existing treatment phase"
              : "Define a new phase in the patient's treatment plan"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="treatment_plan_ref"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Treatment Plan</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        field.onChange(value);
                        handlePlanChange(value);
                      }}
                      value={field.value}
                      disabled={isEditing || !!planId}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a treatment plan" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {treatmentPlans
                          .filter((plan) => plan.status === "Ongoing")
                          .map((plan) => (
                            <SelectItem key={plan.id} value={plan.id}>
                              {plan.patient_name} -{" "}
                              {plan.regimen_name || "Treatment Plan"}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Select the treatment plan this phase belongs to
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="phase_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phase Name</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select phase name" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Intensive">Intensive</SelectItem>
                          <SelectItem value="Continuation">
                            Continuation
                          </SelectItem>
                          <SelectItem value="Extended">Extended</SelectItem>
                          <SelectItem value="Follow-up">Follow-up</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Select the name/type of this treatment phase
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phase_number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phase Number</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" max="10" {...field} />
                      </FormControl>
                      <FormDescription>
                        The numerical order of this phase (e.g., 1 for first
                        phase)
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="start_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Start Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className="w-full pl-3 text-left font-normal"
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                      <FormDescription>When this phase begins</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="end_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>End Date</FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant={"outline"}
                              className="w-full pl-3 text-left font-normal"
                            >
                              {field.value ? (
                                format(field.value, "PPP")
                              ) : (
                                <span>Pick a date</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                      <FormDescription>
                        When this phase is expected to end
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="treatment_status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Pending">Pending</SelectItem>
                        <SelectItem value="Ongoing">Ongoing</SelectItem>
                        <SelectItem value="Completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Current status of this treatment phase
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe this treatment phase"
                        className="min-h-[100px]"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      Provide details about what this phase entails
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {form.watch("treatment_status") === "Completed" && (
                <>
                  <FormField
                    control={form.control}
                    name="outcome"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Outcome</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value || ""}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select outcome" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Cure">Cure</SelectItem>
                            <SelectItem value="Treatment Completed">
                              Treatment Completed
                            </SelectItem>
                            <SelectItem value="Treatment Failed">
                              Treatment Failed
                            </SelectItem>
                            <SelectItem value="Died">Died</SelectItem>
                            <SelectItem value="Lost to Follow-up">
                              Lost to Follow-up
                            </SelectItem>
                            <SelectItem value="Not Evaluated">
                              Not Evaluated
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          Result of this treatment phase
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="outcome_definition"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Outcome Definition (Optional)</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Explain the outcome in more detail"
                            className="min-h-[100px]"
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          Provide additional details about the treatment outcome
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              <div className="flex justify-end gap-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(-1)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={loading}>
                  {loading
                    ? "Saving..."
                    : isEditing
                    ? "Update Phase"
                    : "Create Phase"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </>
  );
}
