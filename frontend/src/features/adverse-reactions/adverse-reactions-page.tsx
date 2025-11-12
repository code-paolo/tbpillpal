import { useState, useEffect, useMemo } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  DocumentReference,
  Timestamp,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  AlertTriangle,
  Calendar,
  Pill,
  Info,
  X,
  Eye,
  Filter,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdverseReactionForm } from "./components/adverse-reaction-form";
import { ReactionSeverity } from "./adverse-reaction-service";

// Keep only essential interfaces for reaction data
interface ReactionData {
  id: string;
  medication_name: string;
  reaction_description: string;
  severity: ReactionSeverity;
  patient_ref: DocumentReference;
  reported_at: Date | Timestamp;
  reported_by: DocumentReference;
  action_taken?: string;
  resolution?: string;
  created_at: any;
  updated_at: any;
  patient_name: string; // Added for compatibility with AdverseReactionForm
  tb_code: string; // Added for compatibility with AdverseReactionForm
  [key: string]: any;
}

export function AdverseReactionsPage() {
  const navigate = useNavigate();
  const [allFetchedPatients, setAllFetchedPatients] = useState<any[]>([]);
  const [selectedPatientIdState, setSelectedPatientIdState] = useState<
    string | null
  >(null);
  const [reactions, setReactions] = useState<ReactionData[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedReaction, setSelectedReaction] = useState<ReactionData | null>(
    null
  );
  const { user } = useAuth();
  const { toast } = useToast();

  const [severityFilter, setSeverityFilter] = useState<string>("all");

  // Function to handle successful form submission
  const handleFormSuccess = () => {
    // Refresh the reactions list
    if (selectedPatientIdState) {
      fetchReactions();
    }
    toast({
      title: "Success",
      description: "Adverse reaction saved successfully.",
    });
  };

  // Function to fetch reactions for the selected patient
  const fetchReactions = async () => {
    if (!selectedPatientIdState) {
      setReactions([]);
      return;
    }
    try {
      setLoading(true);
      const patientRef = doc(db, "patients", selectedPatientIdState);
      const reactionsQuery = query(
        collection(db, "adverse_reaction"),
        where("patient_ref", "==", patientRef)
      );
      const querySnapshot = await getDocs(reactionsQuery);
      const reactionData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        reported_at: doc.data().reported_at?.toDate() || new Date(),
      })) as ReactionData[];
      reactionData.sort((a, b) => {
        const aDate =
          a.reported_at instanceof Date
            ? a.reported_at
            : a.reported_at instanceof Timestamp
            ? a.reported_at.toDate()
            : new Date();
        const bDate =
          b.reported_at instanceof Date
            ? b.reported_at
            : b.reported_at instanceof Timestamp
            ? b.reported_at.toDate()
            : new Date();
        return bDate.getTime() - aDate.getTime();
      });
      setReactions(reactionData);
    } catch (error) {
      console.error("Error fetching adverse reactions:", error);
      toast({
        title: "Error",
        description: "Failed to fetch adverse reaction data.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchAllPatientsForPage = async () => {
      try {
        setLoading(true);
        const patientsQuery = query(collection(db, "patients"));
        const querySnapshot = await getDocs(patientsQuery);

        const patientData = await Promise.all(
          querySnapshot.docs.map(async (patientDoc) => {
            const data = patientDoc.data();
            const userRef = data.user_ref as DocumentReference;
            let userName = "Unknown User";
            let userFirstName = "";
            let userLastName = "";

            if (userRef) {
              try {
                const userSnapshot = await getDoc(userRef);
                if (userSnapshot.exists()) {
                  const uData = userSnapshot.data();
                  userFirstName = uData.first_name || "";
                  userLastName = uData.last_name || "";
                  userName =
                    `${userFirstName} ${userLastName}`.trim() || "Unnamed User";
                }
              } catch (userError) {
                console.error(`Failed to fetch user ${userRef.id}`, userError);
              }
            }
            return {
              id: patientDoc.id,
              docRef: patientDoc.ref,
              tb_code: data.tb_code,
              name: userName,
              first_name: userFirstName,
              last_name: userLastName,
              sex: data.sex || "",
              patient_type: data.patient_type || "",
              is_deceased: data.status === "deceased",
              user_ref: userRef,
              status: data.status,
            };
          })
        );
        setAllFetchedPatients(patientData);
      } catch (error) {
        console.error("Error fetching all patients for page:", error);
        toast({
          title: "Error",
          description: "Failed to fetch patient data.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    fetchAllPatientsForPage();
  }, [toast]);

  // Fetch reactions when patient is selected
  useEffect(() => {
    fetchReactions();
  }, [selectedPatientIdState]);

  const filteredReactions = useMemo(() => {
    return reactions.filter((reaction) => {
      const matchesSeverity =
        severityFilter === "all" || reaction.severity === severityFilter;
      return matchesSeverity;
    });
  }, [reactions, severityFilter]);

  const getSeverityBadge = (severity: string) => {
    let variant:
      | "default"
      | "destructive"
      | "outline"
      | "secondary"
      | "warning" = "default";

    switch (severity.toLowerCase()) {
      case "mild":
        variant = "outline";
        break;
      case "moderate":
        variant = "warning";
        break;
      case "severe":
        variant = "destructive";
        break;
      default:
        variant = "default";
    }

    return variant;
  };

  return (
    <div className="container mx-auto py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Adverse Reactions</h1>
        <Button
          onClick={() => navigate("/dashboard/adverse-reactions/new")}
          className="bg-primary hover:bg-primary/90"
        >
          Enhanced Adverse Reaction Form
        </Button>
      </div>

      <Tabs defaultValue="form" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="form" data-value="report">
            {selectedReaction ? "Edit Reaction" : "Add Reaction"}
          </TabsTrigger>
          <TabsTrigger value="history">Reaction History</TabsTrigger>
        </TabsList>

        <TabsContent value="form">
          <AdverseReactionForm
            reaction={selectedReaction}
            onSuccess={handleFormSuccess}
            onCancel={() => setSelectedReaction(null)}
          />
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Adverse Reactions History</CardTitle>
                {selectedReaction && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedReaction(null);
                    }}
                  >
                    <X className="h-4 w-4 mr-2" /> Cancel Edit
                  </Button>
                )}
              </div>
              <CardDescription>
                View previously reported adverse reactions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reactions.length > 0 && (
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Filter className="h-4 w-4" /> Filter by:
                  </div>
                  <Select
                    value={severityFilter}
                    onValueChange={setSeverityFilter}
                  >
                    <SelectTrigger className="w-[150px]">
                      <SelectValue placeholder="Severity" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Severities</SelectItem>
                      <SelectItem value="Mild">Mild</SelectItem>
                      <SelectItem value="Moderate">Moderate</SelectItem>
                      <SelectItem value="Severe">Severe</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {loading ? (
                <div className="flex justify-center p-4">
                  Loading reactions...
                </div>
              ) : reactions.length === 0 ? (
                <div className="flex justify-center p-4">
                  No adverse reactions reported yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredReactions.map((reaction) => (
                    <Card key={reaction.id} className="border border-muted">
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Pill className="h-4 w-4 text-primary" />
                            <CardTitle className="text-lg">
                              {reaction.medication_name}
                            </CardTitle>
                          </div>
                          <Badge variant={getSeverityBadge(reaction.severity)}>
                            {reaction.severity}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="pb-2">
                        <div className="space-y-2">
                          <div className="flex items-start gap-1">
                            <AlertTriangle className="h-4 w-4 mt-1 text-destructive" />
                            <div className="text-sm">
                              {reaction.reaction_description}
                            </div>
                          </div>
                          {reaction.action_taken && (
                            <div className="flex items-start gap-1">
                              <Info className="h-4 w-4 mt-1 text-muted-foreground" />
                              <div className="text-sm text-muted-foreground">
                                {reaction.action_taken}
                              </div>
                            </div>
                          )}
                          {reaction.resolution && (
                            <div className="flex items-start gap-1">
                              <Info className="h-4 w-4 mt-1 text-muted-foreground" />
                              <div className="text-sm text-muted-foreground">
                                {reaction.resolution}
                              </div>
                            </div>
                          )}
                          <div className="flex items-center gap-1">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <div className="text-xs text-muted-foreground">
                              {reaction.reported_at instanceof Timestamp
                                ? format(reaction.reported_at.toDate(), "PPP")
                                : reaction.reported_at instanceof Date
                                ? format(reaction.reported_at, "PPP")
                                : "Unknown date"}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="pt-2 flex gap-2">
                        <a
                          href={`/dashboard/adverse-reactions/${reaction.id}`}
                          className="flex-1 inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-secondary text-secondary-foreground hover:bg-secondary/80 h-9 px-3 py-2"
                        >
                          <Eye className="h-4 w-4 mr-2" /> View/Edit
                        </a>
                      </CardFooter>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
