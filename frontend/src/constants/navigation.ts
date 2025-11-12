import {
  LayoutDashboard,
  Users,
  AlertTriangle,
  Bell,
  Settings,
  Pill,
  Stethoscope,
  FolderCheck,
  User,
  ClipboardList,
  SearchCheck,
  History,
  FileSignature,
  SquareStack,
  Microscope,
  PlusCircle,
  ListPlus,
  Folders,
  FileCheck2,
  LineChart,
  FileSpreadsheet,
  ClipboardSignature,
  ScrollText,
  GanttChartSquare,
  HeartPulse,
  ShieldAlert,
  UserRoundCog,
  Award,
  ChevronUpSquare,
  UserCheck,
  Skull,
  Building2,
  Calendar,
  FileText,
  Shield,
} from "lucide-react";

export interface NavLink {
  path: string;
  label: string;
  icon: any;
  children?: NavLink[];
  requiresRole?: string[];
  group?: string;
}

export const navGroups = {
  MAIN: "Main",
  PATIENT_MANAGEMENT: "Patient Management",
  SCREENING_DIAGNOSIS: "Screening & Diagnosis",
  TREATMENT: "Treatment",
  MONITORING: "Monitoring & Follow-up",
  SYSTEM: "System",
  USER: "User Settings",
  GAMIFICATION: "Gamification",
  LEGAL: "Legal Documents",
};

