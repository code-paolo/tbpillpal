import React, { useState, useEffect } from "react";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, AlertCircle, ExternalLink } from "lucide-react";
import { format } from "date-fns";

export function DebugReminders({ tbCode }: { tbCode?: string }) {
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAllReminders = async () => {
    setLoading(true);
    setError(null);
    try {
      let q;
      if (tbCode) {
        // If tbCode is provided, filter by it
        q = query(
          collection(db, "reminders"),
          where("tb_code", "==", tbCode),
          orderBy("due_date", "desc")
        );
      } else {
        // Otherwise, get all reminders
        q = query(collection(db, "reminders"), orderBy("due_date", "desc"));
      }

      const querySnapshot = await getDocs(q);
      const reminderData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      setReminders(reminderData);
      console.log("Fetched reminders:", reminderData);
    } catch (err) {
      console.error("Error fetching reminders:", err);
      setError("Failed to fetch reminders");
    } finally {
      setLoading(false);
    }
  };

  // Format a date from Firestore Timestamp
  const formatDate = (timestamp: any) => {
    if (!timestamp) return "No date";
    try {
      // Handle Firestore Timestamp objects
      if (timestamp && typeof timestamp.toDate === "function") {
        return format(timestamp.toDate(), "PPpp");
      }
      // Handle Date objects or strings
      return format(new Date(timestamp), "PPpp");
    } catch (error) {
      return "Invalid date";
    }
  };

  // Safely stringify objects to display in debug view
  const safeStringify = (obj: any) => {
    try {
      if (!obj) return "null";
      if (typeof obj === "object") {
        // Handle references which have circular structures
        if (obj.path) return `Reference: ${obj.path}`;
        if (obj.toDate) return formatDate(obj);
        return JSON.stringify(obj, null, 2);
      }
      return String(obj);
    } catch (error) {
      return "Cannot display value";
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>
            Reminder Debugger {tbCode ? `for TB Code: ${tbCode}` : ""}
          </span>
          <Button onClick={fetchAllReminders} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : (
              "Fetch Reminders"
            )}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-4 bg-red-50 p-4 rounded-md flex items-center text-red-700">
            <AlertCircle className="h-5 w-5 mr-2" />
            {error}
          </div>
        )}

        {reminders.length === 0 && !loading ? (
          <p className="text-muted-foreground text-center py-8">
            No reminders found. Click "Fetch Reminders" to check the database.
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Found {reminders.length} reminders
            </p>

            {reminders.map((reminder) => (
              <Card key={reminder.id} className="overflow-hidden">
                <CardHeader className="bg-slate-50 py-2">
                  <CardTitle className="text-base flex justify-between">
                    <span>Type: {reminder.reminder_type}</span>
                    <span className="text-sm bg-slate-200 px-2 py-1 rounded">
                      Status: {reminder.status || "Unknown"}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <div className="text-sm space-y-1">
                    <p>
                      <strong>ID:</strong> {reminder.id}
                    </p>
                    <p>
                      <strong>TB Code:</strong> {reminder.tb_code}
                    </p>
                    <p>
                      <strong>Due Date:</strong> {formatDate(reminder.due_date)}
                    </p>
                    <p>
                      <strong>Created At:</strong>{" "}
                      {formatDate(reminder.created_at)}
                    </p>
                    <p>
                      <strong>Notes:</strong> {reminder.notes}
                    </p>

                    {/* Links area */}
                    <div className="mt-2 pt-2 border-t">
                      <p>
                        <strong>Linked Items:</strong>
                      </p>
                      <ul className="list-disc ml-5 space-y-1">
                        <li>
                          <strong>Linked Table:</strong>{" "}
                          {reminder.linked_table || "Not set"}
                        </li>
                        <li>
                          <strong>Linked ID:</strong>{" "}
                          {reminder.linked_id || "Not set"}
                        </li>

                        {reminder.medication_intake_ref && (
                          <li>
                            <strong>Medication Intake Ref:</strong>{" "}
                            {safeStringify(reminder.medication_intake_ref)}
                          </li>
                        )}

                        {reminder.medication_refills_ref && (
                          <li>
                            <strong>Medication Refill Ref:</strong>{" "}
                            {safeStringify(reminder.medication_refills_ref)}
                          </li>
                        )}

                        {reminder.monthly_checkup_ref && (
                          <li>
                            <strong>Monthly Checkup Ref:</strong>{" "}
                            {safeStringify(reminder.monthly_checkup_ref)}
                          </li>
                        )}
                      </ul>
                    </div>

                    {/* Debug data button */}
                    <details className="mt-4 pt-2 border-t">
                      <summary className="cursor-pointer text-sm text-blue-600 hover:text-blue-800 flex items-center">
                        <ExternalLink className="h-4 w-4 mr-1" />
                        View Raw Data
                      </summary>
                      <pre className="mt-2 p-2 bg-gray-100 rounded-md overflow-x-auto text-xs">
                        {JSON.stringify(
                          reminder,
                          (key, value) => {
                            if (
                              value &&
                              typeof value === "object" &&
                              value.type === "document"
                            ) {
                              return `[Document Reference: ${value.path}]`;
                            }
                            return value;
                          },
                          2
                        )}
                      </pre>
                    </details>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
