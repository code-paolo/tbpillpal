import React, { ReactNode } from "react";
import { UserRole, Resource, Action } from "./roles";
import { useAuth } from "@/hooks/use-auth";

// Import the hook from the hooks directory
import { useAuthorization as useAuthorizationHook } from "@/hooks/use-authorization";

// Re-export the hook with the same name for compatibility
export const useAuthorization = useAuthorizationHook;

// A component to conditionally render content based on authorization
interface WithAuthorizationProps {
  resource: Resource;
  action: Action;
  resourceId?: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export const WithAuthorization: React.FC<WithAuthorizationProps> = ({
  resource,
  action,
  resourceId,
  children,
  fallback = null,
}) => {
  const { canAccess, isLoading } = useAuthorization(
    resource,
    action,
    resourceId
  );

  if (isLoading) {
    // You could return a loading spinner here if desired
    return null;
  }

  if (!canAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

// A HOC (Higher Order Component) for wrapping components with authorization checks
export const withAuthorization = (
  resource: Resource,
  action: Action,
  resourceId?: string
) => {
  return function <P extends object>(Component: React.ComponentType<P>) {
    return function WithAuthorizationWrapper(props: P) {
      const { canAccess, isLoading } = useAuthorization(
        resource,
        action,
        resourceId
      );

      if (isLoading || !canAccess) {
        return null;
      }

      return <Component {...props} />;
    };
  };
};
