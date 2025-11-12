import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  format,
  differenceInDays,
  differenceInMonths,
  differenceInYears,
} from "date-fns";
import {
  ChevronLeft,
  FileText,
  Download,
  AlertCircle,
  Loader2,
  Calendar,
  User,
  Clock,
  FileX,
  Eye,
  Skull,
  Brain,
  Info,
  ChevronDown,
  ChevronUp,
  MapPin,
  Phone,
  Mail,
  UserX,
  Activity,
  Heart,
  Stethoscope,
  ClipboardList,
  TrendingDown,
  Shield,
  ExternalLink,
  Archive,
  BookOpen,
  Target,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Pill,
  TestTube,
} from "lucide-react";

import { getDeceasedRecordById } from "@/services/deceased-service";
import { createGroqChatCompletion } from "@/services/groq-api-service";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { HeadTitle } from "@/components/head-title";
import { cn } from "@/lib/utils";

// Constants for better maintainability
const SUPPORTED_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "bmp",
  "svg",
];
const DATE_FORMAT = "MMMM d, yyyy";
const DATETIME_FORMAT = "MMMM d, yyyy 'at' h:mm a";
const LOADING_MESSAGES = {
  LOADING: "Loading record details...",
  ERROR: "Failed to load record details",
  NOT_FOUND: "Record not found",
  AI_INSIGHTS: "Generating AI insights...",
} as const;

// Enhanced type definitions for comprehensive deceased record information
interface DeceasedRecord {
  id: string;
  patientName: string;
  patientId?: string;
  dateOfDeath: Date;
  causeOfDeath: string;
  proofType: string;
  recordedBy?: string;
  recordedAt: Date;
  notes?: string;
  documents: string[];

  // Enhanced patient information
  tbCode?: string;
  age?: number;
  sex?: string;
  contactNumber?: string;
  address?: string;

  // Treatment history
  treatmentStartDate?: Date;
  treatmentEndDate?: Date;
  treatmentDuration?: number;
  treatmentStatus?: string;
  lastTreatmentPlan?: string;

  // Medical history
  comorbidities?: string[];
  tbType?: string;
  rifampicinResistant?: boolean;
  previousTreatmentHistory?: string;

  // Death circumstances
  placeOfDeath?: string;
  timeOfDeath?: string;
  attendingPhysician?: string;
  immediateFamily?: string[];

  // Statistical data
  treatmentCompletionRate?: number;
  adherenceRate?: number;
  lastCheckupDate?: Date;
}

interface DocumentCardProps {
  url: string;
  index: number;
}

interface InfoItemProps {
  label: string;
  value: string;
  icon?: React.ReactNode;
  className?: string;
}

// Extract document card into reusable component with cleaner design
function DocumentCard({ url, index }: DocumentCardProps) {
  const fileExtension = url.split(".").pop()?.toLowerCase() || "";
  const isImage = SUPPORTED_IMAGE_EXTENSIONS.includes(fileExtension);
  const fileName = getFileNameFromUrl(url);

  const handleDownload = () => {
    window.open(url, "_blank");
  };

  const handleView = () => {
    window.open(url, "_blank");
  };

  return (
    <div className="group bg-background rounded-lg p-4 transition-all duration-200 hover:bg-muted/50 border-0">
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 bg-muted/30 rounded-lg flex items-center justify-center flex-shrink-0">
          {isImage ? (
            <img
              src={url}
              alt={`Supporting document ${index + 1}: ${fileName}`}
              className="h-14 w-14 object-cover rounded-md"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                e.currentTarget.nextElementSibling?.classList.remove("hidden");
              }}
            />
          ) : null}

          <div
            className={cn(
              "flex items-center justify-center",
              isImage && "hidden"
            )}
          >
            <FileText className="h-6 w-6 text-muted-foreground" />
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-sm truncate">{fileName}</h4>
          <Badge variant="secondary" className="text-xs mt-1">
            {fileExtension.toUpperCase()}
          </Badge>
        </div>

        <div className="flex gap-2 flex-shrink-0">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleView}
            className="h-8 px-3 text-xs"
            aria-label={`View ${fileName}`}
          >
            <Eye className="h-3 w-3 mr-1" />
            View
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleDownload}
            className="h-8 px-3 text-xs"
            aria-label={`Download ${fileName}`}
          >
            <Download className="h-3 w-3 mr-1" />
            Download
          </Button>
        </div>
      </div>
    </div>
  );
}

