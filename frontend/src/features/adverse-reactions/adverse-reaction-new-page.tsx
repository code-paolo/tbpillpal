import { useNavigate } from "react-router-dom";
import { AdverseReactionForm } from "./components/adverse-reaction-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export function AdverseReactionNewPage() {
  const navigate = useNavigate();

  const handleBack = () => {
    navigate("/dashboard/adverse-reactions");
  };

  const handleSuccess = (reactionId: string) => {
    navigate("/dashboard/adverse-reactions");
  };

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" onClick={handleBack} className="p-2">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Report New Adverse Reaction
          </h1>
          <p className="text-muted-foreground">
            Report and assess adverse reactions with comprehensive severity
            checking
          </p>
        </div>
      </div>

      <AdverseReactionForm onSuccess={handleSuccess} onCancel={handleBack} />
    </div>
  );
}