export const navLinks: NavLink[] = [
  {
    path: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    group: navGroups.MAIN,
  },
  {
    path: "/dashboard/patients",
    label: "Patients",
    icon: Users,
    group: navGroups.PATIENT_MANAGEMENT,
    children: [
      {
        path: "/dashboard/patients",
        label: "All Patients",
        icon: SquareStack,
      },
      {
        path: "/dashboard/patient-timeline",
        label: "Patient Timeline",
        icon: History,
      },
      {
        path: "/dashboard/patient-progress",
        label: "Patient Progress",
        icon: LineChart,
      },
      {
        path: "/dashboard/deceased-records",
        label: "Deceased Records",
        icon: Skull,
      },
    ],
  },
  {
    path: "/dashboard/screening",
    label: "Screening",
    icon: SearchCheck,
    group: navGroups.SCREENING_DIAGNOSIS,
  },
  {
    path: "/dashboard/tb-notification",
    label: "TB Notification Form",
    icon: FileSignature,
    group: navGroups.SCREENING_DIAGNOSIS,
    requiresRole: ["healthcare_worker", "admin"],
    children: [
      {
        path: "/dashboard/tb-notification/new",
        label: "New TB Notification",
        icon: PlusCircle,
      },
      {
        path: "/dashboard/tb-notification",
        label: "TB Notifications List",
        icon: ScrollText,
      },
    ],
  },
  {
    path: "/dashboard/presumptive-tb-masterlist",
    label: "Presumptive TB Masterlist",
    icon: ClipboardSignature,
    group: navGroups.SCREENING_DIAGNOSIS,
    requiresRole: ["healthcare_worker", "admin"],
    children: [
      {
        path: "/dashboard/presumptive-tb-masterlist/new",
        label: "New Presumptive TB Entry",
        icon: ListPlus,
      },
      {
        path: "/dashboard/presumptive-tb-masterlist",
        label: "Presumptive TB List",
        icon: ClipboardList,
      },
    ],
  },
  {
    path: "/dashboard/tb-register",
    label: "Drug Susceptible TB Register",
    icon: FolderCheck,
    group: navGroups.SCREENING_DIAGNOSIS,
    requiresRole: ["healthcare_worker", "admin"],
    children: [
      {
        path: "/dashboard/tb-register/new",
        label: "New TB Register Entry",
        icon: FileCheck2,
      },
      {
        path: "/dashboard/tb-register",
        label: "TB Register List",
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    path: "/dashboard/lab-results",
    label: "Lab Results",
    icon: Microscope,
    group: navGroups.SCREENING_DIAGNOSIS,
  },
  {
    path: "/dashboard/treatment-plans",
    label: "Treatment Plans",
    icon: GanttChartSquare,
    group: navGroups.TREATMENT,
    children: [
      {
        path: "/dashboard/treatment-plans",
        label: "View All Plans",
        icon: Folders,
      },
    ],
  },
  {
    path: "/dashboard/referrals",
    label: "Patient Referrals",
    icon: AlertTriangle,
    group: navGroups.TREATMENT,
    requiresRole: ["healthcare_worker", "admin"],
  },
  {
    path: "/dashboard/medication-intake",
    label: "Medication Intake",
    icon: Pill,
    group: navGroups.TREATMENT,
  },

  {
    path: "/dashboard/monthly-checkups",
    label: "Monthly Checkups",
    icon: Stethoscope,
    group: navGroups.MONITORING,
  },
  {
    path: "/dashboard/adverse-reactions",
    label: "Adverse Reactions",
    icon: ShieldAlert,
    group: navGroups.MONITORING,
  },
  {
    path: "/dashboard/adherence-monitoring",
    label: "Adherence Review",
    icon: UserCheck,
    group: navGroups.MONITORING,
    requiresRole: ["admin", "healthcare_worker"],
  },
  {
    path: "/dashboard/reminders",
    label: "Reminders",
    icon: Bell,
    group: navGroups.MONITORING,
  },
  {
    path: "/dashboard/notifications",
    label: "Notifications",
    icon: Bell,
    group: navGroups.SYSTEM,
  },
  {
    path: "/dashboard/admin",
    label: "System Administration",
    icon: UserRoundCog,
    group: navGroups.SYSTEM,
    requiresRole: ["admin"],
    children: [
      {
        path: "/dashboard/admin",
        label: "User Management",
        icon: Users,
      },
      {
        path: "/dashboard/admin/create-user",
        label: "Create New User",
        icon: UserCheck,
      },
      {
        path: "/dashboard/admin/facilities",
        label: "Facility Management",
        icon: Building2,
      },
      {
        path: "/dashboard/admin/holidays",
        label: "Holiday Management",
        icon: Calendar,
      },
    ],
  },
  {
    path: "/dashboard/gamification/ranks",
    label: "Rank Management",
    icon: Award,
    group: navGroups.GAMIFICATION,
    requiresRole: ["admin", "healthcare_worker"],
  },

  {
    path: "/dashboard/gamification",
    label: "Gamification",
    icon: Award,
    group: navGroups.GAMIFICATION,
    requiresRole: ["admin"],
    children: [
      {
        path: "/dashboard/gamification/ranks",
        label: "Ranks",
        icon: ChevronUpSquare,
      },
    ],
  },
  {
    path: "/dashboard/user",
    label: "User",
    icon: User,
    group: navGroups.USER,
    children: [
      {
        path: "/dashboard/user/profile",
        label: "Profile",
        icon: UserRoundCog,
      },
      {
        path: "/dashboard/user/settings",
        label: "Settings",
        icon: Settings,
      },
    ],
  },
  {
    path: "/legal",
    label: "Legal Documents",
    icon: FileText,
    group: navGroups.LEGAL,
    children: [
      {
        path: "/legal/privacy",
        label: "Privacy Policy",
        icon: Shield,
      },
      {
        path: "/legal/terms",
        label: "Terms of Service",
        icon: FileText,
      },
    ],
  },
];

export const getLinksByGroup = (group: string): NavLink[] => {
  return navLinks.filter((link) => link.group === group);
};

export const isActiveLink = (
  currentPath: string,
  linkPath: string
): boolean => {
  if (linkPath === "/dashboard" && currentPath === "/dashboard") {
    return true;
  }
  if (linkPath !== "/dashboard" && currentPath.startsWith(linkPath)) {
    if (currentPath === linkPath) return true;
    if (currentPath.startsWith(linkPath + "/")) return true;
  }
  return false;
};
