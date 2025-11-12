import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import {
  PresumptiveTbMasterlistEntry,
  presumptiveTbMasterlistService,
} from "../services/presumptive-tb-masterlist-service";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, ChevronLeft, Edit, AlertTriangle } from "lucide-react";
import { format } from "date-fns";

export function TbMasterlistView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [record, setRecord] = useState<PresumptiveTbMasterlistEntry | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  // Load the record
  useEffect(() => {
    if (!id) {
      setError("Record ID is missing");
      setIsLoading(false);
      return;
    }

    const loadRecord = async () => {
      try {
        const data =
          await presumptiveTbMasterlistService.getPresumptiveTBRecordById(id);
        if (!data) {
          setError("Record not found");
        } else {
          setRecord(data);
        }
      } catch (error) {
        console.error("Error loading record:", error);
        setError("Failed to load record");
      } finally {
        setIsLoading(false);
      }
    };

    loadRecord();
  }, [id]);

  const handleBack = () => {
    navigate("/presumptive-tb-masterlist");
  };

  const handleEdit = () => {
    navigate(`/presumptive-tb-masterlist/edit/${id}`);
  };

  const formatDate = (date: Date | null | undefined) => {
    if (!date) return "Not set";
    return format(date, "MMMM d, yyyy");
  };

  const getDiagnosisStatusBadge = (status: string) => {
    switch (status) {
      case "TB Confirmed":
        return <Badge className="bg-red-500">TB Confirmed</Badge>;
      case "TB Ruled Out":
        return <Badge className="bg-green-500">TB Ruled Out</Badge>;
      case "Pending":
      default:
        return <Badge className="bg-yellow-500">Pending</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center">
              <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
              <span className="ml-3">Loading record...</span>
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

  if (!record) {
    return (
      <div className="container mx-auto py-6">
        <Card>
          <CardContent className="p-10">
            <div className="flex justify-center items-center text-yellow-500">
              <AlertTriangle size={24} />
              <span className="ml-3">Record not found</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <div className="flex items-center mb-4">
        <Button variant="ghost" onClick={handleBack} className="mr-4">
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to list
        </Button>
        <h1 className="text-2xl font-bold flex-grow">
          Presumptive TB Case Details
        </h1>
        <Button onClick={handleEdit}>
          <Edit className="mr-2 h-4 w-4" />
          Edit
        </Button>
      </div>

      {/* Patient Information */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Patient Information</CardTitle>
          <CardDescription>Basic details about the patient</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Patient Name
              </h3>
              <p className="mt-1 text-lg">{record.patient_name}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h3 className="text-sm font-medium text-gray-500">Age</h3>
                <p className="mt-1 text-lg">{record.age}</p>
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-500">Sex</h3>
                <p className="mt-1 text-lg">{record.sex}</p>
              </div>
            </div>
            <div className="md:col-span-2">
              <h3 className="text-sm font-medium text-gray-500">Address</h3>
              <p className="mt-1">{record.address}</p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Contact Number
              </h3>
              <p className="mt-1">{record.contact_number || "Not provided"}</p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Referral Source
              </h3>
              <p className="mt-1">
                {record.referral_source || "Not specified"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Screening Information */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Screening Information</CardTitle>
          <CardDescription>Symptoms and screening details</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Screening Date
              </h3>
              <p className="mt-1">{formatDate(record.screening_date)}</p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-500">Symptoms</h3>
              <ul className="mt-1 list-disc pl-5">
                {record.symptoms.cough && (
                  <li>
                    Cough
                    {record.symptoms.cough_duration_weeks && (
                      <span>
                        {" "}
                        ({record.symptoms.cough_duration_weeks} weeks)
                      </span>
                    )}
                  </li>
                )}
                {record.symptoms.fever && <li>Unexplained Fever</li>}
                {record.symptoms.weight_loss && (
                  <li>Unexplained Weight Loss</li>
                )}
                {record.symptoms.night_sweats && <li>Night Sweats</li>}
                {record.symptoms.tb_contact && <li>TB Contact</li>}
                {record.symptoms.other && <li>{record.symptoms.other}</li>}
                {!record.symptoms.cough &&
                  !record.symptoms.fever &&
                  !record.symptoms.weight_loss &&
                  !record.symptoms.night_sweats &&
                  !record.symptoms.tb_contact &&
                  !record.symptoms.other && <li>No symptoms recorded</li>}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Diagnostic Information */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Diagnostic Information</CardTitle>
          <CardDescription>Test results and findings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Chest X-ray */}
            <div className="border rounded-lg p-4">
              <h3 className="text-md font-semibold mb-2">Chest X-Ray</h3>
              {record.chest_xray_done ? (
                <div className="space-y-2">
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Result:
                    </span>
                    <span className="ml-2">
                      {record.chest_xray_result || "Result not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Date:
                    </span>
                    <span className="ml-2">
                      {formatDate(record.chest_xray_date)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-gray-500">Not done</p>
              )}
            </div>

            {/* GeneXpert */}
            <div className="border rounded-lg p-4">
              <h3 className="text-md font-semibold mb-2">GeneXpert</h3>
              {record.genexpert_done ? (
                <div className="space-y-2">
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Result:
                    </span>
                    <span className="ml-2">
                      {record.genexpert_result || "Result not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Date:
                    </span>
                    <span className="ml-2">
                      {formatDate(record.genexpert_date)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-gray-500">Not done</p>
              )}
            </div>

            {/* Smear Microscopy */}
            <div className="border rounded-lg p-4">
              <h3 className="text-md font-semibold mb-2">Smear Microscopy</h3>
              {record.smear_microscopy_done ? (
                <div className="space-y-2">
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Result:
                    </span>
                    <span className="ml-2">
                      {record.smear_microscopy_result || "Result not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Date:
                    </span>
                    <span className="ml-2">
                      {formatDate(record.smear_microscopy_date)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-gray-500">Not done</p>
              )}
            </div>

            {/* TST */}
            <div className="border rounded-lg p-4">
              <h3 className="text-md font-semibold mb-2">
                Tuberculin Skin Test (TST)
              </h3>
              {record.tst_done ? (
                <div className="space-y-2">
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Result:
                    </span>
                    <span className="ml-2">
                      {record.tst_result || "Result not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-gray-500">
                      Date:
                    </span>
                    <span className="ml-2">{formatDate(record.tst_date)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-gray-500">Not done</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Diagnosis and Follow-up */}
      <Card>
        <CardHeader>
          <CardTitle>Diagnosis and Follow-up</CardTitle>
          <CardDescription>Final diagnosis and follow-up plans</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                TB Case Number
              </h3>
              <p className="mt-1">{record.tb_case_number || "Not assigned"}</p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Final Diagnosis
              </h3>
              <p className="mt-1">
                {getDiagnosisStatusBadge(record.final_diagnosis)}
              </p>
            </div>
            {record.final_diagnosis === "TB Confirmed" && (
              <>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">
                    Diagnosis Date
                  </h3>
                  <p className="mt-1">{formatDate(record.diagnosis_date)}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">
                    Referred for Treatment
                  </h3>
                  <p className="mt-1">
                    {record.referred_for_treatment ? "Yes" : "No"}
                  </p>
                </div>
                {record.referred_for_treatment && (
                  <div>
                    <h3 className="text-sm font-medium text-gray-500">
                      Treatment Facility
                    </h3>
                    <p className="mt-1">{record.treatment_facility}</p>
                  </div>
                )}
              </>
            )}
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Follow-up Date
              </h3>
              <p className="mt-1">{formatDate(record.follow_up_date)}</p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-500">
                Follow-up Status
              </h3>
              <p className="mt-1">
                {record.follow_up_status || "Not specified"}
              </p>
            </div>
          </div>
        </CardContent>
        <CardFooter className="bg-gray-50 border-t flex justify-between">
          <div>
            <p className="text-xs text-gray-500">
              Created:{" "}
              {record.created_at ? formatDate(record.created_at) : "N/A"}
            </p>
            <p className="text-xs text-gray-500">
              Last Updated:{" "}
              {record.updated_at ? formatDate(record.updated_at) : "N/A"}
            </p>
          </div>
          <div>
            <Button variant="outline" onClick={handleEdit}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
