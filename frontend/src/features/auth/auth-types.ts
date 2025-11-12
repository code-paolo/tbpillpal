export interface User {
  uid: string;
  email?: string;
  displayName?: string;
  user_type?: string;
  isAnonymous?: boolean;
  photoURL?: string;
  first_name?: string;
  last_name?: string;
  facility_ref?: any;
  last_login?: Date;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export type LoginCredentials = {
  email: string;
  password: string;
  rememberMe?: boolean;
};

export type RegisterData = {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  user_type: string;
  facility_ref?: any;
};
