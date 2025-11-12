import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Trophy,
  CheckCircle,
  Heart,
  Star,
  Sparkles,
  Calendar,
  FileText,
  User,
  Clock,
} from "lucide-react";

interface TreatmentCompletionModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  patientData: {
    tbCode: string;
    patientName?: string;
    treatmentStartDate?: Date;
    treatmentEndDate?: Date;
    finalSputumResult?: string;
    treatmentDuration?: number; // in days
  };
  onViewPatientRecord?: () => void;
  onCreateFollowUpPlan?: () => void;
}

export function TreatmentCompletionModal({
  isOpen,
  onOpenChange,
  patientData,
  onViewPatientRecord,
}: TreatmentCompletionModalProps) {
  const [showConfetti, setShowConfetti] = useState(true);

  const formatDuration = (days: number) => {
    const months = Math.floor(days / 30);
    const remainingDays = days % 30;
    if (months > 0) {
      return `${months} month${months > 1 ? "s" : ""} ${
        remainingDays > 0
          ? `and ${remainingDays} day${remainingDays > 1 ? "s" : ""}`
          : ""
      }`;
    }
    return `${days} day${days > 1 ? "s" : ""}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-center space-y-4">
          {/* Celebration Header */}
          <div className="flex flex-col items-center space-y-4">
            <div className="relative">
              {/* Main Trophy Icon */}
              <div className="w-24 h-24 bg-gradient-to-br from-yellow-400 via-yellow-500 to-amber-600 rounded-full flex items-center justify-center shadow-2xl ring-4 ring-yellow-200 ring-opacity-50">
                <Trophy className="w-12 h-12 text-white" />
              </div>

              {/* Floating Icons Animation */}
              {showConfetti && (
                <>
                  <div className="absolute -top-2 -right-2 animate-bounce">
                    <Star className="w-6 h-6 text-yellow-400" />
                  </div>
                  <div className="absolute -bottom-1 -left-2 animate-pulse">
                    <Sparkles className="w-5 h-5 text-pink-400" />
                  </div>
                  <div className="absolute top-6 -left-4 animate-ping">
                    <Heart className="w-4 h-4 text-red-400" />
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <DialogTitle className="text-3xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                🎉 TREATMENT COMPLETED! 🎉
              </DialogTitle>
              <DialogDescription className="text-lg text-green-700 font-medium">
                Patient has been successfully CURED of Tuberculosis
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Patient Information Card */}
        <Card className="border-2 border-green-200 bg-gradient-to-r from-green-50 to-emerald-50">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                  <User className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">
                    {patientData.patientName || "Patient"}
                  </h3>
                  <p className="text-sm text-gray-600">
                    TB Code: {patientData.tbCode}
                  </p>
                </div>
              </div>
              <Badge
                variant="secondary"
                className="bg-green-100 text-green-800 text-lg px-4 py-2 font-bold"
              >
                CURED ✓
              </Badge>
            </div>

            {/* Treatment Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              {patientData.treatmentStartDate && (
                <div className="flex items-center space-x-3 p-3 bg-white/70 rounded-lg border border-green-100">
                  <Calendar className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      Treatment Started
                    </p>
                    <p className="text-sm text-gray-600">
                      {patientData.treatmentStartDate.toLocaleDateString()}
                    </p>
                  </div>
                </div>
              )}

              {patientData.treatmentEndDate && (
                <div className="flex items-center space-x-3 p-3 bg-white/70 rounded-lg border border-green-100">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      Treatment Completed
                    </p>
                    <p className="text-sm text-gray-600">
                      {patientData.treatmentEndDate.toLocaleDateString()}
                    </p>
                  </div>
                </div>
              )}

              {patientData.treatmentDuration && (
                <div className="flex items-center space-x-3 p-3 bg-white/70 rounded-lg border border-green-100">
                  <Clock className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      Treatment Duration
                    </p>
                    <p className="text-sm text-gray-600">
                      {formatDuration(patientData.treatmentDuration)}
                    </p>
                  </div>
                </div>
              )}

              {patientData.finalSputumResult && (
                <div className="flex items-center space-x-3 p-3 bg-white/70 rounded-lg border border-green-100">
                  <FileText className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-sm font-medium text-gray-700">
                      Final Sputum Result
                    </p>
                    <p className="text-sm text-green-600 font-medium">
                      {patientData.finalSputumResult}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Success Message */}
        <div className="bg-gradient-to-r from-green-100 via-emerald-50 to-green-100 border border-green-200 rounded-lg p-6 text-center">
          <div className="flex justify-center mb-3">
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h3 className="text-lg font-bold text-green-800 mb-2">
            Outstanding Achievement!
          </h3>
          <p className="text-green-700">
            This patient has successfully completed the full{" "}
            <strong>Category 1 2HRZE/4HR</strong> and achieved a{" "}
            <strong>negative sputum result</strong>. They are now officially
            <strong className="text-green-800"> CURED</strong> of tuberculosis.
          </p>
        </div>

        {/* Next Steps */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="font-semibold text-blue-800 mb-2 flex items-center">
            <Star className="w-4 h-4 mr-2" />
            What's Next?
          </h4>
          <ul className="text-sm text-blue-700 space-y-1">
            <li>• Patient no longer requires daily TB medication</li>
            <li>• Continue healthy lifestyle practices</li>
            <li>• Watch for any returning symptoms</li>
          </ul>
        </div>

        <DialogFooter className="gap-3">
          <Button
            onClick={() => onOpenChange(false)}
            className="bg-green-600 hover:bg-green-700 text-white px-6"
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            Complete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
