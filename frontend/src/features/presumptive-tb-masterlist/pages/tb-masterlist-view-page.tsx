import React, { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import {
  ArrowLeft,
  Edit,
  Loader2,
  Calendar,
  Microscope,
  FileText,
  PlusCircle,
} from "lucide-react";
import {
  presumptiveTbMasterlistService,
  PresumptiveTbMasterlistEntry,
} from "../services/presumptive-tb-masterlist-service";

export function TbMasterlistViewPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [entry, setEntry] = useState<PresumptiveTbMasterlistEntry | null>(null);

  // Fetch entry data on component mount
  useEffect(() => {
    const fetchEntry = async () => {
      if (!id) return;

      try {
        setIsLoading(true);
        const entryData =
          await presumptiveTbMasterlistService.getPresumptiveTBRecordById(id);
        if (entryData) {
          setEntry(entryData);
        } else {
          toast({
            title: "Error",
            description: "Entry not found",
            variant: "destructive",
          });
          navigate("/dashboard/masterlist");
        }
      } catch (error) {
        console.error("Error fetching entry:", error);
        toast({
          title: "Error",
          description: "Failed to load entry data",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchEntry();
  }, [id, navigate, toast]);

  // Format date for display
  const formatDate = (date: Date | undefined) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleDateString();
  };

  // Get status badge
  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case "new":
        return <Badge variant="outline">New</Badge>;
      case "pending_diagnosis":
        return (
          <Badge className="bg-amber-100 text-amber-800">
            Pending Diagnosis
          </Badge>
        );
      case "diagnosed":
        return (
          <Badge className="bg-blue-100 text-blue-800">TB Confirmed</Badge>
        );
      case "notified":
        return <Badge className="bg-green-100 text-green-800">Notified</Badge>;
      case "ruled_out":
        return <Badge variant="secondary">TB Ruled Out</Badge>;
      case "treatment_started":
        return (
          <Badge className="bg-purple-100 text-purple-800">
            Treatment Started
          </Badge>
        );
      default:
        return <Badge variant="outline">Pending</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <h2 className="text-xl font-semibold mb-2">Entry Not Found</h2>
        <p className="text-muted-foreground mb-4">
          The entry you are looking for might have been removed or doesn't
          exist.
        </p>
        <Button onClick={() => navigate("/dashboard/masterlist")}>
          Return to List
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            Presumptive TB Case Details
          </h2>
          <p className="text-sm text-muted-foreground">
            Reviewing information for this presumptive TB case.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => navigate("/dashboard/masterlist")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to List
          </Button>
          <Button onClick={() => navigate(`/dashboard/masterlist/${id}/edit`)}>
            <Edit className="mr-2 h-4 w-4" />
            Edit
          </Button>
        </div>
      </div>

      {/* Status Card */}
      <Card className="bg-muted/40">
        <CardContent className="flex justify-between items-center pt-6">
          <div>
            <p className="text-sm font-medium mb-1">Status</p>
            <div className="flex items-center gap-2">
              {getStatusBadge(entry.workflow_status)}
              <span className="text-sm text-muted-foreground">
                Updated {formatDate(entry.updated_at)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 items-end">
            {entry.workflow_status === "diagnosed" && !entry.tb_case_number && (
              <Button size="sm" asChild>
                <Link
                  to={`/dashboard/notifications-form/new?patientId=${entry.patient_ref?.id}&tbCode=${entry.tb_case_number}`}
                >
                  <FileText className="mr-2 h-4 w-4" />
                  Create Notification
                </Link>
              </Button>
            )}

            {entry.workflow_status === "notified" && (
              <Button size="sm" asChild>
                <Link
                  to={`/dashboard/tb-register/new?patientId=${entry.patient_ref?.id}&tbCode=${entry.tb_case_number}`}
                >
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Register for Treatment
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Patient Information */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Patient Information</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-medium mb-1">Patient Name</p>
            <p>{entry.patient_name}</p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">TB Case Number</p>
            <p>{entry.tb_case_number || "Not assigned yet"}</p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Age / Sex</p>
            <p>
              {entry.age} / {entry.sex}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Contact Number</p>
            <p>{entry.contact_number || "Not provided"}</p>
          </div>
          <div className="md:col-span-2">
            <p className="text-sm font-medium mb-1">Address</p>
            <p>{entry.address}</p>
          </div>
        </CardContent>
      </Card>

      {/* Screening Information */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Screening Information</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-medium mb-1">
              <Calendar className="inline h-4 w-4 mr-1" />
              Screening Date
            </p>
            <p>{formatDate(entry.screening_date)}</p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Referral Source</p>
            <p>{entry.referral_source || "None"}</p>
          </div>
          <div className="md:col-span-2">
            <p className="text-sm font-medium mb-1">Symptoms</p>
            <div className="flex flex-wrap gap-2 mt-1">
              {entry.symptoms.cough && (
                <Badge variant="outline">
                  Cough ({entry.symptoms.cough_duration_weeks || "?"} weeks)
                </Badge>
              )}
              {entry.symptoms.fever && <Badge variant="outline">Fever</Badge>}
              {entry.symptoms.weight_loss && (
                <Badge variant="outline">Weight Loss</Badge>
              )}
              {entry.symptoms.night_sweats && (
                <Badge variant="outline">Night Sweats</Badge>
              )}
              {entry.symptoms.tb_contact && (
                <Badge variant="outline">TB Contact</Badge>
              )}
              {!entry.symptoms.cough &&
                !entry.symptoms.fever &&
                !entry.symptoms.weight_loss &&
                !entry.symptoms.night_sweats &&
                !entry.symptoms.tb_contact &&
                "None reported"}
            </div>
            {entry.symptoms.other && (
              <div className="mt-2">
                <p className="text-sm font-medium">Other Symptoms:</p>
                <p className="text-sm">{entry.symptoms.other}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Diagnostic Information */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            <Microscope className="inline h-4 w-4 mr-1" />
            Diagnostic Information
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* GeneXpert */}
          <div className="border rounded-md p-4">
            <h3 className="font-medium mb-2">GeneXpert</h3>
            <p className="mb-1">
              Status: {entry.genexpert_done ? "Done" : "Not Done"}
            </p>
            {entry.genexpert_done && (
              <>
                <p className="mb-1">
                  Result: {entry.genexpert_result || "Not recorded"}
                </p>
                <p>Date: {formatDate(entry.genexpert_date)}</p>
              </>
            )}
          </div>

          {/* Smear Microscopy */}
          <div className="border rounded-md p-4">
            <h3 className="font-medium mb-2">Smear Microscopy</h3>
            <p className="mb-1">
              Status: {entry.smear_microscopy_done ? "Done" : "Not Done"}
            </p>
            {entry.smear_microscopy_done && (
              <>
                <p className="mb-1">
                  Result: {entry.smear_microscopy_result || "Not recorded"}
                </p>
                <p>Date: {formatDate(entry.smear_microscopy_date)}</p>
              </>
            )}
          </div>

          {/* Chest X-Ray */}
          <div className="border rounded-md p-4">
            <h3 className="font-medium mb-2">Chest X-Ray</h3>
            <p className="mb-1">
              Status: {entry.chest_xray_done ? "Done" : "Not Done"}
            </p>
            {entry.chest_xray_done && (
              <>
                <p className="mb-1">
                  Result: {entry.chest_xray_result || "Not recorded"}
                </p>
                <p>Date: {formatDate(entry.chest_xray_date)}</p>
              </>
            )}
          </div>

          {/* TST/Tuberculin Skin Test */}
          <div className="border rounded-md p-4">
            <h3 className="font-medium mb-2">Tuberculin Skin Test (TST)</h3>
            <p className="mb-1">
              Status: {entry.tst_done ? "Done" : "Not Done"}
            </p>
            {entry.tst_done && (
              <>
                <p className="mb-1">
                  Result: {entry.tst_result || "Not recorded"}
                </p>
                <p>Date: {formatDate(entry.tst_date)}</p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Diagnosis and Follow-up */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Diagnosis and Follow-up</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-medium mb-1">Final Diagnosis</p>
            <p>{entry.final_diagnosis}</p>
            {entry.diagnosis_date && (
              <p className="text-sm text-muted-foreground">
                Diagnosed on {formatDate(entry.diagnosis_date)}
              </p>
            )}
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Treatment Referral</p>
            <p>
              {entry.referred_for_treatment
                ? `Yes, referred to ${entry.treatment_facility}`
                : "Not referred"}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Follow-up Date</p>
            <p>{formatDate(entry.follow_up_date)}</p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Follow-up Status</p>
            <p>{entry.follow_up_status || "Not set"}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
