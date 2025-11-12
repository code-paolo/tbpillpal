import { useState } from "react";
import { format } from "date-fns";
import { Timestamp } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { useAdverseReactions } from "../use-adverse-reactions";
import { AdverseReaction } from "../adverse-reaction-service";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle,
  Edit,
  Pill,
  Trash2,
  User,
} from "lucide-react";

interface AdverseReactionDetailProps {
  id: string;
  onBack?: () => void;
  onEdit?: (reaction: AdverseReaction) => void;
  showBackButton?: boolean;
}

export function AdverseReactionDetail({
  id,
  onBack,
  onEdit,
  showBackButton = true,
}: AdverseReactionDetailProps) {
  const navigate = useNavigate();
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [showResolutionDialog, setShowResolutionDialog] = useState(false);

  const { getById, resolveAdverseReaction, deleteAdverseReaction } =
    useAdverseReactions();
  const { data: reaction, isLoading, error } = getById(id);

  // Format timestamp
  const formatDate = (date: Timestamp | Date | null | undefined) => {
    if (!date) return "Unknown date";
    const dateObj = date instanceof Timestamp ? date.toDate() : date;
    return format(dateObj, "MMM d, yyyy");
  };

  // Render severity badge
  const renderSeverityBadge = (severity: string) => {
    switch (severity) {
      case "Severe":
        return (
          <Badge variant="destructive" className="flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" />
            Severe
          </Badge>
        );
      case "Moderate":
        return <Badge variant="warning">Moderate</Badge>;
      case "Mild":
        return <Badge variant="outline">Mild</Badge>;
      default:
        return <Badge variant="secondary">{severity}</Badge>;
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
    if (onEdit && reaction) {
      onEdit(reaction);
    } else if (reaction?.id) {
      navigate(`/dashboard/adverse-reactions/edit/${reaction.id}`);
    }
  };

  // Handle delete
  const handleDelete = async () => {
    if (reaction?.id) {
      await deleteAdverseReaction.mutateAsync(reaction.id);
      handleBack();
    }
  };

  // Handle resolve
  const handleResolve = async () => {
    if (reaction?.id) {
      await resolveAdverseReaction.mutateAsync({
        id: reaction.id,
        resolutionNotes,
      });
      setShowResolutionDialog(false);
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
          <CardDescription>
            Failed to load adverse reaction details
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-6">
            <AlertCircle className="h-8 w-8 text-destructive mr-2" />
            <p>
              There was an error loading this adverse reaction. Please try
              again.
            </p>
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleBack}>Go Back</Button>
        </CardFooter>
      </Card>
    );
  }

  if (!reaction) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>Not Found</CardTitle>
          <CardDescription>Adverse reaction not found</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-6">
            <p>
              The adverse reaction you're looking for doesn't exist or has been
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
            <CardTitle>Adverse Reaction Details</CardTitle>
            {renderSeverityBadge(reaction.severity)}
          </div>
          <div className="flex items-center gap-2">
            {!reaction.resolved && (
              <Button
                variant="outline"
                className="text-green-600 border-green-200 hover:bg-green-50"
                onClick={() => setShowResolutionDialog(true)}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Mark as Resolved
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleEdit}
              disabled={reaction.resolved}
            >
              <Edit className="h-4 w-4 mr-2" />
              Edit
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete adverse reaction?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. This will permanently delete
                    this adverse reaction record from the database.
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
          Reported on {formatDate(reaction.reported_at)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <User className="h-4 w-4 inline-block mr-1" /> Patient
            </h3>
            <p className="text-lg font-semibold">
              {reaction.tb_code || "Unknown Patient"}
            </p>
            <p className="text-sm text-muted-foreground">
              TB Code: {reaction.tb_code}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <Pill className="h-4 w-4 inline-block mr-1" /> Medication
            </h3>
            <p className="text-lg font-semibold">{reaction.medication_name}</p>
          </div>
        </div>

        <Separator />

        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">
            <AlertTriangle className="h-4 w-4 inline-block mr-1" /> Reaction
            Description
          </h3>
          <div className="p-4 rounded-md bg-muted/50">
            <p>{reaction.reaction_description}</p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-medium text-muted-foreground mb-2">
            Status
          </h3>
          <div className="flex items-center">
            {reaction.resolved ? (
              <Badge
                variant="outline"
                className="bg-green-50 text-green-600 border-green-200"
              >
                <CheckCircle className="h-3 w-3 mr-1" />
                Resolved
              </Badge>
            ) : (
              <Badge variant="secondary">
                <AlertCircle className="h-3 w-3 mr-1" />
                Active
              </Badge>
            )}
            {reaction.resolved && (
              <span className="ml-2 text-sm text-muted-foreground">
                on {formatDate(reaction.resolution_date)}
              </span>
            )}
          </div>
        </div>

        {reaction.reaction_description && (
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-2">
              Action Taken
            </h3>
            <div className="p-4 rounded-md bg-muted/50">
              <p>{reaction.reaction_description}</p>
            </div>
          </div>
        )}

        {reaction.resolved && reaction.resolution_notes && (
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-2">
              Resolution Notes
            </h3>
            <div className="p-4 rounded-md bg-green-50 border border-green-100">
              <p>{reaction.resolution_notes}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              <Calendar className="h-4 w-4 inline-block mr-1" /> Reported Date
            </h3>
            <p>{formatDate(reaction.reported_at)}</p>
          </div>
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-1">
              Reported By
            </h3>
            <p>{reaction.reported_by ? "Healthcare Provider" : "System"}</p>
          </div>
        </div>
      </CardContent>

      {/* Resolution Dialog */}
      <Dialog
        open={showResolutionDialog}
        onOpenChange={setShowResolutionDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark Adverse Reaction as Resolved</DialogTitle>
            <DialogDescription>
              Add notes about how this adverse reaction was resolved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="resolution-notes">Resolution Notes</Label>
              <Textarea
                id="resolution-notes"
                placeholder="Describe how the adverse reaction was resolved..."
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                rows={5}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowResolutionDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleResolve}>
              <CheckCircle className="h-4 w-4 mr-2" />
              Mark as Resolved
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
