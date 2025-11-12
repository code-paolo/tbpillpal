export type ToastMessageType = "success" | "error" | "info" | "warning";

export interface ToastMessage {
  id: string;
  type: ToastMessageType;
  title: string;
  description?: string;
  duration?: number; // in milliseconds
}
