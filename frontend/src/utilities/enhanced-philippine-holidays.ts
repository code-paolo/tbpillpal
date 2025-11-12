import { getDay } from "date-fns";
import { holidayService } from "@/features/admin/services/holiday-service";
import {
  isHolidayOrWeekend,
  getHolidayNameForDate,
  adjustToBusinessDay,
  getNextBusinessDay,
  adjustToBusinessDayForCheckup,
} from "@/utils/philippine-holidays";

/**
 * Enhanced Philippine holidays utilities that combine the original Philippine holidays
 * with custom holidays stored in Firestore
 */

/**
 * Check if a date is a holiday or weekend (includes custom holidays from Firestore)
 */
export async function isHolidayOrWeekendEnhanced(date: Date): Promise<boolean> {
  // First check using the original utility (Philippine holidays + weekends)
  if (isHolidayOrWeekend(date)) {
    return true;
  }

  // Then check custom holidays from Firestore
  try {
    const customHolidayCheck = await holidayService.isDateHoliday(date);
    return (
      customHolidayCheck.isHoliday && customHolidayCheck.source === "custom"
    );
  } catch (error) {
    console.error("Error checking custom holidays:", error);
    // Fallback to original utility if Firestore is unavailable
    return false;
  }
}

/**
 * Get holiday name for a date (includes custom holidays from Firestore)
 */
export async function getHolidayNameForDateEnhanced(
  date: Date
): Promise<string | null> {
  // First check Philippine holidays using the original utility
  const philippineHolidayName = getHolidayNameForDate(date);
  if (philippineHolidayName) {
    return philippineHolidayName;
  }

  // Then check custom holidays from Firestore
  try {
    const customHolidayCheck = await holidayService.isDateHoliday(date);
    if (
      customHolidayCheck.isHoliday &&
      customHolidayCheck.source === "custom"
    ) {
      return customHolidayCheck.holidayName || null;
    }
  } catch (error) {
    console.error("Error checking custom holidays:", error);
    // Fallback to original utility result
  }

  return null;
}

/**
 * Adjust date to next business day (considers custom holidays from Firestore)
 */
export async function adjustToBusinessDayEnhanced(date: Date): Promise<Date> {
  try {
    let adjustedDate = new Date(date);

    while (await isHolidayOrWeekendEnhanced(adjustedDate)) {
      adjustedDate.setDate(adjustedDate.getDate() + 1);
    }

    return adjustedDate;
  } catch (error) {
    console.error("Error in enhanced business day adjustment:", error);
    // Fallback to original utility if Firestore is unavailable
    return adjustToBusinessDay(date);
  }
}

/**
 * Get next business day (considers custom holidays from Firestore)
 */
export async function getNextBusinessDayEnhanced(date: Date): Promise<Date> {
  try {
    const nextDay = new Date(date);
    nextDay.setDate(nextDay.getDate() + 1);

    // Keep adding days until we find a business day
    while (await isHolidayOrWeekendEnhanced(nextDay)) {
      nextDay.setDate(nextDay.getDate() + 1);
    }

    return nextDay;
  } catch (error) {
    console.error("Error getting next business day:", error);
    // Fallback to original utility if Firestore is unavailable
    return getNextBusinessDay(date);
  }
}

/**
 * Specialized business day adjustment for monthly checkups (considers custom holidays)
 */
export async function adjustToBusinessDayForCheckupEnhanced(
  date: Date
): Promise<Date> {
  try {
    if (!(await isHolidayOrWeekendEnhanced(date))) {
      return date; // Already a business day
    }

    const dayOfWeek = date.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

    // If original date was a weekend, try to adjust more intelligently
    if (dayOfWeek === 0) {
      // Sunday -> Monday (next day)
      const monday = new Date(date);
      monday.setDate(date.getDate() + 1);
      if (!(await isHolidayOrWeekendEnhanced(monday))) {
        return monday;
      }
    } else if (dayOfWeek === 6) {
      // Saturday -> Monday (skip Sunday)
      const monday = new Date(date);
      monday.setDate(date.getDate() + 2);
      if (!(await isHolidayOrWeekendEnhanced(monday))) {
        return monday;
      }
    }

    // For holidays or if Monday is also a holiday, fall back to standard logic
    return await getNextBusinessDayEnhanced(date);
  } catch (error) {
    console.error("Error in enhanced checkup business day adjustment:", error);
    // Fallback to original utility if Firestore is unavailable
    return adjustToBusinessDayForCheckup(date);
  }
}

