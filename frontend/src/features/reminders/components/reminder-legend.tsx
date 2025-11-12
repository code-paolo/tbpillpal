import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ReminderLegendProps {
  uniqueStatusTypes?: string[];
}

export function ReminderLegend({
  uniqueStatusTypes = [],
}: ReminderLegendProps) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Reminder Legend</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <Tabs defaultValue="types">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="types">Types</TabsTrigger>
            <TabsTrigger value="status">Status</TabsTrigger>
            <TabsTrigger value="holidays">Holidays</TabsTrigger>
          </TabsList>

          <TabsContent value="types" className="pt-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                <span className="text-xs">Medication</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                <span className="text-xs">Monthly Checkup</span>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="status" className="pt-2">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="warning" className="h-5 text-xs">
                  Pending
                </Badge>
                <span className="text-xs">Not yet completed</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="success" className="h-5 text-xs">
                  Completed
                </Badge>
                <span className="text-xs">Successfully completed</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="destructive" className="h-5 text-xs">
                  Missed
                </Badge>
                <span className="text-xs">Not done in time</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-5 text-xs">
                  Invalid
                </Badge>
                <span className="text-xs">No longer applicable</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="h-5 text-xs">
                  For Review
                </Badge>
                <span className="text-xs">Pending for approval</span>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="holidays" className="pt-2">
            <div className="space-y-2">
              {/* National Holidays */}
              <div className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground">
                  National Holidays
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#dc2626" }}
                  ></div>
                  <span className="text-xs">🇵🇭 Regular National</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#2563eb" }}
                  ></div>
                  <span className="text-xs">🇵🇭 Special Non-Working</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#7c3aed" }}
                  ></div>
                  <span className="text-xs">🇵🇭 Special Working</span>
                </div>
              </div>

              {/* Regional Holidays */}
              <div className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground">
                  Regional Holidays
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#ea580c" }}
                  ></div>
                  <span className="text-xs">🏛️ Regional Regular</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#0891b2" }}
                  ></div>
                  <span className="text-xs">🏛️ Regional Special</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#9333ea" }}
                  ></div>
                  <span className="text-xs">🏛️ Regional Working</span>
                </div>
              </div>

              {/* Local & Custom Holidays */}
              <div className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground">
                  Local & Custom
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#16a34a" }}
                  ></div>
                  <span className="text-xs">🏢 Local Regular</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#059669" }}
                  ></div>
                  <span className="text-xs">🏢 Local Special</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#0d9488" }}
                  ></div>
                  <span className="text-xs">🏢 Local Working</span>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: "#6b7280" }}
                  ></div>
                  <span className="text-xs">📅 Custom Holiday</span>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
