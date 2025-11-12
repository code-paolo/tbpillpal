# TB Treatment Reminders Feature

This feature manages reminders for TB patients including medication reminders, monthly checkups, and other reminders related to the treatment process.

## Folder Structure

```
reminders/
├── components/           # UI components
│   ├── reminder-list.tsx
│   ├── reminder-calendar.tsx
│   ├── reminder-form.tsx
│   ├── reminder-card.tsx
│   └── reminder-detail-dialog.tsx
│
├── hooks/                # Custom hooks
│   ├── use-reminders.ts
│   ├── use-reminders-rbac.ts
│   ├── use-reminder-actions.ts
│   └── use-reminder-data.ts
│
├── pages/                # Page components
│   ├── reminders-page.tsx
│   └── patient-reminder-calendar-page.tsx
│
├── index.ts              # Main exports
├── reminders-page.tsx    # Main reminders page
├── patients-selection-page.tsx  # Patient selection page
├── reminders-hooks.ts    # Helper hook utilities
├── reminder-service.ts   # Main service for reminders
├── reminder-service-rbac.ts  # RBAC service for reminders
├── reminder-generator.ts # Utility to generate different reminders
└── reminders-types.ts    # Type definitions
```

## Usage

### Creating a reminder

```typescript
import { reminderService, reminderGenerator } from "@/features/reminders";

// Create a medication reminder
const reminderData = reminderGenerator.medicationReminder(
  patientRef,
  tbCode,
  "Rifampicin",
  dueDate
);

const reminder = await reminderService.createReminder(reminderData);
```

### Getting reminders

```typescript
import { useReminders } from "@/features/reminders";

function PatientRemindersList({ tbCode }) {
  const { data: reminders, isLoading } =
    useReminders().getPendingReminders(tbCode);

  // Use reminders data
}
```

### Role-based access

```typescript
import { useRemindersRBAC } from "@/features/reminders";

function SecurityAwareComponent({ tbCode }) {
  const { data: reminders } =
    useRemindersRBAC().getPendingRemindersByTbCode(tbCode);

  // This will automatically check permissions based on user role
}
```

## Reminder Service

The `ReminderService` class provides methods for:

- Creating reminders
- Updating reminders
- Deleting reminders
- Fetching reminders (by patient, ID, status, etc.)
- Scheduling different types of reminders (medication, checkups)

## Routes

The reminders feature has the following routes:

- `/reminders` - Shows patient selection page
- `/reminders/patient/:patientId` - Shows reminders for a specific patient
- `/reminders/create` - Create a new reminder
- `/reminders/edit/:id` - Edit an existing reminder

## Deprecated Files

The following files are being phased out and should not be used for new code:

- `reminder-service.ts` (root level) - Use `services/reminder-service.ts` instead
- `reminder-service-rbac.ts` - Will be integrated into the main service
- `reminders-hooks.ts` - Use `hooks/use-reminders.ts` instead

## Types

The main `Reminder` type is exported from the index file:

```typescript
interface Reminder {
  id: string;
  patient_ref: DocumentReference;
  tb_code: string;
  reminder_type: string;
  linked_table?: string;
  linked_id?: string;
  due_date: Timestamp;
  status: string;
  notes?: string;
  created_at?: Timestamp | FieldValue;
  updated_at?: Timestamp | FieldValue;
  sent_at?: Timestamp | FieldValue;
  acknowledged_at?: Timestamp | FieldValue;
}
```
