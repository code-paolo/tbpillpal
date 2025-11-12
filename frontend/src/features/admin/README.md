# Holiday Management System

A comprehensive holiday management system for the admin panel that integrates with the existing `@/utils/philippine-holidays.ts` utility and allows managing custom holidays through Firestore.

## Overview

This system combines:

- **Philippine Holidays**: Uses the existing `@/utils/philippine-holidays.ts` utility for all official Philippine holidays
- **Custom Holidays**: Allows adding, editing, and managing custom holidays stored in Firestore
- **Enhanced Business Logic**: Provides enhanced utilities that consider both Philippine and custom holidays

## Components

### HolidayManagementPage

The main admin page that provides a comprehensive interface for managing holidays.

**Features:**

- Interactive FullCalendar with clickable dates and events
- Search and filtering (by type, source, year)
- Statistics dashboard showing holiday counts
- Color-coded holidays (Red: regular, Blue: special, Green: custom)
- Year navigation dropdown
- Modal dialogs for add/edit operations

**Usage:**

```tsx
import { HolidayManagementPage } from "@/features/admin/pages";

// Use in your admin routes
<Route path="/admin/holidays" element={<HolidayManagementPage />} />;
```

### HolidayForm

A form component for adding and editing holidays with validation.

**Props:**

```tsx
interface HolidayFormProps {
  holiday?: Holiday;
  onSubmit: (data: HolidayFormData) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}
```

**Usage:**

```tsx
import { HolidayForm } from "@/features/admin/components/holiday-form";

<HolidayForm
  holiday={selectedHoliday}
  onSubmit={handleSubmit}
  onCancel={handleCancel}
  isSubmitting={isSubmitting}
/>;
```

### HolidayList

A table component that displays holidays with sorting and actions.

**Props:**

```tsx
interface HolidayListProps {
  holidays: Holiday[];
  onEdit: (holiday: Holiday) => void;
  onDelete: (holidayId: string) => void;
  isLoading?: boolean;
}
```

**Usage:**

```tsx
import { HolidayList } from "@/features/admin/components/holiday-list";

<HolidayList
  holidays={holidays}
  onEdit={handleEdit}
  onDelete={handleDelete}
  isLoading={isLoading}
/>;
```

## Services

### HolidayService

The main service class that handles all holiday-related operations and integrates with the existing Philippine holidays utility.

**Key Methods:**

```tsx
// Get all holidays (custom holidays from Firestore)
const holidays = await holidayService.getAllHolidays();

// Get holidays for a specific year (custom holidays only)
const yearHolidays = await holidayService.getHolidaysByYear(2024);

// Add a custom holiday
const holidayId = await holidayService.addHoliday({
  name: "Company Anniversary",
  date: new Date("2024-03-15"),
  type: "custom",
  description: "A custom holiday for our facility",
  is_recurring: true,
});

// Check if a date is a holiday (combines Philippine + custom)
const { isHoliday, holidayName, source } = await holidayService.isDateHoliday(
  new Date()
);

// Get calendar holidays (combines Philippine + custom for display)
const calendarHolidays = await holidayService.getCalendarHolidays(2024);

// Enhanced business day checking (includes custom holidays)
const isBusinessDay = !(await holidayService.isHolidayOrWeekendEnhanced(
  new Date()
));

// Enhanced business day adjustment (considers custom holidays)
const nextBusinessDay = await holidayService.adjustToBusinessDayEnhanced(
  new Date()
);
```

## Enhanced Utilities

The `@/utils/enhanced-philippine-holidays.ts` provides enhanced versions of the original Philippine holidays utilities that also consider custom holidays from Firestore.

**Usage:**

