import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import {
  AlertTriangle,
  Activity,
  Users,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Filter,
  RefreshCw,
  AlertCircle,
  ListChecks,
  Phone,
  Link,
  Video,
  Eye,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Table,
  TableHeader,
  TableBody,
  TableCell,
  TableRow,
} from "recharts";

import { monitoringService } from "../services/monitoring-service";
import {
  MonitoringDashboardData,
  MonitoringFilters,
  RiskLevel,
  MonitoringStatus,
  MonitoringAlert,
  InterventionRecord,
  MonitoringPatientSummary,
} from "../patient-monitoring-types";

// Risk Level badge component
const RiskLevelBadge = ({ level }: { level: RiskLevel }) => {
  const colors = {
    low: "bg-green-100 text-green-800 border-green-300",
    medium: "bg-yellow-100 text-yellow-800 border-yellow-300",
    high: "bg-orange-100 text-orange-800 border-orange-300",
    critical: "bg-red-100 text-red-800 border-red-300",
  };

  return (
    <Badge className={`${colors[level]} border`}>
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </Badge>
  );
};

// Monitoring Status badge component
const MonitoringStatusBadge = ({ status }: { status: MonitoringStatus }) => {
  const statusColors: Record<MonitoringStatus, string> = {
    stable: "bg-green-100 text-green-800",
    needs_attention: "bg-yellow-100 text-yellow-800",
    critical: "bg-red-100 text-red-800",
    lost_to_followup: "bg-purple-100 text-purple-800",
    non_adherent: "bg-orange-100 text-orange-800",
    adverse_reaction: "bg-pink-100 text-pink-800",
    delayed_conversion: "bg-blue-100 text-blue-800",
    treatment_failure_risk: "bg-gray-100 text-gray-800",
  };

  const labels: Record<MonitoringStatus, string> = {
    stable: "Stable",
    needs_attention: "Needs Attention",
    critical: "Critical",
    lost_to_followup: "Lost to Follow-up",
    non_adherent: "Non-adherent",
    adverse_reaction: "Adverse Reaction",
    delayed_conversion: "Delayed Conversion",
    treatment_failure_risk: "Treatment Failure Risk",
  };

  return <Badge className={`${statusColors[status]}`}>{labels[status]}</Badge>;
};

// Monitoring statistics display
const MonitoringStats = ({
  dashboardData,
}: {
  dashboardData: MonitoringDashboardData;
}) => {
  const stats = dashboardData.stats;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center">
            <Users className="h-4 w-4 mr-2 text-primary" />
            Total Patients
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.total_patients}</div>
          <p className="text-xs text-muted-foreground">
            Under active TB treatment
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center">
            <AlertTriangle className="h-4 w-4 mr-2 text-primary" />
            High Risk Patients
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {stats.patients_by_risk.high + stats.patients_by_risk.critical}
          </div>
          <p className="text-xs text-muted-foreground">
            Requiring immediate attention
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center">
            <AlertCircle className="h-4 w-4 mr-2 text-primary" />
            Open Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.open_alerts}</div>
          <p className="text-xs text-muted-foreground">
            Unresolved monitoring alerts
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center">
            <Calendar className="h-4 w-4 mr-2 text-primary" />
            Pending Interventions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {stats.pending_interventions}
          </div>
          <p className="text-xs text-muted-foreground">
            Scheduled or in progress
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

