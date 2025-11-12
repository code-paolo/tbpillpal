import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { TbNotificationForm } from "./tb-notification-form";
import { tbNotificationService } from "../services/tb-notification-service";

export function TbNotificationFormWrapper() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [formData, setFormData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchNotification = async () => {
      if (!id) return;

      try {
        setIsLoading(true);
        setError(null);
        const data = await tbNotificationService.getTbNotificationById(id);
        if (data) {
          setFormData(data);
        } else {
          setError("Notification not found");
          toast({
            title: "Error",
            description: "The requested TB notification could not be found",
            variant: "destructive",
          });
        }
      } catch (err) {
        console.error("Error fetching TB notification:", err);
        setError("Failed to load TB notification");
        toast({
          title: "Error",
          description: "Failed to load TB notification data",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchNotification();
  }, [id, toast]);

  const handleBack = () => {
    navigate("/dashboard/notifications-form");
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center">
              <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
              <span className="ml-3">Loading notification...</span>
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
            <div className="flex justify-center mt-4">
              <Button onClick={handleBack}>Back to List</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {id ? "View/Edit TB Notification" : "New TB Notification"}
          </h1>
          <p className="text-muted-foreground">
            {id
              ? "View or update an existing TB case notification"
              : "Create a new TB case notification for the National TB Program"}
          </p>
        </div>
        <Button variant="outline" onClick={handleBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to List
        </Button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <TbNotificationForm initialData={formData} />
      </div>
    </div>
  );
}
