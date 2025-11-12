import { Timestamp } from "firebase/firestore";

export interface Rank {
  id: string; // Document ID
  name: string;
  description: string;
  experience_threshold: number; // Experience points needed to achieve this rank
  image_url?: string; // Optional URL for the rank image from Firebase Storage
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type RankFormData = Omit<Rank, "id" | "created_at" | "updated_at"> & {
  image_file?: File | null; // For handling new image file upload
};

// New interface for leaderboard data
export interface LeaderboardPatient {
  patientId: string;
  fullName: string;
  experience: number;
  rankName?: string;
  rankImageUrl?: string;
  // userAvatarUrl?: string; // Optional: if users have avatars
}
