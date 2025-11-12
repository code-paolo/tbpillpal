import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigate } from "react-router-dom";

interface Patient {
  id: string;
  name: string;
  tb_code: string;
  status: "active" | "completed" | "defaulted" | "new";
  lastVisit?: string;
}

interface PatientSummaryProps {
  patients?: Patient[];
  isLoading: boolean;
  showAll?: boolean;
}

export function PatientSummary({ patients = [], isLoading, showAll = false }: PatientSummaryProps) {
  const navigate = useNavigate();
  const displayPatients = showAll ? patients : patients.slice(0, 5);
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300";
      case "completed": return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300";
      case "defaulted": return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300";
      case "new": return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300";
      default: return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300";
    }
  };
  
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {showAll ? "All Patients" : "Recent Patients"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          Array(5).fill(0).map((_, i) => (
            <div key={i} className="flex items-center space-x-4">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-[200px]" />
                <Skeleton className="h-4 w-[150px]" />
              </div>
            </div>
          ))
        ) : displayPatients.length > 0 ? (
          <>
            <div className="space-y-3">
              {displayPatients.map((patient) => (
                <div key={patient.id} className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Avatar>
                      <AvatarFallback>{getInitials(patient.name)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-medium">{patient.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {patient.tb_code}
                        {patient.lastVisit && ` • Last visit: ${patient.lastVisit}`}
                      </p>
                    </div>
                  </div>
                  <Badge className={getStatusColor(patient.status)}>
                    {patient.status.charAt(0).toUpperCase() + patient.status.slice(1)}
                  </Badge>
                </div>
              ))}
            </div>
            <Button 
              variant="outline" 
              className="w-full"
              onClick={() => navigate("/dashboard/patients")}
            >
              {showAll ? "Manage Patients" : "View All Patients"}
            </Button>
          </>
        ) : (
          <div className="text-center py-4">
            <p className="text-muted-foreground">No patients found</p>
            <Button 
              variant="outline" 
              className="mt-2"
              onClick={() => navigate("/dashboard/patients")}
            >
              Add New Patient
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}