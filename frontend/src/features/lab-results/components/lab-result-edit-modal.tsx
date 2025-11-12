import React, { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LabResultsForm } from "../lab-results-form";
import { LabResult } from "../lab-results-service";
import { Patient } from "@/features/patient/patient-schema";

interface LabResultEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedLabResult: any;
  patientData: Patient | null;
  isSubmitting: boolean;
  isPatientDeceased: boolean;
  onSubmit: (data: Omit<LabResult, "created_at" | "updated_at">[]) => void;
  convertTimestampToDate: (timestamp: any) => Date;
}

export function LabResultEditModal({
  isOpen,
  onClose,
  selectedLabResult,
  patientData,
  isSubmitting,
  isPatientDeceased,
  onSubmit,
  convertTimestampToDate,
}: LabResultEditModalProps) {
  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
        <div
          className="bg-white dark:bg-gray-900 rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <div>
              <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                {selectedLabResult ? "Edit Lab Result" : "Add New Lab Result"}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {selectedLabResult
                  ? `Editing lab result for ${
                      patientData?.first_name || "patient"
                    }.`
                  : `Adding new lab result for ${
                      patientData?.first_name || "selected patient"
                    }.`}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {selectedLabResult && patientData && (
              <LabResultsForm
                onSubmit={onSubmit}
                isSubmitting={isSubmitting}
                patient={patientData as any}
                initialData={{
                  id: selectedLabResult.id,
                  tb_code: selectedLabResult.tb_code,
                  test_type: selectedLabResult.test_type,
                  result: selectedLabResult.result,
                  test_date: selectedLabResult?.test_date
                    ? convertTimestampToDate(selectedLabResult.test_date)
                    : undefined,
                  file_upload: selectedLabResult.file_upload,
                  facility_name: selectedLabResult.facility_name || "",
                  interpreting_physician:
                    selectedLabResult.interpreting_physician || "",
                  medical_technologist_name:
                    selectedLabResult.medical_technologist_name || "",
                  medical_technologist_license:
                    selectedLabResult.medical_technologist_license || "",
                }}
                isEditing={true}
                isPatientDeceased={isPatientDeceased}
                onClose={onClose}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
