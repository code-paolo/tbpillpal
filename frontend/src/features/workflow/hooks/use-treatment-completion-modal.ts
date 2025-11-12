import { useState } from "react";
import { useNavigate } from "react-router-dom";

interface PatientData {
  tbCode: string;
  patientName?: string;
  treatmentStartDate?: Date;
  treatmentEndDate?: Date;
  finalSputumResult?: string;
  treatmentDuration?: number;
}

export function useTreatmentCompletionModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [patientData, setPatientData] = useState<PatientData | null>(null);
  const navigate = useNavigate();

  const showCompletionModal = (data: PatientData) => {
    setPatientData(data);
    setIsOpen(true);
  };

  const hideCompletionModal = () => {
    setIsOpen(false);
    setPatientData(null);
  };

  const handleViewPatientRecord = () => {
    if (patientData?.tbCode) {
      // Navigate to patient details page
      navigate(`/patients?search=${patientData.tbCode}`);
      hideCompletionModal();
    }
  };

  const handleCreateFollowUpPlan = () => {
    if (patientData?.tbCode) {
      // Navigate to create follow-up plan
      navigate(`/reminders?patient=${patientData.tbCode}&type=followup`);
      hideCompletionModal();
    }
  };

  return {
    isOpen,
    patientData,
    showCompletionModal,
    hideCompletionModal,
    handleViewPatientRecord,
    handleCreateFollowUpPlan,
  };
}
