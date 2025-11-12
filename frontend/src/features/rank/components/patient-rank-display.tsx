import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Trophy, Medal, Award, BadgeCheck, Crown } from "lucide-react";
import { db } from "@/lib/firebase";
import {
  doc,
  getDoc,
  onSnapshot,
  collection,
  query,
  where,
  DocumentData,
} from "firebase/firestore";

interface PatientRankDisplayProps {
  patientId: string;
  tbCode?: string;
}

interface Rank {
  id?: string;
  name: string;
  description: string;
  criteria: string;
  min_experience: number;
  max_experience: number;
  icon?: "trophy" | "medal" | "award" | "badge" | "crown";
  color?: string;
}

export function PatientRankDisplay({
  patientId,
  tbCode,
}: PatientRankDisplayProps) {
  const [patientData, setPatientData] = useState<{
    experience: number;
    rank_ref?: any;
    rank?: Rank;
  } | null>(null);

  const [vouchersCount, setVouchersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calculate progress to next rank
  const calculateProgress = () => {
    if (!patientData || !patientData.rank) return 0;

    const { experience, rank } = patientData;
    const { min_experience, max_experience } = rank;

    // If already at max rank
    if (!max_experience) return 100;

    // Calculate percentage through current rank
    const rangeSize = max_experience - min_experience;
    const progressInRange = experience - min_experience;

    return Math.min(Math.floor((progressInRange / rangeSize) * 100), 100);
  };

  // Get icon component based on rank icon name
  const getRankIcon = () => {
    if (!patientData?.rank?.icon)
      return <Trophy className="h-8 w-8 text-yellow-500" />;

    switch (patientData.rank.icon) {
      case "medal":
        return <Medal className="h-8 w-8 text-yellow-500" />;
      case "award":
        return <Award className="h-8 w-8 text-blue-500" />;
      case "badge":
        return <BadgeCheck className="h-8 w-8 text-green-500" />;
      case "crown":
        return <Crown className="h-8 w-8 text-purple-500" />;
      default:
        return <Trophy className="h-8 w-8 text-yellow-500" />;
    }
  };

  // Get color based on rank or default to amber
  const getRankColor = () => {
    if (!patientData?.rank?.color) return "bg-amber-100 text-amber-800";

    const colorMap = {
      yellow: "bg-yellow-100 text-yellow-800",
      blue: "bg-blue-100 text-blue-800",
      green: "bg-green-100 text-green-800",
      purple: "bg-purple-100 text-purple-800",
      red: "bg-red-100 text-red-800",
    };

    return (
      colorMap[patientData.rank.color as keyof typeof colorMap] ||
      "bg-amber-100 text-amber-800"
    );
  };

  // Fetch patient data, rank, and vouchers
  useEffect(() => {
    setLoading(true);

    const fetchData = async () => {
      try {
        // Get patient data
        const patientRef = doc(db, "patients", patientId);
        const patientDoc = await getDoc(patientRef);

        if (!patientDoc.exists()) {
          setError("Patient not found");
          setLoading(false);
          return;
        }

        const patient = patientDoc.data();
        let rankData: Rank | undefined = undefined;

        // Get rank data if available
        if (patient.rank_ref) {
          const rankDoc = await getDoc(patient.rank_ref);
          if (rankDoc.exists()) {
            const rankDocData = rankDoc.data() as DocumentData;
            rankData = {
              id: rankDoc.id,
              name: rankDocData.name || "",
              description: rankDocData.description || "",
              criteria: rankDocData.criteria || "",
              min_experience: rankDocData.min_experience || 0,
              max_experience: rankDocData.max_experience || 0,
              icon: rankDocData.icon,
              color: rankDocData.color,
            };
          }
        }

        setPatientData({
          experience: patient.experience || 0,
          rank_ref: patient.rank_ref,
          rank: rankData,
        });

        // Set up realtime listener for vouchers
        const vouchersQuery = query(
          collection(db, "vouchers"),
          where("patient_ref", "==", patientRef),
          where("is_redeemed", "==", false)
        );

        const unsubscribe = onSnapshot(vouchersQuery, (snapshot) => {
          setVouchersCount(snapshot.size);
        });

        setLoading(false);

        // Clean up listener
        return () => unsubscribe();
      } catch (error) {
        console.error("Error fetching patient rank data:", error);
        setError("Failed to load rank data");
        setLoading(false);
      }
    };

    fetchData();
  }, [patientId]);

  // Show loading state
  if (loading) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Patient Rank</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center items-center h-24">
            <p className="text-sm text-muted-foreground">
              Loading rank data...
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Show error state
  if (error) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Patient Rank</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center items-center h-24">
            <p className="text-sm text-red-500">{error}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // No rank yet
  if (!patientData || !patientData.rank) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Patient Rank</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-2">
            <Trophy className="h-8 w-8 text-gray-400" />
            <p className="text-sm text-muted-foreground">
              No rank information available
            </p>
            <p className="text-xs text-muted-foreground">
              Complete treatment activities to earn experience points
            </p>
            {patientData && patientData.experience > 0 && (
              <Badge variant="outline" className="mt-2">
                {patientData.experience} XP
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Patient Rank</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full flex items-center justify-center bg-muted">
              {getRankIcon()}
            </div>
            <div>
              <h3 className="font-bold">{patientData.rank.name}</h3>
              <p className="text-sm text-muted-foreground">
                {patientData.rank.description}
              </p>
            </div>
          </div>

          <div className="w-full space-y-1">
            <div className="flex justify-between text-xs">
              <span>Experience Points: {patientData.experience}</span>
              {patientData.rank.max_experience ? (
                <span>Next Rank: {patientData.rank.max_experience} XP</span>
              ) : (
                <span>Max Rank Achieved</span>
              )}
            </div>
            <Progress value={calculateProgress()} className="h-2" />
          </div>

          <div className="flex justify-between w-full mt-2">
            <Badge variant="outline" className="text-xs">
              Level {patientData.rank.min_experience / 100}
            </Badge>

            <Badge className={`text-xs ${getRankColor()}`}>
              {vouchersCount} Voucher{vouchersCount !== 1 ? "s" : ""} Available
            </Badge>
          </div>

          <p className="text-xs text-center text-muted-foreground mt-2">
            {patientData.rank.criteria}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
