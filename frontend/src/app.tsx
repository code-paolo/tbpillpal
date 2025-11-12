import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CustomToastProvider } from "@/contexts/custom-toast-context";
import { Toaster } from "@/components/ui/toaster";
import ErrorBoundary from "@/components/error-boundary";
import React, { useEffect, useState, Suspense } from "react";
import { AuthProvider, useAuth } from "./features/auth/auth-provider";
import { MenuProvider } from "./features/menu/menu-provider";
import { WorkflowProvider } from "./features/workflow/workflow-context";
import { medicationNotificationHandler } from "./features/notifications/medication-notification-handler";
import { initializeMedicationReminders } from "./features/medication-intake/medication-reminder-client-service";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";
import { LoginPage } from "./features/auth/login-page";
import { PageLoading } from "./components/ui/page-loading";
import { DashboardLayout } from "./components/layout/dashboard-layout";
import { ErrorPage } from "./components/ui/error-page";
import config from "./lib/config";
import { PatientNewPage } from "./features/patient/patient-new-page";
import { DeceasedRecordsPage } from "./features/deceased-records/pages/deceased-records-page";
import { DeceasedRecordDetail } from "./features/deceased-records/pages/deceased-record-detail";

// Lazy load page components, ensuring correct handling for named exports
const DashboardPage = React.lazy(() =>
  import("./features/dashboard/dashboard-page").then((module) => ({
    default: module.DashboardPage,
  }))
);
const PatientTimelinePage = React.lazy(() =>
  import("./features/patient-timeline/patient-timeline-page").then(
    (module) => ({ default: module.PatientTimelinePage })
  )
);
const PatientPage = React.lazy(() => import("./features/patient/patient-page"));
const PatientDetailPage = React.lazy(() =>
  import("./features/patient/patient-detail-page").then((module) => ({
    default: module.PatientDetailPage,
  }))
);
const RemindersPage = React.lazy(() =>
  import("./features/reminders").then((module) => ({
    default: module.RemindersPage,
  }))
);
const NotificationsPage = React.lazy(() =>
  import("./features/notifications/notifications-page").then((module) => ({
    default: module.NotificationsPage,
  }))
);
const TbProgramDashboard = React.lazy(() =>
  import("./features/dashboard/components/tb-program-dashboard").then(
    (module) => ({ default: module.TbProgramDashboard })
  )
);
const RecoveryJourneyPage = React.lazy(() =>
  import("./features/recovery-journey/recovery-journey-page").then(
    (module) => ({ default: module.RecoveryJourneyPage })
  )
);
const RecoveryJourneyEditPage = React.lazy(() =>
  import("./features/recovery-journey/pages/recovery-journey-edit-page").then(
    (module) => ({ default: module.RecoveryJourneyEditPage })
  )
);
const PatientProgressPage = React.lazy(() =>
  import("./features/patient-progress").then((module) => ({
    default: module.PatientProgressPage,
  }))
);
const TreatmentProgressPage = React.lazy(() =>
  import("./features/treatment-progress/treatment-progress-page").then(
    (module) => ({ default: module.TreatmentProgressPage })
  )
);
const TreatmentProgressDebug = React.lazy(() =>
  import("./features/treatment-progress/treatment-progress-debug").then(
    (module) => ({ default: module.TreatmentProgressDebug })
  )
);
const MonitoringDashboard = React.lazy(() =>
  import("./features/patient-monitoring").then((module) => ({
    default: module.MonitoringDashboard,
  }))
);

const TbMasterlistListPage = React.lazy(() =>
  import(
    "./features/presumptive-tb-masterlist/pages/tb-masterlist-list-page"
  ).then((module) => ({ default: module.TbMasterlistListPage }))
);
const TbMasterlistCreatePage = React.lazy(() =>
  import(
    "./features/presumptive-tb-masterlist/pages/tb-masterlist-create-page"
  ).then((module) => ({ default: module.TbMasterlistCreatePage }))
);
const TbMasterlistViewPage = React.lazy(() =>
  import(
    "./features/presumptive-tb-masterlist/pages/tb-masterlist-view-page"
  ).then((module) => ({ default: module.TbMasterlistViewPage }))
);
const TbMasterlistEditPage = React.lazy(() =>
  import(
    "./features/presumptive-tb-masterlist/pages/tb-masterlist-edit-page"
  ).then((module) => ({ default: module.TbMasterlistEditPage }))
);

