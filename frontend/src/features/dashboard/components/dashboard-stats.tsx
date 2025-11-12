import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

interface DashboardStatsProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: number;
  className?: string;
}

export function DashboardStats({ 
  title, 
  value, 
  icon, 
  trend, 
  className 
}: DashboardStatsProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {icon && <div className="text-muted-foreground">{icon}</div>}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {typeof trend === 'number' && (
          <p className="text-xs text-muted-foreground flex items-center mt-1">
            {trend > 0 ? (
              <ArrowUpIcon className="h-3 w-3 text-green-500 mr-1" />
            ) : trend < 0 ? (
              <ArrowDownIcon className="h-3 w-3 text-red-500 mr-1" />
            ) : null}
            <span className={cn(
              trend > 0 ? "text-green-500" : 
              trend < 0 ? "text-red-500" : ""
            )}>
              {Math.abs(trend)}% from last period
            </span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}