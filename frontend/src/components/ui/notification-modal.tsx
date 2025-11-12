import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle, AlertCircle, XCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export type NotificationType = "success" | "error" | "warning" | "info";

interface NotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: NotificationType;
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
}

const notificationConfig = {
  success: {
    icon: CheckCircle,
    iconColor: "text-green-600",
    bgColor: "bg-green-50",
    borderColor: "border-green-200",
    titleColor: "text-green-900",
    descriptionColor: "text-green-700",
  },
  error: {
    icon: XCircle,
    iconColor: "text-red-600",
    bgColor: "bg-red-50",
    borderColor: "border-red-200",
    titleColor: "text-red-900",
    descriptionColor: "text-red-700",
  },
  warning: {
    icon: AlertCircle,
    iconColor: "text-yellow-600",
    bgColor: "bg-yellow-50",
    borderColor: "border-yellow-200",
    titleColor: "text-yellow-900",
    descriptionColor: "text-yellow-700",
  },
  info: {
    icon: Info,
    iconColor: "text-blue-600",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-200",
    titleColor: "text-blue-900",
    descriptionColor: "text-blue-700",
  },
};

export function NotificationModal({
  isOpen,
  onClose,
  type,
  title,
  description,
  actionText = "OK",
  onAction,
}: NotificationModalProps) {
  const config = notificationConfig[type];
  const IconComponent = config.icon;

  const handleAction = () => {
    if (onAction) {
      onAction();
    } else {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-center">
          <div
            className={cn(
              "mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full",
              config.bgColor,
              config.borderColor,
              "border"
            )}
          >
            <IconComponent className={cn("h-8 w-8", config.iconColor)} />
          </div>
          <DialogTitle
            className={cn("text-lg font-semibold", config.titleColor)}
          >
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className={cn("mt-2", config.descriptionColor)}>
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        <DialogFooter className="sm:justify-center">
          <Button onClick={handleAction} className="min-w-[100px]">
            {actionText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
