import React, { useState, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DateReminderModalProps,
  ExtendedReminder,
} from "../types/reminder-types";
import { ReminderDetailModal } from "./reminder-detail-modal";

export function DateReminderModal({
  isOpen,
  onClose,
  date,
  reminders,
  patientName,
  onStatusChange,
}: DateReminderModalProps) {
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedReminder, setSelectedReminder] =
    useState<ExtendedReminder | null>(null);
  const [animateIn, setAnimateIn] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Trigger animation after component mounts
      setTimeout(() => setAnimateIn(true), 50);
    } else {
      setAnimateIn(false);
    }
  }, [isOpen]);

  const handleViewReminder = (reminder: ExtendedReminder) => {
    setSelectedReminder(reminder);
    setDetailModalOpen(true);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent>
          {/* Date reminder modal content can be implemented here */}
          <div className="p-4">
            <h2 className="text-lg font-semibold mb-4">
              Reminders for {date.toLocaleDateString()}
            </h2>
            {reminders.length === 0 ? (
              <p className="text-muted-foreground">
                No reminders for this date.
              </p>
            ) : (
              <div className="space-y-2">
                {reminders.map((reminder) => (
                  <div
                    key={reminder.id}
                    className="p-3 border rounded-lg cursor-pointer hover:bg-gray-50"
                    onClick={() => handleViewReminder(reminder)}
                  >
                    <div className="font-medium">{reminder.reminder_type}</div>
                    <div className="text-sm text-muted-foreground">
                      {reminder.notes || "No notes"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {selectedReminder && (
        <ReminderDetailModal
          reminder={selectedReminder}
          isOpen={detailModalOpen}
          onClose={() => setDetailModalOpen(false)}
          onStatusChange={onStatusChange || (async () => false)}
          onEditReminder={(onStatusChange || (async () => false)) as any}
          patientName={patientName}
        />
      )}
    </>
  );
}
