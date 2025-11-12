import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Star } from "lucide-react";
import {
  RecoveryEntry,
  updateRecoveryEntry,
} from "../services/recovery-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";

const renderStars = (score: number) => {
  return Array(10)
    .fill(0)
    .map((_, i) => (
      <Star
        key={i}
        className={`h-4 w-4 ${
          i < score ? "text-yellow-500 fill-yellow-500" : "text-gray-300"
        }`}
      />
    ));
};

export const EditMilestoneForm = () => {
  const { patientId, entryId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [entry, setEntry] = useState<RecoveryEntry | null>(null);
  const [formData, setFormData] = useState({
    recovery_subject: "",
    recovery_description: "",
    recovery_score: 5,
  });

  useEffect(() => {
    const fetchEntry = async () => {
      try {
        if (!patientId || !entryId) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Missing required parameters",
          });
          navigate(-1);
          return;
        }

        const entryRef = doc(db, "patient_recovery_journey", entryId);
        const entrySnap = await getDoc(entryRef);

        if (!entrySnap.exists()) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "Entry not found",
          });
          navigate(-1);
          return;
        }

        const entryData = entrySnap.data() as RecoveryEntry;
        setEntry(entryData);
        setFormData({
          recovery_subject: entryData.recovery_subject || "",
          recovery_description: entryData.recovery_description || "",
          recovery_score: entryData.recovery_score || 5,
        });
      } catch (error) {
        console.error("Error fetching entry:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to fetch entry details",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchEntry();
  }, [patientId, entryId, navigate, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!patientId || !entryId) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Missing required parameters",
        });
        return;
      }

      setSaving(true);
      await updateRecoveryEntry(entryId, {
        ...formData,
        patient_ref: doc(db, "patients", patientId),
        updated_at: new Date(),
      });

      toast({
        title: "Success",
        description: "Recovery milestone updated successfully",
      });
      navigate(`/recovery-journey/${patientId}`);
    } catch (error) {
      console.error("Error updating entry:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to update recovery milestone",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "recovery_score" ? parseInt(value, 10) : value,
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <Card className="max-w-2xl mx-auto p-6">
      <h2 className="text-2xl font-bold mb-6">Edit Recovery Milestone</h2>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <label
            htmlFor="recovery_subject"
            className="text-sm font-medium text-gray-700"
          >
            Milestone Title
          </label>
          <Input
            type="text"
            id="recovery_subject"
            name="recovery_subject"
            value={formData.recovery_subject}
            onChange={handleChange}
            className="w-full"
            required
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="recovery_description"
            className="text-sm font-medium text-gray-700"
          >
            Description
          </label>
          <Textarea
            id="recovery_description"
            name="recovery_description"
            value={formData.recovery_description}
            onChange={handleChange}
            rows={4}
            className="w-full"
            required
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="recovery_score"
            className="text-sm font-medium text-gray-700"
          >
            Significance Score (1-10)
          </label>
          <div className="flex items-center space-x-4">
            <Input
              type="number"
              id="recovery_score"
              name="recovery_score"
              value={formData.recovery_score}
              onChange={handleChange}
              min={1}
              max={10}
              className="w-20"
              required
            />
            <div className="flex">{renderStars(formData.recovery_score)}</div>
          </div>
          <p className="text-sm text-gray-500">
            Rate how significant this milestone is in the recovery process
            (1=Minor, 10=Major)
          </p>
        </div>

        <div className="flex gap-4">
          <Button type="submit" disabled={saving} className="flex-1">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="flex-1"
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
};