// Extract info item into reusable component with cleaner design
function InfoItem({ label, value, icon, className }: InfoItemProps) {
  return (
    <div className={cn("py-4", className)}>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
      </div>
      <p className="text-base font-medium leading-relaxed text-foreground">
        {value}
      </p>
    </div>
  );
}

// Comprehensive Patient Information Card
function PatientInformationCard({ record }: { record: DeceasedRecord }) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <User className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Patient Demographics</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Full Name
              </label>
              <p className="text-base font-semibold text-foreground">
                {record.patientName}
              </p>
            </div>
            {record.tbCode && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  TB Code
                </label>
                <p className="text-base text-foreground font-mono bg-muted px-2 py-1 rounded">
                  {record.tbCode}
                </p>
              </div>
            )}
            {record.age && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Age at Death
                </label>
                <p className="text-base text-foreground">
                  {record.age} years old
                </p>
              </div>
            )}
          </div>
          <div className="space-y-3">
            {record.sex && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Sex
                </label>
                <p className="text-base text-foreground capitalize">
                  {record.sex}
                </p>
              </div>
            )}
            {record.contactNumber && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  <Phone className="h-3 w-3 inline mr-1" />
                  Contact Number
                </label>
                <p className="text-base text-foreground">
                  {record.contactNumber}
                </p>
              </div>
            )}
            {record.address && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  <MapPin className="h-3 w-3 inline mr-1" />
                  Address
                </label>
                <p className="text-base text-foreground">{record.address}</p>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Treatment History Card
function TreatmentHistoryCard({ record }: { record: DeceasedRecord }) {
  const calculateTreatmentDuration = () => {
    if (record.treatmentStartDate && record.dateOfDeath) {
      const days = differenceInDays(
        record.dateOfDeath,
        record.treatmentStartDate
      );
      const months = differenceInMonths(
        record.dateOfDeath,
        record.treatmentStartDate
      );
      return { days, months };
    }
    return null;
  };

  const duration = calculateTreatmentDuration();

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <Stethoscope className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Treatment History</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            {record.treatmentStartDate && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Treatment Start Date
                </label>
                <p className="text-base text-foreground">
                  {format(record.treatmentStartDate, DATE_FORMAT)}
                </p>
              </div>
            )}
            {record.treatmentStatus && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Treatment Status
                </label>
                <div className="inline-flex items-center gap-1">
                  {record.treatmentStatus === "Completed" ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : record.treatmentStatus === "Ongoing" ? (
                    <Activity className="h-4 w-4 text-blue-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600" />
                  )}
                  <span className="text-base text-foreground">
                    {record.treatmentStatus}
                  </span>
                </div>
              </div>
            )}
            {record.tbType && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  TB Type
                </label>
                <div className="inline-flex items-center gap-1">
                  <TestTube className="h-4 w-4 text-primary" />
                  <span className="text-base text-foreground">
                    {record.tbType}
                  </span>
                  {record.rifampicinResistant && (
                    <Badge variant="destructive" className="ml-2">
                      Rifampicin Resistant
                    </Badge>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="space-y-3">
            {duration && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Treatment Duration
                </label>
                <div className="inline-flex items-center gap-1">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-base text-foreground">
                    {duration.days} days (~{duration.months} months)
                  </span>
                </div>
              </div>
            )}
            {record.adherenceRate !== undefined && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Treatment Adherence
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-muted rounded-full h-2">
                    <div
                      className={cn(
                        "h-2 rounded-full",
                        record.adherenceRate >= 80
                          ? "bg-green-500"
                          : record.adherenceRate >= 60
                          ? "bg-yellow-500"
                          : "bg-red-500"
                      )}
                      style={{ width: `${record.adherenceRate}%` }}
                    />
                  </div>
                  <span className="text-sm font-medium">
                    {record.adherenceRate}%
                  </span>
                </div>
              </div>
            )}
            {record.lastCheckupDate && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Last Checkup
                </label>
                <p className="text-base text-foreground">
                  {format(record.lastCheckupDate, DATE_FORMAT)}
                </p>
              </div>
            )}
          </div>
        </div>

        {record.comorbidities && record.comorbidities.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <label className="text-sm font-medium text-muted-foreground mb-2 block">
              Comorbidities
            </label>
            <div className="flex flex-wrap gap-2">
              {record.comorbidities.map((condition, index) => (
                <Badge key={index} variant="secondary">
                  {condition}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {record.previousTreatmentHistory && (
          <div className="mt-4 pt-4 border-t">
            <label className="text-sm font-medium text-muted-foreground mb-2 block">
              Previous Treatment History
            </label>
            <p className="text-sm bg-muted/30 p-3 rounded-lg">
              {record.previousTreatmentHistory}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Death Details Card
function DeathDetailsCard({ record }: { record: DeceasedRecord }) {
  return (
    <Card className="shadow-sm border-red-200 bg-red-50/30">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <UserX className="h-5 w-5 text-red-600" />
          <CardTitle className="text-lg text-red-800">
            Death Information
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Date of Death
              </label>
              <p className="text-base font-semibold text-foreground">
                {format(record.dateOfDeath, DATE_FORMAT)}
              </p>
            </div>
            {record.timeOfDeath && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Time of Death
                </label>
                <p className="text-base text-foreground">
                  {record.timeOfDeath}
                </p>
              </div>
            )}
            {record.placeOfDeath && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  <MapPin className="h-3 w-3 inline mr-1" />
                  Place of Death
                </label>
                <p className="text-base text-foreground">
                  {record.placeOfDeath}
                </p>
              </div>
            )}
          </div>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Cause of Death
              </label>
              <div className="inline-flex items-center gap-2 bg-red-100 text-red-800 px-3 py-1 rounded-lg">
                <AlertCircle className="h-4 w-4" />
                <span className="font-semibold">{record.causeOfDeath}</span>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                Proof Type
              </label>
              <div className="inline-flex items-center gap-1">
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-base text-foreground">
                  {record.proofType}
                </span>
              </div>
            </div>
            {record.attendingPhysician && (
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Attending Physician
                </label>
                <p className="text-base text-foreground">
                  {record.attendingPhysician}
                </p>
              </div>
            )}
          </div>
        </div>

        {record.immediateFamily && record.immediateFamily.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <label className="text-sm font-medium text-muted-foreground mb-2 block">
              Immediate Family Notified
            </label>
            <div className="flex flex-wrap gap-2">
              {record.immediateFamily.map((family, index) => (
                <Badge key={index} variant="outline">
                  {family}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Statistical Overview Card
function StatisticalOverviewCard({ record }: { record: DeceasedRecord }) {
  const treatmentDays =
    record.treatmentStartDate && record.dateOfDeath
      ? differenceInDays(record.dateOfDeath, record.treatmentStartDate)
      : null;

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <TrendingDown className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Statistical Overview</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {treatmentDays && (
            <div className="text-center p-4 border rounded-lg bg-muted/30">
              <div className="text-2xl font-bold text-foreground">
                {treatmentDays}
              </div>
              <div className="text-sm text-muted-foreground">
                Days in Treatment
              </div>
            </div>
          )}
          {record.adherenceRate !== undefined && (
            <div className="text-center p-4 border rounded-lg bg-muted/30">
              <div className="text-2xl font-bold text-foreground">
                {record.adherenceRate}%
              </div>
              <div className="text-sm text-muted-foreground">
                Adherence Rate
              </div>
            </div>
          )}
          {record.comorbidities && (
            <div className="text-center p-4 border rounded-lg bg-muted/30">
              <div className="text-2xl font-bold text-foreground">
                {record.comorbidities.length}
              </div>
              <div className="text-sm text-muted-foreground">Comorbidities</div>
            </div>
          )}
          <div className="text-center p-4 border rounded-lg bg-muted/30">
            <div className="text-2xl font-bold text-foreground">
              {record.documents.length}
            </div>
            <div className="text-sm text-muted-foreground">Documents</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// AI Insights Component
function AIInsights({ record }: { record: DeceasedRecord }) {
  const [insights, setInsights] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const generateInsights = async () => {
    if (insights || loading) return;

    setLoading(true);
    setError(null);

    try {
      const prompt = `As a medical AI assistant specializing in tuberculosis (TB) treatment and public health, provide educational insights about the following deceased patient case:

Patient Name: ${record.patientName}
Cause of Death: ${record.causeOfDeath}
Proof Type: ${record.proofType}
Date of Death: ${format(record.dateOfDeath, DATE_FORMAT)}
${record.notes ? `Additional Notes: ${record.notes}` : ""}

Please provide:
1. Medical context about the cause of death in relation to TB treatment
2. Public health implications and prevention insights
3. Healthcare system considerations for similar cases
4. Educational information that could help healthcare workers

Keep the response informative, respectful, and focused on medical education and public health insights. Limit to 300-400 words.`;

      const response = await createGroqChatCompletion({
        model: "llama-3.1-70b-versatile",
        messages: [
          {
            role: "system",
            content:
              "You are a medical AI assistant specializing in tuberculosis treatment and public health. Provide educational, respectful insights about patient cases to help healthcare workers learn and improve patient care.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      setInsights(
        response.choices[0]?.message?.content ||
          "Unable to generate insights at this time."
      );
    } catch (err) {
      console.error("Error generating AI insights:", err);
      setError("Failed to generate AI insights. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-background rounded-lg">
      <div className="flex items-center justify-between p-4 bg-primary/5 rounded-t-lg">
        <div className="flex items-center gap-2">
          <Brain className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-primary">AI Medical Insights</h3>
          <Badge variant="secondary" className="text-xs">
            Educational
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (!expanded && !insights) {
              generateInsights();
            }
            setExpanded(!expanded);
          }}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : expanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </Button>
      </div>

      {expanded && (
        <div className="p-4 border-t border-border/40">
          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">{LOADING_MESSAGES.AI_INSIGHTS}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-4 w-4" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          {insights && !loading && (
            <div className="prose prose-sm max-w-none">
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {insights}
              </p>
              <div className="mt-3 p-3 bg-muted/30 rounded-md">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  This AI-generated content is for educational purposes only and
                  should not replace professional medical judgment.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Utility functions with better error handling
function getFileNameFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    const pathSegments = urlObj.pathname.split("/");
    const fileName = pathSegments[pathSegments.length - 1];
    return decodeURIComponent(fileName) || "Document";
  } catch {
    return url.split("/").pop() || "Unknown Document";
  }
}

export function DeceasedRecordDetail() {
  const { recordId } = useParams<{ recordId: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<DeceasedRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRecord = async () => {
      if (!recordId) {
        setError("Invalid record ID");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const data = await getDeceasedRecordById(recordId);

        if (!data) {
          setError(LOADING_MESSAGES.NOT_FOUND);
          return;
        }

        setRecord(data);
      } catch (err) {
        console.error("Error fetching deceased record:", err);
        setError(LOADING_MESSAGES.ERROR);
      } finally {
        setLoading(false);
      }
    };

    fetchRecord();
  }, [recordId]);

  const handleBackNavigation = () => {
    navigate("/dashboard/deceased-records");
  };

  // Loading state
  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <div className="flex flex-col items-center space-y-4 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-lg text-muted-foreground">
            {LOADING_MESSAGES.LOADING}
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !record) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center space-y-4 text-center">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <div className="space-y-2">
          <h2 className="text-xl font-semibold">
            {error || "Record not found"}
          </h2>
          <p className="text-muted-foreground">
            The deceased record you're looking for could not be loaded.
          </p>
        </div>
        <Button onClick={handleBackNavigation} variant="outline">
          <ChevronLeft className="h-4 w-4 mr-2" />
          Back to Records
        </Button>
      </div>
    );
  }

  return (
    <>
      <HeadTitle
        title={`${record.patientName} - Deceased Record | TB Treatment Management`}
      />

      <div className="container mx-auto py-6 space-y-6 max-w-7xl">
        {/* Header Section */}
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={handleBackNavigation}
            className="flex items-center gap-2"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>

          <div className="flex items-center gap-3">
            <div className="p-2 bg-destructive/10 rounded-lg">
              <Skull className="h-5 w-5 text-destructive" />
            </div>
            <PageHeader
              heading={`Deceased Record: ${record.patientName}`}
              subheading={`Patient ID: ${
                record.patientId || "Unknown"
              } • Record ID: ${record.id}`}
            />
          </div>
        </div>

        {/* Patient Summary Overview */}
        <Card className="border shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-destructive/10 rounded-lg">
                  <Skull className="h-5 w-5 text-destructive" />
                </div>
                <div>
                  <CardTitle className="text-xl font-semibold">
                    {record.patientName}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Deceased Record •{" "}
                    {record.tbCode || record.patientId || "Unknown ID"}
                  </p>
                </div>
              </div>
              <Badge variant="destructive" className="text-sm">
                Deceased
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">
                  Date of Death
                </label>
                <p className="text-base font-semibold">
                  {format(record.dateOfDeath, DATE_FORMAT)}
                </p>
                {record.age && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Age: {record.age} years
                  </p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">
                  Cause of Death
                </label>
                <p className="text-base font-semibold text-destructive">
                  {record.causeOfDeath}
                </p>
                {record.tbType && (
                  <Badge
                    variant={
                      record.rifampicinResistant ? "destructive" : "secondary"
                    }
                    className="mt-1"
                  >
                    {record.tbType}
                  </Badge>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">
                  Proof Type
                </label>
                <p className="text-base font-semibold">{record.proofType}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground block mb-1">
                  Documentation
                </label>
                <p className="text-base font-semibold">
                  {record.documents.length} documents
                </p>
                <p className="text-sm text-muted-foreground">
                  Supporting evidence
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Patient Information Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <PatientInformationCard record={record} />
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2">
                <Archive className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Record Information</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Recorded By
                  </label>
                  <p className="text-base font-semibold text-foreground">
                    {record.recordedBy || "Unknown User"}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Record Created
                  </label>
                  <p className="text-sm text-foreground">
                    {format(record.recordedAt, DATETIME_FORMAT)}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">
                    Record ID
                  </label>
                  <p className="text-sm font-mono bg-muted px-2 py-1 rounded">
                    {record.id}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/dashboard/deceased-records")}
                  >
                    <Archive className="h-4 w-4 mr-1" />
                    All Records
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.print()}
                  >
                    <FileText className="h-4 w-4 mr-1" />
                    Print
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Treatment and Death Information */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TreatmentHistoryCard record={record} />
          <DeathDetailsCard record={record} />
        </div>

        {/* Statistical Overview - Full Width */}
        <StatisticalOverviewCard record={record} />

        {/* Additional Information Section - Full Width */}
        <div className="space-y-8">
          {/* Additional Notes */}
          {record.notes && (
            <Card className="shadow-sm">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Additional Notes</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="p-4 bg-muted/30 rounded-lg border-l-4 border-primary">
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {record.notes}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* AI Medical Insights */}
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2 mb-6">
              <Brain className="h-5 w-5" />
              AI Medical Insights
              <Badge variant="secondary" className="ml-2">
                Educational
              </Badge>
            </h2>
            <AIInsights record={record} />
          </div>
        </div>

        {/* Supporting Documents Section */}
        <Card className="shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Supporting Documents</CardTitle>
                <Badge variant="secondary" className="ml-2">
                  {record.documents.length}
                </Badge>
              </div>
              {record.documents.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    record.documents.forEach((url, index) => {
                      setTimeout(() => window.open(url, "_blank"), index * 100);
                    });
                  }}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Download All
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {record.documents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <FileX className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2 text-muted-foreground">
                  No Documents Available
                </h3>
                <p className="text-muted-foreground">
                  No supporting documents were provided with this deceased
                  record.
                </p>
                <div className="mt-4 p-4 bg-muted/30 border rounded-lg">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    Consider adding death certificates, medical reports, or
                    other relevant documentation for completeness.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-4 p-3 bg-muted/30 border rounded-lg">
                  <CheckCircle className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {record.documents.length} document(s) available
                    </p>
                    <p className="text-xs text-muted-foreground">
                      All supporting documentation has been properly archived
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {record.documents.map((url, index) => (
                    <DocumentCard key={index} url={url} index={index} />
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
