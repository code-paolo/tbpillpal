import React, { useState, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { CalendarIcon, X, FileUp, AlertCircle, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

import { addDeceasedRecord } from "@/services/deceased-service";
import { Patient } from "@/types/patient";
import { ComboBox } from "./deceased-combobox";

// Death causes for TB patients
const deathCauses = [
  { label: "TB-related complications", value: "tb_complications" },
  { label: "Respiratory failure", value: "respiratory_failure" },
  { label: "Multidrug-resistant TB", value: "mdr_tb" },
  { label: "TB meningitis", value: "tb_meningitis" },
  { label: "Immune system failure", value: "immune_failure" },
  { label: "Extrapulmonary TB", value: "extrapulmonary_tb" },
  { label: "Co-infection (HIV/AIDS)", value: "co_infection_hiv" },
  { label: "Co-infection (Other)", value: "co_infection_other" },
  { label: "Drug adverse reaction", value: "drug_adverse_reaction" },
  { label: "TB treatment complication", value: "treatment_complication" },
  { label: "Unrelated cause", value: "unrelated" },
  { label: "Unknown", value: "unknown" },
  { label: "Other", value: "other" },
];

// Proof types for death verification
const proofTypes = [
  { label: "Death certificate", value: "death_certificate" },
  { label: "Hospital record", value: "hospital_record" },
  { label: "Family confirmation", value: "family_confirmation" },
  { label: "Medical examiner report", value: "medical_examiner" },
  { label: "Obituary", value: "obituary" },
  { label: "Police report", value: "police_report" },
  { label: "None available", value: "none" },
  { label: "Other", value: "other" },
];

interface MarkDeceasedModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: Patient;
  onSuccess: () => void;
}

const formSchema = z.object({
  dateOfDeath: z.date({
    required_error: "Date of death is required",
  }),
  causeOfDeath: z.string({
    required_error: "Cause of death is required",
  }),
  proofType: z.string({
    required_error: "Proof type is required",
  }),
  notes: z.string().optional(),
  files: z
    .any()
    .refine(
      (files) => Array.from(files || []).length <= 5,
      "You can upload a maximum of 5 files"
    )
    .refine((files) => {
      if (!files || files.length === 0) return true;
      const totalSize = Array.from(files).reduce(
        (total, file: File) => total + file.size,
        0
      );
      const maxSize = 5 * 1024 * 1024; // 5MB
      return totalSize <= maxSize;
    }, "Total file size should not exceed 5MB")
    .optional(),
});

type FormValues = z.infer<typeof formSchema>;

export function MarkDeceasedModal({
  isOpen,
  onClose,
  patient,
  onSuccess,
}: MarkDeceasedModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const {
    control,
    handleSubmit,
    register,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      dateOfDeath: new Date(),
      causeOfDeath: "",
      proofType: "",
      notes: "",
      files: undefined,
    },
  });

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files) {
      const filesArray = Array.from(e.dataTransfer.files);
      if (filesArray.length + selectedFiles.length > 5) {
        toast({
          title: "Too many files",
          description: "You can upload a maximum of 5 files",
          variant: "destructive",
        });
        return;
      }
      setSelectedFiles((prev) => [...prev, ...filesArray].slice(0, 5));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      if (filesArray.length + selectedFiles.length > 5) {
        toast({
          title: "Too many files",
          description: "You can upload a maximum of 5 files",
          variant: "destructive",
        });
        return;
      }
      setSelectedFiles((prev) => [...prev, ...filesArray].slice(0, 5));
    }
  };

  const handleBrowseClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const getFileTypeIcon = (fileName: string) => {
    const extension = fileName.split(".").pop()?.toLowerCase();
    if (["jpg", "jpeg", "png", "gif", "webp"].includes(extension || "")) {
      return "image";
    }
    if (["pdf"].includes(extension || "")) {
      return "pdf";
    }
    if (["doc", "docx"].includes(extension || "")) {
      return "doc";
    }
    return "file";
  };

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      await addDeceasedRecord({
        patientId: patient.id,
        patientName: `${patient.firstName} ${patient.lastName}`,
        dateOfDeath: data.dateOfDeath,
        causeOfDeath: data.causeOfDeath,
        proofType: data.proofType,
        notes: data.notes,
        files: selectedFiles,
      });

      toast({
        title: "Patient marked as deceased",
        description: "The patient's record has been updated successfully",
        variant: "default",
      });

      reset();
      setSelectedFiles([]);
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Error marking patient as deceased:", error);
      toast({
        title: "Error",
        description: "Failed to mark patient as deceased. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      reset();
      setSelectedFiles([]);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-[800px] max-h-[90vh] overflow-y-auto"
        onInteractOutside={(e) => {
          if (isSubmitting) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Mark Patient as Deceased</DialogTitle>
          <DialogDescription>
            Enter the details of the deceased patient. This action cannot be
            undone.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <Label htmlFor="patientName">Patient Name</Label>
              <Input
                id="patientName"
                value={`${patient.firstName} ${patient.lastName}`}
                disabled
              />
            </div>

            <div className="space-y-3">
              <Label htmlFor="dateOfDeath">
                Date of Death <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={control}
                name="dateOfDeath"
                render={({ field }) => (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="dateOfDeath"
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !field.value && "text-muted-foreground",
                          errors.dateOfDeath && "border-destructive"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {field.value ? (
                          format(field.value, "PPP")
                        ) : (
                          <span>Select date</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date > new Date()}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                )}
              />
              {errors.dateOfDeath && (
                <p className="text-sm text-destructive">
                  {errors.dateOfDeath.message}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <Label htmlFor="causeOfDeath">
                Cause of Death <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={control}
                name="causeOfDeath"
                render={({ field }) => (
                  <ComboBox
                    options={deathCauses}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select cause of death"
                    error={!!errors.causeOfDeath}
                  />
                )}
              />
              {errors.causeOfDeath && (
                <p className="text-sm text-destructive">
                  {errors.causeOfDeath.message}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <Label htmlFor="proofType">
                Proof Type <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={control}
                name="proofType"
                render={({ field }) => (
                  <ComboBox
                    options={proofTypes}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select proof type"
                    error={!!errors.proofType}
                  />
                )}
              />
              {errors.proofType && (
                <p className="text-sm text-destructive">
                  {errors.proofType.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <Label htmlFor="notes">Additional Notes</Label>
            <Textarea
              id="notes"
              placeholder="Enter any additional information about the death..."
              {...register("notes")}
              className="resize-none min-h-[100px]"
            />
          </div>

          <div className="space-y-3">
            <Label>Supporting Documents (Optional)</Label>
            <div
              className={cn(
                "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer",
                "transition-colors duration-200 ease-in-out",
                "hover:border-primary/50 hover:bg-muted/50",
                errors.files && "border-destructive"
              )}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={handleBrowseClick}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                multiple
                accept=".jpg,.jpeg,.png,.pdf,.doc,.docx"
              />
              <FileUp className="h-10 w-10 mx-auto text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">
                Drag and drop or click to upload supporting documents
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Max 5 files (5MB total). JPG, PNG, PDF, DOC accepted
              </p>
            </div>
            {errors.files && (
              <p className="text-sm text-destructive">
                {errors.files.message?.toString()}
              </p>
            )}

            {selectedFiles.length > 0 && (
              <div className="mt-4 space-y-2">
                <Label>Selected Files:</Label>
                <div className="space-y-2">
                  {selectedFiles.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2 bg-muted rounded-md"
                    >
                      <div className="flex items-center">
                        <span
                          className={cn(
                            "w-8 h-8 flex items-center justify-center rounded mr-2",
                            getFileTypeIcon(file.name) === "image" &&
                              "bg-blue-100 text-blue-600",
                            getFileTypeIcon(file.name) === "pdf" &&
                              "bg-red-100 text-red-600",
                            getFileTypeIcon(file.name) === "doc" &&
                              "bg-indigo-100 text-indigo-600",
                            getFileTypeIcon(file.name) === "file" &&
                              "bg-gray-100 text-gray-600"
                          )}
                        >
                          {getFileTypeIcon(file.name) === "image" && "IMG"}
                          {getFileTypeIcon(file.name) === "pdf" && "PDF"}
                          {getFileTypeIcon(file.name) === "doc" && "DOC"}
                          {getFileTypeIcon(file.name) === "file" && "FILE"}
                        </span>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium truncate max-w-[300px]">
                            {file.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {(file.size / 1024).toFixed(1)} KB
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(index);
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-muted/50 p-4 rounded-md flex items-start space-x-4">
            <AlertCircle className="h-5 w-5 text-amber-500 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium mb-1">Important Notice</p>
              <p>
                By submitting this form, you are confirming that the patient is
                deceased. This action will mark the patient as deceased in the
                system and will update all related records. This action cannot
                be undone.
              </p>
            </div>
          </div>

          <DialogFooter className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {isSubmitting ? "Submitting..." : "Mark as Deceased"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
