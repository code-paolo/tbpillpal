import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  Loader2,
  RefreshCcw,
  Activity,
  Users,
  ListChecks,
  TrendingUp,
  CalendarCheck2,
  ArrowUpRight,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import {
  format,
  subDays,
  isToday,
  isTomorrow,
  isPast,
  startOfMonth,
} from "date-fns";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";

// Import components
import { PageHeader } from "./components/page-header";
import { DashboardFilters } from "./components/dashboard-filters";
import {
  PieChartComponent,
  BarChartComponent,
  LineChartComponent,
} from "./components/chart-components";

// Import dashboard service
import {
  loadAllDashboardData,
  fetchUpcomingCheckupsList,
} from "./dashboard-service";

// Import types
import { FilterState, DashboardData, UpcomingCheckupItem } from "./types";

// Optimized interfaces
interface AnalyticsSummary {
  totalPatients: number;
  activeTreatmentPlans: number;
  upcomingCheckups: number;
  alerts: number;
  adherenceRate: number;
  medicationIntakesPending: number;
  treatmentSuccess: number;
  newPatientsThisMonth: number;
}

interface Activity {
  id: string;
  patientName: string;
  tbCode: string;
  activity: string;
  date: string;
}

// Optimized Status Card Component
const StatusCard = ({
  title,
  value,
  subtitle,
  icon,
  className = "",
}: {
  title: string;
  value: number | string;
  subtitle: string;
  icon: React.ReactNode;
  className?: string;
}) => (
  <Card
    className={`shadow-sm hover:shadow-md transition-shadow cursor-pointer ${className}`}
  >
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      {icon}
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-bold">{value}</div>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </CardContent>
  </Card>
);

// Optimized Status Cards Component
const StatusCards = ({
  analyticsSummary,
  isLoading,
}: {
  analyticsSummary: AnalyticsSummary;
  isLoading: boolean;
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
    {isLoading ? (
      Array.from({ length: 4 }, (_, i) => (
        <Card key={i} className="shadow-sm">
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-24" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-8 w-16 mb-2" />
            <Skeleton className="h-3 w-32" />
          </CardContent>
        </Card>
      ))
    ) : (
      <>
        <StatusCard
          title="Total Patients"
          value={analyticsSummary.totalPatients}
          subtitle={`${analyticsSummary.newPatientsThisMonth} new this month`}
          icon={<Users className="h-4 w-4 text-blue-500" />}
          className="border-blue-200"
        />
        <StatusCard
          title="Active Treatment"
          value={analyticsSummary.activeTreatmentPlans}
          subtitle="Current treatment plans"
          icon={<ListChecks className="h-4 w-4 text-green-500" />}
          className="border-green-200"
        />
        <StatusCard
          title="Adherence Rate"
          value={`${analyticsSummary.adherenceRate}%`}
          subtitle="Overall medication compliance"
          icon={<TrendingUp className="h-4 w-4 text-purple-500" />}
          className="border-purple-200"
        />
        <StatusCard
          title="Upcoming Checkups"
          value={analyticsSummary.upcomingCheckups}
          subtitle="Scheduled for next 7 days"
          icon={<CalendarCheck2 className="h-4 w-4 text-orange-500" />}
          className="border-orange-200"
        />
      </>
    )}
  </div>
);

// Optimized Chart Container
const ChartContainer = ({
  title,
  data,
  children,
  emptyMessage,
  isLoading = false,
}: {
  title: string;
  data: any[];
  children: React.ReactNode;
  emptyMessage: string;
  isLoading?: boolean;
}) => (
  <Card className="shadow-sm">
    <CardHeader>
      <CardTitle className="text-lg">{title}</CardTitle>
    </CardHeader>
    <CardContent>
      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : data?.length > 0 ? (
        children
      ) : (
        <div className="flex justify-center items-center h-64 text-muted-foreground">
          {emptyMessage}
        </div>
      )}
    </CardContent>
  </Card>
);

