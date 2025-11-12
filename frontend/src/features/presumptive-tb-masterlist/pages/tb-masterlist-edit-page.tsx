import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ArrowLeft, Loader2 } from "lucide-react";
import { TbMasterlistForm } from "../components/tb-masterlist-form";
import {
  presumptiveTbMasterlistService,
  PresumptiveTbMasterlistEntry,
} from "../services/presumptive-tb-masterlist-service";

export function TbMasterlistEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [entry, setEntry] = useState<PresumptiveTbMasterlistEntry | null>(null);

  // Fetch entry data on component mount
  useEffect(() => {
    const fetchEntry = async () => {
      if (!id) return;

      try {
        setIsLoading(true);
        const entryData =
          await presumptiveTbMasterlistService.getPresumptiveTBRecordById(id);
        if (entryData) {
          setEntry(entryData);
        } else {
          toast({
            title: "Error",
            description: "Entry not found",
            variant: "destructive",
          });
          navigate("/dashboard/masterlist");
        }
      } catch (error) {
        console.error("Error fetching entry:", error);
        toast({
          title: "Error",
          description: "Failed to load entry data",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchEntry();
  }, [id, navigate, toast]);

  const handleSubmit = async (data: PresumptiveTbMasterlistEntry) => {
    if (!id) return;

    setIsSubmitting(true);
    try {
      await presumptiveTbMasterlistService.updatePresumptiveTBRecord(id, data);

      toast({
        title: "Success",
        description: "Presumptive TB masterlist entry updated successfully",
      });

      // Navigate back to the list
      navigate("/dashboard/masterlist");
    } catch (error) {
      console.error("Error updating entry:", error);
      toast({
        title: "Error",
        description: "Failed to update presumptive TB masterlist entry",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            Edit Presumptive TB Record
          </h2>
          <p className="text-sm text-muted-foreground">
            Update information for this presumptive TB case.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => navigate("/dashboard/masterlist")}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to List
        </Button>
      </div>

      {entry && (
        <TbMasterlistForm
          initialData={entry}
          onSubmit={handleSubmit}
          isLoading={isSubmitting}
        />
      )}
    </div>
  );
}