// High Priority Patients List
const HighPriorityPatientsList = ({
  patients,
  onPatientClick,
}: {
  patients: MonitoringPatientSummary[];
  onPatientClick: (patient: MonitoringPatientSummary) => void;
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">High Priority Patients</CardTitle>
        <CardDescription>
          Patients requiring immediate attention
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {patients.length > 0 ? (
            patients.map((patient) => (
              <div
                key={patient.id}
                className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                onClick={() => onPatientClick(patient)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-medium">{patient.patient_name}</h3>
                    <p className="text-sm text-muted-foreground">
                      TB Code: {patient.tb_code}
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <RiskLevelBadge level={patient.risk_level} />
                    <MonitoringStatusBadge status={patient.monitoring_status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3">
                  <div className="text-sm">
                    <span className="text-muted-foreground">Age/Gender:</span>{" "}
                    {patient.age}, {patient.gender}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Phase:</span>{" "}
                    {patient.treatment_phase}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Adherence:</span>{" "}
                    <span
                      className={
                        patient.adherence_rate < 80
                          ? "text-red-600 font-medium"
                          : ""
                      }
                    >
                      {patient.adherence_rate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Open Alerts:</span>{" "}
                    {patient.open_alerts > 0 ? (
                      <span className="text-red-600 font-medium">
                        {patient.open_alerts}
                      </span>
                    ) : (
                      <span>0</span>
                    )}
                  </div>
                </div>

                {patient.last_checkup_date &&
                  patient.days_since_last_checkup && (
                    <div className="mt-2 text-sm">
                      <span className="text-muted-foreground">
                        Last checkup:
                      </span>{" "}
                      <span
                        className={
                          patient.days_since_last_checkup > 30
                            ? "text-red-600 font-medium"
                            : ""
                        }
                      >
                        {patient.days_since_last_checkup} days ago
                      </span>
                    </div>
                  )}
              </div>
            ))
          ) : (
            <div className="text-center py-6 text-muted-foreground">
              No high priority patients found
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

// Recent Alerts List
const RecentAlertsList = ({
  alerts,
  onAlertClick,
}: {
  alerts: MonitoringAlert[];
  onAlertClick: (alert: MonitoringAlert) => void;
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Recent Alerts</CardTitle>
        <CardDescription>
          Latest monitoring alerts requiring attention
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {alerts.length > 0 ? (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                onClick={() => onAlertClick(alert)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-medium">{alert.tb_code}</h3>
                    <p className="text-sm text-muted-foreground">
                      {alert.alert_type}
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <RiskLevelBadge level={alert.risk_level} />
                    <Badge
                      className={
                        alert.status === "open"
                          ? "bg-blue-100 text-blue-800"
                          : alert.status === "in_progress"
                          ? "bg-yellow-100 text-yellow-800"
                          : alert.status === "escalated"
                          ? "bg-red-100 text-red-800"
                          : "bg-green-100 text-green-800"
                      }
                    >
                      {alert.status.charAt(0).toUpperCase() +
                        alert.status.slice(1).replace("_", " ")}
                    </Badge>
                  </div>
                </div>

                <p className="text-sm mt-2">{alert.details}</p>

                <div className="text-xs text-muted-foreground mt-2">
                  {alert.created_at instanceof Date && (
                    <span>
                      Created: {format(alert.created_at, "MMM d, yyyy h:mm a")}
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-6 text-muted-foreground">
              No alerts found
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

// Upcoming Interventions List
const UpcomingInterventionsList = ({
  interventions,
  onInterventionClick,
}: {
  interventions: InterventionRecord[];
  onInterventionClick: (intervention: InterventionRecord) => void;
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Upcoming Interventions</CardTitle>
        <CardDescription>
          Scheduled interventions for at-risk patients
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {interventions.length > 0 ? (
            interventions.map((intervention) => (
              <div
                key={intervention.id}
                className="p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                onClick={() => onInterventionClick(intervention)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-medium">{intervention.tb_code}</h3>
                    <p className="text-sm text-muted-foreground capitalize">
                      {intervention.intervention_type.replace(/_/g, " ")}
                    </p>
                  </div>
                  <div>
                    <Badge
                      className={
                        intervention.status === "planned"
                          ? "bg-blue-100 text-blue-800"
                          : intervention.status === "in_progress"
                          ? "bg-yellow-100 text-yellow-800"
                          : intervention.status === "completed"
                          ? "bg-green-100 text-green-800"
                          : "bg-red-100 text-red-800"
                      }
                    >
                      {intervention.status.charAt(0).toUpperCase() +
                        intervention.status.slice(1)}
                    </Badge>
                  </div>
                </div>

                <p className="text-sm mt-2">{intervention.notes}</p>

                <div className="text-xs text-muted-foreground mt-2 flex justify-between">
                  {intervention.intervention_date instanceof Date && (
                    <span>
                      <Calendar className="h-3 w-3 inline mr-1" />
                      {format(intervention.intervention_date, "MMM d, yyyy")}
                    </span>
                  )}
                  {intervention.status === "planned" && (
                    <div className="flex items-center">
                      <Clock className="h-3 w-3 mr-1" />
                      <span>Upcoming</span>
                    </div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-6 text-muted-foreground">
              No upcoming interventions
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

// Risk Distribution Chart (simplified visualization)
const RiskDistributionChart = ({
  dashboardData,
}: {
  dashboardData: MonitoringDashboardData;
}) => {
  const { patients_by_risk } = dashboardData.stats;
  const total =
    patients_by_risk.low +
    patients_by_risk.medium +
    patients_by_risk.high +
    patients_by_risk.critical;

  // Only show if there's data
  if (total === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Risk Distribution</CardTitle>
        </CardHeader>
        <CardContent className="h-64 flex items-center justify-center">
          <p className="text-muted-foreground">
            No patient risk data available
          </p>
        </CardContent>
      </Card>
    );
  }

  // Calculate percentages
  const lowPercent = Math.round((patients_by_risk.low / total) * 100);
  const mediumPercent = Math.round((patients_by_risk.medium / total) * 100);
  const highPercent = Math.round((patients_by_risk.high / total) * 100);
  const criticalPercent = Math.round((patients_by_risk.critical / total) * 100);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Risk Distribution</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          <div className="h-8 w-full flex rounded-md overflow-hidden">
            <div
              className="bg-green-500 h-full"
              style={{ width: `${lowPercent}%` }}
              title={`Low Risk: ${patients_by_risk.low} patients (${lowPercent}%)`}
            />
            <div
              className="bg-yellow-500 h-full"
              style={{ width: `${mediumPercent}%` }}
              title={`Medium Risk: ${patients_by_risk.medium} patients (${mediumPercent}%)`}
            />
            <div
              className="bg-orange-500 h-full"
              style={{ width: `${highPercent}%` }}
              title={`High Risk: ${patients_by_risk.high} patients (${highPercent}%)`}
            />
            <div
              className="bg-red-500 h-full"
              style={{ width: `${criticalPercent}%` }}
              title={`Critical Risk: ${patients_by_risk.critical} patients (${criticalPercent}%)`}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center">
              <div className="w-3 h-3 bg-green-500 rounded-full mr-2" />
              <span className="text-sm">
                Low: {patients_by_risk.low} ({lowPercent}%)
              </span>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-yellow-500 rounded-full mr-2" />
              <span className="text-sm">
                Medium: {patients_by_risk.medium} ({mediumPercent}%)
              </span>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-orange-500 rounded-full mr-2" />
              <span className="text-sm">
                High: {patients_by_risk.high} ({highPercent}%)
              </span>
            </div>
            <div className="flex items-center">
              <div className="w-3 h-3 bg-red-500 rounded-full mr-2" />
              <span className="text-sm">
                Critical: {patients_by_risk.critical} ({criticalPercent}%)
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Filter Controls
const FilterControls = ({
  filters,
  onFilterChange,
  onReset,
}: {
  filters: MonitoringFilters;
  onFilterChange: (name: string, value: any) => void;
  onReset: () => void;
}) => {
  return (
    <Card className="mb-6">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center">
          <Filter className="h-4 w-4 mr-2" />
          Filter Options
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Risk Level</label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={filters.risk_level ? filters.risk_level[0] : "all"}
              onChange={(e) => {
                const value = e.target.value;
                onFilterChange(
                  "risk_level",
                  value === "all" ? undefined : [value as RiskLevel]
                );
              }}
            >
              <option value="all">All Risk Levels</option>
              <option value="low">Low Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="high">High Risk</option>
              <option value="critical">Critical Risk</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">
              Monitoring Status
            </label>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={
                filters.monitoring_status ? filters.monitoring_status[0] : "all"
              }
              onChange={(e) => {
                const value = e.target.value;
                onFilterChange(
                  "monitoring_status",
                  value === "all" ? undefined : [value as MonitoringStatus]
                );
              }}
            >
              <option value="all">All Statuses</option>
              <option value="stable">Stable</option>
              <option value="needs_attention">Needs Attention</option>
              <option value="critical">Critical</option>
              <option value="lost_to_followup">Lost to Follow-up</option>
              <option value="non_adherent">Non-adherent</option>
              <option value="adverse_reaction">Adverse Reaction</option>
              <option value="delayed_conversion">Delayed Conversion</option>
              <option value="treatment_failure_risk">
                Treatment Failure Risk
              </option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium mb-1 block">Search</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Search TB code or name..."
                className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={filters.search_term || ""}
                onChange={(e) => onFilterChange("search_term", e.target.value)}
              />
              <Button variant="outline" onClick={onReset}>
                Reset
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// Main Monitoring Dashboard Component
export function MonitoringDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  const [filters, setFilters] = useState<MonitoringFilters>({});

  // React Query for fetching dashboard data
  const {
    data: dashboardData,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["monitoring-dashboard", filters],
    queryFn: () => monitoringService.getDashboardData(filters),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Handle filter changes
  const handleFilterChange = (name: string, value: any) => {
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Reset filters
  const resetFilters = () => {
    setFilters({});
  };

  // Handle clicking on a patient
  const handlePatientClick = (patient: MonitoringPatientSummary) => {
    // Navigate to patient monitoring detail page
    console.log("View patient:", patient);
    // In production, implement: navigate(`/patients/${patient.id}/monitoring`);
  };

  // Handle clicking on an alert
  const handleAlertClick = (alert: MonitoringAlert) => {
    // Open alert detail/resolution dialog
    console.log("View alert:", alert);
    // In production, implement dialog or navigation
  };

  // Handle clicking on an intervention
  const handleInterventionClick = (intervention: InterventionRecord) => {
    // Open intervention detail/update dialog
    console.log("View intervention:", intervention);
    // In production, implement dialog or navigation
  };

  // Handle refresh button click
  const handleRefresh = () => {
    refetch();
  };

  // If there's no data yet, show loading state
  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Patient Monitoring</h1>
        </div>
        <div className="py-12 flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
          <p className="ml-4 text-lg">Loading monitoring data...</p>
        </div>
      </div>
    );
  }

  // If there's an error, show error state
  if (error) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Patient Monitoring</h1>
          <Button onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        </div>
        <Card className="border-red-300 bg-red-50 py-8">
          <CardContent className="flex flex-col items-center text-center">
            <XCircle className="h-12 w-12 text-red-500 mb-4" />
            <h2 className="text-xl font-medium mb-2">
              Error Loading Monitoring Data
            </h2>
            <p className="text-muted-foreground mb-4">
              {error instanceof Error
                ? error.message
                : "An unknown error occurred"}
            </p>
            <Button onClick={handleRefresh}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Without data, show error
  if (!dashboardData) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Patient Monitoring</h1>
          <Button onClick={handleRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
        <Card className="border-yellow-300 bg-yellow-50 py-8">
          <CardContent className="flex flex-col items-center text-center">
            <AlertTriangle className="h-12 w-12 text-yellow-500 mb-4" />
            <h2 className="text-xl font-medium mb-2">
              No Monitoring Data Available
            </h2>
            <p className="text-muted-foreground mb-4">
              Could not load monitoring dashboard data. Please try again.
            </p>
            <Button onClick={handleRefresh}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // With data, render the dashboard
  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Patient Monitoring</h1>
        <Button onClick={handleRefresh}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh Data
        </Button>
      </div>

      <FilterControls
        filters={filters}
        onFilterChange={handleFilterChange}
        onReset={resetFilters}
      />

      <MonitoringStats dashboardData={dashboardData} />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="patients">High Risk Patients</TabsTrigger>
          <TabsTrigger value="alerts">Alerts & Interventions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <RiskDistributionChart dashboardData={dashboardData} />
            <Card>
              <CardHeader>
                <CardTitle>Monitoring Status Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {Object.entries(dashboardData.stats.patients_by_status).map(
                    ([status, count]) => {
                      if (count === 0) return null;
                      return (
                        <div
                          key={status}
                          className="flex justify-between items-center"
                        >
                          <div className="flex items-center">
                            <MonitoringStatusBadge
                              status={status as MonitoringStatus}
                            />
                          </div>
                          <span className="font-medium">{count} patients</span>
                        </div>
                      );
                    }
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <HighPriorityPatientsList
              patients={dashboardData.high_priority_patients.slice(0, 5)}
              onPatientClick={handlePatientClick}
            />
            <RecentAlertsList
              alerts={dashboardData.recent_alerts.slice(0, 5)}
              onAlertClick={handleAlertClick}
            />
          </div>
        </TabsContent>

        <TabsContent value="patients">
          <HighPriorityPatientsList
            patients={dashboardData.high_priority_patients}
            onPatientClick={handlePatientClick}
          />
        </TabsContent>

        <TabsContent value="alerts" className="space-y-6">
          <RecentAlertsList
            alerts={dashboardData.recent_alerts}
            onAlertClick={handleAlertClick}
          />
          <UpcomingInterventionsList
            interventions={dashboardData.upcoming_interventions}
            onInterventionClick={handleInterventionClick}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
