import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Voucher, rankService } from "../rank-service";
import { formatDistanceToNow } from "date-fns";
import { Gift, Check, Ticket, CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { VoucherRedemptionFlow } from "./voucher-redemption-flow";

interface PatientVouchersProps {
  patientId: string;
}

export function PatientVouchers({ patientId }: PatientVouchersProps) {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<Voucher | null>(null);
  const [isRedemptionOpen, setIsRedemptionOpen] = useState(false);
  const { toast } = useToast();

  const loadVouchers = async () => {
    try {
      setIsLoading(true);
      const patientVouchers = await rankService.getPatientVouchers(patientId);
      setVouchers(patientVouchers);
      setError(null);
    } catch (err) {
      console.error("Error loading vouchers:", err);
      setError("Failed to load vouchers");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, [patientId]);

  const handleOpenRedemption = (voucher: Voucher) => {
    setSelectedVoucher(voucher);
    setIsRedemptionOpen(true);
  };

  const handleCloseRedemption = () => {
    setSelectedVoucher(null);
    setIsRedemptionOpen(false);
  };

  const handleVoucherRedeemed = (voucherId: string) => {
    // Update voucher status in the list
    setVouchers((prevVouchers) =>
      prevVouchers.map((voucher) =>
        voucher.id === voucherId
          ? {
              ...voucher,
              is_redeemed: true,
              redeemed_at: new Date(),
            }
          : voucher
      )
    );
  };

  if (isLoading) {
    return (
      <Card className="w-full h-48 flex items-center justify-center">
        <div className="animate-pulse">Loading vouchers...</div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="w-full">
        <CardContent className="pt-6 text-center text-destructive">
          {error}
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="w-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center">
            <Gift className="mr-2 h-5 w-5 text-primary" />
            Patient Vouchers & Rewards
          </CardTitle>
        </CardHeader>

        <CardContent>
          {vouchers.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground flex flex-col items-center">
              <Ticket className="h-8 w-8 mb-2" />
              <p>No vouchers available</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Reward</TableHead>
                  <TableHead>Issued</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vouchers.map((voucher) => (
                  <TableRow key={voucher.id}>
                    <TableCell className="font-mono">{voucher.code}</TableCell>
                    <TableCell>{voucher.description}</TableCell>
                    <TableCell>
                      {formatDistanceToNow(new Date(voucher.issued_at), {
                        addSuffix: true,
                      })}
                    </TableCell>
                    <TableCell>
                      {voucher.is_redeemed ? (
                        <Badge
                          variant="outline"
                          className="bg-green-50 text-green-700 border-green-200"
                        >
                          <Check className="mr-1 h-3 w-3" />
                          Redeemed
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-blue-50 text-blue-700 border-blue-200"
                        >
                          Available
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenRedemption(voucher)}
                        disabled={voucher.is_redeemed}
                        className="flex items-center"
                      >
                        <CreditCard className="mr-1 h-3 w-3" />
                        {voucher.is_redeemed ? "Details" : "Redeem"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>

        <CardFooter className="pt-0">
          <p className="text-xs text-muted-foreground">
            Vouchers are issued automatically when you reach new rank levels.
            Redeem them to receive benefits.
          </p>
        </CardFooter>
      </Card>

      {selectedVoucher && (
        <VoucherRedemptionFlow
          voucher={selectedVoucher}
          isOpen={isRedemptionOpen}
          onClose={handleCloseRedemption}
          onRedeemed={handleVoucherRedeemed}
        />
      )}
    </>
  );
}