```tsx
import {
  isHolidayOrWeekendEnhanced,
  getHolidayNameForDateEnhanced,
  adjustToBusinessDayEnhanced,
  getAllHolidaysForYear,
} from "@/utils/enhanced-philippine-holidays";

// Enhanced holiday checking (includes custom holidays)
const isHoliday = await isHolidayOrWeekendEnhanced(new Date());

// Enhanced holiday name retrieval (includes custom holidays)
const holidayName = await getHolidayNameForDateEnhanced(new Date());

// Enhanced business day adjustment (considers custom holidays)
const businessDay = await adjustToBusinessDayEnhanced(new Date());

// Get all holidays for a year (Philippine + custom)
const allHolidays = await getAllHolidaysForYear(2024);

// Get detailed holiday information
const holidayDetails = await getHolidayDetailsForDate(new Date());
```

**Fallback Behavior:**
All enhanced utilities fall back to the original Philippine holidays utility if Firestore is unavailable, ensuring the system remains functional offline.

## Data Structures

### Holiday Interface

```tsx
interface Holiday {
  id?: string;
  name: string;
  date: Date;
  type: "regular" | "special" | "custom";
  description?: string;
  is_recurring: boolean;
  created_at?: Timestamp;
  updated_at?: Timestamp;
  created_by?: string;
}
```

### HolidayFormData Interface

```tsx
interface HolidayFormData {
  name: string;
  date: Date;
  type: "regular" | "special" | "custom";
  description?: string;
  is_recurring: boolean;
}
```

## Firestore Schema

### Collection: `holidays`

```tsx
{
  name: string;           // Holiday name
  date: Timestamp;        // Holiday date
  type: "custom";         // Always "custom" for Firestore holidays
  description?: string;   // Optional description
  is_recurring: boolean;  // Whether it repeats yearly
  created_at: Timestamp;  // Creation timestamp
  updated_at: Timestamp;  // Last update timestamp
  created_by?: string;    // Optional creator ID
}
```

## Integration with FullCalendar

The system integrates seamlessly with FullCalendar for visual holiday management:

```tsx
// Add holiday events to your calendar
const holidayEvents = holidays.map((holiday) => ({
  id: `holiday-${holiday.id}`,
  title: holiday.name,
  date: holiday.date,
  allDay: true,
  backgroundColor: getHolidayColor(holiday.type),
  borderColor: getHolidayColor(holiday.type),
  extendedProps: {
    eventType: "holiday",
    holidayName: holiday.name,
  },
}));
```

## Color Coding System

- **Red (#ef4444)**: Regular holidays (Philippine regular holidays)
- **Blue (#3b82f6)**: Special non-working holidays (Philippine special holidays)
- **Green (#10b981)**: Custom holidays (Firestore custom holidays)

## Philippine Holidays Integration

The system uses the existing `@/utils/philippine-holidays.ts` utility for all Philippine holidays:

- **Regular Holidays**: New Year's Day, Araw ng Kagitingan, Maundy Thursday, Good Friday, Labor Day, Independence Day, National Heroes Day, Bonifacio Day, Christmas Day, Rizal Day
- **Special Non-Working Holidays**: Chinese New Year, EDSA People Power Revolution Anniversary, Black Saturday, Ninoy Aquino Day, All Saints' Day, Feast of the Immaculate Conception, Christmas Eve, New Year's Eve

The system automatically:

- Calculates National Heroes Day (Last Monday of August)
- Handles all fixed-date holidays
- Provides proper business day calculations
- Maintains backward compatibility with existing code

## Setup Instructions

1. **Install Dependencies**: Ensure you have the required dependencies installed
2. **Firestore Setup**: Make sure the `holidays` collection is properly configured in Firestore
3. **Import Components**: Import the components and services as needed
4. **Add Routes**: Add the holiday management route to your admin router

```tsx
// In your router configuration
<Route path="/admin/holidays" element={<HolidayManagementPage />} />
```

## Error Handling

The system includes comprehensive error handling:

- Firestore connection errors fall back to Philippine holidays only
- Form validation with user-friendly error messages
- Loading states for all async operations
- Graceful degradation when services are unavailable

## Performance Considerations

- Holidays are cached where possible
- Firestore queries are optimized with proper indexing
- Enhanced utilities include fallback mechanisms
- Calendar events are efficiently rendered with proper memoization
