import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// Update status options
type ProgressStatus =
  | "Stable"
  | "Getting Better"
  | "Improving"
  | "Nothing Changed"
  | "Worse"
  | "Declining";

interface AIHealthAssessmentProps {
  patientName: string;
  treatmentStartDate: string;
  summaryData: {
    symptomChanges: string;
    healthTrends: string;
    overallAssessment: string;
  };
  timelineEvents: Array<{
    date: string;
    time?: string;
    type: string;
    description: string;
    status: ProgressStatus;
    flag?: string;
  }>;
  latestWeight: number;
  checkupsCompleted: number;
}

const AIHealthAssessment: React.FC<AIHealthAssessmentProps> = ({
  patientName,
  treatmentStartDate,
  summaryData,
  timelineEvents,
  latestWeight,
  checkupsCompleted,
}) => {
  // Helper function to determine border color and badge style based on status
  const getStatusStyles = (status: ProgressStatus) => {
    switch (status) {
      case "Improving":
      case "Getting Better":
        return {
          border: "border-green-500",
          badge: "bg-green-100 text-green-800",
          icon: "↗️",
        };
      case "Declining":
      case "Worse":
        return {
          border: "border-red-500",
          badge: "bg-red-100 text-red-800",
          icon: "↘️",
        };
      case "Stable":
      case "Nothing Changed":
      default:
        return {
          border: "border-blue-500",
          badge: "bg-blue-100 text-blue-800",
          icon: "→",
        };
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>🩺 AI Health Assessment</span>
          <Badge variant="outline">
            Smart analysis of patient health data from screening to latest
            checkup
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex items-center text-sm text-muted-foreground mb-2">
            <span className="mr-4">🧪 Unknown</span>
            <span>Treatment started {treatmentStartDate}</span>
          </div>

          <section>
            <p className="text-sm leading-relaxed">
              Here is a concise health assessment summary for {patientName}:
              <br />
              <br />
              <span className="font-semibold">Symptom Changes:</span>{" "}
              {summaryData.symptomChanges}
              <br />
              <br />
              <span className="font-semibold">Health Trends:</span>{" "}
              {summaryData.healthTrends}
              <br />
              <br />
              <span className="font-semibold">Overall Assessment:</span>{" "}
              {summaryData.overallAssessment}
            </p>
          </section>

          <section>
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-md font-semibold">
                Treatment Progress Timeline
              </h3>
              <span className="text-xs text-muted-foreground">
                Showing oldest to newest
              </span>
            </div>
            <div className="space-y-2">
              {timelineEvents.map((event, index) => {
                const styles = getStatusStyles(event.status);

                return (
                  <div
                    key={index}
                    className={`flex items-start border-l-4 pl-4 py-2 ${styles.border}`}
                  >
                    <div className="flex-1">
                      <div className="flex justify-between">
                        <div className="font-medium">
                          {event.date} {event.time && `${event.time}`}
                          {event.flag && (
                            <span className="ml-2 text-xs px-1 py-0.5 bg-gray-100 rounded">
                              {event.flag}
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-xs px-2 py-1 rounded-full flex items-center gap-1 whitespace-nowrap font-medium ${styles.badge}`}
                        >
                          {styles.icon} {event.status}
                        </div>
                      </div>
                      <div className="text-sm mt-1">{event.description}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-4 bg-muted/30 p-4 rounded-lg">
            <div>
              <div className="text-sm text-muted-foreground">Latest Weight</div>
              <div className="text-2xl font-bold">{latestWeight} kg</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">
                Checkups Completed
              </div>
              <div className="text-2xl font-bold">{checkupsCompleted}</div>
            </div>
          </section>

          <div className="text-xs text-muted-foreground text-right">
            Last updated: {new Date().toLocaleString()}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default AIHealthAssessment;
