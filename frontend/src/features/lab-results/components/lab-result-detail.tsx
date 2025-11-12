import { useState } from "react";
import { format } from "date-fns";
import { Timestamp } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import {
  labResultsService,
  LabResult,
  LabTestType,
} from "../lab-results-service";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Download,
  Edit,
  FileText,
  Trash2,
  User,
  Beaker,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

interface LabResultDetailProps {
  id: string;
  onBack?: () => void;
  onEdit?: (labResult: LabResult & { id: string }) => void;
  showBackButton?: boolean;
}

export function LabResultDetail({
  id,
  onBack,
  onEdit,
  showBackButton = true,
}: LabResultDetailProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Fetch lab result by ID
  const fetchLabResult = async () => {
    try {
      const result = await fetch(`/api/lab-results/${id}`);
      if (!result.ok) {
        throw new Error("Failed to fetch lab result");
      }
      return await result.json();
    } catch (error) {
      console.error("Error fetching lab result:", error);
      throw error;
    }
  };

  const {
    data: labResult,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["labResult", id],
    queryFn: fetchLabResult,
  });

  // Delete mutation
  const deleteLabResult = useMutation({
    mutationFn: async () => {
      try {
        await fetch(`/api/lab-results/${id}`, {
          method: "DELETE",
        });
      } catch (error) {
        console.error("Error deleting lab result:", error);
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["labResults"] });
      handleBack();
    },
  });

  // Helper function to determine if a result is critical
  const isCriticalResult = (result: string) => {
    const criticalKeywords = ["positive", "abnormal", "critical", "detected"];
    return criticalKeywords.some((kw) => result?.toLowerCase().includes(kw));
  };

  // Format timestamp
  const formatDate = (date: Timestamp | Date | undefined) => {
    if (!date) return "Unknown date";
    const dateObj = date instanceof Timestamp ? date.toDate() : date;
    return format(dateObj, "MMM d, yyyy");
  };

  // Render test type badge
  const renderTestTypeBadge = (type: LabTestType) => {
    switch (type) {
      case "Sputum":
        return <Badge variant="default">Sputum</Badge>;
      case "GeneXpert":
        return <Badge variant="secondary">GeneXpert</Badge>;
      case "LFT":
        return <Badge variant="outline">LFT</Badge>;
      case "CBC":
        return (
          <Badge className="bg-blue-100 text-blue-700 border-blue-200">
            CBC
          </Badge>
        );
      case "HIV":
        return (
          <Badge className="bg-purple-100 text-purple-700 border-purple-200">
            HIV
          </Badge>
        );
      default:
        return <Badge variant="outline">{type}</Badge>;
    }
  };

  // Handle back button
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  // Handle edit button
  const handleEdit = () => {
    if (onEdit && labResult) {
      onEdit(labResult);
    } else if (labResult?.id) {
      navigate(`/dashboard/lab-results/edit/${labResult.id}`);
    }
  };

  // Handle delete
  const handleDelete = async () => {
    await deleteLabResult.mutateAsync();
  };

  // Handle download file if there's a file attachment
  const handleDownload = () => {
    if (labResult?.file_upload) {
      window.open(labResult.file_upload, "_blank");
    }
  };

  if (isLoading) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>Error</CardTitle>
          <CardDescription>Failed to load lab result details</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-6">
            <AlertCircle className="h-8 w-8 text-destructive mr-2" />
            <p>There was an error loading this lab result. Please try again.</p>
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleBack}>Go Back</Button>
        </CardFooter>
      </Card>
    );
  }

  if (!labResult) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>Not Found</CardTitle>
          <CardDescription>Lab result not found</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-6">
            <p>
              The lab result you're looking for doesn't exist or has been
              deleted.
            </p>
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleBack}>Go Back</Button>
        </CardFooter>
      </Card>
    );
  }

  const isCritical = isCriticalResult(labResult.result);

  return (
    <Card className="shadow-md">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {showBackButton && (
              <Button variant="ghost" size="icon" onClick={handleBack}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <CardTitle>Lab Result Details</CardTitle>
            {renderTestTypeBadge(labResult.test_type as LabTestType)}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleEdit}>
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Button>
            {labResult.file_upload && (
              <Button variant="outline" onClick={handleDownload}>
                <Download className="h-4 w-4 mr-2" />
                Download
              </Button>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete lab result?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. This will permanently delete
                    this lab result record from the database.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground"
                    onClick={handleDelete}
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
        <CardDescription>
          Test date: {formatDate(labResult.test_date)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <User className="h-4 w-4 inline-block mr-1" /> Patient
            </h3>
            <p className="text-lg font-semibold">
              {labResult.patient_name || "Unknown Patient"}
            </p>
            <p className="text-sm text-muted-foreground">
              TB Code: {labResult.tb_code}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <Beaker className="h-4 w-4 inline-block mr-1" /> Test Type
            </h3>
            <p className="text-lg font-semibold">{labResult.test_type}</p>
          </div>
        </div>

        <Separator />

        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">
            <FileText className="h-4 w-4 inline-block mr-1" /> Result
          </h3>
          <div
            className={`p-4 rounded-md ${
              isCritical ? "bg-red-50 border border-red-100" : "bg-muted/50"
            }`}
          >
            {isCritical && (
              <div className="flex items-center mb-2 text-destructive">
                <AlertCircle className="h-5 w-5 mr-2" />
                <span className="font-medium">Critical Result</span>
              </div>
            )}
            <p className={isCritical ? "font-medium" : ""}>
              {labResult.result}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <Calendar className="h-4 w-4 inline-block mr-1" /> Test Date
            </h3>
            <p>{formatDate(labResult.test_date)}</p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              Tested By
            </h3>
            <p>{labResult.tested_by}</p>
          </div>
        </div>

        {labResult.file_upload && (
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-2">
              Attached File
            </h3>
            <Button
              variant="outline"
              className="flex items-center gap-2"
              onClick={handleDownload}
            >
              <FileText className="h-4 w-4" />
              <span className="truncate max-w-[200px]">
                Download Lab Result Document
              </span>
              <Download className="h-4 w-4" />
            </Button>
          </div>
        )}
      </CardContent>
      <CardFooter className="flex justify-end">
        <Button onClick={handleBack} variant="outline">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
      </CardFooter>
    </Card>
  );
}
