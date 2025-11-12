import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

interface TreatmentData {
  patientName: string;
  patientId: string;
  tb_code: string;
  progress: number;
  phase: string;
  daysRemaining: number;
  totalDays: number;
}

interface TreatmentProgressProps {
  data?: TreatmentData[];
  isLoading: boolean;
  showAll?: boolean;
}

export function TreatmentProgress({ 
  data = [], 
  isLoading, 
  showAll = false 
}: TreatmentProgressProps) {
  const navigate = useNavigate();
  const displayTreatments = showAll ? data : data.slice(0, 3);
  
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {showAll ? "All Treatment Plans" : "Treatment Progress"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-[200px]" />
                <Skeleton className="h-4 w-[100px]" />
              </div>
              <Skeleton className="h-2 w-full" />
              <div className="flex justify-between">
                <Skeleton className="h-4 w-[150px]" />
                <Skeleton className="h-4 w-[80px]" />
              </div>
            </div>
          ))
        ) : displayTreatments.length > 0 ? (
          <>
            <div className="space-y-6">
              {displayTreatments.map((treatment) => (
                <div key={treatment.patientId} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-medium">{treatment.patientName}</p>
                      <p className="text-sm text-muted-foreground">{treatment.tb_code}</p>
                    </div>
                    <span className="text-sm font-medium">{treatment.progress}%</span>
                  </div>
                  <Progress value={treatment.progress} className="h-2" />
                  <div className="flex justify-between text-sm">
                    <span>Phase: {treatment.phase}</span>
                    <span>{treatment.daysRemaining} days remaining</span>
                  </div>
                </div>
              ))}
            </div>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => navigate("/dashboard/treatment-plans")}
            >
              {showAll ? "Manage Treatment Plans" : "View All Treatment Plans"}
            </Button>
          </>
        ) : (
          <div className="text-center py-4">
            <p className="text-muted-foreground">No active treatment plans</p>
            <Button 
              variant="outline" 
              className="mt-2"
              onClick={() => navigate("/dashboard/treatment-plans")}
            >
              Create Treatment Plan
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}