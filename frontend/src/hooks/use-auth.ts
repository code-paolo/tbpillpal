// This file now serves as a simple re-export of the useAuth context from auth-provider
// to maintain compatibility with existing imports

import { useAuth as useAuthContext } from "@/features/auth/auth-provider";

export const useAuth = useAuthContext;
