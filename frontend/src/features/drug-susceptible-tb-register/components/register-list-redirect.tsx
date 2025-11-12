import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export function TbRegisterListRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to the main TB register list view
    navigate("/dashboard/tb-register");
  }, [navigate]);

  return (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
      <span className="ml-3">Redirecting to TB Register...</span>
    </div>
  );
}
