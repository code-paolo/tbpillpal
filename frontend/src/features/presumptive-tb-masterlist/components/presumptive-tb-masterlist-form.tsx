import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Download,
  FilePlus,
  Save,
  Printer,
  FileSpreadsheet,
  AlertCircle,
} from "lucide-react";
import { PatientScreeningSection } from "./sections/patient-screening-section";
import { DiagnosticInfoSection } from "./sections/diagnostic-info-section";
import { ScreeningActivitiesSection } from "./sections/screening-activities-section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { presumptiveTbMasterlistService } from "../services/presumptive-tb-masterlist-service";
import { useToast } from "@/components/ui/use-toast";
import { useSearchParams } from "react-router-dom";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import FileSaver from "file-saver";

// Import interface for the form data type
import { PresumptiveTbMasterlistEntry } from "../services/presumptive-tb-masterlist-service";

export function PresumptiveTbMasterlistForm() {
  const [activeTab, setActiveTab] = useState("section1");
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [formData, setFormData] = useState<
    Partial<PresumptiveTbMasterlistEntry>
  >({
    // Initialize with empty values to ensure fields are defined
    patient_name: "",
    age: 0,
    sex: "",
    address: "",
    contact_number: "",
    symptoms: {
      cough: false,
      fever: false,
      weight_loss: false,
      night_sweats: false,
      other: "",
    },
    screening_date: new Date(),
    chest_xray_done: false,
    genexpert_done: false,
    smear_microscopy_done: false,
    final_diagnosis: "Pending",
    referred_for_treatment: false,
  });
  const [latestEntryId, setLatestEntryId] = useState<string | null>(null);
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [autoFillAlert, setAutoFillAlert] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);

  // Get patient ID and TB code from URL if available
  useEffect(() => {
    const patientId = searchParams.get("patientId");
    const tbCode = searchParams.get("tbCode");
    const masterlistId = searchParams.get("id");

    const loadData = async () => {
      setIsAutofilling(true);
      setAutoFillAlert({
        type: "warning",
        message: "Retrieving data...",
      });

      try {
        // If we have a masterlist ID, fetch the existing entry for editing
        if (masterlistId) {
          const existingData =
            await presumptiveTbMasterlistService.getPresumptiveTBRecordById(
              masterlistId
            );
          if (existingData) {
            console.log("Loaded existing masterlist data:", existingData);
            setFormData(existingData);
            setAutoFillAlert({
              type: "success",
              message: "Existing masterlist entry loaded successfully",
            });
            return;
          }
        }

        // Otherwise, if we have patient ID, try to load patient data
        if (patientId) {
          // In a real implementation, you would pre-fill the form from the patient data
          // This is a placeholder for that functionality
          const userData = {
            patient_name: "Auto-filled Patient",
            age: 35,
            sex: "Female",
            address: "123 TB Street, Barangay Health, City",
            contact_number: "09123456789",
          };

          setFormData({
            ...formData,
            ...userData,
            tb_code: tbCode || "",
            screening_date: new Date(),
            symptoms: {
              cough: true,
              cough_duration_weeks: 3,
              fever: true,
              weight_loss: false,
              night_sweats: true,
              other: "",
            },
          });

          setAutoFillAlert({
            type: "success",
            message: "Patient information loaded successfully",
          });
        }
      } catch (error) {
        console.error("Error loading data:", error);
        setAutoFillAlert({
          type: "error",
          message: "Failed to load data. Please try again.",
        });
      } finally {
        setIsAutofilling(false);
      }
    };

    if (patientId || tbCode || masterlistId) {
      loadData();
    }
  }, [searchParams]);

  // Function to handle saving the form data
  const handleSaveForm = async () => {
    try {
      setIsSaving(true);

      // Validate the form data (in a real app, this would be more robust)
      if (!formData.patient_name) {
        toast({
          title: "Missing Information",
          description: "Please fill in patient name and other required fields",
          variant: "destructive",
        });
        return;
      }

      // Debug the form data before saving
      console.log("Saving form data:", formData);

      // Get authentication info (in a real app, this would come from auth context)
      const healthcareWorkerId = "sample-healthcare-worker-id";

      // Save to Firebase using the service with the correct method name
      const entryId =
        await presumptiveTbMasterlistService.createPresumptiveTBRecord(
          formData as PresumptiveTbMasterlistEntry,
          healthcareWorkerId
        );

      setLatestEntryId(entryId);

      toast({
        title: "Form Saved Successfully",
        description: "The presumptive TB masterlist entry has been saved",
      });

      // Reset form or redirect (in a real application)
    } catch (error) {
      console.error("Error saving form:", error);
      toast({
        title: "Error Saving Form",
        description: "There was a problem saving the entry. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Export as CSV
  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      // Convert the collection data to CSV format manually
      const records =
        await presumptiveTbMasterlistService.getAllPresumptiveTBRecords();

      // Generate CSV headers
      const headers = [
        "Name",
        "Age",
        "Sex",
        "Address",
        "Contact",
        "Screening Date",
        "Symptoms",
        "Diagnosis",
      ];

      // Generate CSV rows
      const rows = records.map((record) => [
        record.patient_name,
        record.age,
        record.sex,
        record.address,
        record.contact_number || "",
        record.screening_date
          ? new Date(record.screening_date).toLocaleDateString()
          : "",
        record.symptoms
          ? `Cough: ${record.symptoms.cough}, Fever: ${record.symptoms.fever}`
          : "",
        record.final_diagnosis || "Pending",
      ]);

      // Combine headers and rows
      const csvContent = [
        headers.join(","),
        ...rows.map((row) => row.join(",")),
      ].join("\n");

      // Create a Blob and save the file
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
      FileSaver.saveAs(
        blob,
        `presumptive-tb-masterlist-${
          new Date().toISOString().split("T")[0]
        }.csv`
      );

      toast({
        title: "Export Successful",
        description: "The CSV file has been downloaded",
      });
    } catch (error) {
      console.error("Error exporting CSV:", error);
      toast({
        title: "Export Failed",
        description: "There was a problem exporting the data",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Function to handle exporting data as Excel (placeholder)
  const handleExportExcel = () => {
    toast({
      title: "Export Feature",
      description: "Excel export will be implemented soon",
    });
  };

  // Function to handle exporting data as PDF (placeholder)
  const handleExportPDF = () => {
    toast({
      title: "Export Feature",
      description: "PDF export will be implemented soon",
    });
  };

  // Function to handle printing the form
  const handlePrintForm = () => {
    window.print();
  };

  // Function to update form data from child components
  const updateFormData = (
    sectionData: Partial<PresumptiveTbMasterlistEntry>
  ) => {
    console.log("Updating form data with:", sectionData);
    setFormData((prev) => {
      const merged = { ...prev, ...sectionData };
      console.log("Updated form data:", merged);

      // Special debug for sex field issue
      console.log("🔍 SEX FIELD CHECK:", {
        "Previous sex value": prev.sex,
        "New sex value from section": sectionData.sex,
        "Merged sex value": merged.sex,
        "Sex field type": typeof merged.sex,
      });

      return merged;
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3 flex flex-row justify-between items-center">
          <div>
            <CardTitle>Form 1: Presumptive TB Masterlist</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Department of Health (DOH) TB Program | v.050120
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="default"
              size="sm"
              onClick={handleSaveForm}
              disabled={isSaving}
            >
              <Save className="h-4 w-4 mr-2" />
              {isSaving ? "Saving..." : "Save"}
            </Button>
            <div className="dropdown">
              <Select disabled={isExporting}>
                <SelectTrigger className="h-9">
                  <div className="flex items-center">
                    <Download className="h-4 w-4 mr-2" />
                    <span>{isExporting ? "Exporting..." : "Export"}</span>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="csv" onClick={handleExportCSV}>
                    CSV
                  </SelectItem>
                  <SelectItem value="excel" onClick={handleExportExcel}>
                    Excel
                  </SelectItem>
                  <SelectItem value="pdf" onClick={handleExportPDF}>
                    PDF
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" size="sm" onClick={handlePrintForm}>
              <Printer className="h-4 w-4 mr-2" />
              Print
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Auto-fill alert */}
      {autoFillAlert && (
        <Alert
          className={
            autoFillAlert.type === "success"
              ? "bg-green-50 border-green-200 text-green-800"
              : autoFillAlert.type === "warning"
              ? "bg-amber-50 border-amber-200 text-amber-800"
              : "bg-red-50 border-red-200 text-red-800"
          }
        >
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="ml-2">
            {autoFillAlert.type === "success"
              ? "Success"
              : autoFillAlert.type === "warning"
              ? "In Progress"
              : "Error"}
          </AlertTitle>
          <AlertDescription className="ml-2">
            {autoFillAlert.message}
          </AlertDescription>
        </Alert>
      )}

      {/* Debug panel to show current form data */}
      <div className="bg-stone-100 p-3 rounded-md">
        <h3 className="text-sm font-medium mb-2">Current Form Data (Debug)</h3>
        <div className="text-xs">
          <p>Name: {formData.patient_name}</p>
          <p>Age: {formData.age}</p>
          <p>Sex: {formData.sex}</p>
          <p>Address: {formData.address}</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <Tabs
            defaultValue="section1"
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList className="grid grid-cols-3 mb-6">
              <TabsTrigger value="section1">
                1. Patient Screening Information
              </TabsTrigger>
              <TabsTrigger value="section2">
                2. Diagnostic Information
              </TabsTrigger>
              <TabsTrigger value="section3">
                3. Summary of Screening Activities
              </TabsTrigger>
            </TabsList>

            <TabsContent value="section1" className="pt-4 space-y-4">
              <PatientScreeningSection
                initialData={formData}
                updateData={(data) => updateFormData(data)}
              />
            </TabsContent>

            <TabsContent value="section2" className="pt-4 space-y-4">
              <DiagnosticInfoSection
                initialData={formData}
                updateData={(data) => updateFormData(data)}
              />
            </TabsContent>

            <TabsContent value="section3" className="pt-4 space-y-4">
              <ScreeningActivitiesSection
                initialData={formData}
                updateData={(data) => updateFormData(data)}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <div className="flex justify-end space-x-2 mt-6">
        <Button variant="outline" size="default">
          Cancel
        </Button>
        <Button
          variant="default"
          size="default"
          onClick={handleSaveForm}
          disabled={isSaving}
        >
          {isSaving ? "Saving..." : "Save Form"}
        </Button>
      </div>
    </div>
  );
}
