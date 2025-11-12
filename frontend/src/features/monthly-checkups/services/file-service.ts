import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { storage } from "@/lib/firebase";

export class MonthlyCheckupFileService {
  private static getStoragePath(tbCode: string, fileName: string): string {
    const timestamp = Date.now();
    const cleanFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
    return `monthly_checkups/${tbCode}/${timestamp}_${cleanFileName}`;
  }

  static async uploadFile(file: File, tbCode: string): Promise<string> {
    if (!file || !tbCode) {
      throw new Error("File and TB code are required");
    }

    try {
      // Validate file type
      const allowedTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/gif",
        "image/webp",
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
        "application/msword", // .doc
      ];

      if (!allowedTypes.includes(file.type)) {
        throw new Error(
          "Invalid file type. Only images, PDF, and Word documents are allowed."
        );
      }

      // Validate file size (15MB for documents, 10MB for images)
      const maxSize = file.type.startsWith("image/")
        ? 10 * 1024 * 1024
        : 15 * 1024 * 1024;
      if (file.size > maxSize) {
        const sizeLimit = file.type.startsWith("image/") ? "10MB" : "15MB";
        throw new Error(`File size exceeds ${sizeLimit} limit.`);
      }

      // Create storage reference
      const storagePath = this.getStoragePath(tbCode, file.name);
      const storageRef = ref(storage, storagePath);

      // Set metadata
      const metadata = {
        contentType: file.type,
        customMetadata: {
          tbCode: tbCode,
          originalName: file.name,
          uploadDate: new Date().toISOString(),
        },
      };

      // Upload file
      const snapshot = await uploadBytes(storageRef, file, metadata);

      // Get download URL
      const downloadURL = await getDownloadURL(snapshot.ref);

      return downloadURL;
    } catch (error) {
      console.error("Error uploading file:", error);
      throw new Error(
        `Upload failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  static async uploadMultipleFiles(
    files: File[],
    tbCode: string
  ): Promise<string[]> {
    const uploadPromises = files.map((file) => this.uploadFile(file, tbCode));

    try {
      const urls = await Promise.all(uploadPromises);
      return urls;
    } catch (error) {
      console.error("Error uploading multiple files:", error);
      throw new Error("Some files failed to upload. Please try again.");
    }
  }

  static async deleteFile(fileUrl: string): Promise<void> {
    if (!fileUrl) return;

    try {
      // Extract file path from URL
      let filePath: string;

      if (fileUrl.includes("/o/")) {
        // Standard Firebase Storage URL format
        const pathStart = fileUrl.indexOf("/o/") + 3;
        let pathEnd = fileUrl.indexOf("?", pathStart);
        if (pathEnd === -1) pathEnd = fileUrl.length;
        filePath = decodeURIComponent(fileUrl.substring(pathStart, pathEnd));
      } else {
        // Use URL as-is if not standard format
        filePath = fileUrl;
      }

      // Create reference and delete
      const fileRef = ref(storage, filePath);
      await deleteObject(fileRef);

      console.log("File deleted successfully:", filePath);
    } catch (error) {
      console.error("Error deleting file:", error);
      // Don't throw error - file might already be deleted
    }
  }

  static async deleteMultipleFiles(fileUrls: string[]): Promise<void> {
    const deletePromises = fileUrls.map((url) => this.deleteFile(url));

    try {
      await Promise.allSettled(deletePromises);
    } catch (error) {
      console.error("Error deleting multiple files:", error);
      // Don't throw - some deletions might have succeeded
    }
  }

  static getFileTypeIcon(fileName: string): string {
    const extension = fileName.toLowerCase().split(".").pop();

    switch (extension) {
      case "pdf":
        return "pdf";
      case "doc":
      case "docx":
        return "doc";
      case "jpg":
      case "jpeg":
      case "png":
      case "gif":
      case "webp":
        return "image";
      default:
        return "file";
    }
  }

  static formatFileSize(bytes: number): string {
    if (bytes === 0) return "0 Bytes";

    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  static isImageFile(fileName: string): boolean {
    const imageExtensions = ["jpg", "jpeg", "png", "gif", "webp", "bmp"];
    const extension = fileName.toLowerCase().split(".").pop();
    return imageExtensions.includes(extension || "");
  }

  static isPdfFile(fileName: string): boolean {
    return fileName.toLowerCase().endsWith(".pdf");
  }

  static isWordFile(fileName: string): boolean {
    const wordExtensions = ["doc", "docx"];
    const extension = fileName.toLowerCase().split(".").pop();
    return wordExtensions.includes(extension || "");
  }
}
