import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  where,
  Timestamp,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLLECTIONS } from "@/lib/constants/collections";
import {
  isHolidayOrWeekend,
  getHolidayNameForDate,
  adjustToBusinessDay,
} from "@/utils/philippine-holidays";

export interface Holiday {
  id?: string;
  name: string;
  date: Date;
  scope: "national" | "local" | "regional"; // Include legacy values for data compatibility
  type: "regular" | "special_non_working" | "special_working" | "custom";
  source?: "philippine" | "custom" | "government" | "local" | "regional"; // Include legacy values for data compatibility
  description?: string;
  is_recurring: boolean;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  created_by?: string;
}

export interface HolidayFormData {
  name: string;
  date: Date;
  scope: "national" | "local";
  type: "regular" | "special_non_working" | "special_working" | "custom";
  source?: "philippine" | "custom" | "government";
  description?: string;
  is_recurring: boolean;
}

class HolidayService {
  private collectionRef = collection(db, COLLECTIONS.HOLIDAYS);

  /**
   * Get all holidays from Firestore
   */
  async getAllHolidays(): Promise<Holiday[]> {
    try {
      const q = query(this.collectionRef, orderBy("date", "asc"));
      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        date: doc.data().date.toDate(),
        created_at: doc.data().created_at,
        updated_at: doc.data().updated_at,
      })) as Holiday[];
    } catch (error) {
      console.error("Error fetching holidays:", error);
      throw new Error("Failed to fetch holidays");
    }
  }

  /**
   * Get holidays for a specific year
   */
  async getHolidaysByYear(year: number): Promise<Holiday[]> {
    try {
      const startOfYear = new Date(year, 0, 1);
      const endOfYear = new Date(year, 11, 31, 23, 59, 59);

      const q = query(
        this.collectionRef,
        where("date", ">=", Timestamp.fromDate(startOfYear)),
        where("date", "<=", Timestamp.fromDate(endOfYear)),
        orderBy("date", "asc")
      );

      const querySnapshot = await getDocs(q);

      return querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        date: doc.data().date.toDate(),
        created_at: doc.data().created_at,
        updated_at: doc.data().updated_at,
      })) as Holiday[];
    } catch (error) {
      console.error("Error fetching holidays by year:", error);
      throw new Error("Failed to fetch holidays for the specified year");
    }
  }

  /**
   * Add a new holiday
   */
  async addHoliday(
    holidayData: HolidayFormData,
    createdBy?: string
  ): Promise<string> {
    try {
      const docData = {
        ...holidayData,
        date: Timestamp.fromDate(holidayData.date),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        ...(createdBy && { created_by: createdBy }),
      };

      const docRef = await addDoc(this.collectionRef, docData);
      return docRef.id;
    } catch (error) {
      console.error("Error adding holiday:", error);
      throw new Error("Failed to add holiday");
    }
  }

  /**
   * Update an existing holiday
   */
  async updateHoliday(
    holidayId: string,
    holidayData: Partial<HolidayFormData>
  ): Promise<void> {
    try {
      const docRef = doc(this.collectionRef, holidayId);

      const updateData: any = {
        ...holidayData,
        updated_at: serverTimestamp(),
      };

      if (holidayData.date) {
        updateData.date = Timestamp.fromDate(holidayData.date);
      }

      await updateDoc(docRef, updateData);
    } catch (error) {
      console.error("Error updating holiday:", error);
      throw new Error("Failed to update holiday");
    }
  }

  /**
   * Delete a holiday
   */
  async deleteHoliday(holidayId: string): Promise<void> {
    try {
      const docRef = doc(this.collectionRef, holidayId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error("Error deleting holiday:", error);
      throw new Error("Failed to delete holiday");
    }
  }

  /**
   * Get a single holiday by ID
   */
  async getHolidayById(holidayId: string): Promise<Holiday | null> {
    try {
      const docRef = doc(this.collectionRef, holidayId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return {
          id: docSnap.id,
          ...docSnap.data(),
          date: docSnap.data().date.toDate(),
          created_at: docSnap.data().created_at,
          updated_at: docSnap.data().updated_at,
        } as Holiday;
      }

      return null;
    } catch (error) {
      console.error("Error fetching holiday by ID:", error);
      throw new Error("Failed to fetch holiday");
    }
  }

  /**
   * Check if a specific date is a holiday (combines Philippine holidays and custom holidays)
   */
  async isDateHoliday(date: Date): Promise<{
    isHoliday: boolean;
    holidayName?: string;
    source: "philippine" | "custom" | "local" | null;
  }> {
    try {
      // First check Philippine holidays using the existing utility
      const philippineHolidayName = getHolidayNameForDate(date);
      if (philippineHolidayName) {
        return {
          isHoliday: true,
          holidayName: philippineHolidayName,
          source: "philippine",
        };
      }

      // Then check custom holidays from Firestore
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const q = query(
        this.collectionRef,
        where("date", ">=", Timestamp.fromDate(startOfDay)),
        where("date", "<=", Timestamp.fromDate(endOfDay))
      );

      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const customHoliday = querySnapshot.docs[0].data();
        return {
          isHoliday: true,
          holidayName: customHoliday.name,
          source: customHoliday.source || "custom",
        };
      }

      return { isHoliday: false, source: null };
    } catch (error) {
      console.error("Error checking if date is holiday:", error);
      return { isHoliday: false, source: null };
    }
  }

  /**
   * Get all holidays for calendar display (prioritizes Firestore data)
   */
  async getCalendarHolidays(year: number): Promise<
    Array<{
      id?: string;
      name: string;
      date: Date;
      type: "regular" | "special_non_working" | "special_working" | "custom";
      source: "philippine" | "custom" | "government";
      scope: "national" | "local";
      description?: string;
      is_recurring: boolean;
    }>
  > {
    try {
      const holidays: Array<{
        id?: string;
        name: string;
        date: Date;
        type: "regular" | "special_non_working" | "special_working" | "custom";
        source: "philippine" | "custom" | "government";
        scope: "national" | "local";
        description?: string;
        is_recurring: boolean;
      }> = [];

      // Get all holidays from Firestore first
      const firestoreHolidays = await this.getHolidaysByYear(year);

      // Separate custom/government holidays and Philippine holidays from Firestore
      const customHolidays = firestoreHolidays.filter(
        (h) =>
          h.source === "custom" ||
          h.source === "government" ||
          h.source === "local" ||
          h.source === "regional"
      );
      const philippineHolidaysFromFirestore = firestoreHolidays.filter(
        (h) => h.source === "philippine"
      );

      // Add custom and government holidays (always from Firestore)
      holidays.push(
        ...customHolidays.map((holiday) => {
          // Map legacy source values to simplified ones
          let mappedSource: "custom" | "government";
          if (
            holiday.source === "government" ||
            holiday.source === "regional" ||
            holiday.source === "local"
          ) {
            mappedSource = "government";
          } else {
            mappedSource = "custom";
          }

          // Map legacy scope values to simplified ones
          let mappedScope: "national" | "local";
          if (holiday.scope === "regional") {
            mappedScope = "local";
          } else {
            mappedScope = holiday.scope || "local";
          }

          return {
            id: holiday.id,
            name: holiday.name,
            date: holiday.date,
            type: holiday.type,
            source: mappedSource,
            scope: mappedScope,
            description: holiday.description,
            is_recurring: holiday.is_recurring || false,
          };
        })
      );

      // Get Philippine holidays from utility
      const philippineHolidaysFromUtility =
        this.getPhilippineHolidaysForYear(year);

      // For Philippine holidays, prioritize Firestore data but fall back to utility
      philippineHolidaysFromUtility.forEach((utilityHoliday) => {
        // Check if this holiday exists in Firestore
        const firestoreVersion = philippineHolidaysFromFirestore.find(
          (fsHoliday) =>
            fsHoliday.name === utilityHoliday.name &&
            fsHoliday.date.toDateString() === utilityHoliday.date.toDateString()
        );

        if (firestoreVersion) {
          // Use Firestore version (has ID and can be edited)
          holidays.push({
            id: firestoreVersion.id,
            name: firestoreVersion.name,
            date: firestoreVersion.date,
            type: firestoreVersion.type,
            source: "philippine" as const,
            scope:
              firestoreVersion.scope === "regional"
                ? "local"
                : (firestoreVersion.scope as "national" | "local") ||
                  "national",
            description: firestoreVersion.description,
            is_recurring: firestoreVersion.is_recurring || false,
          });
        } else {
          // Use utility version (read-only)
          holidays.push({
            name: utilityHoliday.name,
            date: utilityHoliday.date,
            type: utilityHoliday.type,
            source: "philippine" as const,
            scope:
              utilityHoliday.scope === "regional"
                ? "local"
                : (utilityHoliday.scope as "national" | "local") || "national",
            description: "",
            is_recurring: utilityHoliday.is_recurring || true,
          });
        }
      });

      // Sort by date
      holidays.sort((a, b) => a.date.getTime() - b.date.getTime());

      return holidays;
    } catch (error) {
      console.error("Error fetching calendar holidays:", error);
      throw new Error("Failed to fetch calendar holidays");
    }
  }

  /**
   * Get Philippine holidays for a specific year using the existing utility structure
   */
  private getPhilippineHolidaysForYear(year: number): Array<{
    name: string;
    date: Date;
    type: "regular" | "special_non_working";
    source: "philippine";
    scope?: "national" | "regional" | "local";
    is_recurring?: boolean;
  }> {
    const holidays: Array<{
      name: string;
      date: Date;
      type: "regular" | "special_non_working";
      source: "philippine";
      scope?: "national" | "regional" | "local";
      is_recurring?: boolean;
    }> = [];

    // Use the existing PHILIPPINE_HOLIDAYS data structure from the utility
    // We'll iterate through each day of the year and check if it's a holiday
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year, 11, 31);

    for (
      let date = new Date(startDate);
      date <= endDate;
      date.setDate(date.getDate() + 1)
    ) {
      const holidayName = getHolidayNameForDate(new Date(date));
      if (holidayName) {
        // Determine if it's regular or special based on the holiday name
        const isRegularHoliday = this.isRegularPhilippineHoliday(holidayName);

        holidays.push({
          name: holidayName,
          date: new Date(date),
          type: isRegularHoliday ? "regular" : "special_non_working",
          source: "philippine",
          is_recurring: true, // Philippine holidays are typically recurring
        });
      }
    }

    return holidays;
  }

  /**
   * Determine if a Philippine holiday is a regular holiday or special non-working holiday
   */
  private isRegularPhilippineHoliday(holidayName: string): boolean {
    const regularHolidays = [
      "New Year's Day",
      "Araw ng Kagitingan",
      "Maundy Thursday",
      "Good Friday",
      "Labor Day",
      "Independence Day",
      "National Heroes Day",
      "Bonifacio Day",
      "Christmas Day",
      "Rizal Day",
    ];

    return regularHolidays.includes(holidayName);
  }

  /**
   * Enhanced holiday checking that includes custom holidays
   */
  async isHolidayOrWeekendEnhanced(date: Date): Promise<boolean> {
    // First check if it's a weekend or Philippine holiday using existing utility
    if (isHolidayOrWeekend(date)) {
      return true;
    }

    // Then check custom holidays
    const customHolidayCheck = await this.isDateHoliday(date);
    return (
      customHolidayCheck.isHoliday && customHolidayCheck.source === "custom"
    );
  }

  /**
   * Enhanced business day adjustment that considers custom holidays
   */
  async adjustToBusinessDayEnhanced(date: Date): Promise<Date> {
    let adjustedDate = new Date(date);

    while (await this.isHolidayOrWeekendEnhanced(adjustedDate)) {
      adjustedDate.setDate(adjustedDate.getDate() + 1);
    }

    return adjustedDate;
  }

  /**
   * Bulk import holidays
   */
  async bulkImportHolidays(
    holidays: HolidayFormData[],
    createdBy?: string
  ): Promise<string[]> {
    try {
      const promises = holidays.map((holiday) =>
        this.addHoliday(holiday, createdBy)
      );
      return await Promise.all(promises);
    } catch (error) {
      console.error("Error bulk importing holidays:", error);
      throw new Error("Failed to bulk import holidays");
    }
  }

  /**
   * Sync Philippine holidays to Firestore for a specific year
   */
  async syncPhilippineHolidaysToFirestore(year: number): Promise<void> {
    try {
      console.log(`Syncing Philippine holidays for ${year} to Firestore...`);

      // Get Philippine holidays for the year using the existing utility
      const philippineHolidays = this.getPhilippineHolidaysForYear(year);

      // Check which holidays already exist in Firestore
      const existingHolidays = await this.getHolidaysByYear(year);
      const existingPhilippineHolidays = existingHolidays.filter(
        (h) =>
          h.source === "philippine" ||
          h.type === "regular" ||
          h.type === "special_non_working" ||
          h.type === "special_working"
      );

      // Find holidays that need to be added
      const holidaysToAdd = philippineHolidays.filter((phHoliday) => {
        return !existingPhilippineHolidays.some(
          (existing) =>
            existing.name === phHoliday.name &&
            existing.date.toDateString() === phHoliday.date.toDateString()
        );
      });

      // Add missing Philippine holidays to Firestore
      const addPromises = holidaysToAdd.map((holiday) => {
        const holidayData: HolidayFormData = {
          name: holiday.name,
          date: holiday.date,
          type: holiday.type,
          source: "philippine",
          scope: "national",
          description: `Official Philippine ${holiday.type} holiday`,
          is_recurring: true,
        };
        return this.addHoliday(holidayData, "system");
      });

      await Promise.all(addPromises);

      console.log(
        `Successfully synced ${holidaysToAdd.length} Philippine holidays to Firestore`
      );
    } catch (error) {
      console.error("Error syncing Philippine holidays to Firestore:", error);
      throw new Error("Failed to sync Philippine holidays to Firestore");
    }
  }

  /**
   * Sync Philippine holidays for multiple years
   */
  async syncPhilippineHolidaysForYears(years: number[]): Promise<void> {
    try {
      for (const year of years) {
        await this.syncPhilippineHolidaysToFirestore(year);
      }
    } catch (error) {
      console.error(
        "Error syncing Philippine holidays for multiple years:",
        error
      );
      throw error;
    }
  }

  /**
   * Auto-sync Philippine holidays for current and next year
   */
  async autoSyncPhilippineHolidays(): Promise<void> {
    const currentYear = new Date().getFullYear();
    const years = [currentYear - 1, currentYear, currentYear + 1];
    await this.syncPhilippineHolidaysForYears(years);
  }
}

export const holidayService = new HolidayService();
