import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Award, ChevronRight, Trophy, Star, Shield } from "lucide-react";
import { collection, query, orderBy, limit, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface TopPatient {
  id: string;
  first_name: string;
  last_name: string;
  experience: number;
  rankName: string;
}

export function TopRankedPatients() {
  const [topPatients, setTopPatients] = useState<TopPatient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTopPatients = async () => {
      try {
        setIsLoading(true);

        // Query patients collection, ordered by experience in descending order
        const patientsRef = collection(db, "patients");
        const q = query(patientsRef, orderBy("experience", "desc"), limit(5));
        const querySnapshot = await getDocs(q);

        // Build array of patients with their rank data
        const patientsData: TopPatient[] = [];

        for (const docSnapshot of querySnapshot.docs) {
          const patientData = docSnapshot.data();

          // Get rank info if available
          let rankName = "Unranked";
          if (patientData.rank_ref) {
            try {
              const rankDoc = await patientData.rank_ref.get();
              if (rankDoc.exists()) {
                rankName = rankDoc.data().name;
              }
            } catch (err) {
              console.error("Error fetching rank:", err);
            }
          }

          // Get user info
          let firstName = "";
          let lastName = "";

          if (patientData.user_ref) {
            try {
              const userDoc = await patientData.user_ref.get();
              if (userDoc.exists()) {
                const userData = userDoc.data();
                firstName = userData.first_name || "";
                lastName = userData.last_name || "";
              }
            } catch (err) {
              console.error("Error fetching user data:", err);
            }
          }

          patientsData.push({
            id: docSnapshot.id,
            first_name: firstName,
            last_name: lastName,
            experience: patientData.experience || 0,
            rankName,
          });
        }

        setTopPatients(patientsData);
      } catch (error) {
        console.error("Error fetching top patients:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTopPatients();
  }, []);

  // Get icon for rank
  const getRankIcon = (rankName: string) => {
    const rankLower = rankName.toLowerCase();
    if (rankLower.includes("gold") || rankLower.includes("platinum")) {
      return <Trophy className="h-4 w-4" />;
    } else if (rankLower.includes("silver")) {
      return <Shield className="h-4 w-4" />;
    } else {
      return <Star className="h-4 w-4" />;
    }
  };

  // Get color class for rank badge
  const getRankColorClass = (rankName: string) => {
    const rankLower = rankName.toLowerCase();
    if (rankLower.includes("platinum")) {
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    } else if (rankLower.includes("gold")) {
      return "bg-yellow-50 text-yellow-700 border-yellow-200";
    } else if (rankLower.includes("silver")) {
      return "bg-slate-50 text-slate-700 border-slate-200";
    } else {
      return "bg-orange-50 text-orange-700 border-orange-200";
    }
  };

  const getInitials = (first: string, last: string) => {
    return `${(first || "").charAt(0)}${(last || "").charAt(0)}`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center text-lg">
          <Award className="mr-2 h-5 w-5 text-primary" />
          Top Ranked Patients
        </CardTitle>
        <CardDescription>
          Patients with the highest rank and experience points
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-6">
            <div className="animate-pulse">Loading top patients...</div>
          </div>
        ) : topPatients.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-muted-foreground">No ranked patients yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {topPatients.map((patient, index) => (
              <div
                key={patient.id}
                className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-muted/40 transition-colors cursor-pointer"
                onClick={() => navigate(`/dashboard/patients/${patient.id}`)}
              >
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-10 h-10 font-semibold flex items-center justify-center bg-primary/10 rounded-full text-primary">
                    {index + 1}
                  </div>
                  <Avatar className="h-10 w-10 border border-primary/20">
                    <AvatarFallback className="bg-primary/5 text-primary">
                      {getInitials(patient.first_name, patient.last_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h4 className="font-medium">
                      {patient.first_name} {patient.last_name}
                    </h4>
                    <div className="flex items-center">
                      <Badge
                        variant="outline"
                        className={`mr-2 ${getRankColorClass(
                          patient.rankName
                        )}`}
                      >
                        {getRankIcon(patient.rankName)}
                        <span className="ml-1">{patient.rankName}</span>
                      </Badge>
                      <span className="text-xs text-muted-foreground flex items-center">
                        <Star className="h-3 w-3 mr-1 text-yellow-500" />
                        {patient.experience} XP
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            ))}

            <Button
              variant="outline"
              className="w-full mt-2"
              onClick={() => navigate("/dashboard/patients?sort=rank")}
            >
              View all patients
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
