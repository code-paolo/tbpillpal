import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ArrowLeft } from "lucide-react";
import { TbMasterlistForm } from "../components/tb-masterlist-form";
import {
  presumptiveTbMasterlistService,
  PresumptiveTbMasterlistEntry,
} from "../services/presumptive-tb-masterlist-service";
import { useAuth } from "@/hooks/use-auth";

export function TbMasterlistCreatePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (data: PresumptiveTbMasterlistEntry) => {
    setIsSubmitting(true);
    try {
      await presumptiveTbMasterlistService.createPresumptiveTBRecord(
        data,
        user?.uid // Pass user ID
      );

      toast({
        title: "Success",
        description: "Presumptive TB masterlist entry created successfully",
      });

      // Navigate back to the list
      navigate("/dashboard/masterlist");
    } catch (error) {
      console.error("Error creating entry:", error);
      toast({
        title: "Error",
        description: "Failed to create presumptive TB masterlist entry",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            New Presumptive TB Entry
          </h2>
          <p className="text-sm text-muted-foreground">
            Create a new presumptive TB case for screening and diagnosis.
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

      <TbMasterlistForm onSubmit={handleSubmit} isLoading={isSubmitting} />
    </div>
  );
}
