import { useState, useEffect, useCallback } from "react";
import { useAuth } from "./use-auth";
import {
  Resource,
  Action,
  roleAccessControlService,
  UserRole,
} from "../features/auth/role-access-control";

interface UseAuthorizationResult {
  canAccess: boolean;
  isLoading: boolean;
  error: string | null;
  checkPermission: (resource: Resource, action: Action) => boolean;
  checkAccess: (
    resource: Resource,
    action: Action,
    resourceId?: string
  ) => Promise<boolean>;
}

/**
 * Custom hook for checking authorization in components
 *
 * @example
 * // Example: Check if current user can view patient list
 * const { canAccess, isLoading } = useAuthorization('patient', 'list');
 *
 * @example
 * // Example: Check if current user can view a specific patient
 * const { canAccess, isLoading } = useAuthorization('patient', 'view', patientId);
 */
export const useAuthorization = (
  resource: Resource,
  action: Action,
  resourceId?: string
): UseAuthorizationResult => {
  const { user, loading: authLoading } = useAuth();
  const [canAccess, setCanAccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Check if user has permission based on role only (without resource ownership)
  const checkPermission = useCallback(
    (resource: Resource, action: Action): boolean => {
      if (!user?.userType) return false;
      return roleAccessControlService.hasPermission(
        user.userType as UserRole,
        resource,
        action
      );
    },
    [user?.userType]
  );

  // Check if user is authorized to access a resource (role + ownership)
  const checkAccess = useCallback(
    async (
      resource: Resource,
      action: Action,
      resourceId?: string
    ): Promise<boolean> => {
      if (!user?.uid || !user?.userType) return false;
      try {
        return await roleAccessControlService.isAuthorized(
          user.uid,
          user.userType as UserRole,
          resource,
          action,
          resourceId
        );
      } catch (err) {
        console.error("Error checking access:", err);
        return false;
      }
    },
    [user?.uid, user?.userType]
  );

  // Check authorization on hook mount or when dependencies change
  useEffect(() => {
    const checkAuthorization = async () => {
      if (authLoading) return;

      setIsLoading(true);
      setError(null);

      // Add debug logging for user data
      console.log("Authorization check for user:", {
        uid: user?.uid,
        userType: user?.userType,
        resource,
        action,
        resourceId,
      });

      console.log("User object from auth:", user);

      if (!user?.uid || !user?.userType) {
        console.warn("Authorization failed - missing user data:", {
          uid: user?.uid,
          userType: user?.userType,
        });
        setCanAccess(false);
        setIsLoading(false);
        return;
      }

      try {
        const authorized = await roleAccessControlService.isAuthorized(
          user.uid,
          user.userType as UserRole,
          resource,
          action,
          resourceId
        );

        console.log(
          `Authorization result for ${user.userType} to ${action} ${resource}: ${authorized}`
        );
        setCanAccess(authorized);
      } catch (err) {
        console.error("Error checking authorization:", err);
        setError("Failed to check authorization");
        setCanAccess(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkAuthorization();
  }, [resource, action, resourceId, user?.uid, user?.userType, authLoading]);

  return {
    canAccess,
    isLoading,
    error,
    checkPermission,
    checkAccess,
  };
};
