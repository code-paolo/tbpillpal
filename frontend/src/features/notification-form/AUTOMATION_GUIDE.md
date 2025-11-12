# TB Notification Form Automation Guide

This guide explains how the TB Notification automation system works and how to integrate it with other components of the TB treatment companion system.

## Overview

The TB Notification automation system automatically creates and updates TB notification forms based on specific trigger events such as:

- TB diagnosis confirmations
- Treatment initiations
- Detection of drug-resistant TB
- Changes in TB case classification
- Patient transfers between facilities
- Treatment outcomes
- Monthly TB case reporting

This automation ensures compliance with regulations requiring TB case notification while reducing manual data entry for healthcare workers.

## Key Components

1. **TB Notification Service**: Core service handling CRUD operations for TB notification forms
2. **TB Notification Automation**: Functions that create notifications based on trigger events
3. **Integration Services**: Connectors between trigger events and the automation system

## How to Use the Automation

### For TB Diagnosis (Lab Results)

The system automatically creates TB notifications when a positive TB lab result is detected:

```typescript
// Lab result service automatically triggers notifications
const labResultId = await labResultService.createLabResult({
  patient_ref: patientRef,
  tb_code: "TB-12345",
  test_type: "GeneXpert",
  result: "MTB DETECTED, RIF Resistance NOT DETECTED",
  test_date: new Date(),
  tested_by: healthcareWorkerId,
});

// No need to manually create TB notification - it's handled automatically!
```

### For Treatment Initiation

When creating a new treatment plan, the system automatically creates or updates TB notifications:

```typescript
// Use the treatment integration helper
import { handleNewTreatmentPlan } from "@/features/treatment-plan/services/treatment-integration";

// After creating a treatment plan, trigger notification
await handleNewTreatmentPlan(patientId, tbCode, {
  planId: newTreatmentPlanId,
  startDate: startDate,
  regimen: "2HRZE/4HR",
  facilityName: "City General Hospital",
  city: "Metro City",
  province: "Central Province",
  healthcareWorkerId: currentUser.id,
});
```

### For Recording Treatment Outcomes

```typescript
import { handleTreatmentOutcome } from "@/features/treatment-plan/services/treatment-integration";

// When treatment is completed
await handleTreatmentOutcome(patientId, tbCode, {
  outcome: "cured",
  outcomeDate: new Date(),
  remarks:
    "Patient completed full course of treatment with negative sputum test",
  healthcareWorkerId: currentUser.id,
});
```

### For Patient Transfers

```typescript
import { handlePatientTransfer } from "@/features/treatment-plan/services/treatment-integration";

// When transferring a patient
await handlePatientTransfer(patientId, tbCode, {
  transferDate: new Date(),
  fromFacility: "City General Hospital",
  toFacility: "Provincial TB Center",
  reasonForTransfer: "Referred for specialized care",
  treatmentStatus: "Ongoing, 2 months completed",
  healthcareWorkerId: currentUser.id,
  city: "Provincial City",
  province: "Eastern Province",
});
```

### For Drug-Resistant TB Detection

The system automatically creates DR-TB notifications when rifampicin resistance is detected:

```typescript
// This happens automatically when a GeneXpert result
// with rifampicin resistance is entered
```

### For Manual Trigger (when needed)

You can also manually trigger notifications if needed:

```typescript
import { tbNotificationAutomation } from "@/features/notification-form/services/tb-notification-service";

// Manually trigger for diagnosis
await tbNotificationAutomation.triggerFromPositiveLabResult(patientId, tbCode, {
  resultId: labResultId,
  testType: "Culture",
  result: "MTB Positive",
  testDate: new Date(),
  testedBy: healthcareWorkerId,
});
```

## Monthly Reporting

To set up automatic monthly TB report generation:

```typescript
import { tbNotificationAutomation } from "@/features/notification-form/services/tb-notification-service";

// Schedule monthly reports
const cancelSchedule = tbNotificationAutomation.scheduleMonthlyReports(
  {
    name: "City General Hospital TB Unit",
    city: "Metro City",
    province: "Central Province",
  },
  adminUserId
);

// Later, if needed:
cancelSchedule(); // Cancels the scheduled reports
```

## Technical Details

### Data Flow

1. **Trigger Event** → Lab result/Treatment plan/etc. is created or updated
2. **Event Detection** → The service detects the relevant change
3. **Notification Creation** → TB notification is automatically created/updated
4. **Timeline Entry** → Event is recorded in patient timeline
5. **Status Update** → Related records are updated with notification status

### Schema Extensions

The TB notification form schema has been extended with:

- `notification_reason`: Indicates trigger type (new_diagnosis, update_treatment, final_outcome)
- `workflow_status`: Tracks the notification's progress (notified, acknowledged, completed)

## Best Practices

1. **Let Automation Work**: Avoid manually creating TB notifications unless absolutely necessary.
2. **Verify Notifications**: After trigger events, the system will handle notifications, but it's good practice to verify that notifications were created.
3. **Update Patient Data**: Ensure patient information is complete before trigger events to ensure accurate notifications.
4. **Handle Errors**: The automation system logs errors but continues operation. Check logs if notifications aren't being created.

---

## Implementation Notes for Developers

The TB notification automation system uses a loosely-coupled architecture where:

1. Each service (lab results, treatment plans, etc.) calls the appropriate automation function when relevant events occur
2. The automation functions handle the creation and updating of TB notifications
3. The TB notification service manages the actual data storage and retrieval

To add a new trigger event:

1. Add a new automation function in `tb-notification-service.ts`
2. Create an integration function in the relevant service
3. Call the integration function at the appropriate time

Refer to the existing code in `lab-result-service.ts` and `treatment-integration.ts` for examples.
