import { format } from "date-fns";
import { AlertCircle } from "lucide-react";
import { Patient } from "../patient-schema";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface DeceasedPatientBannerProps {
  patient: Patient;
}

export function DeceasedPatientBanner({ patient }: DeceasedPatientBannerProps) {
  // Only show for deceased patients
  if (patient.status !== "deceased" || !patient.date_of_death) {
    return null;
  }

  // Format the date of death
  const dateOfDeath =
    patient.date_of_death instanceof Date
      ? patient.date_of_death
      : patient.date_of_death.toDate();

  const formattedDate = format(dateOfDeath, "MMMM d, yyyy");

  return (
    <Alert variant="destructive" className="mb-4">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Deceased Patient</AlertTitle>
      <AlertDescription>
        This patient was marked as deceased on {formattedDate}. All records have
        been finalized and no further updates can be made.
      </AlertDescription>
    </Alert>
  );
}
