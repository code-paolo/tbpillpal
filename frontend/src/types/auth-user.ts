export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  userType?: string; // e.g., 'admin', 'healthcare_worker'
  // Add other relevant user properties from your Firebase auth or Firestore user document
}