/**
 * Get all holidays for a specific year (combines Philippine and custom holidays)
 */
export async function getAllHolidaysForYear(year: number): Promise<
  Array<{
    id?: string;
    name: string;
    date: Date;
    type: "regular" | "special" | "custom";
    source: "philippine" | "custom" | "government";
    description?: string;
    is_recurring?: boolean;
  }>
> {
  try {
    const holidays = await holidayService.getCalendarHolidays(year);

    // Map the detailed types to simplified types for backward compatibility
    return holidays.map((holiday) => ({
      ...holiday,
      type: mapToSimplifiedType(holiday.type),
      source: mapToSimplifiedSource(holiday.source),
    }));
  } catch (error) {
    console.error("Error getting holidays for year:", error);
    // Fallback: return only Philippine holidays using original utility
    const holidays: Array<{
      name: string;
      date: Date;
      type: "regular" | "special";
      source: "philippine";
      is_recurring: boolean;
    }> = [];

    // Iterate through each day of the year and check if it's a Philippine holiday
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
        const isRegularHoliday = isRegularPhilippineHoliday(holidayName);

        holidays.push({
          name: holidayName,
          date: new Date(date),
          type: isRegularHoliday ? "regular" : "special",
          source: "philippine",
          is_recurring: true,
        });
      }
    }

    return holidays;
  }
}

/**
 * Helper function to determine if a Philippine holiday is regular or special
 */
function isRegularPhilippineHoliday(holidayName: string): boolean {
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
 * Map detailed holiday types to simplified types for backward compatibility
 */
function mapToSimplifiedType(
  type: "regular" | "special_non_working" | "special_working" | "custom"
): "regular" | "special" | "custom" {
  switch (type) {
    case "regular":
      return "regular";
    case "special_non_working":
    case "special_working":
      return "special";
    case "custom":
      return "custom";
    default:
      return "custom";
  }
}

/**
 * Map detailed holiday sources to simplified sources for backward compatibility
 */
function mapToSimplifiedSource(
  source: "philippine" | "government" | "custom" | "local" | "regional"
): "philippine" | "custom" | "government" {
  switch (source) {
    case "philippine":
      return "philippine";
    case "government":
    case "local":
    case "regional":
      return "government";
    case "custom":
      return "custom";
    default:
      return "custom";
  }
}

/**
 * Check if a specific date is a holiday (returns detailed information)
 */
export async function getHolidayDetailsForDate(date: Date): Promise<{
  isHoliday: boolean;
  holidayName?: string;
  type?: "regular" | "special" | "custom";
  source?: "philippine" | "custom" | "government";
  description?: string;
}> {
  try {
    // Check all holidays using the enhanced service
    const holidayCheck = await holidayService.isDateHoliday(date);
    if (holidayCheck.isHoliday) {
      // Get full holiday details
      const holidays = await holidayService.getHolidaysByYear(
        date.getFullYear()
      );
      const holiday = holidays.find(
        (h) => h.date.toDateString() === date.toDateString()
      );

      if (holiday) {
        return {
          isHoliday: true,
          holidayName: holiday.name,
          type: mapToSimplifiedType(holiday.type),
          source: mapToSimplifiedSource(holiday.source),
          description: holiday.description,
        };
      }
    }

    // Fallback: check Philippine holidays using original utility
    const philippineHolidayName = getHolidayNameForDate(date);
    if (philippineHolidayName) {
      const isRegular = isRegularPhilippineHoliday(philippineHolidayName);
      return {
        isHoliday: true,
        holidayName: philippineHolidayName,
        type: isRegular ? "regular" : "special",
        source: "philippine",
      };
    }

    return { isHoliday: false };
  } catch (error) {
    console.error("Error getting holiday details:", error);
    // Fallback to Philippine holidays only
    const philippineHolidayName = getHolidayNameForDate(date);
    if (philippineHolidayName) {
      const isRegular = isRegularPhilippineHoliday(philippineHolidayName);
      return {
        isHoliday: true,
        holidayName: philippineHolidayName,
        type: isRegular ? "regular" : "special",
        source: "philippine",
      };
    }

    return { isHoliday: false };
  }
}

// Re-export original utilities for backward compatibility
export {
  isHolidayOrWeekend,
  getHolidayNameForDate,
  adjustToBusinessDay,
  getNextBusinessDay,
  adjustToBusinessDayForCheckup,
} from "@/utils/philippine-holidays";
