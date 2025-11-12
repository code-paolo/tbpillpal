import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  updateDoc,
  addDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  DocumentReference,
  limit,
  startAfter,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db } from "@/lib/firebase";
import { Rank, RankFormData } from "./types/rank-types";
import { patientTimelineService } from "@/features/patient-timeline/patient-timeline-service";
import { Patient, PatientStatus } from "@/features/patient/patient-types";
import { User } from "@/features/user/user-types";
import { patientNotificationService } from "@/services/patient-notification-service";

// Constants
const RANKS_COLLECTION = "ranks";
const PATIENTS_COLLECTION = "patients";
const VOUCHERS_COLLECTION = "vouchers";

// Voucher interface
export interface Voucher {
  id?: string;
  code: string;
  description: string;
  patient_ref: DocumentReference;
  reward_type: string;
  rank_ref: DocumentReference;
  is_redeemed: boolean;
  issued_at: Timestamp;
  redeemed_at?: Timestamp;
  remarks?: string;
}

// Define UserProfile and LeaderboardEntry locally as they are specific to rank service outputs
export interface UserProfile {
  id: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  suffix?: string;
}

export interface LeaderboardEntry {
  patientId: string;
  tbCode: string;
  userProfile: UserProfile | null;
  experience: number;
}

// Helper function for image upload
const uploadRankImage = async (
  file: File,
  rankIdOrName: string
): Promise<string> => {
  const storage = getStorage();
  const imageRef = ref(storage, `ranks_images/${rankIdOrName}/${file.name}`);
  await uploadBytes(imageRef, file);
  return getDownloadURL(imageRef);
};

// Helper function to delete an image
const deleteRankImage = async (imageUrl: string): Promise<void> => {
  if (!imageUrl) return;
  try {
    const storage = getStorage();
    const imageRef = ref(storage, imageUrl);
    await deleteObject(imageRef);
  } catch (error) {
    // Log error, but don't let it block other operations (e.g., if file doesn't exist)
    console.error("Error deleting rank image:", error);
  }
};

export interface LeaderboardFilters {
  rankId?: string;
  patientStatus?: PatientStatus;
  minExperience?: number;
  maxExperience?: number;
  activityPeriod?: "all" | "last_7_days" | "last_30_days";
  // No facilityId here as per user request
}

/**
 * Service for managing ranks and the gamification system
 */
