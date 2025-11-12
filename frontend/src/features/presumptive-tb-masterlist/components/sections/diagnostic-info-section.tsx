import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PresumptiveTbMasterlistEntry } from "../../services/presumptive-tb-masterlist-service";

// Define the diagnostic info data structure
interface DiagnosticInfoData {
  id: string;
  patientName: string;
  xpertMtbRif: {
    result: string;
    collectionDate: string;
  };
  smearMicroscopy: {
    result: string;
    date: string;
  };
  chestXray: {
    impression: string;
    date: string;
  };
  tuberculinSkinTest: {
    result: string;
    date: string;
  };
  diagnosis: {
    activeTB: boolean;
    tbInfection: boolean;
    notTB: boolean;
    dateNotified: string;
    caseNumber: string;
  };
  actionTaken: string;
  referredTo: string;
  status: string;
  remarks: string;
}

interface DiagnosticInfoSectionProps {
  initialData: Partial<PresumptiveTbMasterlistEntry>;
  updateData: (data: Partial<PresumptiveTbMasterlistEntry>) => void;
}

export function DiagnosticInfoSection({
  initialData,
  updateData,
}: DiagnosticInfoSectionProps) {
  // Track selected patient record
  const [selectedDiagnosticId, setSelectedDiagnosticId] = useState<
    string | null
  >(null);

  // Initialize with 3 empty diagnostic records
  const [diagnostics, setDiagnostics] = useState<DiagnosticInfoData[]>(
    Array(3)
      .fill(null)
      .map((_, index) => ({
        id: `diagnostic-${index + 1}`,
        patientName: "",
        xpertMtbRif: {
          result: "",
          collectionDate: "",
        },
        smearMicroscopy: {
          result: "",
          date: "",
        },
        chestXray: {
          impression: "",
          date: "",
        },
        tuberculinSkinTest: {
          result: "",
          date: "",
        },
        diagnosis: {
          activeTB: false,
          tbInfection: false,
          notTB: false,
          dateNotified: "",
          caseNumber: "",
        },
        actionTaken: "",
        referredTo: "",
        status: "",
        remarks: "",
      }))
  );

  // Function to add a new diagnostic record
  const handleAddDiagnostic = () => {
    const newDiagnostic = {
      id: `diagnostic-${diagnostics.length + 1}`,
      patientName: "",
      xpertMtbRif: {
        result: "",
        collectionDate: "",
      },
      smearMicroscopy: {
        result: "",
        date: "",
      },
      chestXray: {
        impression: "",
        date: "",
      },
      tuberculinSkinTest: {
        result: "",
        date: "",
      },
      diagnosis: {
        activeTB: false,
        tbInfection: false,
        notTB: false,
        dateNotified: "",
        caseNumber: "",
      },
      actionTaken: "",
      referredTo: "",
      status: "",
      remarks: "",
    };
    setDiagnostics([...diagnostics, newDiagnostic]);
    setSelectedDiagnosticId(newDiagnostic.id);
  };

  // Function to remove a diagnostic record
  const handleRemoveDiagnostic = (id: string) => {
    setDiagnostics(diagnostics.filter((diagnostic) => diagnostic.id !== id));
    if (selectedDiagnosticId === id) {
      setSelectedDiagnosticId(null);
    }
  };

  // Function to update diagnostic data
  const handleDiagnosticChange = (id: string, field: string, value: any) => {
    setDiagnostics(
      diagnostics.map((diagnostic) => {
        if (diagnostic.id !== id) return diagnostic;

        // Handle nested fields
        if (field.includes(".")) {
          const [parent, child] = field.split(".");
          return {
            ...diagnostic,
            [parent]: {
              ...diagnostic[parent as keyof DiagnosticInfoData],
              [child]: value,
            },
          };
        }

        // Handle top-level fields
        return {
          ...diagnostic,
          [field]: value,
        };
      })
    );
  };

  // Get the selected diagnostic data
  const selectedDiagnostic = selectedDiagnosticId
    ? diagnostics.find((d) => d.id === selectedDiagnosticId)
    : null;

  // Chest X-Ray Handlers
  const handleChestXrayDone = (checked: boolean) => {
    updateData({ chest_xray_done: checked });
  };

  const handleChestXrayResult = (value: string) => {
    updateData({ chest_xray_result: value });
  };

  const handleChestXrayDate = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({
      chest_xray_date: e.target.value ? new Date(e.target.value) : undefined,
    });
  };

  // GeneXpert Handlers
  const handleGeneXpertDone = (checked: boolean) => {
    updateData({ genexpert_done: checked });
  };

  const handleGeneXpertResult = (value: string) => {
    updateData({ genexpert_result: value });
  };

  const handleGeneXpertDate = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({
      genexpert_date: e.target.value ? new Date(e.target.value) : undefined,
    });
  };

  // Smear Microscopy Handlers
  const handleSmearMicroscopyDone = (checked: boolean) => {
    updateData({ smear_microscopy_done: checked });
  };

  const handleSmearMicroscopyResult = (value: string) => {
    updateData({ smear_microscopy_result: value });
  };

  const handleSmearMicroscopyDate = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    updateData({
      smear_microscopy_date: e.target.value
        ? new Date(e.target.value)
        : undefined,
    });
  };

  // Diagnosis and Referral Handlers
  const handleFinalDiagnosis = (value: string) => {
    updateData({ final_diagnosis: value });
  };

  const handleReferredForTreatment = (checked: boolean) => {
    updateData({ referred_for_treatment: checked });
  };

  const handleTreatmentFacility = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({ treatment_facility: e.target.value });
  };

  const handleDiagnosisDate = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({
      diagnosis_date: e.target.value ? new Date(e.target.value) : undefined,
    });
  };

  const handleTbCaseNumber = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({ tb_case_number: e.target.value });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex justify-between items-center">
            <CardTitle>Diagnostic Information</CardTitle>
            <Button onClick={handleAddDiagnostic} className="flex items-center">
              <Plus className="mr-1 h-4 w-4" /> Add Record
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Select a record to view or edit diagnostic details
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {diagnostics.map((diagnostic) => (
              <Card
                key={diagnostic.id}
                className={`cursor-pointer hover:border-primary ${
                  selectedDiagnosticId === diagnostic.id ? "border-primary" : ""
                }`}
                onClick={() => setSelectedDiagnosticId(diagnostic.id)}
              >
                <CardContent className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium">
                        {diagnostic.patientName || "New Patient Record"}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Case #:{" "}
                        {diagnostic.diagnosis.caseNumber || "Unassigned"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveDiagnostic(diagnostic.id);
                      }}
                      className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="mt-2 text-sm">
                    <p>Status: {diagnostic.status || "Pending"}</p>
                    <div className="flex mt-2 space-x-2">
                      {diagnostic.diagnosis.activeTB && (
                        <span className="bg-red-100 text-red-800 text-xs font-medium px-2 py-0.5 rounded">
                          Active TB
                        </span>
                      )}
                      {diagnostic.diagnosis.tbInfection && (
                        <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2 py-0.5 rounded">
                          TB Infection
                        </span>
                      )}
                      {diagnostic.diagnosis.notTB && (
                        <span className="bg-green-100 text-green-800 text-xs font-medium px-2 py-0.5 rounded">
                          Not TB
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedDiagnostic && (
        <Card>
          <CardHeader>
            <CardTitle>Diagnostic Details</CardTitle>
            <p className="text-sm text-muted-foreground">
              Edit diagnostic information for{" "}
              {selectedDiagnostic.patientName || "this patient"}
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="patientName">Patient's Name</Label>
                <Input
                  id="patientName"
                  placeholder="Full name"
                  value={selectedDiagnostic.patientName}
                  onChange={(e) =>
                    handleDiagnosticChange(
                      selectedDiagnostic.id,
                      "patientName",
                      e.target.value
                    )
                  }
                />
              </div>
            </div>

            <Separator />

            {/* Laboratory Results Section */}
            <div>
              <h3 className="text-lg font-medium mb-4">Laboratory Results</h3>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-4">
                  <h4 className="font-medium">Xpert MTB/RIF</h4>
                  <div className="space-y-2">
                    <Label htmlFor="xpertResult">Result</Label>
                    <Input
                      id="xpertResult"
                      placeholder="Result"
                      value={selectedDiagnostic.xpertMtbRif.result}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "xpertMtbRif.result",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="xpertDate">Collection Date</Label>
                    <Input
                      id="xpertDate"
                      type="date"
                      value={selectedDiagnostic.xpertMtbRif.collectionDate}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "xpertMtbRif.collectionDate",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-medium">Smear Microscopy</h4>
                  <div className="space-y-2">
                    <Label htmlFor="smearResult">Result</Label>
                    <Input
                      id="smearResult"
                      placeholder="Result"
                      value={selectedDiagnostic.smearMicroscopy.result}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "smearMicroscopy.result",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="smearDate">Date</Label>
                    <Input
                      id="smearDate"
                      type="date"
                      value={selectedDiagnostic.smearMicroscopy.date}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "smearMicroscopy.date",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-medium">Chest X-Ray</h4>
                  <div className="space-y-2">
                    <Label htmlFor="xrayImpression">Impression</Label>
                    <Input
                      id="xrayImpression"
                      placeholder="Impression"
                      value={selectedDiagnostic.chestXray.impression}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "chestXray.impression",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="xrayDate">Date</Label>
                    <Input
                      id="xrayDate"
                      type="date"
                      value={selectedDiagnostic.chestXray.date}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "chestXray.date",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-medium">Tuberculin Skin Test</h4>
                  <div className="space-y-2">
                    <Label htmlFor="tstResult">Result</Label>
                    <Input
                      id="tstResult"
                      placeholder="Result"
                      value={selectedDiagnostic.tuberculinSkinTest.result}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "tuberculinSkinTest.result",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tstDate">Date</Label>
                    <Input
                      id="tstDate"
                      type="date"
                      value={selectedDiagnostic.tuberculinSkinTest.date}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "tuberculinSkinTest.date",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <Separator />

            {/* Diagnosis Section */}
            <div>
              <h3 className="text-lg font-medium mb-4">Diagnosis</h3>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Diagnosis</Label>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id={`active-tb-${selectedDiagnostic.id}`}
                          checked={selectedDiagnostic.diagnosis.activeTB}
                          onCheckedChange={(checked) =>
                            handleDiagnosticChange(
                              selectedDiagnostic.id,
                              "diagnosis.activeTB",
                              !!checked
                            )
                          }
                        />
                        <Label
                          htmlFor={`active-tb-${selectedDiagnostic.id}`}
                          className="font-normal"
                        >
                          Active TB
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id={`tb-infection-${selectedDiagnostic.id}`}
                          checked={selectedDiagnostic.diagnosis.tbInfection}
                          onCheckedChange={(checked) =>
                            handleDiagnosticChange(
                              selectedDiagnostic.id,
                              "diagnosis.tbInfection",
                              !!checked
                            )
                          }
                        />
                        <Label
                          htmlFor={`tb-infection-${selectedDiagnostic.id}`}
                          className="font-normal"
                        >
                          TB Infection
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id={`not-tb-${selectedDiagnostic.id}`}
                          checked={selectedDiagnostic.diagnosis.notTB}
                          onCheckedChange={(checked) =>
                            handleDiagnosticChange(
                              selectedDiagnostic.id,
                              "diagnosis.notTB",
                              !!checked
                            )
                          }
                        />
                        <Label
                          htmlFor={`not-tb-${selectedDiagnostic.id}`}
                          className="font-normal"
                        >
                          Not TB
                        </Label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="dateNotified">Date Notified</Label>
                    <Input
                      id="dateNotified"
                      type="date"
                      value={selectedDiagnostic.diagnosis.dateNotified}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "diagnosis.dateNotified",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="caseNumber">Case Number</Label>
                    <Input
                      id="caseNumber"
                      placeholder="Case number"
                      value={selectedDiagnostic.diagnosis.caseNumber}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "diagnosis.caseNumber",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <Separator />

            {/* Follow-up Section */}
            <div>
              <h3 className="text-lg font-medium mb-4">Actions & Status</h3>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="actionTaken">Action Taken</Label>
                    <Textarea
                      id="actionTaken"
                      placeholder="Describe actions taken"
                      value={selectedDiagnostic.actionTaken}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "actionTaken",
                          e.target.value
                        )
                      }
                      className="min-h-[80px]"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="referredTo">Referred To</Label>
                    <Input
                      id="referredTo"
                      placeholder="Facility/person referred to"
                      value={selectedDiagnostic.referredTo}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "referredTo",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="status">Status</Label>
                    <Select
                      value={selectedDiagnostic.status}
                      onValueChange={(value) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "status",
                          value
                        )
                      }
                    >
                      <SelectTrigger id="status">
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Pending">Pending</SelectItem>
                        <SelectItem value="Under Treatment">
                          Under Treatment
                        </SelectItem>
                        <SelectItem value="Completed">Completed</SelectItem>
                        <SelectItem value="Lost to Follow-up">
                          Lost to Follow-up
                        </SelectItem>
                        <SelectItem value="Referred">Referred</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="remarks">Remarks</Label>
                    <Textarea
                      id="remarks"
                      placeholder="Additional notes"
                      value={selectedDiagnostic.remarks}
                      onChange={(e) =>
                        handleDiagnosticChange(
                          selectedDiagnostic.id,
                          "remarks",
                          e.target.value
                        )
                      }
                      className="min-h-[80px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="text-sm text-muted-foreground">
        <p>Total diagnostic records: {diagnostics.length}</p>
        <p>
          Active TB cases:{" "}
          {diagnostics.filter((d) => d.diagnosis.activeTB).length}
        </p>
      </div>
    </div>
  );
}
