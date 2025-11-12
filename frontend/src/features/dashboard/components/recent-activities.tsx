import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { 
  Activity, 
  Calendar, 
  CheckCircle, 
  FileText, 
  PlusCircle, 
  AlertTriangle 
} from "lucide-react";

interface ActivityItem {
  id: string;
  type: "medication" | "appointment" | "test" | "registration" | "alert";
  description: string;
  timestamp: string;
  patientName?: string;
  patientId?: string;
}

interface RecentActivitiesProps {
  activities?: ActivityItem[];
  isLoading: boolean;
}

export function RecentActivities({ activities = [], isLoading }: RecentActivitiesProps) {
  const getActivityIcon = (type: string) => {
    switch (type) {
      case "medication": return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "appointment": return <Calendar className="h-5 w-5 text-blue-500" />;
      case "test": return <FileText className="h-5 w-5 text-purple-500" />;
      case "registration": return <PlusCircle className="h-5 w-5 text-indigo-500" />;
      case "alert": return <AlertTriangle className="h-5 w-5 text-amber-500" />;
      default: return <Activity className="h-5 w-5 text-gray-500" />;
    }
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Recent Activities</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-4">
            {Array(5).fill(0).map((_, i) => (
              <div key={i} className="flex items-start space-x-4">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : activities.length > 0 ? (
          <div className="space-y-4">
            {activities.map((activity) => (
              <div key={activity.id} className="flex items-start space-x-4">
                <div className="mt-0.5">
                  {getActivityIcon(activity.type)}
                </div>
                <div className="space-y-1 flex-1">
                  <p className="text-sm">{activity.description}</p>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{activity.patientName}</span>
                    <span>{activity.timestamp}</span>
                  </div>
                </div>
              </div>
            ))}
            <Button variant="ghost" className="w-full text-sm">
              View All Activities
            </Button>
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-muted-foreground">No recent activities</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}