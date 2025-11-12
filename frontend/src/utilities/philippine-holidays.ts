import { getDay } from "date-fns";

// Philippine holidays data
const PHILIPPINE_HOLIDAYS = {
  regular_holidays: [
    {
      name: "New Year's Day",
      date: "January 1",
    },
    {
      name: "Araw ng Kagitingan",
      date: "April 9",
    },
    {
      name: "Maundy Thursday",
      date: "Movable (Holy Week)",
    },
    {
      name: "Good Friday",
      date: "Movable (Holy Week)",
    },
    {
      name: "Labor Day",
      date: "May 1",
    },
    {
      name: "Independence Day",
      date: "June 12",
    },
    {
      name: "National Heroes Day",
      date: "Last Monday of August",
    },
    {
      name: "Bonifacio Day",
      date: "November 30",
    },
    {
      name: "Christmas Day",
      date: "December 25",
    },
    {
      name: "Rizal Day",
      date: "December 30",
    },
  ],
  special_non_working_holidays: [
    {
      name: "Chinese New Year",
      date: "Movable (Lunar Calendar)",
    },
    {
      name: "EDSA People Power Revolution Anniversary",
      date: "February 25",
    },
    {
      name: "Black Saturday",
      date: "Movable (Holy Week)",
    },
    {
      name: "Ninoy Aquino Day",
      date: "August 21",
    },
    {
      name: "All Saints' Day",
      date: "November 1",
    },
    {
      name: "Feast of the Immaculate Conception of the Blessed Virgin Mary",
      date: "December 8",
    },
    {
      name: "Christmas Eve",
      date: "December 24",
    },
    {
      name: "New Year's Eve",
      date: "December 31",
    },
  ],
};

// Function to check if a date is a fixed holiday
function isFixedHoliday(date: Date): boolean {
  const month = date.getMonth() + 1; // getMonth() is 0-based
  const day = date.getDate();

  // Check regular holidays
  for (const holiday of PHILIPPINE_HOLIDAYS.regular_holidays) {
    if (holiday.date.includes("Movable")) continue; // Skip movable holidays

    // Parse the date (format: "Month Day")
    const parts = holiday.date.split(" ");
    const holidayMonth = getMonthNumber(parts[0]);
    const holidayDay = parseInt(parts[1]);

    if (month === holidayMonth && day === holidayDay) {
      return true;
    }
  }

  // Check special non-working holidays
  for (const holiday of PHILIPPINE_HOLIDAYS.special_non_working_holidays) {
    if (holiday.date.includes("Movable")) continue; // Skip movable holidays

    // Parse the date (format: "Month Day")
    const parts = holiday.date.split(" ");
    const holidayMonth = getMonthNumber(parts[0]);
    const holidayDay = parseInt(parts[1]);

    if (month === holidayMonth && day === holidayDay) {
      return true;
    }
  }

  return false;
}

// Helper to convert month name to number
function getMonthNumber(month: string): number {
  const months: { [key: string]: number } = {
    January: 1,
    February: 2,
    March: 3,
    April: 4,
    May: 5,
    June: 6,
    July: 7,
    August: 8,
    September: 9,
    October: 10,
    November: 11,
    December: 12,
  };
  return months[month];
}

// Function to check if date is Last Monday of August (National Heroes Day)
function isLastMondayOfAugust(date: Date): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const dayOfWeek = getDay(date); // 0 for Sunday, 1 for Monday, etc.

  if (month === 8 && dayOfWeek === 1) {
    // Check if it's the last Monday of August
    const testDate = new Date(date);
    testDate.setDate(day + 7); // Add 7 days
    return testDate.getMonth() + 1 !== 8; // If next Monday is not in August, then it's the last Monday
  }

  return false;
}

// Function to check if a date is a weekend (Saturday or Sunday)
function isWeekend(date: Date): boolean {
  const day = getDay(date);
  return day === 0 || day === 6; // 0 is Sunday, 6 is Saturday
}

// Main function to check if a date is a holiday or weekend
export function isHolidayOrWeekend(date: Date): boolean {
  return isWeekend(date) || isFixedHoliday(date) || isLastMondayOfAugust(date);
}

// Function to get the next business day (not a holiday or weekend)
export function getNextBusinessDay(date: Date): Date {
  const nextDay = new Date(date);
  nextDay.setDate(nextDay.getDate() + 1);

  // Keep adding days until we find a business day
  while (isHolidayOrWeekend(nextDay)) {
    nextDay.setDate(nextDay.getDate() + 1);
  }

  return nextDay;
}

// Function to adjust date to next business day if it falls on a holiday or weekend
export function adjustToBusinessDay(date: Date): Date {
  if (isHolidayOrWeekend(date)) {
    return getNextBusinessDay(date);
  }
  return date;
}

// Specialized business day adjustment for monthly checkups
// This function considers the original target day and tries to find a more suitable business day
export function adjustToBusinessDayForCheckup(date: Date): Date {
  if (!isHolidayOrWeekend(date)) {
    return date; // Already a business day
  }

  const dayOfWeek = getDay(date); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

  // If original date was a weekend, try to adjust more intelligently
  if (dayOfWeek === 0) {
    // Sunday
    // Sunday -> Monday (next day)
    const monday = new Date(date);
    monday.setDate(date.getDate() + 1);
    if (!isHolidayOrWeekend(monday)) {
      return monday;
    }
  } else if (dayOfWeek === 6) {
    // Saturday
    // Saturday -> Monday (skip Sunday)
    const monday = new Date(date);
    monday.setDate(date.getDate() + 2);
    if (!isHolidayOrWeekend(monday)) {
      return monday;
    }
  }

  // For holidays or if Monday is also a holiday, fall back to standard logic
  return getNextBusinessDay(date);
}

// Function to get holiday name for a specific date
export function getHolidayNameForDate(date: Date): string | null {
  const month = date.getMonth() + 1; // getMonth() is 0-based
  const day = date.getDate();

  // Check fixed regular holidays
  for (const holiday of PHILIPPINE_HOLIDAYS.regular_holidays) {
    if (holiday.date.includes("Movable")) continue;
    const parts = holiday.date.split(" ");
    const holidayMonth = getMonthNumber(parts[0]);
    const holidayDay = parseInt(parts[1]);
    if (month === holidayMonth && day === holidayDay) {
      return holiday.name;
    }
  }

  // Check fixed special non-working holidays
  for (const holiday of PHILIPPINE_HOLIDAYS.special_non_working_holidays) {
    if (holiday.date.includes("Movable")) continue;
    const parts = holiday.date.split(" ");
    const holidayMonth = getMonthNumber(parts[0]);
    const holidayDay = parseInt(parts[1]);
    if (month === holidayMonth && day === holidayDay) {
      return holiday.name;
    }
  }

  // Check National Heroes Day (Last Monday of August)
  if (month === 8 && getDay(date) === 1) {
    // Monday
    const testDate = new Date(date);
    testDate.setDate(day + 7);
    if (testDate.getMonth() + 1 !== 8) {
      // If next Monday is not in August
      return "National Heroes Day";
    }
  }

  // Add other movable holidays logic here if needed in the future
  // For now, only fixed holidays and National Heroes Day are handled by this function.
  // Movable holidays like Holy Week, Chinese New Year would require more complex date calculations.

  return null;
}
