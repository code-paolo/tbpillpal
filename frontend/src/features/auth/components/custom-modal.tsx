import { ReactNode, useEffect } from "react";
import { X } from "lucide-react";

interface CustomModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  preventBackdropClose?: boolean;
}

export function CustomModal({
  isOpen,
  onClose,
  title,
  children,
  preventBackdropClose = true,
}: CustomModalProps) {
  // Prevent scroll and pointer events when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      // Disable pointer events on all elements except the modal
      const style = document.createElement("style");
      style.innerHTML = `
        body > *:not([data-modal-container]) {
          pointer-events: none !important;
        }
        [data-modal-container] * {
          pointer-events: auto !important;
        }
      `;
      style.setAttribute("data-modal-blocker", "true");
      document.head.appendChild(style);
    } else {
      document.body.style.overflow = "unset";
      // Remove the pointer events blocker
      const style = document.querySelector("[data-modal-blocker]");
      if (style) {
        style.remove();
      }
    }

    return () => {
      document.body.style.overflow = "unset";
      const style = document.querySelector("[data-modal-blocker]");
      if (style) {
        style.remove();
      }
    };
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleBackdropClick = (event: React.MouseEvent) => {
    if (!preventBackdropClose && event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50"
      onClick={handleBackdropClick}
      style={{ pointerEvents: "auto" }}
      data-modal-container="true"
    >
      <div
        className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto relative z-[99999]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-full transition-colors"
            type="button"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
