import React, { useState, useEffect } from "react";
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
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { PresumptiveTbMasterlistEntry } from "../../services/presumptive-tb-masterlist-service";

// Define the patient data structure
interface PatientScreeningData {
  id: string;
  consultDate: string;
  fullName: string;
  age: string;
  sex: string;
  address: string;
  contactNumber: string;
  referringFacility: string;
  modeOfScreening: string;
  presumptiveTB: boolean;
  presumptiveDSTB: boolean;
  presumptiveDRTB: boolean;
}

interface PatientScreeningSectionProps {
  initialData: Partial<PresumptiveTbMasterlistEntry>;
  updateData: (data: Partial<PresumptiveTbMasterlistEntry>) => void;
}

export function PatientScreeningSection({
  initialData,
  updateData,
}: PatientScreeningSectionProps) {
  // State to track the selected patient for editing
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null
  );

  // Initialize with 5 empty patient records
  const [patients, setPatients] = useState<PatientScreeningData[]>(
    Array(5)
      .fill(null)
      .map((_, index) => ({
        id: `patient-${index + 1}`,
        consultDate: "",
        fullName: initialData?.patient_name || "",
        age: initialData?.age?.toString() || "",
        sex: (initialData?.sex as "M" | "F" | "") || "",
        address: initialData?.address || "",
        contactNumber: initialData?.contact_number || "",
        referringFacility: "",
        modeOfScreening: "",
        presumptiveTB: false,
        presumptiveDSTB: false,
        presumptiveDRTB: false,
      }))
  );

  // Effect to update patient data when initialData changes
  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      console.log("Initializing patients with data:", initialData);

      // Create a copy of the first patient
      const updatedPatients = [...patients];
      updatedPatients[0] = {
        ...updatedPatients[0],
        fullName: initialData.patient_name || updatedPatients[0].fullName,
        age: initialData.age?.toString() || updatedPatients[0].age,
        sex: initialData.sex || updatedPatients[0].sex,
        address: initialData.address || updatedPatients[0].address,
        contactNumber:
          initialData.contact_number || updatedPatients[0].contactNumber,
      };

      // Update patients state with the modified array
      setPatients(updatedPatients);

      // Auto-select the first patient when data is loaded
      setSelectedPatientId(updatedPatients[0].id);

      // Debug log for sex field
      console.log("🔍 Sex field from initialData:", {
        "initialData.sex": initialData.sex,
        "patient[0].sex": updatedPatients[0].sex,
        Type: typeof initialData.sex,
      });
    }
  }, [initialData]);

  // Function to add a new empty patient
  const handleAddPatient = () => {
    const newPatient = {
      id: `patient-${patients.length + 1}`,
      consultDate: "",
      fullName: "",
      age: "",
      sex: "",
      address: "",
      contactNumber: "",
      referringFacility: "",
      modeOfScreening: "",
      presumptiveTB: false,
      presumptiveDSTB: false,
      presumptiveDRTB: false,
    };
    setPatients([...patients, newPatient]);
    setSelectedPatientId(newPatient.id);
  };

  // Function to remove a patient
  const handleRemovePatient = (id: string) => {
    setPatients(patients.filter((patient) => patient.id !== id));
    if (selectedPatientId === id) {
      setSelectedPatientId(null);
    }
  };

  // Function to update patient data
  const handlePatientChange = (
    id: string,
    field: keyof PatientScreeningData,
    value: any
  ) => {
    setPatients(
      patients.map((patient) =>
        patient.id === id ? { ...patient, [field]: value } : patient
      )
    );
  };

  // Get the selected patient data
  const selectedPatient = selectedPatientId
    ? patients.find((p) => p.id === selectedPatientId)
    : null;

  // Handle patient name change
  const handlePatientNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({ patient_name: e.target.value });
  };

  // Handle age change
  const handleAgeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({ age: parseInt(e.target.value) || 0 });
  };

  // Handle sex change
  const handleSexChange = (value: string) => {
    console.log("Sex changed to:", value);
    updateData({ sex: value });
  };

  // Handle address change
  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateData({ address: e.target.value });
  };

  // Handle contact number change
  const handleContactNumberChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    updateData({ contact_number: e.target.value });
  };

  // Handle cough symptom change
  const handleCoughChange = (checked: boolean) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        cough: checked,
      },
    });
  };

  // Handle cough duration change
  const handleCoughDurationChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        cough_duration_weeks: parseInt(e.target.value) || 0,
      },
    });
  };

  // Handle fever symptom change
  const handleFeverChange = (checked: boolean) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        fever: checked,
      },
    });
  };

  // Handle weight loss symptom change
  const handleWeightLossChange = (checked: boolean) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        weight_loss: checked,
      },
    });
  };

  // Handle night sweats symptom change
  const handleNightSweatsChange = (checked: boolean) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        night_sweats: checked,
      },
    });
  };

  // Handle other symptoms change
  const handleOtherSymptomsChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    updateData({
      symptoms: {
        ...initialData.symptoms,
        other: e.target.value,
      },
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex justify-between items-center">
            <CardTitle>Patients Screened for TB</CardTitle>
            <Button onClick={handleAddPatient} className="flex items-center">
              <Plus className="mr-1 h-4 w-4" /> Add Patient
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Select a patient record to view or edit details
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {patients.map((patient) => (
              <Card
                key={patient.id}
                className={`cursor-pointer hover:border-primary ${
                  selectedPatientId === patient.id ? "border-primary" : ""
                }`}
                onClick={() => setSelectedPatientId(patient.id)}
              >
                <CardContent className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium">
                        {patient.fullName || "New Patient"}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {patient.consultDate
                          ? new Date(patient.consultDate).toLocaleDateString()
                          : "No consult date"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePatient(patient.id);
                      }}
                      className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="mt-2 text-sm">
                    <p>Age: {patient.age || "N/A"}</p>
                    <p>Sex: {patient.sex || "N/A"}</p>
                    <div className="flex mt-2 space-x-2">
                      {patient.presumptiveTB && (
                        <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2 py-0.5 rounded">
                          TB
                        </span>
                      )}
                      {patient.presumptiveDSTB && (
                        <span className="bg-blue-100 text-blue-800 text-xs font-medium px-2 py-0.5 rounded">
                          DS-TB
                        </span>
                      )}
                      {patient.presumptiveDRTB && (
                        <span className="bg-red-100 text-red-800 text-xs font-medium px-2 py-0.5 rounded">
                          DR-TB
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

      {selectedPatient && (
        <Card>
          <CardHeader>
            <CardTitle>Patient Details</CardTitle>
            <p className="text-sm text-muted-foreground">
              Edit screening information for{" "}
              {selectedPatient.fullName || "this patient"}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="consultDate">Date of Consult</Label>
                  <Input
                    id="consultDate"
                    type="date"
                    value={selectedPatient.consultDate}
                    onChange={(e) =>
                      handlePatientChange(
                        selectedPatient.id,
                        "consultDate",
                        e.target.value
                      )
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fullName">Patient's Full Name</Label>
                  <Input
                    id="fullName"
                    placeholder="Surname, First name, Middle name"
                    value={selectedPatient.fullName}
                    onChange={handlePatientNameChange}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="age">Age</Label>
                    <Input
                      id="age"
                      type="number"
                      placeholder="Age"
                      value={selectedPatient.age}
                      onChange={handleAgeChange}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sex">Sex</Label>
                    <Select
                      value={selectedPatient.sex}
                      onValueChange={(value) => {
                        // Update the patient in the local state
                        handlePatientChange(
                          selectedPatient.id,
                          "sex",
                          value as string
                        );
                        // Also update the parent form state
                        handleSexChange(value as string);
                      }}
                    >
                      <SelectTrigger id="sex">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="M">M</SelectItem>
                        <SelectItem value="F">F</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="address">Complete Address</Label>
                  <Input
                    id="address"
                    placeholder="Address"
                    value={selectedPatient.address}
                    onChange={handleAddressChange}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contactNumber">Contact Number</Label>
                  <Input
                    id="contactNumber"
                    placeholder="Phone number"
                    value={selectedPatient.contactNumber}
                    onChange={handleContactNumberChange}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="referringFacility">Referring Facility</Label>
                  <Input
                    id="referringFacility"
                    placeholder="Name of facility/unit/physician/health worker"
                    value={selectedPatient.referringFacility}
                    onChange={(e) =>
                      handlePatientChange(
                        selectedPatient.id,
                        "referringFacility",
                        e.target.value
                      )
                    }
                  />
                </div>
              </div>
            </div>

            <Separator />

            <div>
              <Label>Screening Information</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
                <div className="space-y-2">
                  <Label htmlFor="modeOfScreening">Mode of Screening</Label>
                  <Select
                    value={selectedPatient.modeOfScreening}
                    onValueChange={(value) =>
                      handlePatientChange(
                        selectedPatient.id,
                        "modeOfScreening",
                        value
                      )
                    }
                  >
                    <SelectTrigger id="modeOfScreening">
                      <SelectValue placeholder="Select mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="FA">
                        Facility Actively Screening (FA)
                      </SelectItem>
                      <SelectItem value="NF">
                        Non-Facility Screening (NF)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    FA - Facility Actively screening, NF - Non-Facility
                    screening
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>TB Classification</Label>
                  <div className="space-y-2 mt-2">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id={`tb-${selectedPatient.id}`}
                        checked={selectedPatient.presumptiveTB}
                        onCheckedChange={(checked) =>
                          handlePatientChange(
                            selectedPatient.id,
                            "presumptiveTB",
                            !!checked
                          )
                        }
                      />
                      <Label
                        htmlFor={`tb-${selectedPatient.id}`}
                        className="font-normal"
                      >
                        Presumptive TB
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id={`dstb-${selectedPatient.id}`}
                        checked={selectedPatient.presumptiveDSTB}
                        onCheckedChange={(checked) =>
                          handlePatientChange(
                            selectedPatient.id,
                            "presumptiveDSTB",
                            !!checked
                          )
                        }
                      />
                      <Label
                        htmlFor={`dstb-${selectedPatient.id}`}
                        className="font-normal"
                      >
                        Drug-Susceptible TB (DS-TB)
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id={`drtb-${selectedPatient.id}`}
                        checked={selectedPatient.presumptiveDRTB}
                        onCheckedChange={(checked) =>
                          handlePatientChange(
                            selectedPatient.id,
                            "presumptiveDRTB",
                            !!checked
                          )
                        }
                      />
                      <Label
                        htmlFor={`drtb-${selectedPatient.id}`}
                        className="font-normal"
                      >
                        Drug-Resistant TB (DR-TB)
                      </Label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="text-sm text-muted-foreground">
        <p>Total patients screened: {patients.length}</p>
        <p>
          Presumptive TB cases: {patients.filter((p) => p.presumptiveTB).length}
        </p>
      </div>
    </div>
  );
}