const TbNotificationFormPage = React.lazy(() =>
  import("./features/notification-form/tb-notification-form-page").then(
    (module) => ({ default: module.TbNotificationFormPage })
  )
);
const TbNotificationListPage = React.lazy(() =>
  import("./features/notification-form/tb-notification-list-page").then(
    (module) => ({ default: module.TbNotificationListPage })
  )
);
const TbNotificationFormWrapper = React.lazy(() =>
  import(
    "./features/notification-form/components/tb-notification-form-wrapper"
  ).then((module) => ({ default: module.TbNotificationFormWrapper }))
);

const TbRegisterListPage = React.lazy(() =>
  import(
    "./features/drug-susceptible-tb-register/pages/tb-register-list-page"
  ).then((module) => ({ default: module.TbRegisterListPage }))
);
const DrugSusceptibleTbRegisterPage = React.lazy(() =>
  import(
    "./features/drug-susceptible-tb-register/drug-susceptible-tb-register-page"
  ).then((module) => ({ default: module.DrugSusceptibleTbRegisterPage }))
);

const TreatmentPlanListPage = React.lazy(() =>
  import("./features/treatment-plan/treatment-plan-list-page").then(
    (module) => ({ default: module.default })
  )
); // Assuming TreatmentPlanListPage might be a default export from an index.ts
const TreatmentPlanPage = React.lazy(() =>
  import("./features/treatment-plan/treatment-plan-page").then((module) => ({
    default: module.TreatmentPlanPage,
  }))
);
const TreatmentPlanViewPage = React.lazy(() =>
  import("./features/treatment-plan/treatment-plan-view-page").then(
    (module) => ({ default: module.default })
  )
); // Assuming TreatmentPlanViewPage might be a default export from an index.ts

const LabResultsPage = React.lazy(() =>
  import("./features/lab-results/lab-results-page").then((module) => ({
    default: module.LabResultsPage,
  }))
);
const PrintableLabResult = React.lazy(() =>
  import("./features/lab-results/pages/printable-lab-result").then(
    (module) => ({ default: module.default })
  )
);

const ScreeningPage = React.lazy(() =>
  import("./features/screening/screening-page").then((module) => ({
    default: module.ScreeningPage,
  }))
);
const ScreeningListPage = React.lazy(() =>
  import("./features/screening/screening-list-page").then((module) => ({
    default: module.ScreeningListPage,
  }))
);
const ScreeningEditPage = React.lazy(() =>
  import("./features/screening/screening-edit-page").then((module) => ({
    default: module.ScreeningEditPage,
  }))
);

const MedicationIntakePage = React.lazy(() =>
  import("./features/medication-intake/medication-intake-page").then(
    (module) => ({ default: module.MedicationIntakePage })
  )
);
const MedicationIntakeDetail = React.lazy(() =>
  import("./features/medication-intake/medication-intake-detail").then(
    (module) => ({ default: module.MedicationIntakeDetail })
  )
);

const PatientSelectionPage = React.lazy(() =>
  import("./features/reminders/patients-selection-page").then((module) => ({
    default: module.PatientSelectionPage,
  }))
);

const AdverseReactionsPage = React.lazy(() =>
  import("./features/adverse-reactions/adverse-reactions-page").then(
    (module) => ({ default: module.AdverseReactionsPage })
  )
);
const AdverseReactionEditPage = React.lazy(() =>
  import("./features/adverse-reactions/adverse-reaction-edit-page").then(
    (module) => ({ default: module.AdverseReactionEditPage })
  )
);

const CureTestPage = React.lazy(() =>
  import("./features/workflow/cure-test-page").then((module) => ({
    default: module.CureTestPage,
  }))
);

const TreatmentPlanPatientDebug = React.lazy(() =>
  import("./components/patient/treatment-plan-patient-debug").then(
    (module) => ({ default: module.TreatmentPlanPatientDebug })
  )
);

const MonthlyCheckupsPage = React.lazy(() =>
  import("./features/monthly-checkups/monthly-checkups-page").then(
    (module) => ({ default: module.MonthlyCheckupsPage })
  )
);

