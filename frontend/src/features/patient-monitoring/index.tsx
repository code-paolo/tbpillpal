import { MonitoringDashboard } from "./components/monitoring-dashboard";
import {
  PatientRiskAssessmentForm,
  PatientRiskAssessmentView,
} from "./components/patient-risk-assessment";
import { MonitoringAlertDialog } from "./components/monitoring-alert-dialog";
import { monitoringService } from "./services/monitoring-service";
import { automatedMonitoringService } from "./services/automated-monitoring-service";
import * as MonitoringTypes from "./patient-monitoring-types";

// Export components
export {
  MonitoringDashboard,
  PatientRiskAssessmentForm,
  PatientRiskAssessmentView,
  MonitoringAlertDialog,
};

// Export services
export { monitoringService, automatedMonitoringService };

// Export types
export { MonitoringTypes };

/**
 * Patient Monitoring System
 *
 * A comprehensive system for monitoring TB patients during their treatment journey.
 * This module provides:
 *
 * 1. Dashboard for healthcare workers to monitor high-risk patients
 * 2. Risk assessment tools to identify patients needing attention
 * 3. Alerts for critical events (missed doses, adverse reactions, etc.)
 * 4. Intervention planning and tracking
 * 5. Automated monitoring through the automatedMonitoringService
 *
 * Integration Guide:
 *
 * 1. Use MonitoringDashboard as the main entry point for healthcare workers
 * 2. Use PatientRiskAssessmentForm within patient detail pages
 * 3. Use MonitoringAlertDialog to display and resolve alerts
 * 4. Use monitoringService to interact with the monitoring system programmatically
 * 5. Initialize automatedMonitoringService in app startup to enable automated monitoring
 */

// Initialize automated monitoring (uncomment in production)
// if (process.env.NODE_ENV === 'production') {
//   automatedMonitoringService.initialize();
// }

// Default export for lazy loading
export default MonitoringDashboard;