export const rankService = {
  /**
   * Create a new rank
   */
  async createRank(data: RankFormData): Promise<string> {
    try {
      let imageUrl: string | undefined = undefined;
      if (data.image_file) {
        // For a new rank, we might use a temporary ID or name for the path,
        // or upload after creating the doc to use its ID.
        // For simplicity, let's assume we generate a name or use a preliminary ID.
        // A better approach might be to create doc first, then upload with doc.id.
        // However, to avoid complexity here, we'll use the rank name for the path,
        // assuming rank names are unique enough for this staging.
        imageUrl = await uploadRankImage(
          data.image_file,
          data.name.replace(/\\s+/g, "_")
        );
      }

      const ranksCollection = collection(db, RANKS_COLLECTION);
      const docRef = await addDoc(ranksCollection, {
        name: data.name,
        description: data.description,
        experience_threshold: data.experience_threshold,
        image_url: imageUrl,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      return docRef.id;
    } catch (error) {
      console.error("Error creating rank:", error);
      throw new Error("Failed to create rank");
    }
  },

  /**
   * Update an existing rank
   */
  async updateRank(rankId: string, data: RankFormData): Promise<void> {
    try {
      const rankRef = doc(db, RANKS_COLLECTION, rankId);
      const updateData: Partial<
        Rank & { updated_at: Timestamp; image_file?: File | null }
      > = {
        name: data.name,
        description: data.description,
        experience_threshold: data.experience_threshold,
        updated_at: serverTimestamp() as Timestamp,
      };

      if (data.image_file) {
        // If there's an existing image, delete it first
        const currentRankDoc = await getDoc(rankRef);
        const currentRankData = currentRankDoc.data() as Rank;
        if (currentRankData?.image_url) {
          await deleteRankImage(currentRankData.image_url);
        }
        updateData.image_url = await uploadRankImage(data.image_file, rankId);
      } else if (data.image_url === null) {
        // Explicitly set to null to remove image
        const currentRankDoc = await getDoc(rankRef);
        const currentRankData = currentRankDoc.data() as Rank;
        if (currentRankData?.image_url) {
          await deleteRankImage(currentRankData.image_url);
        }
        updateData.image_url = undefined; // Or use deleteField() if appropriate
      }

      await updateDoc(rankRef, updateData);
    } catch (error) {
      console.error("Error updating rank:", error);
      throw new Error("Failed to update rank");
    }
  },

  /**
   * Delete a rank
   */
  async deleteRank(rankId: string): Promise<void> {
    try {
      const rankRef = doc(db, RANKS_COLLECTION, rankId);
      // Optionally, delete the image from storage first
      const rankDoc = await getDoc(rankRef);
      const rankData = rankDoc.data() as Rank;
      if (rankData?.image_url) {
        await deleteRankImage(rankData.image_url);
      }
      await deleteDoc(rankRef);
      // Consider implications: what happens to patients with this rank_ref?
      // Might need a Cloud Function to nullify or re-assign.
    } catch (error) {
      console.error("Error deleting rank:", error);
      throw new Error("Failed to delete rank");
    }
  },

  /**
   * Get all available ranks
   */
  async getAllRanks(): Promise<Rank[]> {
    try {
      const ranksCollection = collection(db, RANKS_COLLECTION);
      const q = query(ranksCollection, orderBy("experience_threshold", "asc"));
      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Rank[];
    } catch (error) {
      console.error("Error getting ranks:", error);
      throw new Error("Failed to retrieve ranks");
    }
  },

  /**
   * Get a rank by its ID
   */
  async getRankById(rankId: string): Promise<Rank | null> {
    try {
      const rankRef = doc(db, RANKS_COLLECTION, rankId);
      const rankDoc = await getDoc(rankRef);

      if (!rankDoc.exists()) {
        return null;
      }

      return {
        id: rankDoc.id,
        ...rankDoc.data(),
      } as Rank;
    } catch (error) {
      console.error("Error getting rank:", error);
      throw new Error("Failed to retrieve rank");
    }
  },

  /**
   * Get rank based on experience points
   */
  async getRankByExperience(experience: number): Promise<Rank | null> {
    try {
      const ranks = await this.getAllRanks();
      ranks.sort((a, b) => b.experience_threshold - a.experience_threshold);

      for (const rank of ranks) {
        if (experience >= rank.experience_threshold) {
          return rank;
        }
      }
      return ranks.length > 0 ? ranks[ranks.length - 1] : null;
    } catch (error) {
      console.error("Error getting rank by experience:", error);
      throw new Error("Failed to determine rank by experience");
    }
  },

  /**
   * Get the next rank a patient can achieve based on their current experience
   */
  async getNextRank(
    currentExperience: number
  ): Promise<{ name: string; threshold: number } | null> {
    try {
      const ranks = await this.getAllRanks();
      for (const rank of ranks) {
        if (currentExperience < rank.experience_threshold) {
          return {
            name: rank.name,
            threshold: rank.experience_threshold,
          };
        }
      }
      return null; // All ranks achieved or no ranks available
    } catch (error) {
      console.error("Error getting next rank:", error);
      throw new Error("Failed to determine next rank");
    }
  },

  /**
   * Helper to get a raw patient document snapshot by ID.
   * Useful for pagination cursors if the entry object doesn't hold the snapshot.
   */
  async getPatientDocSnapshot(
    patientId: string
  ): Promise<QueryDocumentSnapshot | null> {
    try {
      const patientRef = doc(db, PATIENTS_COLLECTION, patientId);
      const patientDoc = await getDoc(patientRef);
      if (patientDoc.exists()) {
        return patientDoc as QueryDocumentSnapshot;
      }
      return null;
    } catch (error) {
      console.error(
        `Error getting patient document snapshot for ${patientId}:`,
        error
      );
      throw new Error("Failed to retrieve patient document snapshot");
    }
  },

  /**
   * Update patient's rank based on their experience
   */
  async updatePatientRank(
    patientId: string,
    experience: number,
    tbCode?: string,
    patientName?: string
  ): Promise<void> {
    try {
      const newRank = await this.getRankByExperience(experience);

      if (!newRank || !newRank.id) {
        console.warn(
          `No rank found or rank ID missing for experience: ${experience}`
        );
        if (!newRank) throw new Error("No rank found for the given experience");
      }

      const patientRef = doc(db, PATIENTS_COLLECTION, patientId);
      const patientDoc = await getDoc(patientRef);
      if (!patientDoc.exists()) {
        throw new Error("Patient not found for rank update.");
      }
      const patientData = patientDoc.data() as Patient;
      const oldRankRef = patientData.rank_ref;
      let oldRankName = "N/A";
      if (oldRankRef) {
        const oldRankDoc = await getDoc(oldRankRef as DocumentReference<Rank>);
        if (oldRankDoc.exists()) {
          oldRankName = oldRankDoc.data()?.name || "N/A";
        }
      }

      const updateData: {
        rank_ref?: DocumentReference;
        experience: number;
        updated_at: Timestamp;
      } = {
        experience: experience,
        updated_at: serverTimestamp() as Timestamp,
      };

      if (newRank && newRank.id) {
        updateData.rank_ref = doc(db, RANKS_COLLECTION, newRank.id);
      }

      await updateDoc(patientRef, updateData);

      // Timeline Logging
      const currentTbCode = tbCode || patientData.tb_code || "N/A";
      const currentPatientName =
        patientName ||
        `${patientData.first_name || ""} ${
          patientData.last_name || ""
        }`.trim() ||
        "Patient";

      if (newRank && newRank.name !== oldRankName) {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRef,
          tb_code: currentTbCode,
          info: `Congratulations ${currentPatientName}! You\'ve achieved the rank: ${newRank.name}. (Previously: ${oldRankName})`,
        });

        // Add In-App Notification for Rank Up
        try {
          const notificationMsg = `Congratulations ${currentPatientName}! You\'ve achieved the rank: ${newRank.name}. Keep up the great work!`;
          await patientNotificationService.createPatientNotification({
            patient_ref: patientRef,
            tb_code: currentTbCode,
            notification_type: "RANK_UP",
            notification_msg: notificationMsg,
            trigger_source: "rank-system",
            notification_isRead: false,
          });
          console.log(
            `In-app notification created for rank up: Patient ${patientId}, New Rank: ${newRank.name}`
          );
        } catch (notificationError) {
          console.error(
            `Failed to create in-app notification for rank up (Patient ${patientId}, New Rank: ${newRank.name}):`,
            notificationError
          );
          // Do not re-throw, as timeline and rank update succeeded.
        }
      } else if (!newRank && oldRankName !== "N/A") {
        await patientTimelineService.addTimelineEntry({
          patient_ref: patientRef,
          tb_code: currentTbCode,
          info: `Patient ${currentPatientName}\'s rank status reviewed. Current rank: ${oldRankName}. No new rank assigned based on experience ${experience}.`,
        });
      }
    } catch (error) {
      console.error("Error updating patient rank:", error);
      if (!(error instanceof Error && error.message.includes("Timeline"))) {
        throw new Error("Failed to update patient's rank");
      }
    }
  },

  /**
   * Add experience points to a patient
   */
  async addPatientExperience(
    patientId: string,
    experienceToAdd: number,
    reason: string
  ): Promise<void> {
    try {
      const patientRef = doc(db, PATIENTS_COLLECTION, patientId);
      const patientDoc = await getDoc(patientRef);

      if (!patientDoc.exists()) {
        throw new Error("Patient not found for adding experience.");
      }

      const patientData = patientDoc.data() as Patient;
      const currentExperience = patientData.experience || 0;
      const newExperience = currentExperience + experienceToAdd;

      const oldRankRef = patientData.rank_ref;
      let oldRankName = "N/A";
      let oldRankId: string | null = null;

      if (oldRankRef) {
        if (typeof oldRankRef === "string") {
          oldRankId = oldRankRef;
          const tempOldRankDoc = await this.getRankById(oldRankRef);
          if (tempOldRankDoc) oldRankName = tempOldRankDoc.name;
        } else {
          oldRankId = oldRankRef.id;
          const oldRankDoc = await getDoc(
            oldRankRef as DocumentReference<Rank>
          );
          if (oldRankDoc.exists()) {
            oldRankName = oldRankDoc.data()?.name || "N/A";
          }
        }
      }

      // Update patient's experience
      await updateDoc(patientRef, {
        experience: newExperience,
        updated_at: serverTimestamp(),
      });

      const patientFullName =
        `${patientData.first_name || ""} ${
          patientData.last_name || ""
        }`.trim() || "Patient";
      const patientTbCode = patientData.tb_code || "N/A";

      // Log experience gain
      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: patientTbCode,
        info: `${patientFullName} gained ${experienceToAdd} XP for: ${reason}. Total XP: ${newExperience}.`,
      });

      // Update the patient's rank based on new experience
      await this.updatePatientRank(
        patientId,
        newExperience,
        patientTbCode,
        patientFullName
      );

      // Check if a voucher should be issued due to rank change
      const updatedPatientDoc = await getDoc(patientRef);
      const updatedPatientData = updatedPatientDoc.data() as Patient;
      const newRankRef = updatedPatientData.rank_ref;

      let newRankNameAfterUpdate = "N/A";
      let newRankIdAfterUpdate: string | undefined = undefined;

      if (newRankRef) {
        if (newRankRef instanceof DocumentReference) {
          const newRankDoc = await getDoc(
            newRankRef as DocumentReference<Rank>
          );
          if (newRankDoc.exists()) {
            newRankNameAfterUpdate = newRankDoc.data()?.name || "N/A";
            newRankIdAfterUpdate = newRankDoc.id;
          }
        } else {
          console.warn(
            "newRankRef is a string, expected DocumentReference after updatePatientRank",
            newRankRef
          );
          newRankIdAfterUpdate = newRankRef;
          const tempNewRankDoc = await this.getRankById(newRankRef as string);
          if (tempNewRankDoc) newRankNameAfterUpdate = tempNewRankDoc.name;
        }
      }

      if (newRankIdAfterUpdate && oldRankId !== newRankIdAfterUpdate) {
        if (oldRankName !== newRankNameAfterUpdate) {
          await this.issueVoucherForNewRank(
            patientRef as DocumentReference,
            newRankIdAfterUpdate,
            patientFullName,
            newRankNameAfterUpdate,
            patientTbCode
          );
        }
      }
    } catch (error) {
      console.error("Error adding patient experience:", error);
      if (!(error instanceof Error && error.message.includes("Timeline"))) {
        throw new Error("Failed to add experience points");
      }
    }
  },

  /**
   * Issue a voucher for a patient who achieved a new rank
   */
  async issueVoucherForNewRank(
    patientRef: DocumentReference,
    rankId: string,
    patientName?: string,
    rankName?: string,
    tbCode?: string
  ): Promise<string> {
    try {
      const voucherCode = this.generateVoucherCode();
      const rankRefDoc = doc(db, RANKS_COLLECTION, rankId);

      const voucherData: Omit<Voucher, "id"> = {
        code: voucherCode,
        description: `Reward for ${patientName || "patient"} achieving rank: ${
          rankName || "New Rank"
        }`,
        patient_ref: patientRef,
        reward_type: "achievement",
        rank_ref: rankRefDoc,
        is_redeemed: false,
        issued_at: serverTimestamp() as Timestamp,
        remarks: `Automatically issued for rank achievement: ${
          rankName || "New Rank"
        }`,
      };

      const vouchersCollection = collection(db, VOUCHERS_COLLECTION);
      const voucherDocRef = await addDoc(vouchersCollection, voucherData);

      // Timeline Log for voucher
      const currentTbCode = tbCode || "N/A";
      const currentPatientName = patientName || "Patient";
      const currentRankName =
        rankName || (await getDoc(rankRefDoc)).data()?.name || "New Rank";

      await patientTimelineService.addTimelineEntry({
        patient_ref: patientRef,
        tb_code: currentTbCode,
        info: `Voucher ${voucherCode} issued to ${currentPatientName} for achieving rank: ${currentRankName}.`,
      });

      return voucherDocRef.id;
    } catch (error) {
      console.error("Error issuing voucher for new rank:", error);
      if (!(error instanceof Error && error.message.includes("Timeline"))) {
        throw new Error("Failed to issue voucher");
      }
      return "";
    }
  },

  /**
   * Generate a unique voucher code
   */
  generateVoucherCode(): string {
    const length = 8;
    const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "";
    for (let i = 0; i < length; i++) {
      result += characters.charAt(
        Math.floor(Math.random() * characters.length)
      );
    }
    return result;
  },

  /**
   * Get all vouchers for a patient
   */
  async getPatientVouchers(patientId: string): Promise<Voucher[]> {
    try {
      const patientRef = doc(db, PATIENTS_COLLECTION, patientId);
      const vouchersQuery = query(
        collection(db, VOUCHERS_COLLECTION),
        where("patient_ref", "==", patientRef),
        orderBy("issued_at", "desc")
      );
      const querySnapshot = await getDocs(vouchersQuery);
      return querySnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Voucher)
      );
    } catch (error) {
      console.error("Error getting patient vouchers:", error);
      throw new Error("Failed to retrieve patient vouchers.");
    }
  },

  /**
   * Redeem a voucher
   */
  async redeemVoucher(voucherId: string, remarks?: string): Promise<void> {
    try {
      const voucherRef = doc(db, VOUCHERS_COLLECTION, voucherId);
      const voucherDoc = await getDoc(voucherRef);

      if (!voucherDoc.exists()) {
        throw new Error("Voucher not found.");
      }
      if (voucherDoc.data()?.is_redeemed) {
        throw new Error("Voucher already redeemed.");
      }

      await updateDoc(voucherRef, {
        is_redeemed: true,
        redeemed_at: serverTimestamp(),
        remarks: remarks || "Redeemed",
      });

      // Timeline Log for voucher redemption
      const voucherData = voucherDoc.data() as Voucher;
      if (voucherData.patient_ref instanceof DocumentReference) {
        const patientDoc = await getDoc(
          voucherData.patient_ref as DocumentReference<Patient>
        );
        if (patientDoc.exists()) {
          const patientData = patientDoc.data();
          const patientName =
            `${patientData.first_name || ""} ${
              patientData.last_name || ""
            }`.trim() || "Patient";
          const tbCode = patientData.tb_code || "N/A";
          await patientTimelineService.addTimelineEntry({
            patient_ref: voucherData.patient_ref,
            tb_code: tbCode,
            info: `Voucher ${voucherData.code} redeemed by ${patientName}.`,
          });
        }
      } else {
        console.warn(
          "Patient reference in voucher is not a DocumentReference:",
          voucherData.patient_ref
        );
      }
    } catch (error) {
      console.error("Error redeeming voucher:", error);
      if (!(error instanceof Error && error.message.includes("Timeline"))) {
        throw new Error("Failed to redeem voucher.");
      }
    }
  },

  /**
   * Get leaderboard data: top patients by experience
   */
  async getLeaderboardData(
    limitCount: number = 5,
    filters?: LeaderboardFilters,
    lastVisibleDoc?: QueryDocumentSnapshot
  ): Promise<{
    entries: LeaderboardEntry[];
    lastDoc: QueryDocumentSnapshot | null;
  }> {
    const leaderboardEntries: LeaderboardEntry[] = [];
    try {
      const patientsCollectionRef = collection(db, PATIENTS_COLLECTION);
      let q = query(patientsCollectionRef); // Base query

      // Apply filters
      if (filters) {
        if (filters.rankId) {
          const rankRef = doc(db, RANKS_COLLECTION, filters.rankId);
          q = query(q, where("rank_ref", "==", rankRef));
        }
        if (filters.patientStatus) {
          q = query(q, where("status", "==", filters.patientStatus));
        }
        if (filters.minExperience !== undefined) {
          q = query(q, where("experience", ">=", filters.minExperience));
        }
        if (filters.maxExperience !== undefined) {
          q = query(q, where("experience", "<=", filters.maxExperience));
        }
        if (filters.activityPeriod && filters.activityPeriod !== "all") {
          const now = new Date();
          let startDate = new Date();
          if (filters.activityPeriod === "last_7_days") {
            startDate.setDate(now.getDate() - 7);
          } else if (filters.activityPeriod === "last_30_days") {
            startDate.setDate(now.getDate() - 30);
          }
          q = query(
            q,
            where("updated_at", ">=", Timestamp.fromDate(startDate))
          );
        }
      }

      // Apply ordering
      q = query(q, orderBy("experience", "desc"));

      // Apply pagination (startAfter)
      if (lastVisibleDoc) {
        q = query(q, startAfter(lastVisibleDoc));
      }

      // Apply limit
      q = query(q, limit(limitCount));

      const patientSnapshots = await getDocs(q);
      const newLastVisibleDoc =
        patientSnapshots.docs.length > 0
          ? patientSnapshots.docs[patientSnapshots.docs.length - 1]
          : null;

      for (const patientDoc of patientSnapshots.docs) {
        const patientData = patientDoc.data() as Patient;
        let userProfile: UserProfile | null = null;

        if (patientData.user_ref) {
          try {
            let userDocRef: DocumentReference;
            if (typeof patientData.user_ref === "string") {
              userDocRef = doc(db, "users", patientData.user_ref);
            } else {
              userDocRef = patientData.user_ref as DocumentReference;
            }
            const userDocSnap = await getDoc(userDocRef);
            if (userDocSnap.exists()) {
              const userData = userDocSnap.data();
              userProfile = {
                id: userDocSnap.id,
                first_name: userData.first_name || "N/A",
                middle_name: userData.middle_name,
                last_name: userData.last_name || "N/A",
                suffix: userData.suffix,
              };
            }
          } catch (userFetchError) {
            console.error(
              `Failed to fetch user profile for patient ${patientDoc.id}:`,
              userFetchError
            );
          }
        }

        leaderboardEntries.push({
          patientId: patientDoc.id,
          tbCode: patientData.tb_code || "N/A",
          userProfile: userProfile,
          experience: patientData.experience || 0,
        });
      }
      return { entries: leaderboardEntries, lastDoc: newLastVisibleDoc };
    } catch (error) {
      console.error("Error fetching leaderboard data:", error);
      throw new Error("Failed to retrieve leaderboard data");
    }
  },

  async checkAndIssueVoucher(
    patientRef: DocumentReference,
    tbCode: string,
    previousExperience: number,
    newExperience: number,
    userRef: DocumentReference
  ) {
    console.warn(
      "rankService.checkAndIssueVoucher may be deprecated. Review usage."
    );
  },
};
