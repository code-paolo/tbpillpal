import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Users,
  Stethoscope,
  FlaskConical,
  ClipboardList,
  Activity,
  PillIcon,
  CalendarCheck2,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { Link } from "react-router-dom";

interface WorkflowGuideProps {
  workflowStatus: {
    hasPatients: boolean;
    hasScreenings: boolean;
    hasTreatmentPlans: boolean;
    hasMedicationIntakes: boolean;
    hasMonthlyCheckups: boolean;
  };
}

export function WorkflowGuide({ workflowStatus }: WorkflowGuideProps) {
  const {
    hasPatients,
    hasScreenings,
    hasTreatmentPlans,
    hasMedicationIntakes,
    hasMonthlyCheckups,
  } = workflowStatus;

  const workflowSteps = [
    {
      title: "Register Patients",
      description: "Add patients to the system",
      icon: <Users className="h-5 w-5" />,
      path: "/dashboard/patients/new",
      buttonText: "Add Patient",
      completed: hasPatients,
    },
    {
      title: "TB Screening",
      description: "Conduct screening for TB symptoms",
      icon: <Stethoscope className="h-5 w-5" />,
      path: "/dashboard/screening",
      buttonText: "New Screening",
      completed: hasScreenings,
    },
    {
      title: "Lab Tests",
      description: "Record diagnostic test results",
      icon: <FlaskConical className="h-5 w-5" />,
      path: "/dashboard/lab-results",
      buttonText: "Add Results",
      completed: hasScreenings,
    },
    {
      title: "Create Treatment Plans",
      description: "Set up treatment regimens",
      icon: <ClipboardList className="h-5 w-5" />,
      path: "/dashboard/treatment-plans/new",
      buttonText: "New Plan",
      completed: hasTreatmentPlans,
    },
    {
      title: "Medication Management",
      description: "Record medication intake",
      icon: <PillIcon className="h-5 w-5" />,
      path: "/dashboard/medication-intakes",
      buttonText: "Record Intake",
      completed: hasMedicationIntakes,
    },
    {
      title: "Monthly Checkups",
      description: "Schedule and record regular checkups",
      icon: <CalendarCheck2 className="h-5 w-5" />,
      path: "/dashboard/checkups/new",
      buttonText: "New Checkup",
      completed: hasMonthlyCheckups,
    },
    {
      title: "Track Progress",
      description: "Monitor treatment adherence and outcomes",
      icon: <Activity className="h-5 w-5" />,
      path: "/dashboard/insights",
      buttonText: "View Insights",
      completed: hasMedicationIntakes && hasMonthlyCheckups,
    },
  ];

  return (
    <Card
      data-tour-id="workflow-guide"
      className="mt-8 border-none shadow-md"
      variant="gradient"
    >
      <CardHeader className="bg-gradient-to-r from-primary/10 to-accent/5 border-b">
        <CardTitle className="flex items-center text-primary">
          <CheckCircle className="h-5 w-5 mr-2 text-accent" />
          TB Treatment Workflow Guide
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        {!hasPatients && (
          <Alert
            variant="warning"
            className="mb-6 border-l-4 border-l-warning shadow-sm"
          >
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Get Started</AlertTitle>
            <AlertDescription>
              You haven't added any patients yet. Start by registering a
              patient.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {workflowSteps.map((step, index) => (
            <div
              key={index}
              className={`flex flex-col p-5 rounded-lg transition-all duration-200 ${
                step.completed
                  ? "bg-gradient-to-br from-accent/5 to-primary/5 border border-accent/10"
                  : "bg-background border border-border hover:border-primary/20"
              }`}
            >
              <div className="flex items-center mb-3">
                <div
                  className={`rounded-full p-2 ${
                    step.completed
                      ? "bg-accent/20 text-primary"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  {step.icon}
                </div>
                <div className="ml-3 font-medium flex-1">{step.title}</div>
                {step.completed && (
                  <Badge
                    variant="outline"
                    className="ml-2 bg-accent/10 text-primary border-accent/30"
                  >
                    Complete
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mb-4 min-h-[40px]">
                {step.description}
              </p>
              <div className="mt-auto">
                <Link to={step.path} className="w-full">
                  <Button
                    variant={step.completed ? "accent-outline" : "default"}
                    size="sm"
                    className="w-full group"
                  >
                    <span className="flex items-center justify-center">
                      {step.buttonText}
                      <ArrowRight className="ml-2 h-4 w-4 opacity-70 group-hover:translate-x-1 transition-transform" />
                    </span>
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
