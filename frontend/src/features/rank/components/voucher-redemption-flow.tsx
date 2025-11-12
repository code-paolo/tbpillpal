import { useState } from "react";
import { Voucher, rankService } from "../rank-service";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Check,
  ChevronRight,
  CopyCheck,
  Gift,
  Ticket,
  X,
  Camera,
  Upload,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";
import { Separator } from "@/components/ui/separator";

interface VoucherRedemptionFlowProps {
  voucher: Voucher;
  isOpen: boolean;
  onClose: () => void;
  onRedeemed: (voucherId: string) => void;
}

export function VoucherRedemptionFlow({
  voucher,
  isOpen,
  onClose,
  onRedeemed,
}: VoucherRedemptionFlowProps) {
  const [step, setStep] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [remarks, setRemarks] = useState<string>("");
  const [proofType, setProofType] = useState<"upload" | "manual">("manual");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const { toast } = useToast();

  const handleNext = () => {
    setStep(step + 1);
  };

  const handleBack = () => {
    setStep(step - 1);
  };

  const handleReset = () => {
    setStep(1);
    setRemarks("");
    setProofType("manual");
    setProofFile(null);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setProofFile(e.target.files[0]);
    }
  };

  const handleRedeem = async () => {
    if (voucher.is_redeemed) {
      toast({
        title: "Already Redeemed",
        description: "This voucher has already been redeemed.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsLoading(true);

      // If we had a file upload, we would normally upload it here
      // For now, we'll just include the filename in the remarks if a file was selected
      let fullRemarks = remarks;
      if (proofFile) {
        fullRemarks += ` (Proof provided: ${proofFile.name})`;
      }

      await rankService.redeemVoucher(voucher.id!, fullRemarks);

      // Move to the success step
      setStep(4);

      toast({
        title: "Voucher Redeemed",
        description: "The voucher has been successfully redeemed.",
      });

      // Notify parent component that voucher was redeemed
      onRedeemed(voucher.id!);
    } catch (error) {
      console.error("Error redeeming voucher:", error);
      toast({
        title: "Redemption Failed",
        description:
          "There was an error redeeming the voucher. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <div className="space-y-4 py-4">
            <div className="rounded-lg border p-4 bg-muted/30">
              <div className="flex items-center">
                <Ticket className="h-6 w-6 mr-2 text-primary" />
                <h3 className="text-lg font-medium">Voucher Details</h3>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <Label className="text-muted-foreground">Voucher Code</Label>
                  <p className="font-mono text-lg">{voucher.code}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Description</Label>
                  <p>{voucher.description}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Reward Type</Label>
                  <p className="capitalize">{voucher.reward_type}</p>
                </div>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Review the voucher details before proceeding with redemption.
            </p>
          </div>
        );

      case 2:
        return (
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="remarks">Redemption Notes</Label>
              <Textarea
                id="remarks"
                placeholder="Add any notes about this redemption (optional)"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="mt-1"
                rows={4}
              />
              <p className="text-xs text-muted-foreground mt-2">
                These notes will be recorded with the redemption for
                administrative purposes.
              </p>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-4 py-4">
            <div className="flex flex-col items-center justify-center space-y-4">
              <div className="grid grid-cols-2 gap-4 w-full">
                <Button
                  type="button"
                  variant={proofType === "manual" ? "default" : "outline"}
                  className="flex flex-col items-center justify-center h-24"
                  onClick={() => setProofType("manual")}
                >
                  <CopyCheck className="h-8 w-8 mb-2" />
                  <span>Manual Verification</span>
                </Button>
                <Button
                  type="button"
                  variant={proofType === "upload" ? "default" : "outline"}
                  className="flex flex-col items-center justify-center h-24"
                  onClick={() => setProofType("upload")}
                >
                  <Upload className="h-8 w-8 mb-2" />
                  <span>Upload Proof</span>
                </Button>
              </div>

              {proofType === "upload" && (
                <div className="w-full mt-4">
                  <Label htmlFor="proof-upload">Upload Redemption Proof</Label>
                  <div className="mt-2">
                    <div className="flex items-center justify-center w-full">
                      <label
                        htmlFor="proof-upload"
                        className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer bg-muted/30 hover:bg-muted/50"
                      >
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          {proofFile ? (
                            <>
                              <Check className="w-8 h-8 mb-2 text-green-500" />
                              <p className="text-sm text-muted-foreground">
                                {proofFile.name}
                              </p>
                            </>
                          ) : (
                            <>
                              <Upload className="w-8 h-8 mb-2 text-muted-foreground" />
                              <p className="text-sm text-muted-foreground">
                                Click to upload proof of redemption
                              </p>
                              <p className="text-xs text-muted-foreground">
                                PNG, JPG, PDF (max 10MB)
                              </p>
                            </>
                          )}
                        </div>
                        <Input
                          id="proof-upload"
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={handleFileChange}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 4:
        return (
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="rounded-full bg-green-100 p-3">
              <Check className="h-8 w-8 text-green-600" />
            </div>
            <h3 className="text-xl font-semibold">
              Voucher Redeemed Successfully
            </h3>
            <p className="text-muted-foreground">
              Your voucher has been redeemed. Thank you for your continued
              participation in the TB treatment program!
            </p>
          </div>
        );

      default:
        return null;
    }
  };

  const renderStepIndicator = () => {
    return (
      <div className="flex items-center justify-center mb-6">
        {[1, 2, 3, 4].map((s) => (
          <div key={s} className="flex items-center">
            <div
              className={cn(
                "flex items-center justify-center w-8 h-8 rounded-full border",
                s === step
                  ? "bg-primary text-primary-foreground border-primary"
                  : s < step
                  ? "bg-primary/20 text-primary border-primary/20"
                  : "bg-muted text-muted-foreground border-muted"
              )}
            >
              {s < step ? <Check className="h-4 w-4" /> : <span>{s}</span>}
            </div>
            {s < 4 && (
              <div
                className={cn(
                  "w-12 h-0.5",
                  s < step ? "bg-primary" : "bg-muted"
                )}
              />
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderStepTitle = () => {
    switch (step) {
      case 1:
        return "Review Voucher";
      case 2:
        return "Redemption Notes";
      case 3:
        return "Verification Method";
      case 4:
        return "Redemption Complete";
      default:
        return "Voucher Redemption";
    }
  };

  const renderStepDescription = () => {
    switch (step) {
      case 1:
        return "Review the voucher details before redemption.";
      case 2:
        return "Add any notes about this redemption.";
      case 3:
        return "Choose how to verify this redemption.";
      case 4:
        return "Your voucher has been successfully redeemed.";
      default:
        return "";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{renderStepTitle()}</DialogTitle>
          <DialogDescription>{renderStepDescription()}</DialogDescription>
        </DialogHeader>

        {step !== 4 && renderStepIndicator()}

        {renderStepContent()}

        <DialogFooter className={step === 4 ? "sm:justify-center" : ""}>
          {step === 1 && (
            <>
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button onClick={handleNext}>
                Next
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <Button variant="outline" onClick={handleBack}>
                Back
              </Button>
              <Button onClick={handleNext}>
                Next
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </>
          )}

          {step === 3 && (
            <>
              <Button variant="outline" onClick={handleBack}>
                Back
              </Button>
              <Button
                onClick={handleRedeem}
                disabled={isLoading}
                className="min-w-[100px]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Redeeming...
                  </>
                ) : (
                  "Redeem Voucher"
                )}
              </Button>
            </>
          )}

          {step === 4 && <Button onClick={handleClose}>Close</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
