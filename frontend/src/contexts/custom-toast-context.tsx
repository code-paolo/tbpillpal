import React, { createContext, useState, useCallback, ReactNode } from "react";
import { ToastMessage, ToastMessageType } from "@/types/toast";
import { CustomToastContainer } from "@/components/ui/custom-toast-container";

interface ToastContextType {
  addToast: (toast: Omit<ToastMessage, "id">) => void;
}

export const CustomToastContext = createContext<ToastContextType | undefined>(
  undefined
);

interface CustomToastProviderProps {
  children: ReactNode;
  defaultDuration?: number;
}

export function CustomToastProvider({
  children,
  defaultDuration = 5000,
}: CustomToastProviderProps) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `toast-${Date.now()}-${Math.random()
        .toString(36)
        .substring(2, 9)}`;
      setToasts((prevToasts) => [
        ...prevToasts,
        { ...toast, id, duration: toast.duration ?? defaultDuration },
      ]);
    },
    [defaultDuration]
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prevToasts) => prevToasts.filter((toast) => toast.id !== id));
  }, []);

  return (
    <CustomToastContext.Provider value={{ addToast }}>
      {children}
      <CustomToastContainer toasts={toasts} onDismiss={removeToast} />
    </CustomToastContext.Provider>
  );
}