const AutomationDebugView = React.lazy(() =>
  import("./features/workflow/automation-debug-view").then((module) => ({
    default: module.AutomationDebugView,
  }))
);
const WeightBasedDosingPage = React.lazy(() =>
  import("./features/medications").then((module) => ({
    default: module.WeightBasedDosingPage,
  }))
);
const SettingsPage = React.lazy(() =>
  import("./features/settings/settings-page").then((module) => ({
    default: module.SettingsPage,
  }))
);
const ProfilePage = React.lazy(() =>
  import("./features/profile/profile-page").then((module) => ({
    default: module.ProfilePage,
  }))
);

// Add RankManagementPage import
const RankManagementPage = React.lazy(() =>
  import("./features/rank/pages/RankManagementPage").then((module) => ({
    default: module.RankManagementPage,
  }))
);

// Add admin page imports
const UserCreationPage = React.lazy(() =>
  import("./features/admin/pages/user-creation-page").then((module) => ({
    default: module.UserCreationPage,
  }))
);

const UserEditPage = React.lazy(() =>
  import("./features/admin/pages/user-edit-page").then((module) => ({
    default: module.UserEditPage,
  }))
);

const FacilityManagement = React.lazy(() =>
  import("./features/admin/components/facility-management").then((module) => ({
    default: module.FacilityManagement,
  }))
);

const HolidayManagementPage = React.lazy(() =>
  import("./features/admin/pages/holiday-management-page").then((module) => ({
    default: module.HolidayManagementPage,
  }))
);

const PatientAdherenceMonitoringPage = React.lazy(() =>
  import(
    "./features/adherence-monitoring/pages/PatientAdherenceMonitoringPage"
  ).then((module) => ({
    default: module.default, // Assuming PatientAdherenceMonitoringPage is a default export
  }))
);

// Use tb-program-dashboard for analytics/reports
const AnalyticsComponent = React.lazy(() =>
  import("./features/dashboard/components/tb-program-dashboard").then(
    (module) => ({
      default: module.TbProgramDashboard,
    })
  )
);

const UserManagementPage = React.lazy(() =>
  import("./features/user/pages/user-management-page").then((module) => ({
    default: module.UserManagementPage,
  }))
);

const TreatmentCompletionTestPage = React.lazy(() =>
  import("./pages/treatment-completion-test").then((module) => ({
    default: module.default,
  }))
);

// Patient Referral components
const ReferPatientPage = React.lazy(() =>
  import("./features/referral/refer-page").then((module) => ({
    default: module.ReferPatientPage,
  }))
);

const ReferralsList = React.lazy(() =>
  import("./features/referral/referrals-list").then((module) => ({
    default: module.ReferralsList,
  }))
);

const ReferralView = React.lazy(() =>
  import("./features/referral/referral-view").then((module) => ({
    default: module.ReferralView,
  }))
);

const ReferralEdit = React.lazy(() =>
  import("./features/referral/referral-edit").then((module) => ({
    default: module.ReferralEdit,
  }))
);

// Legal Documents page
const LegalDocumentsPage = React.lazy(() =>
  import("./pages/legal-documents").then((module) => ({
    default: module.LegalDocumentsPage,
  }))
);

