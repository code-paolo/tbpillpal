import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  Activity,
  Users,
  Bell,
  Shield,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { getHighRiskPatients } from "../services/monitoring-service";
import {
  PatientMonitoring,
  RiskLevel,
  MonitoringAlert,
} from "../types/patient-monitoring-types";
import { formatDistanceToNow } from "date-fns";

export function MonitoringDashboard() {
  const [patients, setPatients] = useState<PatientMonitoring[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("critical");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchHighRiskPatients = async () => {
      try {
        setIsLoading(true);
        const highRiskPatients = await getHighRiskPatients();
        setPatients(highRiskPatients);
      } catch (error) {
        console.error("Error fetching high-risk patients:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchHighRiskPatients();
  }, []);

  // Filter patients by risk level
  const criticalPatients = patients.filter(
    (p) => p.current_risk_level === "critical"
  );
  const highRiskPatients = patients.filter(
    (p) => p.current_risk_level === "high"
  );

  // Get all active alerts across all patients
  const getAllActiveAlerts = () => {
    const allAlerts: {
      alert: MonitoringAlert;
      patientId: string;
      tbCode: string;
    }[] = [];

    patients.forEach((patient) => {
      const activeAlerts = (patient.alerts || []).filter(
        (alert) => alert.status === "active"
      );

      activeAlerts.forEach((alert) => {
        allAlerts.push({
          alert,
          patientId: patient.id || "",
          tbCode: patient.tb_code,
        });
      });
    });

    // Sort by severity and then by time
    return allAlerts.sort((a, b) => {
      const severityOrder = { critical: 3, high: 2, medium: 1, low: 0 };
      const severityDiff =
        severityOrder[b.alert.severity as keyof typeof severityOrder] -
        severityOrder[a.alert.severity as keyof typeof severityOrder];

      if (severityDiff !== 0) return severityDiff;

      // If same severity, sort by time (newest first)
      return b.alert.created_at.toMillis() - a.alert.created_at.toMillis();
    });
  };

  const activeAlerts = getAllActiveAlerts();

  // Get risk level badge
  const getRiskLevelBadge = (riskLevel: RiskLevel) => {
    switch (riskLevel) {
      case "critical":
        return (
          <Badge className="bg-red-100 text-red-800 border-red-200">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Critical
          </Badge>
        );
      case "high":
        return (
          <Badge className="bg-orange-100 text-orange-800 border-orange-200">
            <AlertCircle className="h-3 w-3 mr-1" />
            High Risk
          </Badge>
        );
      case "medium":
        return (
          <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
            <Clock className="h-3 w-3 mr-1" />
            Medium Risk
          </Badge>
        );
      case "low":
        return (
          <Badge className="bg-green-100 text-green-800 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Low Risk
          </Badge>
        );
    }
  };

  // Get alert severity badge
  const getAlertSeverityBadge = (severity: string) => {
    switch (severity) {
      case "critical":
        return (
          <Badge className="bg-red-100 text-red-800 border-red-200">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Critical
          </Badge>
        );
      case "high":
        return (
          <Badge className="bg-orange-100 text-orange-800 border-orange-200">
            <AlertCircle className="h-3 w-3 mr-1" />
            High
          </Badge>
        );
      case "medium":
        return (
          <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">
            <Clock className="h-3 w-3 mr-1" />
            Medium
          </Badge>
        );
      case "low":
        return (
          <Badge className="bg-green-100 text-green-800 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Low
          </Badge>
        );
    }
  };

  // Get alert type label
  const getAlertTypeLabel = (type: string) => {
    switch (type) {
      case "missed_dose":
        return "Missed Medication";
      case "missed_appointment":
        return "Missed Appointment";
      case "adverse_reaction":
        return "Adverse Reaction";
      case "weight_loss":
        return "Weight Loss";
      case "deteriorating_symptoms":
        return "Worsening Symptoms";
      case "lab_result_warning":
        return "Concerning Lab Result";
      default:
        return type.replace(/_/g, " ");
    }
  };

  // Navigate to patient monitoring details
  const navigateToPatientMonitoring = (patientId: string) => {
    navigate(`/dashboard/patients/${patientId}/monitoring`);
  };

  // Navigate to alerts page
  const viewAllAlerts = () => {
    navigate("/dashboard/monitoring/alerts");
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">
          Patient Monitoring
        </h2>
        <Button
          variant="outline"
          onClick={() => navigate("/dashboard/monitoring/risk-assessment")}
        >
          Run Risk Assessment
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Risk level summary card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center">
              <Activity className="h-5 w-5 text-primary mr-2" />
              Risk Level Overview
            </CardTitle>
            <CardDescription>
              Summary of patients by risk category
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center px-2 py-3 rounded-lg bg-red-50 border border-red-100">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 mr-3">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium text-red-800">Critical Risk</p>
                    <p className="text-sm text-red-600">
                      Immediate attention needed
                    </p>
                  </div>
                </div>
                <div className="text-2xl font-bold text-red-800">
                  {criticalPatients.length}
                </div>
              </div>

              <div className="flex justify-between items-center px-2 py-3 rounded-lg bg-orange-50 border border-orange-100">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 mr-3">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium text-orange-800">High Risk</p>
                    <p className="text-sm text-orange-600">
                      Close monitoring required
                    </p>
                  </div>
                </div>
                <div className="text-2xl font-bold text-orange-800">
                  {highRiskPatients.length}
                </div>
              </div>

              <div className="flex justify-between items-center px-2 py-3 rounded-lg bg-muted border border-border">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary mr-3">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium">Total Monitored</p>
                    <p className="text-sm text-muted-foreground">
                      All risk levels
                    </p>
                  </div>
                </div>
                <div className="text-2xl font-bold">{patients.length}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Active alerts card */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center">
              <Bell className="h-5 w-5 text-primary mr-2" />
              Active Alerts
            </CardTitle>
            <CardDescription>Recent alerts requiring attention</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Loading alerts...</p>
              </div>
            ) : activeAlerts.length === 0 ? (
              <div className="text-center py-8">
                <Shield className="h-16 w-16 text-muted-foreground/20 mx-auto mb-4" />
                <h3 className="font-medium mb-1">No active alerts</h3>
                <p className="text-sm text-muted-foreground">
                  All patients are currently being monitored without critical
                  issues
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeAlerts.slice(0, 5).map((item, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => navigateToPatientMonitoring(item.patientId)}
                  >
                    <div
                      className={`p-2 rounded-full flex-shrink-0 ${
                        item.alert.severity === "critical"
                          ? "bg-red-100"
                          : item.alert.severity === "high"
                          ? "bg-orange-100"
                          : item.alert.severity === "medium"
                          ? "bg-yellow-100"
                          : "bg-green-100"
                      }`}
                    >
                      <AlertCircle
                        className={`h-4 w-4 ${
                          item.alert.severity === "critical"
                            ? "text-red-600"
                            : item.alert.severity === "high"
                            ? "text-orange-600"
                            : item.alert.severity === "medium"
                            ? "text-yellow-600"
                            : "text-green-600"
                        }`}
                      />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between mb-1">
                        <div className="font-medium flex items-center text-sm">
                          {getAlertTypeLabel(item.alert.type)}
                          <span className="mx-2 text-muted-foreground">•</span>
                          <span className="text-muted-foreground">
                            TB-{item.tbCode}
                          </span>
                        </div>
                        <div>{getAlertSeverityBadge(item.alert.severity)}</div>
                      </div>
                      <p className="text-sm text-muted-foreground mb-1">
                        {item.alert.message}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDistanceToNow(item.alert.created_at.toDate(), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
          <CardFooter>
            <Button
              variant="outline"
              className="w-full"
              onClick={viewAllAlerts}
              disabled={activeAlerts.length === 0}
            >
              View all alerts
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* Patients by risk level */}
      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-lg">High-Risk Patients</CardTitle>
          <CardDescription>
            Patients requiring immediate attention and intervention
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <Tabs
            defaultValue="critical"
            value={activeTab}
            onValueChange={setActiveTab}
          >
            <TabsList className="mb-4">
              <TabsTrigger value="critical" className="relative">
                Critical
                {criticalPatients.length > 0 && (
                  <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-600 text-white text-xs flex items-center justify-center">
                    {criticalPatients.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="high" className="relative">
                High Risk
                {highRiskPatients.length > 0 && (
                  <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-orange-600 text-white text-xs flex items-center justify-center">
                    {highRiskPatients.length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="critical">
              {isLoading ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">Loading patients...</p>
                </div>
              ) : criticalPatients.length === 0 ? (
                <div className="text-center py-8">
                  <Shield className="h-16 w-16 text-muted-foreground/20 mx-auto mb-4" />
                  <h3 className="font-medium mb-1">
                    No critical risk patients
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    There are currently no patients at critical risk level
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {criticalPatients.map((patient) => (
                    <div
                      key={patient.id}
                      className="flex items-start justify-between p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                      onClick={() =>
                        navigateToPatientMonitoring(patient.id || "")
                      }
                    >
                      <div className="flex items-start gap-4">
                        <div className="p-2 rounded-full bg-red-100">
                          <AlertTriangle className="h-5 w-5 text-red-600" />
                        </div>
                        <div>
                          <div className="font-medium mb-1">
                            TB-{patient.tb_code}
                          </div>
                          <div className="flex items-center mb-2">
                            {getRiskLevelBadge(patient.current_risk_level)}
                            <span className="mx-2 text-muted-foreground text-sm">
                              •
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {formatDistanceToNow(
                                patient.last_assessed_at.toDate(),
                                { addSuffix: true }
                              )}
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <span className="font-medium">
                              {
                                patient.risk_factors.filter(
                                  (rf) => !rf.resolved
                                ).length
                              }
                            </span>{" "}
                            active risk factors
                            {" • "}
                            <span className="font-medium">
                              {
                                patient.alerts.filter(
                                  (a) => a.status === "active"
                                ).length
                              }
                            </span>{" "}
                            alerts
                          </div>
                        </div>
                      </div>
                      <Button size="sm" variant="outline">
                        View
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="high">
              {isLoading ? (
                <div className="text-center py-8">
                  <p className="text-muted-foreground">Loading patients...</p>
                </div>
              ) : highRiskPatients.length === 0 ? (
                <div className="text-center py-8">
                  <Shield className="h-16 w-16 text-muted-foreground/20 mx-auto mb-4" />
                  <h3 className="font-medium mb-1">No high risk patients</h3>
                  <p className="text-sm text-muted-foreground">
                    There are currently no patients at high risk level
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {highRiskPatients.map((patient) => (
                    <div
                      key={patient.id}
                      className="flex items-start justify-between p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                      onClick={() =>
                        navigateToPatientMonitoring(patient.id || "")
                      }
                    >
                      <div className="flex items-start gap-4">
                        <div className="p-2 rounded-full bg-orange-100">
                          <AlertCircle className="h-5 w-5 text-orange-600" />
                        </div>
                        <div>
                          <div className="font-medium mb-1">
                            TB-{patient.tb_code}
                          </div>
                          <div className="flex items-center mb-2">
                            {getRiskLevelBadge(patient.current_risk_level)}
                            <span className="mx-2 text-muted-foreground text-sm">
                              •
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {formatDistanceToNow(
                                patient.last_assessed_at.toDate(),
                                { addSuffix: true }
                              )}
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            <span className="font-medium">
                              {
                                patient.risk_factors.filter(
                                  (rf) => !rf.resolved
                                ).length
                              }
                            </span>{" "}
                            active risk factors
                            {" • "}
                            <span className="font-medium">
                              {
                                patient.alerts.filter(
                                  (a) => a.status === "active"
                                ).length
                              }
                            </span>{" "}
                            alerts
                          </div>
                        </div>
                      </div>
                      <Button size="sm" variant="outline">
                        View
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => navigate("/dashboard/monitoring")}
          >
            View all patients
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