// Optimized Recent Activity Component
const RecentActivity = ({ activities }: { activities: Activity[] }) => {
  const [showAll, setShowAll] = useState(false);
  const displayedActivities = showAll ? activities : activities.slice(0, 5);

  return (
    <Card className="mt-6 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          Recent Activity
        </CardTitle>
        {activities.length > 5 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Show Less" : "Show All"}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {activities.length > 0 ? (
          <div className="space-y-3">
            {displayedActivities.map((activity) => (
              <div
                key={activity.id}
                className="flex items-center gap-3 p-3 border-b last:border-0"
              >
                <div className="p-1.5 rounded-full bg-primary/10">
                  <Activity className="h-3 w-3" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">
                    {activity.patientName}{" "}
                    <span className="text-emerald-700">
                      ({activity.tbCode})
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {activity.activity}
                  </p>
                </div>
                <div className="text-xs text-muted-foreground">
                  {format(new Date(activity.date), "MMM d, h:mm a")}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            No recent activities
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// Optimized Upcoming Checkups Component
const UpcomingCheckupsSection = () => {
  const navigate = useNavigate();
  const [daysAhead, setDaysAhead] = useState(5);

  const {
    data: checkups,
    isLoading,
    error,
    refetch,
  } = useQuery<UpcomingCheckupItem[], Error>({
    queryKey: ["upcomingCheckupsList", daysAhead],
    queryFn: () => fetchUpcomingCheckupsList(daysAhead),
    staleTime: 180000, // 3 minutes cache
    gcTime: 300000, // 5 minutes in memory
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 1,
    retryDelay: 300,
    networkMode: "online",
  });

  const getRelativeDateText = useCallback((date: Date) => {
    if (isToday(date)) return "Today";
    if (isTomorrow(date)) return "Tomorrow";
    if (isPast(date)) return "Overdue";
    return format(date, "EEE, MMM d");
  }, []);

  const dayOptions = [
    { label: "Next 5 Days", value: 5 },
    { label: "Next 7 Days", value: 7 },
    { label: "Next 14 Days", value: 14 },
    { label: "Next 30 Days", value: 30 },
  ];

  return (
    <Card className="shadow-sm mb-6">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck2 className="h-5 w-5 text-orange-500" />
          Upcoming Checkups
        </CardTitle>
        <Select
          value={daysAhead.toString()}
          onValueChange={(value) => setDaysAhead(Number(value))}
        >
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dayOptions.map((option) => (
              <SelectItem key={option.value} value={option.value.toString()}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : error ? (
          <div className="text-center py-8">
            <AlertCircle className="h-8 w-8 mx-auto mb-2 text-destructive" />
            <p className="text-sm text-destructive">Error loading checkups</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="mt-2"
            >
              <RefreshCcw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        ) : checkups?.length > 0 ? (
          <div className="space-y-3">
            {checkups.map((checkup) => (
              <div
                key={`${
                  checkup.patientId
                }-${checkup.checkupDate.toISOString()}`}
                className="flex items-center justify-between p-3 border rounded-lg hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-orange-500"
                onClick={() => navigate(`patients/${checkup.patientId}`)}
              >
                <div className="flex items-center gap-3">
                  <div className="p-1.5 bg-muted rounded-full">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">
                      {checkup.patientName}
                    </p>
                    <p className="text-xs text-emerald-700 font-medium">
                      ({checkup.tbCode})
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-bold ${
                      isToday(checkup.checkupDate) ||
                      isTomorrow(checkup.checkupDate)
                        ? "text-destructive"
                        : isPast(checkup.checkupDate)
                        ? "text-red-600"
                        : "text-orange-600"
                    }`}
                  >
                    {getRelativeDateText(checkup.checkupDate)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(checkup.checkupDate, "h:mm a")}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 text-muted-foreground" />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            No upcoming checkups in the selected range.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// Optimized Overview Tab
const OverviewTab = ({
  dashboardData,
  isLoading,
}: {
  dashboardData: DashboardData;
  isLoading: boolean;
}) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4">
    <ChartContainer
      title="Ongoing Treatment Phases"
      data={dashboardData?.treatmentPhaseDistribution?.ongoingPhases || []}
      emptyMessage="No ongoing treatment phase data available"
      isLoading={isLoading}
    >
      <PieChartComponent
        data={dashboardData?.treatmentPhaseDistribution?.ongoingPhases || []}
        dataKey="count"
        nameKey="phase"
        height={250}
      />
    </ChartContainer>

    <ChartContainer
      title="Completed Treatment Phases"
      data={dashboardData?.treatmentPhaseDistribution?.completedPhases || []}
      emptyMessage="No completed treatment phase data available"
      isLoading={isLoading}
    >
      <PieChartComponent
        data={dashboardData?.treatmentPhaseDistribution?.completedPhases || []}
        dataKey="count"
        nameKey="phase"
        height={250}
      />
    </ChartContainer>

    <ChartContainer
      title="Adherence Trend"
      data={dashboardData?.adherenceTrend || []}
      emptyMessage="No adherence data available"
      isLoading={isLoading}
    >
      <LineChartComponent
        data={dashboardData?.adherenceTrend || []}
        xAxisKey="date"
        lineKey="adherenceRate"
        xAxisFormatter={(value) => value.split(" ")[0]}
        yAxisFormatter={(value) => `${value}%`}
        tooltipFormatter={(value) => [`${value}%`, "Adherence Rate"]}
        height={250}
      />
    </ChartContainer>

    <ChartContainer
      title="Age Group Distribution"
      data={dashboardData?.ageGroupDistribution || []}
      emptyMessage="No age group data available"
      isLoading={isLoading}
    >
      <PieChartComponent
        data={dashboardData?.ageGroupDistribution || []}
        dataKey="count"
        nameKey="ageGroup"
        height={250}
      />
    </ChartContainer>
  </div>
);

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");

  // Optimized filter state
  const [filter, setFilter] = useState<FilterState>({
    dateRange: "last30days",
    startDate: format(subDays(new Date(), 30), "yyyy-MM-dd"),
    endDate: format(new Date(), "yyyy-MM-dd"),
    barangay: "all",
    treatmentPhase: "all",
    ageGroup: "all",
    patientType: "all",
    searchTerm: "",
  });

  // Ultra-fast optimized query for dashboard data
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["dashboardData", user?.uid, filter],
    queryFn: () => loadAllDashboardData(user, filter),
    enabled: !!user?.uid,
    staleTime: 300000, // 5 minutes - much longer cache
    gcTime: 600000, // 10 minutes - keep in memory longer
    refetchOnWindowFocus: false,
    refetchOnMount: false, // Don't refetch on component remount
    refetchOnReconnect: true, // Only refetch when network reconnects
    retry: 1, // Reduce retries for faster failures
    retryDelay: 500, // Faster retry delay
    networkMode: "online", // Only run when online
  });

  // Ultra-fast filter handlers with non-blocking updates
  const handleFilterChange = useCallback((name: string, value: string) => {
    // Use startTransition for non-urgent updates to avoid blocking UI
    React.startTransition(() => {
      setFilter((prev) => ({ ...prev, [name]: value }));
    });
  }, []);

  const handleDateRangeChange = useCallback((value: string) => {
    // Use startTransition for non-blocking date range updates
    React.startTransition(() => {
      setFilter((prev) => {
        const today = new Date();
        let startDate = "",
          endDate = "";

        switch (value) {
          case "today":
            startDate = endDate = format(today, "yyyy-MM-dd");
            break;
          case "yesterday":
            const yesterday = subDays(today, 1);
            startDate = endDate = format(yesterday, "yyyy-MM-dd");
            break;
          case "last7days":
            startDate = format(subDays(today, 7), "yyyy-MM-dd");
            endDate = format(today, "yyyy-MM-dd");
            break;
          case "last30days":
            startDate = format(subDays(today, 30), "yyyy-MM-dd");
            endDate = format(today, "yyyy-MM-dd");
            break;
          case "thisMonth":
            startDate = format(startOfMonth(new Date()), "yyyy-MM-dd");
            endDate = format(today, "yyyy-MM-dd");
            break;
          case "lastMonth":
            const lastMonthStart = startOfMonth(
              subDays(startOfMonth(new Date()), 1)
            );
            const lastMonthEnd = subDays(startOfMonth(new Date()), 1);
            startDate = format(lastMonthStart, "yyyy-MM-dd");
            endDate = format(lastMonthEnd, "yyyy-MM-dd");
            break;
          case "custom":
            startDate = prev.startDate;
            endDate = prev.endDate;
            break;
          default:
            startDate = endDate = "";
        }

        return { ...prev, dateRange: value, startDate, endDate };
      });
    });
  }, []);

  const resetAllFilters = useCallback(() => {
    // Use startTransition for non-blocking filter reset
    React.startTransition(() => {
      setFilter({
        dateRange: "last30days",
        startDate: format(subDays(new Date(), 30), "yyyy-MM-dd"),
        endDate: format(new Date(), "yyyy-MM-dd"),
        barangay: "all",
        treatmentPhase: "all",
        ageGroup: "all",
        patientType: "all",
        searchTerm: "",
      });
    });
  }, []);

  // Hyper-optimized filter options with memoization
  const filterOptions = useMemo(
    () => ({
      barangays: Array.from(
        new Set(
          data?.barangayDistribution?.map((item: any) => item.barangay) || []
        )
      ),
      phases: Array.from(
        new Set([
          ...(data?.treatmentPhaseDistribution?.ongoingPhases?.map(
            (item: any) => item.phase
          ) || []),
          ...(data?.treatmentPhaseDistribution?.completedPhases?.map(
            (item: any) => item.phase
          ) || []),
        ])
      ),
      ageGroups: Array.from(
        new Set(
          data?.ageGroupDistribution?.map((item: any) => item.ageGroup) || []
        )
      ),
    }),
    [
      data?.barangayDistribution,
      data?.treatmentPhaseDistribution,
      data?.ageGroupDistribution,
    ]
  );

  // Prefetch next likely filter combinations for instant loading
  useEffect(() => {
    if (user?.uid && data) {
      // Prefetch common filter combinations in the background
      const commonFilters = [
        { ...filter, dateRange: "last7days" },
        { ...filter, dateRange: "thisMonth" },
        { ...filter, treatmentPhase: "intensive" },
      ];

      commonFilters.forEach((filterCombo) => {
        setTimeout(() => {
          // Prefetch in background without blocking
          loadAllDashboardData(user, filterCombo).catch(() => {
            // Silent fail for prefetch
          });
        }, 100);
      });
    }
  }, [user?.uid, data, filter]);

  const refreshData = useCallback(() => {
    refetch();
    toast({
      title: "Refreshing data",
      description: "Dashboard data is being updated",
    });
  }, [refetch, toast]);

  // Error handling
  useEffect(() => {
    if (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load dashboard data",
      });
    }
  }, [error, toast]);

  return (
    <div className="container max-w-screen-xl mx-auto py-8">
      <div className="flex justify-between items-center mb-6">
        <PageHeader
          title="Dashboard"
          description="TBPillPal: Tuberculosis Treatment Companion Admin Dashboard"
        />
        <Button
          variant="outline"
          onClick={refreshData}
          disabled={isLoading || isRefetching}
          className="flex items-center gap-2"
        >
          <RefreshCcw
            className={`h-4 w-4 ${isRefetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      <div className="mb-6">
        <DashboardFilters
          filter={filter}
          onFilterChange={handleFilterChange}
          onDateRangeChange={handleDateRangeChange}
          onResetFilters={resetAllFilters}
          barangays={filterOptions.barangays}
          phases={filterOptions.phases}
          ageGroups={filterOptions.ageGroups}
        />
      </div>

      <UpcomingCheckupsSection />

      {isLoading ? (
        <div className="space-y-6">
          {/* Fast skeleton loading for better perceived performance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Card key={i} className="shadow-sm animate-pulse">
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-24" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-16 mb-2" />
                  <Skeleton className="h-3 w-32" />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {Array.from({ length: 4 }, (_, i) => (
              <Card key={i} className="shadow-sm animate-pulse">
                <CardHeader>
                  <Skeleton className="h-6 w-48" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-64 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : error ? (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            Failed to load dashboard data. Please try refreshing.
          </AlertDescription>
          <Button
            onClick={refreshData}
            variant="destructive"
            size="sm"
            className="mt-2"
          >
            Retry
          </Button>
        </Alert>
      ) : data ? (
        <>
          <StatusCards
            analyticsSummary={data.analyticsSummary}
            isLoading={isLoading}
          />

          <Tabs
            defaultValue="overview"
            value={activeTab}
            onValueChange={setActiveTab}
            className="mb-8"
          >
            <TabsList className="grid grid-cols-2 w-full max-w-md mb-6">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
            </TabsList>

            <TabsContent value="overview">
              <OverviewTab dashboardData={data} isLoading={isLoading} />
            </TabsContent>

            <TabsContent value="analytics">
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <ChartContainer
                    title="Patient Distribution by Barangay"
                    data={(data?.barangayDistribution || []).slice(0, 10)}
                    emptyMessage="No barangay data available"
                    isLoading={isLoading}
                  >
                    <BarChartComponent
                      data={(data?.barangayDistribution || []).slice(0, 10)}
                      dataKey="barangay"
                      barKey="count"
                      xAxisLabel="Count"
                      yAxisLabel="Barangay"
                      layout="vertical"
                      height={300}
                    />
                  </ChartContainer>

                  <ChartContainer
                    title="Treatment Outcomes"
                    data={data?.outcomeSummary || []}
                    emptyMessage="No outcome data available"
                    isLoading={isLoading}
                  >
                    <BarChartComponent
                      data={data?.outcomeSummary || []}
                      dataKey="outcome"
                      barKey="count"
                      xAxisLabel="Outcome"
                      yAxisLabel="Count"
                      height={300}
                    />
                  </ChartContainer>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <RecentActivity
            activities={(data?.recentActivities || []) as unknown as Activity[]}
          />
        </>
      ) : (
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No Data Available</AlertTitle>
          <AlertDescription>
            No dashboard data is available. Try changing your filters or
            refreshing.
          </AlertDescription>
          <Button
            onClick={refreshData}
            variant="outline"
            size="sm"
            className="mt-2"
          >
            Refresh
          </Button>
        </Alert>
      )}
    </div>
  );
}
