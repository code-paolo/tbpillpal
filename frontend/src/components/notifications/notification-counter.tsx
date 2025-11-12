import { useState, useEffect } from "react";
import { useNotifications } from "@/hooks/use-notifications";
import { Badge } from "@/components/ui/badge";

interface NotificationCounterProps {
  className?: string;
}

export function NotificationCounter({ className }: NotificationCounterProps) {
  const { unreadCount, isLoading } = useNotifications();
  const [isNew, setIsNew] = useState(false);

  // Add animation effect when count changes
  useEffect(() => {
    if (unreadCount > 0) {
      setIsNew(true);
      const timer = setTimeout(() => setIsNew(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [unreadCount]);

  if (isLoading || unreadCount === 0) return null;

  return (
    <Badge
      variant="destructive"
      className={`${className} ${isNew ? "animate-pulse" : ""}`}
    >
      {unreadCount > 99 ? "99+" : unreadCount}
    </Badge>
  );
}
