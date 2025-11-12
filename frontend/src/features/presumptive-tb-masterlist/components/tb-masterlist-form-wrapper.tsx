import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { TbMasterlistForm } from "./tb-masterlist-form";
import {
  PresumptiveTbMasterlistEntry,
  presumptiveTbMasterlistService,
} from "../services/presumptive-tb-masterlist-service";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function TbMasterlistFormWrapper() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<
    PresumptiveTbMasterlistEntry | undefined
  >(undefined);
  const [error, setError] = useState<string | null>(null);

  // Load the existing record
  useEffect(() => {
    if (!id) {
      setError("Record ID is missing");
      setIsLoading(false);
      return;
    }

    const loadRecord = async () => {
      try {
        const record =
          await presumptiveTbMasterlistService.getPresumptiveTBRecordById(id);
        if (!record) {
          setError("Record not found");
        } else {
          setFormData(record);
        }
      } catch (error) {
        console.error("Error loading record:", error);
        setError("Failed to load record");
      } finally {
        setIsLoading(false);
      }
    };

    loadRecord();
  }, [id]);

  // Handle form submission
  const handleSubmit = async (data: PresumptiveTbMasterlistEntry) => {
    if (!id) return;

    setIsSubmitting(true);
    try {
      await presumptiveTbMasterlistService.updatePresumptiveTBRecord(id, data);

      toast({
        title: "Record updated",
        description: "The TB Masterlist record has been updated successfully",
      });

      navigate("/presumptive-tb-masterlist");
    } catch (error) {
      console.error("Error updating record:", error);
      toast({
        title: "Update failed",
        description: "Failed to update the record. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center">
              <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
              <span className="ml-3">Loading record...</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center text-red-500">
              <AlertCircle size={24} />
              <span className="ml-3">{error}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <h1 className="text-2xl font-bold mb-6">Edit TB Masterlist Record</h1>
      <TbMasterlistForm
        initialData={formData}
        onSubmit={handleSubmit}
        isLoading={isSubmitting}
      />
    </div>
  );
}
