import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/use-auth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: Array<"admin" | "healthcare_worker">;
}

export const ProtectedRoute = ({
  children,
  allowedRoles,
}: ProtectedRouteProps) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check if user has required role when allowedRoles is specified
  if (
    allowedRoles &&
    user &&
    !allowedRoles.includes(user.userType as "admin" | "healthcare_worker")
  ) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};
