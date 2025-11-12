import React, { useState, useCallback } from "react";
import {
  FileUp,
  X,
  Eye,
  Download,
  FileText,
  Image as ImageIcon,
  File,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface FileWithPreview {
  file: File | null; // Allow null for existing files
  id: string;
  preview?: string;
  url?: string;
  name?: string; // Add name for existing files
  size?: number; // Add size for existing files
}

interface FileUploadWithPreviewProps {
  value?: string[] | FileWithPreview[];
  onChange?: (files: FileWithPreview[]) => void;
  onFileUrlsChange?: (urls: string[]) => void;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSize?: number; // in MB
  disabled?: boolean;
  label?: string;
  description?: string;
  uploadFunction?: (file: File) => Promise<string>;
  existingFiles?: { url: string; name: string }[];
}

export function FileUploadWithPreview({
  value = [],
  onChange,
  onFileUrlsChange,
  accept = "image/*,.pdf,.docx,.doc",
  multiple = true,
  maxFiles = 5,
  maxSize = 10, // 10MB default
  disabled = false,
  label = "Upload Files",
  description = "Drag and drop files or click to browse",
  uploadFunction,
  existingFiles = [],
}: FileUploadWithPreviewProps) {
  const [files, setFiles] = useState<FileWithPreview[]>([]);
  const [uploading, setUploading] = useState<{ [key: string]: number }>({});
  const [previewFile, setPreviewFile] = useState<FileWithPreview | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Generate unique ID for each component instance
  const componentId = React.useMemo(
    () =>
      `file-upload-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    []
  ); // Initialize files from existing URLs
  React.useEffect(() => {
    const initializeExistingFiles = async () => {
      if (existingFiles.length > 0) {
        const initialFiles: FileWithPreview[] = await Promise.all(
          existingFiles.map(async (existing, index) => {
            let size: number | undefined;

            // Try to fetch file size from the URL
            try {
              const response = await fetch(existing.url, { method: "HEAD" });
              const contentLength = response.headers.get("content-length");
              if (contentLength) {
                size = parseInt(contentLength, 10);
              }
            } catch (error) {
              console.warn("Could not fetch file size for:", existing.name);
            }

            return {
              file: null, // Existing files don't have File objects
              id: `existing-${index}`,
              url: existing.url,
              name: existing.name,
              size: size,
            };
          })
        );
        setFiles(initialFiles);
      } else if (
        existingFiles.length === 0 &&
        files.some((f) => f.id.startsWith("existing-"))
      ) {
        // Clear existing files if existingFiles becomes empty
        setFiles(files.filter((f) => !f.id.startsWith("existing-")));
      }
    };

    initializeExistingFiles();
  }, [existingFiles]);

  const getFileTypeFromUrl = (url: string): string => {
    const extension = url.split(".").pop()?.toLowerCase();
    switch (extension) {
      case "pdf":
        return "application/pdf";
      case "docx":
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      case "doc":
        return "application/msword";
      case "jpg":
      case "jpeg":
        return "image/jpeg";
      case "png":
        return "image/png";
      case "gif":
        return "image/gif";
      default:
        return "application/octet-stream";
    }
  };

  const validateFile = (file: File): { valid: boolean; message?: string } => {
    const allowedTypes = accept.split(",").map((type) => type.trim());
    const isValidType = allowedTypes.some((type) => {
      if (type.startsWith(".")) {
        return file.name.toLowerCase().endsWith(type.toLowerCase());
      }
      return file.type.startsWith(type.replace("*", ""));
    });

    if (!isValidType) {
      return {
        valid: false,
        message: `Invalid file type. Allowed types: ${accept}`,
      };
    }

    if (file.size > maxSize * 1024 * 1024) {
      return {
        valid: false,
        message: `File size must be less than ${maxSize}MB`,
      };
    }

    if (files.length >= maxFiles) {
      return { valid: false, message: `Maximum ${maxFiles} files allowed` };
    }

    return { valid: true };
  };

  const createFilePreview = (file: File): Promise<string | undefined> => {
    return new Promise((resolve) => {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target?.result as string);
        reader.readAsDataURL(file);
      } else {
        resolve(undefined);
      }
    });
  };

  const addFiles = useCallback(
    async (newFiles: File[]) => {
      const validFiles: FileWithPreview[] = [];

      for (const file of newFiles) {
        const validation = validateFile(file);
        if (validation.valid) {
          const preview = await createFilePreview(file);
          const fileWithPreview: FileWithPreview = {
            file,
            id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            preview,
          };

          // Auto-upload if upload function is provided
          if (uploadFunction) {
            setUploading((prev) => ({ ...prev, [fileWithPreview.id]: 0 }));
            try {
              // Simulate progress for better UX
              const progressInterval = setInterval(() => {
                setUploading((prev) => ({
                  ...prev,
                  [fileWithPreview.id]: Math.min(
                    prev[fileWithPreview.id] + 10,
                    90
                  ),
                }));
              }, 100);

              const url = await uploadFunction(file);
              clearInterval(progressInterval);
              fileWithPreview.url = url;
              setUploading((prev) => ({ ...prev, [fileWithPreview.id]: 100 }));

              setTimeout(() => {
                setUploading((prev) => {
                  const newState = { ...prev };
                  delete newState[fileWithPreview.id];
                  return newState;
                });
              }, 1000);
            } catch (error) {
              console.error("Upload failed:", error);
              setUploading((prev) => {
                const newState = { ...prev };
                delete newState[fileWithPreview.id];
                return newState;
              });
            }
          }

          validFiles.push(fileWithPreview);
        } else {
          alert(validation.message);
        }
      }

      if (validFiles.length > 0) {
        const updatedFiles = [...files, ...validFiles];
        setFiles(updatedFiles);
        onChange?.(updatedFiles);

        // Update URLs if callback provided
        if (onFileUrlsChange) {
          const urls = updatedFiles
            .map((f) => f.url)
            .filter(Boolean) as string[];
          onFileUrlsChange(urls);
        }
      }
    },
    [
      files,
      onChange,
      onFileUrlsChange,
      uploadFunction,
      accept,
      maxFiles,
      maxSize,
    ]
  );

  const removeFile = useCallback(
    (id: string) => {
      const updatedFiles = files.filter((f) => f.id !== id);
      setFiles(updatedFiles);
      onChange?.(updatedFiles);

      if (onFileUrlsChange) {
        const urls = updatedFiles.map((f) => f.url).filter(Boolean) as string[];
        onFileUrlsChange(urls);
      }
    },
    [files, onChange, onFileUrlsChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);

      if (disabled) return;

      const droppedFiles = Array.from(e.dataTransfer.files);
      addFiles(droppedFiles);
    },
    [addFiles, disabled]
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (!disabled) setDragActive(true);
    },
    [disabled]
  );

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        addFiles(Array.from(e.target.files));
        e.target.value = ""; // Reset input
      }
    },
    [addFiles]
  );
  const getFileIcon = (file: FileWithPreview) => {
    if (file.preview) return <ImageIcon className="h-5 w-5 text-blue-500" />;

    // Check file type from File object or URL
    let type = file.file?.type || "";
    if (!type && file.url) {
      type = getFileTypeFromUrl(file.url);
    }

    if (type.includes("pdf"))
      return <FileText className="h-5 w-5 text-red-500" />;
    if (type.includes("word") || type.includes("document"))
      return <FileText className="h-5 w-5 text-blue-500" />;
    if (type.includes("image"))
      return <ImageIcon className="h-5 w-5 text-green-500" />;
    return <File className="h-5 w-5 text-gray-500" />;
  };

  const openPreview = (file: FileWithPreview) => {
    if (file.url) {
      window.open(file.url, "_blank");
    } else {
      setPreviewFile(file);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      <div
        className={cn(
          "border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer",
          dragActive
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25",
          disabled && "opacity-50 cursor-not-allowed",
          files.length >= maxFiles && "opacity-50 cursor-not-allowed"
        )}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => {
          if (!disabled && files.length < maxFiles) {
            document
              .getElementById(`file-upload-input-${componentId}`)
              ?.click();
          }
        }}
      >
        <FileUp className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
        <h3 className="text-sm font-medium mb-1">{label}</h3>
        <p className="text-xs text-muted-foreground mb-2">{description}</p>
        <p className="text-xs text-muted-foreground">
          {accept.split(",").join(", ")} • Max {maxSize}MB per file • Up to{" "}
          {maxFiles} files
        </p>
        <input
          id={`file-upload-input-${componentId}`}
          type="file"
          multiple={multiple}
          accept={accept}
          onChange={handleFileSelect}
          className="hidden"
          disabled={disabled || files.length >= maxFiles}
        />
      </div>

      {/* File List */}
      {files.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">
            Uploaded Files ({files.length}/{maxFiles})
          </h4>
          <div className="grid gap-2">
            {files.map((fileItem) => (
              <div
                key={fileItem.id}
                className="flex items-center gap-3 p-3 border rounded-lg bg-muted/30"
              >
                {/* File Icon/Preview */}
                <div className="flex-shrink-0">
                  {" "}
                  {fileItem.preview ? (
                    <img
                      src={fileItem.preview}
                      alt={fileItem.file?.name || fileItem.name || "File"}
                      className="h-10 w-10 object-cover rounded border cursor-pointer hover:opacity-80"
                      onClick={() => openPreview(fileItem)}
                    />
                  ) : (
                    <div className="h-10 w-10 rounded border bg-background flex items-center justify-center">
                      {getFileIcon(fileItem)}
                    </div>
                  )}
                </div>{" "}
                {/* File Info */}
                <div className="flex-1 min-w-0">
                  {" "}
                  <p className="text-sm font-medium truncate">
                    {fileItem.file?.name || fileItem.name || "Unknown file"}
                  </p>{" "}
                  <p className="text-xs text-muted-foreground">
                    {fileItem.file
                      ? formatFileSize(fileItem.file.size)
                      : fileItem.size
                      ? formatFileSize(fileItem.size)
                      : "Size unknown"}
                  </p>
                  {/* Upload Progress */}
                  {uploading[fileItem.id] !== undefined && (
                    <div className="mt-1">
                      <Progress
                        value={uploading[fileItem.id]}
                        className="h-1"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Uploading: {uploading[fileItem.id]}%
                      </p>
                    </div>
                  )}
                </div>
                {/* Actions */}
                <div className="flex items-center gap-1">
                  {(fileItem.url || fileItem.preview) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openPreview(fileItem)}
                      title="Preview"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  )}

                  {fileItem.url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => window.open(fileItem.url, "_blank")}
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => removeFile(fileItem.id)}
                    title="Remove"
                    disabled={disabled}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog open={!!previewFile} onOpenChange={() => setPreviewFile(null)}>
        {" "}
        <DialogContent className="max-w-4xl h-[80vh]">
          <DialogHeader>
            <DialogTitle>
              {previewFile?.file?.name || previewFile?.name || "File Preview"}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 flex items-center justify-center overflow-hidden">
            {previewFile?.preview && (
              <img
                src={previewFile.preview}
                alt={previewFile?.file?.name || previewFile?.name || "File"}
                className="max-h-full max-w-full object-contain"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
