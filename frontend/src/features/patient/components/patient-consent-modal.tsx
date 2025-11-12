import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PatientConsentForm } from "./patient-consent-form";
import { AlertCircle, ClipboardCheck } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface PatientConsentModalProps {
  patientId: string;
  tbCode: string;
  patientName: string;
  isMinor?: boolean;
  buttonText?: string;
  buttonVariant?:
    | "default"
    | "destructive"
    | "outline"
    | "secondary"
    | "ghost"
    | "link";
  buttonSize?: "default" | "sm" | "lg" | "icon";
  onConsentSubmitted?: () => void;
}

export function PatientConsentModal({
  patientId,
  tbCode,
  patientName,
  isMinor = false,
  buttonText = "Patient Consent Form",
  buttonVariant = "outline",
  buttonSize = "default",
  onConsentSubmitted,
}: PatientConsentModalProps) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const handleConsentSubmitted = () => {
    setOpen(false);
    toast({
      title: "Consent form submitted",
      description: "The patient consent form has been successfully recorded.",
      variant: "default",
      duration: 5000,
    });

    if (onConsentSubmitted) {
      onConsentSubmitted();
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize}>
          <ClipboardCheck className="mr-2 h-4 w-4" />
          {buttonText}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Patient Consent Form</DialogTitle>
          <DialogDescription>
            Please review and complete the consent form below.
          </DialogDescription>
        </DialogHeader>
        <PatientConsentForm
          patientId={patientId}
          tbCode={tbCode}
          patientName={patientName}
          isMinor={isMinor}
          onSubmitted={handleConsentSubmitted}
        />
      </DialogContent>
    </Dialog>
  );
}
