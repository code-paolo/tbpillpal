import { useState, useEffect } from "react";
import { FileUp, Loader2, Trash2 } from "lucide-react";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { storage } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";

export interface FileUploadProps {
  initialFileUrl?: string;
  onFileUploaded: (url: string) => void;
  onFileRemoved?: () => void;
  disabled?: boolean;
}

export function LabResultFileUpload({
  initialFileUrl,
  onFileUploaded,
  onFileRemoved,
  disabled = false,
}: FileUploadProps) {
  const [fileUrl, setFileUrl] = useState<string | null>(initialFileUrl || null);
  const [isUploading, setIsUploading] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const { toast } = useToast();

  useEffect(() => {
    if (initialFileUrl) {
      setFileUrl(initialFileUrl);
      const name = initialFileUrl.split("/").pop() || "";
      setFileName(name);
    }
  }, [initialFileUrl]);

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      setFileName(file.name);

      // Create a storage reference
      const storageRef = ref(storage, `lab_results/${Date.now()}_${file.name}`);

      // Upload the file
      await uploadBytes(storageRef, file);

      // Get the download URL
      const downloadUrl = await getDownloadURL(storageRef);

      // Set the URL and notify parent component
      setFileUrl(downloadUrl);
      onFileUploaded(downloadUrl);

      toast({
        title: "File uploaded successfully",
        description: "Your lab result file has been uploaded.",
        variant: "success",
      });
    } catch (error) {
      console.error("Error uploading file:", error);
      toast({
        title: "Upload failed",
        description: "There was an error uploading your file.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveFile = async () => {
    if (!fileUrl) return;

    try {
      // If there's a file in storage, delete it
      const fileRef = ref(storage, fileUrl);
      await deleteObject(fileRef);

      // Clear the URL and notify parent component
      setFileUrl(null);
      setFileName("");

      if (onFileRemoved) {
        onFileRemoved();
      } else {
        onFileUploaded("");
      }

      toast({
        title: "File removed",
        description: "The lab result file has been removed.",
        variant: "success",
      });
    } catch (error) {
      console.error("Error removing file:", error);
      toast({
        title: "Error",
        description: "There was an error removing the file.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-2">
      <div>
        <Input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={handleFileUpload}
          disabled={disabled || isUploading}
          className="hidden"
          id="lab-result-file-upload"
        />
        <label
          htmlFor="lab-result-file-upload"
          className={cn(
            "flex items-center justify-center gap-2 border rounded-md p-2 cursor-pointer hover:bg-muted/50 transition-colors",
            (disabled || isUploading) && "opacity-50 cursor-not-allowed"
          )}
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileUp className="h-4 w-4" />
          )}
          <span>
            {isUploading
              ? "Uploading..."
              : fileUrl
              ? "Change document"
              : "Upload lab result document"}
          </span>
        </label>
      </div>

      {fileUrl && (
        <div className="flex items-center justify-between p-2 border rounded-md bg-muted/40">
          <div className="flex items-center gap-2 overflow-hidden">
            <FileUp className="h-4 w-4 flex-shrink-0" />
            <span className="text-sm truncate">{fileName}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleRemoveFile}
            disabled={disabled}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      )}
    </div>
  );
}
