import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Rank } from "../types/rank-types";
import { Patient } from "@/features/patient/patient-types"; // Assuming path is correct
import { rankService } from "../rank-service";
import {
  collection,
  getDocs,
  query,
  where,
  limit,
  startAfter,
  DocumentSnapshot,
  doc,
  getDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import { ScrollArea } from "@/components/ui/scroll-area";

interface AssignRankDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rankToAssign: Rank | null;
}

export const AssignRankDialog: React.FC<AssignRankDialogProps> = ({
  open,
  onOpenChange,
  rankToAssign,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [lastVisible, setLastVisible] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const { toast } = useToast();

  const fetchPatients = async (search = "", loadMore = false) => {
    if (!hasMore && loadMore) return;
    setIsLoading(true);
    try {
      let q = query(
        collection(db, "patients"),
        // Add where clauses if searching by name parts, requires composite indexes
        // For simplicity, this example fetches all and filters client-side or fetches limited
        limit(10)
      );

      if (loadMore && lastVisible) {
        q = query(q, startAfter(lastVisible));
      }

      // Basic client-side search for demonstration if not using Firestore full-text search or complex queries
      // This is not efficient for large datasets.
      // A proper implementation might use a search index (e.g., Algolia) or more specific Firestore queries if possible.

      const querySnapshot = await getDocs(q);
      const fetchedPatients = querySnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Patient)
      );

      setLastVisible(querySnapshot.docs[querySnapshot.docs.length - 1]);
      setHasMore(querySnapshot.docs.length === 10); // If less than limit, no more

      const filteredPatients = search
        ? fetchedPatients.filter(
            (p) =>
              `${p.first_name} ${p.last_name}`
                .toLowerCase()
                .includes(search.toLowerCase()) ||
              p.tb_code.toLowerCase().includes(search.toLowerCase())
          )
        : fetchedPatients;

      setPatients((prev) =>
        loadMore ? [...prev, ...filteredPatients] : filteredPatients
      );
    } catch (error) {
      console.error("Error fetching patients:", error);
      toast({
        variant: "destructive",
        title: "Error fetching patients",
        description: (error as Error).message,
      });
    }
    setIsLoading(false);
  };

  useEffect(() => {
    if (open) {
      fetchPatients(searchTerm);
      setSelectedPatient(null); // Reset selection when dialog opens
    }
  }, [open, searchTerm]); // Refetch if search term changes while open

  const handleAssignRank = async () => {
    if (!selectedPatient || !rankToAssign) return;
    setIsAssigning(true);
    try {
      // We need the patient's current experience to decide if this rank is an upgrade, downgrade or same.
      // The rankService.updatePatientRank handles experience and rank_ref update.
      // For timeline message, it's better to fetch current experience if not available.
      const patientDocRef = doc(db, "patients", selectedPatient.id);
      const patientSnap = await getDoc(patientDocRef);
      const currentExperience = patientSnap.data()?.experience || 0;

      // If rank is assigned manually, we might want to set experience to the rank's threshold.
      // Or, this assignment might be an override, in which case experience is less relevant for this specific action.
      // For this example, let's assume manual assignment sets rank, and experience might be adjusted to threshold.
      // The `updatePatientRank` in service is designed to take `experience` as the source of truth for rank.
      // So, we should pass the rank's threshold as the new experience here.
      await rankService.updatePatientRank(
        selectedPatient.id,
        rankToAssign.experience_threshold, // Assigning rank, so set experience to its threshold
        selectedPatient.tb_code,
        `${selectedPatient.first_name} ${selectedPatient.last_name}`
      );

      toast({
        title: "Rank Assigned",
        description: `${rankToAssign.name} rank assigned to ${selectedPatient.first_name} ${selectedPatient.last_name}.`,
      });
      onOpenChange(false);
    } catch (error) {
      console.error("Error assigning rank:", error);
      toast({
        variant: "destructive",
        title: "Error assigning rank",
        description: (error as Error).message,
      });
    }
    setIsAssigning(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
        <DialogHeader>
          <DialogTitle>Assign Rank: {rankToAssign?.name}</DialogTitle>
          <DialogDescription>
            Select a patient to assign the "{rankToAssign?.name}" rank. This
            will update their rank and experience points to{" "}
            {rankToAssign?.experience_threshold} XP.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="patient-search" className="text-right">
              Search Patient
            </Label>
            <Input
              id="patient-search"
              placeholder="Name or TB Code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="col-span-3"
              disabled={isLoading}
            />
          </div>
          <ScrollArea className="h-[200px] border rounded-md p-2">
            {isLoading && !patients.length && <p>Loading patients...</p>}
            {!isLoading && !patients.length && <p>No patients found.</p>}
            {patients.map((patient) => (
              <div
                key={patient.id}
                className={`p-2 hover:bg-accent rounded-md cursor-pointer ${
                  selectedPatient?.id === patient.id
                    ? "bg-accent font-semibold"
                    : ""
                }`}
                onClick={() => setSelectedPatient(patient)}
              >
                {patient.first_name} {patient.last_name} ({patient.tb_code})
              </div>
            ))}
            {hasMore && !isLoading && patients.length > 0 && (
              <Button
                variant="link"
                onClick={() => fetchPatients(searchTerm, true)}
                className="w-full mt-2"
              >
                Load More Patients...
              </Button>
            )}
          </ScrollArea>
          {selectedPatient && (
            <p className="text-sm text-muted-foreground">
              Selected: {selectedPatient.first_name} {selectedPatient.last_name}{" "}
              ({selectedPatient.tb_code})
            </p>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isAssigning}
          >
            Cancel
          </Button>
          <Button
            onClick={handleAssignRank}
            disabled={!selectedPatient || isAssigning || !rankToAssign}
          >
            {isAssigning ? "Assigning..." : "Assign Rank"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
