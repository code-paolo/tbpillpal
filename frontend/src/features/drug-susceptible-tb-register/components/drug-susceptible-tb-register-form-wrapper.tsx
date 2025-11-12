import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { DrugSusceptibleTbRegisterForm } from "./drug-susceptible-tb-register-form";
import { tbRegisterService } from "../services/tb-register-service";
import { AlertCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function DrugSusceptibleTbRegisterFormWrapper() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load the existing register entry
  useEffect(() => {
    if (!id) {
      setError("Register ID is missing");
      setIsLoading(false);
      return;
    }

    const loadRegisterEntry = async () => {
      try {
        // Get the register entry data
        const registerEntry = await tbRegisterService.getTbRegisterById(id);

        if (!registerEntry) {
          setError("Register entry not found");
          setIsLoading(false);
          return;
        }

        // Since the component manages its own state internally,
        // we just need to verify the entry exists

        setIsLoading(false);
      } catch (error) {
        console.error("Error loading register entry:", error);
        setError("Failed to load register entry");
        setIsLoading(false);
      }
    };

    loadRegisterEntry();
  }, [id]);

  if (isLoading) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center">
              <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
              <span className="ml-3">Loading register entry...</span>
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
      <h1 className="text-2xl font-bold mb-6">
        Edit Drug-Susceptible TB Register
      </h1>
      <DrugSusceptibleTbRegisterForm editId={id} />
    </div>
  );
}