// Treatment Plan Error Boundary Component
class TreatmentPlanErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null; errorInfo: React.ErrorInfo | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("🚨 Treatment Plan Error Boundary caught an error:", error);
    console.error("🚨 Error Info:", errorInfo);
    console.error("🚨 Error Stack:", error.stack);
    console.error("🚨 Component Stack:", errorInfo.componentStack);

    // Log additional context for treatment plan errors
    console.error("🚨 Treatment Plan Error Context:", {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      errorName: error.name,
      errorMessage: error.message,
    });

    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container mx-auto py-6 px-4">
          <div className="max-w-2xl mx-auto">
            <div className="bg-white border border-red-200 rounded-lg shadow-sm">
              <div className="bg-red-50 px-6 py-4 border-b border-red-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 rounded-lg">
                    <svg
                      className="h-6 w-6 text-red-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z"
                      />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-red-800">
                      Treatment Plan Error
                    </h2>
                    <p className="text-red-600 text-sm">
                      An error occurred in the treatment plan module
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <h3 className="font-medium text-red-800 mb-2">
                    Error Details:
                  </h3>
                  <p className="text-sm text-red-700 font-mono bg-white p-3 rounded border">
                    {this.state.error?.message || "Unknown error occurred"}
                  </p>
                </div>

                {this.state.error?.stack && (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <h3 className="font-medium text-gray-800 mb-2">
                      Stack Trace:
                    </h3>
                    <pre className="text-xs text-gray-600 bg-white p-3 rounded border overflow-auto max-h-40">
                      {this.state.error.stack}
                    </pre>
                  </div>
                )}

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h3 className="font-medium text-blue-800 mb-2">
                    What you can do:
                  </h3>
                  <ul className="text-sm text-blue-700 space-y-1">
                    <li>• Try refreshing the page</li>
                    <li>• Go back to the treatment plans list</li>
                    <li>• Contact support if the problem persists</li>
                  </ul>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={() => {
                      this.setState({
                        hasError: false,
                        error: null,
                        errorInfo: null,
                      });
                      window.location.reload();
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                  >
                    Reload Page
                  </button>
                  <button
                    onClick={() => {
                      window.location.href = "/dashboard/treatment-plans";
                    }}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                  >
                    Back to Treatment Plans
                  </button>
                  <button
                    onClick={() => {
                      window.history.back();
                    }}
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Go Back
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const IntensivePhaseExtensionTest = React.lazy(() =>
  import("./features/treatment-plan/pages/intensive-phase-extension-test").then(
    (module) => ({
      default: module.IntensivePhaseExtensionTest,
    })
  )
);

const PatientDataWipeTest = React.lazy(() =>
  import("./features/testing/patient-data-wipe-test").then((module) => ({
    default: module.PatientDataWipeTest,
  }))
);

// ProtectedRoute component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, error } = useAuth();
  const [isTransitioning, setIsTransitioning] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    // Add a small delay to prevent flashing during navigation
    if (!loading) {
      const timer = setTimeout(() => {
        setIsTransitioning(false);
      }, 200); // Short delay for smoother transitions

      return () => clearTimeout(timer);
    }
  }, [loading]);

  // Show loading indicator while authenticating or during transition
  if (loading || isTransitioning) {
    return <PageLoading />;
  }

  // Redirect to login if not authenticated
  if (!user) {
    // Add error message in URL if there was an authentication error
    if (error) {
      navigate(`/login?error=${encodeURIComponent(error)}`, { replace: true });
      return null;
    }

    return <Navigate to="/login" replace />;
  }

  // Check if the route requires specific permissions
  return <>{children}</>;
}

