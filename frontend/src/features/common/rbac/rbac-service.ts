import { User, UserType } from "../types/models";
import { DocumentReference } from "firebase/firestore";
import { normalizeRef } from "../utils/references";

/**
 * Resource access levels
 */
export enum AccessLevel {
  NONE = 0,
  READ = 1,
  WRITE = 2,
  ADMIN = 3,
}

/**
 * Base RBAC service for implementing access control in services
 */
export class RBACService {
  /**
   * Check if the current user has the required access level to a resource
   *
   * @param currentUser - The current authenticated user
   * @param resourceOwnerId - The user ID who owns the resource (optional)
   * @param facilityId - The facility ID for healthcare worker access check (optional)
   * @param requiredLevel - The required access level
   * @returns True if the user has the required access level
   */
  protected hasAccess(
    currentUser: User | null | undefined,
    resourceOwnerId?: string | DocumentReference | null,
    facilityId?: string | DocumentReference | null,
    requiredLevel: AccessLevel = AccessLevel.READ
  ): boolean {
    // No user, no access
    if (!currentUser) {
      return false;
    }

    // Admin has full access to everything
    if (currentUser.user_type === "admin") {
      return true;
    }

    // Healthcare workers have access to their facility's resources
    if (currentUser.user_type === "healthcare_worker" && facilityId) {
      // Extract facility ID from reference if needed
      const userFacilityId = currentUser.id;
      const resourceFacilityId =
        typeof facilityId === "string" ? facilityId : facilityId.id;

      if (userFacilityId === resourceFacilityId) {
        return requiredLevel <= AccessLevel.WRITE;
      }
    }

    // Patients can only access their own data
    if (currentUser.user_type === "patient" && resourceOwnerId) {
      // Extract owner ID from reference if needed
      const resourceOwnerIdString =
        typeof resourceOwnerId === "string"
          ? resourceOwnerId
          : resourceOwnerId.id;

      if (currentUser.id === resourceOwnerIdString) {
        return requiredLevel <= AccessLevel.READ;
      }
    }

    return false;
  }

  /**
   * Apply RBAC filtering to a collection of items
   *
   * @param items - The collection of items to filter
   * @param currentUser - The current authenticated user
   * @param getOwnerId - Function to extract owner ID from an item
   * @param getFacilityId - Function to extract facility ID from an item (optional)
   * @param requiredLevel - The required access level
   * @returns Filtered collection of items
   */
  protected filterByRBAC<T>(
    items: T[],
    currentUser: User | null | undefined,
    getOwnerId: (item: T) => string | DocumentReference | null,
    getFacilityId?: (item: T) => string | DocumentReference | null,
    requiredLevel: AccessLevel = AccessLevel.READ
  ): T[] {
    if (!currentUser) {
      return [];
    }

    // Admin has access to all items
    if (currentUser.user_type === "admin") {
      return items;
    }

    return items.filter((item) => {
      const ownerId = getOwnerId(item);
      const facilityId = getFacilityId ? getFacilityId(item) : null;

      return this.hasAccess(currentUser, ownerId, facilityId, requiredLevel);
    });
  }

  /**
   * Check if the current user can create a resource
   *
   * @param currentUser - The current authenticated user
   * @param userType - The user type allowed to create the resource
   * @returns True if the user can create the resource
   */
  protected canCreate(
    currentUser: User | null | undefined,
    userType: UserType | UserType[] = ["admin", "healthcare_worker"]
  ): boolean {
    if (!currentUser) {
      return false;
    }

    if (Array.isArray(userType)) {
      return userType.includes(currentUser.user_type);
    }

    return currentUser.user_type === userType;
  }

  /**
   * Check if the current user can delete a resource
   *
   * @param currentUser - The current authenticated user
   * @param resourceOwnerId - The user ID who owns the resource (optional)
   * @param facilityId - The facility ID for healthcare worker access check (optional)
   * @returns True if the user can delete the resource
   */
  protected canDelete(
    currentUser: User | null | undefined,
    resourceOwnerId?: string | DocumentReference | null,
    facilityId?: string | DocumentReference | null
  ): boolean {
    // Generally only admins can delete, but this can be overridden
    return this.hasAccess(
      currentUser,
      resourceOwnerId,
      facilityId,
      AccessLevel.ADMIN
    );
  }
}
