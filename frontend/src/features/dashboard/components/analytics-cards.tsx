import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  ClipboardList,
  CalendarCheck2,
  AlertCircle,
  CheckSquare,
  Bell,
  CheckCircle,
  UserPlus,
  TrendingUp,
} from "lucide-react";
import { AnalyticsSummary } from "../types";

interface AnalyticsCardsProps {
  analyticsSummary: AnalyticsSummary;
}

type CardVariant =
  | "primary"
  | "accent"
  | "destructive"
  | "success"
  | "warning"
  | "default";

interface AnalyticsCard {
  title: string;
  value: number | string;
  description: string;
  icon: React.ReactNode;
  variant: CardVariant;
}

export function AnalyticsCards({ analyticsSummary }: AnalyticsCardsProps) {
  const {
    totalPatients,
    activeTreatmentPlans,
    upcomingCheckups,
    alerts,
    adherenceRate,
    medicationIntakesPending,
    treatmentSuccess,
    newPatientsThisMonth,
  } = analyticsSummary;

  const analyticsCards: AnalyticsCard[] = [
    {
      title: "Total Patients",
      value: totalPatients,
      description: "Registered patients",
      icon: <Users className="h-5 w-5" />,
      variant: "primary",
    },
    {
      title: "New This Month",
      value: newPatientsThisMonth,
      description: "New patients",
      icon: <UserPlus className="h-5 w-5" />,
      variant: "accent",
    },
    {
      title: "Active Treatment Plans",
      value: activeTreatmentPlans,
      description: "Ongoing plans",
      icon: <ClipboardList className="h-5 w-5" />,
      variant: "primary",
    },
    {
      title: "Upcoming Checkups",
      value: upcomingCheckups,
      description: "Next 7 days",
      icon: <CalendarCheck2 className="h-5 w-5" />,
      variant: "accent",
    },
    {
      title: "Alerts",
      value: alerts,
      description: "Unresolved",
      icon: <AlertCircle className="h-5 w-5" />,
      variant: "destructive",
    },
    {
      title: "Adherence Rate",
      value: `${Math.round(adherenceRate)}%`,
      description: "Last 30 days",
      icon: <CheckSquare className="h-5 w-5" />,
      variant: "primary",
    },
    {
      title: "Pending Intakes",
      value: medicationIntakesPending,
      description: "Need attention",
      icon: <Bell className="h-5 w-5" />,
      variant: "warning",
    },
    {
      title: "Treatment Success",
      value: `${Math.round(treatmentSuccess)}%`,
      description: "Completion rate",
      icon: <CheckCircle className="h-5 w-5" />,
      variant: "success",
    },
  ];

  // Function to determine card color based on variant
  const getCardStyles = (variant: CardVariant) => {
    switch (variant) {
      case "primary":
        return {
          iconBg: "bg-primary/10",
          iconColor: "text-primary",
          valueBg: "bg-gradient-to-r from-primary/5 to-transparent",
          valueColor: "text-primary",
          border: "border-primary/20",
        };
      case "accent":
        return {
          iconBg: "bg-accent/15",
          iconColor: "text-primary",
          valueBg: "bg-gradient-to-r from-accent/5 to-transparent",
          valueColor: "text-primary",
          border: "border-accent/30",
        };
      case "destructive":
        return {
          iconBg: "bg-destructive/10",
          iconColor: "text-destructive",
          valueBg: "bg-gradient-to-r from-destructive/5 to-transparent",
          valueColor: "text-destructive",
          border: "border-destructive/20",
        };
      case "success":
        return {
          iconBg: "bg-success/10",
          iconColor: "text-success",
          valueBg: "bg-gradient-to-r from-success/5 to-transparent",
          valueColor: "text-success",
          border: "border-success/20",
        };
      case "warning":
        return {
          iconBg: "bg-warning/10",
          iconColor: "text-warning",
          valueBg: "bg-gradient-to-r from-warning/5 to-transparent",
          valueColor: "text-warning",
          border: "border-warning/20",
        };
      default:
        return {
          iconBg: "bg-muted",
          iconColor: "text-muted-foreground",
          valueBg: "",
          valueColor: "text-foreground",
          border: "border-border",
        };
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4 mt-8">
      {analyticsCards.map((card, index) => {
        const styles = getCardStyles(card.variant);
        const numericValue = typeof card.value === "number" ? card.value : 0;

        return (
          <Card
            key={index}
            className={`shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden ${styles.border}`}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                {card.title}
              </CardTitle>
              <div className={`rounded-full ${styles.iconBg} p-2`}>
                <div className={styles.iconColor}>{card.icon}</div>
              </div>
            </CardHeader>
            <CardContent className={`pt-3 pb-4 ${styles.valueBg}`}>
              <div className="flex items-center gap-2">
                <div className={`text-2xl font-bold ${styles.valueColor}`}>
                  {card.value}
                </div>
                {numericValue > 0 &&
                  card.variant !== "destructive" &&
                  card.variant !== "warning" && (
                    <TrendingUp className="h-4 w-4 text-success/70" />
                  )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {card.description}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
