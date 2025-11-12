import { useState, useEffect, useCallback } from "react";
import { notificationCheckService } from "@/services/notification-check-service";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "./use-auth";

/**
 * Hook to periodically check for missed and upcoming reminders
 *
 * @param intervalMinutes How often to check for reminders (in minutes)
 * @param autoStart Whether to start checking automatically
 * @returns Functions to control the checker
 */
export function useNotificationChecker(
  intervalMinutes: number = 30,
  autoStart: boolean = true
) {
  const [isRunning, setIsRunning] = useState(autoStart);
  const [isChecking, setIsChecking] = useState(false);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [missedCount, setMissedCount] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const { toast } = useToast();
  const { user } = useAuth();

  // Start the checker
  const startChecker = useCallback(() => {
    setIsRunning(true);
  }, []);

  // Stop the checker
  const stopChecker = useCallback(() => {
    setIsRunning(false);
  }, []);

  // Run the check now
  const checkNow = useCallback(async () => {
    if (!user?.uid || isChecking) return;

    setIsChecking(true);
    try {
      // Check for missed reminders
      const missedReminders =
        await notificationCheckService.checkForMissedReminders();
      setMissedCount(missedReminders);

      // Check for upcoming reminders
      const upcomingReminders =
        await notificationCheckService.checkForUpcomingReminders();
      setUpcomingCount(upcomingReminders);

      setLastChecked(new Date());

      // Only show toast if we found something
      if (missedReminders > 0 || upcomingReminders > 0) {
        toast({
          title: "Reminder Check Complete",
          description: `Found ${missedReminders} missed and ${upcomingReminders} upcoming reminders`,
        });
      }
    } catch (error) {
      console.error("Error checking reminders:", error);
      toast({
        variant: "destructive",
        title: "Reminder Check Failed",
        description: "An error occurred while checking reminders",
      });
    } finally {
      setIsChecking(false);
    }
  }, [user?.uid, isChecking, toast]);

  // Set up the periodic check
  useEffect(() => {
    if (!isRunning || !user?.uid) return;

    // Run the check immediately at startup if auto-starting
    if (autoStart && !lastChecked) {
      checkNow();
    }

    // Set up the interval
    const interval = setInterval(() => {
      checkNow();
    }, intervalMinutes * 60 * 1000);

    return () => {
      clearInterval(interval);
    };
  }, [isRunning, intervalMinutes, checkNow, user?.uid, autoStart, lastChecked]);

  return {
    isRunning,
    isChecking,
    lastChecked,
    missedCount,
    upcomingCount,
    startChecker,
    stopChecker,
    checkNow,
  };
}
