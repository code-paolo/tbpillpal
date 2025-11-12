// Types and interfaces for the dashboard feature

import { ReactNode } from "react";

// Define chart data interfaces
export interface PieChartData {
  name: string;
  value: number;
  color: string;
  [key: string]: any;
}

// Define a simple PageHeader component props
export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

// Data interfaces
export interface AnalyticsSummary {
  totalPatients: number;
  activeTreatmentPlans: number;
  upcomingCheckups: number;
  alerts: number;
  adherenceRate: number;
  medicationIntakesPending: number;
  treatmentSuccess: number;
  newPatientsThisMonth: number;
}

export interface BarangayDistribution {
  barangay: string;
  count: number;
  color: string;
}

export interface TreatmentPhaseDistribution {
  phase: string;
  count: number;
  color: string;
}

export interface AdherenceTrend {
  date: string;
  adherenceRate: number;
}

export interface AgeGroupDistribution {
  ageGroup: string;
  count: number;
  color: string;
}

export interface OutcomeSummary {
  outcome: string;
  count: number;
  color: string;
}

// Define RecentActivity interface
export interface RecentActivity {
  id: string;
  patientName: string;
  tbCode: string;
  activity: string;
  date: Date;
  status: string;
}

// Filter state interface
export interface FilterState {
  dateRange: string;
  startDate: string;
  endDate: string;
  barangay: string;
  treatmentPhase: string;
  ageGroup: string;
  patientType: string;
  searchTerm: string;
}

// Chart component props interfaces
export interface PieChartComponentProps {
  data: PieChartData[];
  dataKey: string;
  nameKey: string;
  cx?: string | number;
  cy?: string | number;
  outerRadius?: number;
  innerRadius?: number;
  label?: boolean | Function;
  height?: number;
}

export interface BarChartComponentProps {
  data: any[];
  dataKey: string;
  barKey: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  layout?: "horizontal" | "vertical";
  height?: number;
  colors?: string[];
}

export interface LineChartComponentProps {
  data: any[];
  xAxisKey: string;
  lineKey: string;
  xAxisFormatter?: (value: any) => string;
  yAxisFormatter?: (value: any) => string;
  tooltipFormatter?: (value: any) => [string, string];
  strokeColor?: string;
  height?: number;
}

// Dashboard data interface
export interface DashboardData {
  analyticsSummary: AnalyticsSummary;
  barangayDistribution: BarangayDistribution[];
  treatmentPhaseDistribution: {
    ongoingPhases: TreatmentPhaseDistribution[];
    completedPhases: TreatmentPhaseDistribution[];
  };
  adherenceTrend: AdherenceTrend[];
  ageGroupDistribution: AgeGroupDistribution[];
  outcomeSummary: OutcomeSummary[];
  recentActivities: RecentActivity[];
  workflowStatus: {
    hasPatients: boolean;
    hasScreenings: boolean;
    hasTreatmentPlans: boolean;
    hasMedicationIntakes: boolean;
    hasMonthlyCheckups: boolean;
  };
}

// Feature card interface
export interface FeatureCard {
  key: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  path: string;
  roles: string[];
}

export interface FeatureCardType {
  key: string;
  icon: ReactNode | (() => ReactNode);
  title: string;
  description: string;
  path: string;
  roles: string[];
}

export interface AnalyticsCardType {
  title: string;
  value: number | string;
  change?: number;
  icon: ReactNode;
  description: string;
}

export interface ChartDataType {
  labels: string[];
  datasets: Array<{
    label: string;
    data: number[];
    backgroundColor?: string | string[];
    borderColor?: string | string[];
    borderWidth?: number;
  }>;
}

export interface DashboardFilterType {
  dateRange: [Date | null, Date | null];
  facility?: string;
  barangay?: string;
  patientGroup?: string;
}

export interface DashboardDataType {
  analyticsCards: AnalyticsCardType[];
  pieChartData: ChartDataType;
  barChartData: ChartDataType;
  lineChartData: ChartDataType;
  isLoading: boolean;
  error: Error | null;
}

export interface UpcomingCheckupItem {
  patientId: string;
  patientName: string;
  tbCode: string;
  checkupDate: Date;
  healthcareWorkerName?: string;
}
