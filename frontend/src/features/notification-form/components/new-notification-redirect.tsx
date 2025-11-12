import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export function NewTbNotificationRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to the new TB notification form
    navigate("/dashboard/notifications-form/new");
  }, [navigate]);

  return (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
      <span className="ml-3">Redirecting to New TB Notification Form...</span>
    </div>
  );
}
