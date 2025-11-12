import {
  Trophy,
  Award,
  Medal,
  Milestone,
  Pill,
  FileSpreadsheet,
  HeartPulse,
  Activity,
  TrendingUp,
  AlertCircle,
  Users,
  Heart,
  Stethoscope,
} from "lucide-react";

// Search filter function for milestones
export const filterMilestones = (
  milestones: string[],
  search: string
): string[] => {
  if (!search) return milestones;

  return milestones.filter((milestone) =>
    milestone.toLowerCase().includes(search.toLowerCase())
  );
};

// Function to determine milestone icon based on subject and score
export const getMilestoneIcon = (subject: string, score: number) => {
  const subjectLower = subject.toLowerCase();

  // High scores (8-10) get trophy or award icons
  if (score >= 8) {
    if (subjectLower.includes("complet")) return Trophy;
    if (subjectLower.includes("convert")) return Award;
    if (subjectLower.includes("full")) return Medal;
    return Trophy;
  }

  // TB-specific icons
  if (subjectLower.includes("phase")) return Milestone;
  if (subjectLower.includes("medication") || subjectLower.includes("treatment"))
    return Pill;
  if (
    subjectLower.includes("sputum") ||
    subjectLower.includes("x-ray") ||
    subjectLower.includes("test")
  )
    return FileSpreadsheet;
  if (
    subjectLower.includes("cough") ||
    subjectLower.includes("fever") ||
    subjectLower.includes("sweat") ||
    subjectLower.includes("symptom")
  )
    return HeartPulse;
  if (subjectLower.includes("weight")) return Activity;
  if (
    subjectLower.includes("work") ||
    subjectLower.includes("school") ||
    subjectLower.includes("activit")
  )
    return TrendingUp;
  if (
    subjectLower.includes("side effect") ||
    subjectLower.includes("complication")
  )
    return AlertCircle;
  if (subjectLower.includes("contact") || subjectLower.includes("screen"))
    return Users;
  if (subjectLower.includes("support") || subjectLower.includes("advocate"))
    return Heart;

  // Default for TB
  return Stethoscope;
};