// Custom redirect component for paths with parameters
// Renaming original App to AppContent to use useAuth hook correctly
function AppContent() {
  const { user } = useAuth();

  // useEffect(() => {
  //   medicationNotificationHandler.initialize();
  //   return () => medicationNotificationHandler.cleanup();
  // }, []);

  // useEffect(() => {
  //   let cleanupReminders: (() => void) | undefined;
  //   if (
  //     user &&
  //     (user.userType === "healthcare_worker" || user.userType === "admin")
  //   ) {
  //     cleanupReminders = initializeMedicationReminders(user);
  //   }
  //   return () => {
  //     if (cleanupReminders) {
  //       cleanupReminders();
  //     }
  //   };
  // }, [user]);
  // BrowserRouter, QueryClientProvider, and Toaster are removed from AppContent
  // as they are now provided by the main App component.
  return (
    <WorkflowProvider>
      <MenuProvider>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/error" element={<ErrorPage />} />
            <Route
              path="/lab-results/print/:resultId"
              element={<PrintableLabResult />}
            />
            {/* Legal Documents - Outside protected routes - NO LOGIN REQUIRED */}
            <Route
              path="/legal/:documentType"
              element={<LegalDocumentsPage />}
            />
            <Route
              path="/legal"
              element={<Navigate to="/legal/privacy" replace />}
            />
            {/* Explicit routes for terms and privacy - NO LOGIN REQUIRED */}
            <Route
              path="/terms"
              element={<Navigate to="/legal/terms" replace />}
            />
            <Route
              path="/privacy"
              element={<Navigate to="/legal/privacy" replace />}
            />
            <Route
              path="/privacy-policy"
              element={<Navigate to="/legal/privacy" replace />}
            />
            <Route
              path="/terms-and-conditions"
              element={<Navigate to="/legal/terms" replace />}
            />
            {/* Root redirect - only redirect to login if not accessing legal documents */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="patients" element={<PatientPage />} />
              <Route
                path="patients/:patientId"
                element={<PatientDetailPage />}
              />
              <Route path="patients/new" element={<PatientNewPage />} />
              <Route path="reminders" element={<PatientSelectionPage />} />
              <Route
                path="reminders/patient/:patientId"
                element={<RemindersPage />}
              />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route
                path="patient-timeline"
                element={<PatientTimelinePage />}
              />
              <Route
                path="patient-timeline/:patientId"
                element={<PatientTimelinePage />}
              />
              <Route path="user/settings" element={<SettingsPage />} />
              <Route path="user/profile" element={<ProfilePage />} />
              <Route path="weight-dosing" element={<WeightBasedDosingPage />} />
              <Route
                path="monthly-checkups"
                element={<MonthlyCheckupsPage />}
              />
              <Route
                path="monthly-checkups/:patientId"
                element={<MonthlyCheckupsPage />}
              />
              <Route path="masterlist" element={<TbMasterlistListPage />} />
              <Route
                path="masterlist/new"
                element={<TbMasterlistCreatePage />}
              />
              <Route path="masterlist/:id" element={<TbMasterlistViewPage />} />
              <Route
                path="masterlist/:id/edit"
                element={<TbMasterlistEditPage />}
              />
              <Route
                path="notifications-form/new"
                element={<TbNotificationFormPage />}
              />
              <Route
                path="notification-form/:patientId"
                element={<TbNotificationFormWrapper />}
              />
              <Route
                path="notification-list"
                element={<TbNotificationListPage />}
              />
              <Route
                path="tb-register"
                element={<DrugSusceptibleTbRegisterPage />}
              />
              <Route path="tb-register-list" element={<TbRegisterListPage />} />
              <Route
                path="treatment-plans"
                element={
                  <TreatmentPlanErrorBoundary>
                    <TreatmentPlanListPage />
                  </TreatmentPlanErrorBoundary>
                }
              />
              <Route
                path="treatment-plans/new"
                element={
                  <TreatmentPlanErrorBoundary>
                    <TreatmentPlanPage />
                  </TreatmentPlanErrorBoundary>
                }
              />
              <Route
                path="treatment-plans/new/:patientId"
                element={
                  <TreatmentPlanErrorBoundary>
                    <TreatmentPlanPage />
                  </TreatmentPlanErrorBoundary>
                }
              />
              <Route
                path="treatment-plans/view/:planId"
                element={
                  <TreatmentPlanErrorBoundary>
                    <TreatmentPlanViewPage />
                  </TreatmentPlanErrorBoundary>
                }
              />
              <Route
                path="treatment-plans/edit/:planId"
                element={
                  <TreatmentPlanErrorBoundary>
                    <TreatmentPlanPage />
                  </TreatmentPlanErrorBoundary>
                }
              />
              <Route path="lab-results" element={<LabResultsPage />} />
              <Route
                path="lab-results/:patientId"
                element={<LabResultsPage />}
              />
              <Route path="screening" element={<ScreeningPage />} />
              <Route path="screening/:patientId" element={<ScreeningPage />} />
              <Route path="screening-list" element={<ScreeningListPage />} />
              <Route
                path="screening/:screeningId/edit"
                element={<ScreeningEditPage />}
              />
              <Route
                path="medication-intake"
                element={<MedicationIntakePage />}
              />
              <Route
                path="medication-intake/:patientId"
                element={<MedicationIntakePage />}
              />
              <Route
                path="medication-intake/detail/:intakeId"
                element={<MedicationIntakeDetail />}
              />
              <Route
                path="adverse-reactions"
                element={<AdverseReactionsPage />}
              />
              <Route
                path="adverse-reactions/edit/:id"
                element={<AdverseReactionEditPage />}
              />
              <Route
                path="adverse-reactions/debug"
                element={<TreatmentPlanPatientDebug />}
              />
              <Route
                path="tb-program-dashboard"
                element={<TbProgramDashboard />}
              />
              <Route
                path="recovery-journey"
                element={<RecoveryJourneyPage />}
              />
              <Route
                path="recovery-journey/:patientId"
                element={<RecoveryJourneyPage />}
              />
              <Route
                path="recovery-journey/:patientId/edit/:journeyId"
                element={<RecoveryJourneyEditPage />}
              />
              <Route
                path="patient-progress"
                element={<PatientProgressPage />}
              />
              <Route
                path="patient-progress/:patientId"
                element={<PatientProgressPage />}
              />
              <Route
                path="treatment-progress"
                element={<TreatmentProgressPage />}
              />
              <Route
                path="treatment-progress/:patientId"
                element={<TreatmentProgressPage />}
              />
              <Route
                path="treatment-progress-debug"
                element={<TreatmentProgressDebug />}
              />
              <Route
                path="monitoring-dashboard"
                element={<MonitoringDashboard />}
              />
              <Route path="cure-test" element={<CureTestPage />} />
              <Route
                path="automation-debug"
                element={<AutomationDebugView />}
              />
              <Route
                path="treatment-completion-test"
                element={<TreatmentCompletionTestPage />}
              />
              <Route
                path="refer-patient/:patientId"
                element={<ReferPatientPage />}
              />
              <Route
                path="refer-dr-tb/:patientId"
                element={<ReferPatientPage />}
              />
              <Route path="referrals" element={<ReferralsList />} />
              <Route
                path="referrals/view/:referralId"
                element={<ReferralView />}
              />
              <Route
                path="referrals/edit/:referralId"
                element={<ReferralEdit />}
              />

              <Route
                path="gamification/ranks"
                element={<RankManagementPage />}
              />

              <Route
                path="reports/treatment-outcomes"
                element={<AnalyticsComponent />}
              />
              <Route
                path="reports/adherence"
                element={<AnalyticsComponent />}
              />
              <Route
                path="analytics/treatment-progress"
                element={<TreatmentProgressPage />}
              />
              <Route
                path="analytics/patient-demographics"
                element={<AnalyticsComponent />}
              />
              <Route
                path="analytics/facility-performance"
                element={<AnalyticsComponent />}
              />
              <Route
                path="presumptive-tb-masterlist"
                element={<TbMasterlistListPage />}
              />
              <Route
                path="presumptive-tb-masterlist/new"
                element={<TbMasterlistCreatePage />}
              />
              <Route
                path="presumptive-tb-masterlist/:id"
                element={<TbMasterlistViewPage />}
              />
              <Route
                path="presumptive-tb-masterlist/:id/edit"
                element={<TbMasterlistEditPage />}
              />
              <Route
                path="tb-notification"
                element={<TbNotificationListPage />}
              />
              <Route path="tb-register" element={<TbRegisterListPage />} />
              <Route
                path="tb-register/new"
                element={<DrugSusceptibleTbRegisterPage />}
              />
              <Route
                path="weight-based-dosing"
                element={<WeightBasedDosingPage />}
              />
              <Route
                path="patient-monitoring"
                element={<MonitoringDashboard />}
              />
              <Route
                path="admin"
                element={
                  <ProtectedRoute>
                    <UserManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/users"
                element={
                  <ProtectedRoute>
                    <UserManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/create-user"
                element={
                  <ProtectedRoute>
                    <UserCreationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/edit-user/:userId"
                element={
                  <ProtectedRoute>
                    <UserEditPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/facilities"
                element={
                  <ProtectedRoute>
                    <FacilityManagement />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/holidays"
                element={
                  <ProtectedRoute>
                    <HolidayManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="adherence-monitoring"
                element={
                  <ProtectedRoute>
                    {/* Add role check within ProtectedRoute if not already handled, 
                        or directly here if ProtectedRoute doesn't support fine-grained roles yet */}
                    <PatientAdherenceMonitoringPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="intensive-phase-extension-test"
                element={<IntensivePhaseExtensionTest />}
              />
              <Route
                path="patient-data-wipe-test"
                element={<PatientDataWipeTest />}
              />
              <Route
                path="deceased-records"
                element={<DeceasedRecordsPage />}
              />
              <Route
                path="deceased-records/:recordId"
                element={<DeceasedRecordDetail />}
              />
            </Route>
            <Route path="*" element={<ErrorPage statusCode={404} />} />
          </Routes>
        </Suspense>
      </MenuProvider>
    </WorkflowProvider>
  );
}

function App() {
  const basename = config.isProd
    ? new URL(config.BASE_URL).pathname
    : undefined;

  // QueryClient should be initialized once here
  const queryClient = new QueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={basename}>
        <AuthProvider>
          <CustomToastProvider defaultDuration={5000}>
            <AppContent />
          </CustomToastProvider>
        </AuthProvider>
      </BrowserRouter>
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
