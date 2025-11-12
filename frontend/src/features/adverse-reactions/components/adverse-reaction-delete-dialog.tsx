import { useState } from "react";
import { useAdverseReactions } from "../use-adverse-reactions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Trash2, AlertTriangle } from "lucide-react";

interface AdverseReactionDeleteDialogProps {
  reactionId: string;
  onDeleted?: () => void;
  trigger?: React.ReactNode;
}

export function AdverseReactionDeleteDialog({
  reactionId,
  onDeleted,
  trigger,
}: AdverseReactionDeleteDialogProps) {
  const [open, setOpen] = useState(false);
  const { deleteAdverseReaction } = useAdverseReactions();

  const handleDelete = async () => {
    await deleteAdverseReaction.mutateAsync(reactionId);
    setOpen(false);
    if (onDeleted) {
      onDeleted();
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="destructive" size="sm">
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Confirm Deletion
          </DialogTitle>
          <DialogDescription>
            Are you sure you want to delete this adverse reaction record? This
            action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm text-muted-foreground">
            Deleting this record will permanently remove it from the system. Any
            related notifications or timeline events will remain.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteAdverseReaction.isPending}
          >
            {deleteAdverseReaction.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
