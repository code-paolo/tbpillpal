import React from "react";
import { useAuthorization } from "@/hooks/use-authorization";
import { Resource, Action } from "@/features/auth/role-access-control";
import { Loader2 } from "lucide-react";

/**
 * Component props for a protected component that requires authorization
 */
export interface WithAuthorizationProps {
  resource: Resource;
  action: Action;
  resourceId?: string;
  fallback?: React.ReactNode;
  loadingFallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Component that conditionally renders its children based on authorization
 * @param props WithAuthorizationProps
 *
 * @example
 * // Example: Only render content if user can view patients
 * <WithAuthorization
 *   resource="patient"
 *   action="list"
 *   fallback={<AccessDenied />}
 * >
 *   <PatientList />
 * </WithAuthorization>
 */
export const WithAuthorization: React.FC<WithAuthorizationProps> = ({
  resource,
  action,
  resourceId,
  fallback = null,
  loadingFallback = <LoadingState />,
  children,
}) => {
  const { canAccess, isLoading } = useAuthorization(
    resource,
    action,
    resourceId
  );

  if (isLoading) {
    return <>{loadingFallback}</>;
  }

  if (!canAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

/**
 * Default loading state component
 */
const LoadingState: React.FC = () => (
  <div className="flex items-center justify-center p-4">
    <Loader2 className="h-6 w-6 animate-spin text-primary" />
    <span className="ml-2 text-sm text-muted-foreground">
      Checking permissions...
    </span>
  </div>
);

/**
 * Access denied component for showing access denied messages
 */
export const AccessDenied: React.FC<{
  message?: string;
  showBackButton?: boolean;
}> = ({
  message = "You don't have permission to access this resource",
  showBackButton = true,
}) => (
  <div className="flex flex-col items-center justify-center p-8 text-center">
    <div className="rounded-full bg-destructive/10 p-3 text-destructive">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="h-6 w-6"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 15v2m0 0v2m0-2h2m-2 0H6m12-10l-4-4-8 8 4 4 8-8z"
        />
      </svg>
    </div>
    <h3 className="mt-4 text-lg font-medium">Access Denied</h3>
    <p className="mt-2 text-sm text-muted-foreground">{message}</p>
    {showBackButton && (
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        onClick={() => window.history.back()}
      >
        Go Back
      </button>
    )}
  </div>
);
