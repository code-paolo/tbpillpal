import { useMemo, useState, useEffect } from "react";
import { ExtendedReminder } from "../types/reminder-types";
import { toDate, formatReminderType } from "../utils/reminder-utils";
import { holidayService } from "../../admin/services/holiday-service";

// Hook for managing calendar events (reminders + holidays)
export function useReminderCalendar(reminders: ExtendedReminder[]) {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [isLoadingHolidays, setIsLoadingHolidays] = useState(false);

  // Fetch holidays from Firestore
  useEffect(() => {
    const fetchHolidays = async () => {
      try {
        setIsLoadingHolidays(true);
        const currentDate = new Date();
        const currentYear = currentDate.getFullYear();

        // Fetch holidays for current year and next year
        const currentYearHolidays = await holidayService.getCalendarHolidays(
          currentYear
        );
        const nextYearHolidays = await holidayService.getCalendarHolidays(
          currentYear + 1
        );

        // Combine holidays from both years
        const allHolidays = [...currentYearHolidays, ...nextYearHolidays];
        setHolidays(allHolidays);
      } catch (error) {
        console.error("Error fetching holidays:", error);
        setHolidays([]); // Fallback to empty array
      } finally {
        setIsLoadingHolidays(false);
      }
    };

    fetchHolidays();
  }, []);

  // Helper function to get holiday color based on type and source
  const getHolidayColor = (holiday: any) => {
    // National holidays (Philippine)
    if (holiday.source === "philippine" || holiday.scope === "national") {
      if (holiday.type === "regular") return "#dc2626"; // Red for regular national holidays
      if (holiday.type === "special_non_working") return "#2563eb"; // Blue for special non-working
      if (holiday.type === "special_working") return "#7c3aed"; // Purple for special working
    }

    // Regional holidays
    if (holiday.source === "regional" || holiday.scope === "regional") {
      if (holiday.type === "regular") return "#ea580c"; // Orange for regional regular
      if (holiday.type === "special_non_working") return "#0891b2"; // Cyan for regional special non-working
      if (holiday.type === "special_working") return "#9333ea"; // Violet for regional special working
      return "#f59e0b"; // Amber for other regional holidays
    }

    // Local holidays
    if (holiday.source === "local" || holiday.scope === "local") {
      if (holiday.type === "regular") return "#16a34a"; // Green for local regular
      if (holiday.type === "special_non_working") return "#059669"; // Emerald for local special non-working
      if (holiday.type === "special_working") return "#0d9488"; // Teal for local special working
      return "#10b981"; // Green for other local holidays
    }

    // Custom holidays
    if (holiday.source === "custom" || holiday.type === "custom") {
      return "#6b7280"; // Gray for custom holidays
    }

    // Default fallback
    return "#6b7280"; // Gray as default
  };

  // Transform reminders to FullCalendar event format and add holidays
  const calendarEvents = useMemo(() => {
    const events = [];

    // Add reminder events
    if (reminders) {
      const reminderEvents = reminders.map((reminder: ExtendedReminder) => {
        // FIXED: For Monthly Checkup reminders, use the actual checkup_date from linked document
        // instead of the reminder due_date to fix date mismatches
        let eventDate = toDate(reminder.due_date); // Default to reminder due_date

        // For Monthly Checkup reminders, check if we have a linked checkup document with the correct date
        if (
          (reminder.reminder_type === "MonthlyCheckup" ||
            reminder.reminder_type?.toLowerCase().includes("monthly")) &&
          reminder.linkedObject?.checkup_date
        ) {
          // Use the checkup_date from the linked monthly checkup document
          eventDate = reminder.linkedObject.checkup_date.toDate
            ? reminder.linkedObject.checkup_date.toDate()
            : new Date(reminder.linkedObject.checkup_date);

          console.log(`📅 Using checkup_date for calendar display:`, {
            reminderId: reminder.id,
            reminderDueDate: toDate(reminder.due_date),
            checkupDate: eventDate,
            difference:
              Math.abs(
                eventDate.getTime() - toDate(reminder.due_date).getTime()
              ) /
              (1000 * 60 * 60 * 24),
          });
        }

        return {
          title: formatReminderType(reminder.reminder_type),
          start: eventDate, // Use the corrected date
          allDay: true,
          extendedProps: { ...reminder, eventType: "reminder" },
          className: `reminder-type-${reminder.reminder_type
            ?.toLowerCase()
            ?.replace(/\s+/g, "-")}`,
        };
      });
      events.push(...reminderEvents);
    }

    // Add holiday events from Firestore with distinct styling based on type and source
    if (holidays && holidays.length > 0) {
      const holidayEvents = holidays.map((holiday) => {
        // Get the appropriate color for this holiday type
        const holidayColor = getHolidayColor(holiday);

        // Determine the badge text and icon based on source and type
        let badgeText = "🇵🇭 Holiday";
        let className = "holiday-national";

        // National holidays (Philippine)
        if (holiday.source === "philippine" || holiday.scope === "national") {
          if (holiday.type === "regular") {
            badgeText = "🇵🇭 National";
            className = "holiday-national-regular";
          } else if (holiday.type === "special_non_working") {
            badgeText = "🇵🇭 Special";
            className = "holiday-national-special";
          } else if (holiday.type === "special_working") {
            badgeText = "🇵🇭 Working";
            className = "holiday-national-working";
          }
        }
        // Regional holidays
        else if (
          holiday.source === "regional" ||
          holiday.scope === "regional"
        ) {
          if (holiday.type === "regular") {
            badgeText = "🏛️ Regional";
            className = "holiday-regional-regular";
          } else if (holiday.type === "special_non_working") {
            badgeText = "🏛️ Regional Special";
            className = "holiday-regional-special";
          } else if (holiday.type === "special_working") {
            badgeText = "🏛️ Regional Working";
            className = "holiday-regional-working";
          } else {
            badgeText = "🏛️ Regional";
            className = "holiday-regional";
          }
        }
        // Local holidays
        else if (holiday.source === "local" || holiday.scope === "local") {
          if (holiday.type === "regular") {
            badgeText = "🏢 Local";
            className = "holiday-local-regular";
          } else if (holiday.type === "special_non_working") {
            badgeText = "🏢 Local Special";
            className = "holiday-local-special";
          } else if (holiday.type === "special_working") {
            badgeText = "🏢 Local Working";
            className = "holiday-local-working";
          } else {
            badgeText = "🏢 Local";
            className = "holiday-local";
          }
        }
        // Custom holidays
        else if (holiday.source === "custom" || holiday.type === "custom") {
          badgeText = "📅 Custom";
          className = "holiday-custom";
        }

        return {
          title: `${badgeText}: ${holiday.name}`,
          start: holiday.date,
          allDay: true,
          extendedProps: {
            eventType: "holiday",
            holidayName: holiday.name,
            holiday: holiday,
            source: holiday.source,
            type: holiday.type,
            scope: holiday.scope,
          },
          className: className,
          backgroundColor: holidayColor,
          borderColor: holidayColor,
          textColor: "#ffffff",
          display: "auto",
        };
      });
      events.push(...holidayEvents);
    }

    return events;
  }, [reminders, holidays]);

  return { calendarEvents, isLoadingHolidays };
}
