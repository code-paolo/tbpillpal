# Patient Monitoring System

A comprehensive system for monitoring TB patients during their treatment journey. This module helps healthcare workers identify high-risk patients, track adherence, and intervene proactively to improve treatment outcomes.

## Features

- **Monitoring Dashboard**: View high-risk patients, recent alerts, and upcoming interventions
- **Risk Assessment**: Evaluate patient risk levels based on adherence, clinical status, and other factors
- **Alert Management**: Receive, view, and resolve alerts for critical events
- **Intervention Planning**: Schedule and track interventions for at-risk patients

## Installation

The Patient Monitoring System is integrated with the main application and doesn't require separate installation.

## Usage

### 1. Main Monitoring Dashboard

```tsx
import { MonitoringDashboard } from "@/features/patient-monitoring";

export default function HealthcareWorkerDashboard() {
  return (
    <div>
      <h1>Dashboard</h1>
      <MonitoringDashboard />
    </div>
  );
}
```

### 2. Risk Assessment Form

```tsx
import { useState } from "react";
import {
  PatientRiskAssessmentForm,
  PatientRiskAssessmentView,
} from "@/features/patient-monitoring";
import { PatientRiskAssessment } from "@/features/patient-monitoring/patient-monitoring-types";

export default function PatientDetailPage({ patientId, tbCode }) {
  const [currentAssessment, setCurrentAssessment] =
    useState<PatientRiskAssessment | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Handle assessment completion
  const handleAssessmentComplete = (assessment: PatientRiskAssessment) => {
    setCurrentAssessment(assessment);
    setShowForm(false);
  };

  return (
    <div>
      <h1>Patient Details</h1>

      {/* Display current assessment or button to create new one */}
      {currentAssessment ? (
        <div>
          <PatientRiskAssessmentView assessment={currentAssessment} />
          <button onClick={() => setShowForm(true)}>
            Update Risk Assessment
          </button>
        </div>
      ) : (
        <button onClick={() => setShowForm(true)}>
          Create Risk Assessment
        </button>
      )}

      {/* Show form when needed */}
      {showForm && (
        <PatientRiskAssessmentForm
          patientId={patientId}
          tbCode={tbCode}
          currentAssessment={currentAssessment}
          onAssessmentComplete={handleAssessmentComplete}
        />
      )}
    </div>
  );
}
```

### 3. Alert Dialog

```tsx
import { useState } from "react";
import { MonitoringAlertDialog } from "@/features/patient-monitoring";
import { monitoringService } from "@/features/patient-monitoring";
import { MonitoringAlert } from "@/features/patient-monitoring/patient-monitoring-types";

export default function AlertsPage() {
  const [selectedAlert, setSelectedAlert] = useState<MonitoringAlert | null>(
    null
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);

  // Load alerts data
  const loadAlerts = async () => {
    const alertsData = await monitoringService.getRecentAlerts();
    setAlerts(alertsData);
  };

  // Handle alert click
  const handleAlertClick = (alert: MonitoringAlert) => {
    setSelectedAlert(alert);
    setDialogOpen(true);
  };

  // Handle alert resolution
  const handleAlertResolved = (alert: MonitoringAlert) => {
    // Refresh alerts after resolution
    loadAlerts();
  };

  return (
    <div>
      <h1>Alerts</h1>

      {/* List of alerts */}
      <div className="space-y-4">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className="p-4 border rounded cursor-pointer"
            onClick={() => handleAlertClick(alert)}
          >
            <h3>{alert.alert_type}</h3>
            <p>TB Code: {alert.tb_code}</p>
            <p>Status: {alert.status}</p>
          </div>
        ))}
      </div>

      {/* Alert dialog */}
      <MonitoringAlertDialog
        alert={selectedAlert}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onAlertResolved={handleAlertResolved}
      />
    </div>
  );
}
```

### 4. Programmatic Usage with Service

```tsx
import { useEffect, useState } from "react";
import { monitoringService } from "@/features/patient-monitoring";
import { RiskLevel } from "@/features/patient-monitoring/patient-monitoring-types";

// Example: Component that shows critical patients count
export function CriticalPatientsWidget() {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const stats = await monitoringService.getMonitoringStatistics();
        setCount(stats.patients_by_risk.critical);
      } catch (error) {
        console.error("Error loading critical patients count:", error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-4 bg-red-50 border border-red-200 rounded-md">
      <h3>Critical Patients</h3>
      <p className="text-2xl font-bold text-red-600">{count}</p>
    </div>
  );
}

// Example: Create an alert programmatically
export async function reportMissedDose(patientId: string, tbCode: string) {
  try {
    await monitoringService.createAlert({
      patient_ref: doc(db, "patients", patientId),
      patient_id: patientId,
      tb_code: tbCode,
      alert_type: "missed_dose",
      risk_level: "high",
      details: "Patient missed a critical medication dose",
      status: "open",
      created_at: new Date(),
    });

    return true;
  } catch (error) {
    console.error("Error reporting missed dose:", error);
    return false;
  }
}
```

## Customization

The monitoring system can be customized by modifying the risk assessment algorithms, alert thresholds, or dashboard visualization components.

## API Reference

### Components

- `MonitoringDashboard`: Main dashboard component for patient monitoring
- `PatientRiskAssessmentForm`: Form for creating/updating risk assessments
- `PatientRiskAssessmentView`: Read-only view of a risk assessment
- `MonitoringAlertDialog`: Dialog for viewing and resolving alerts

### Service Methods

- `getDashboardData(filters?)`: Get dashboard data with optional filters
- `getMonitoringStatistics()`: Get monitoring statistics
- `getHighPriorityPatients(filters?)`: Get high-priority patients
- `getRecentAlerts(filters?)`: Get recent alerts
- `getUpcomingInterventions(filters?)`: Get upcoming interventions
- `createAlert(data)`: Create a new alert
- `resolveAlert(id, status, notes)`: Resolve or update an alert
- `createOrUpdateRiskAssessment(data)`: Create or update a risk assessment
- `createIntervention(data)`: Create a new intervention

## Types

See `patient-monitoring-types.ts` for detailed type definitions.
