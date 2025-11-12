import { LoginForm } from "./components/login-form";
import {
  Shield,
  Loader2,
  Heart,
  Bell,
  Pill,
  BarChart3,
  Monitor,
  Database,
  AlertTriangle,
  Clock,
  CheckCircle,
  Users,
  Calendar,
  Activity,
  Stethoscope,
  TestTube,
  ClipboardList,
  LogIn,
  Menu,
  X,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useState, useEffect, useRef } from "react";
import { useLoadingStore } from "../reminders/stores/loading-store";

// Floating particles component
function FloatingParticles() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {[...Array(8)].map((_, i) => (
        <div
          key={i}
          className="absolute w-1 h-1 bg-primary/10 rounded-full animate-float"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 15}s`,
            animationDuration: `${20 + Math.random() * 15}s`,
          }}
        />
      ))}
    </div>
  );
}

// Top Navigation Component
function TopNavigation({
  activeSection,
  onSectionClick,
}: {
  activeSection: string;
  onSectionClick: (section: string) => void;
}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const sections = [
    {
      id: "hero",
      label: "Overview",
      shortLabel: "Home",
      icon: Heart,
      description: "Platform introduction and key features overview",
    },
    {
      id: "workflow",
      label: "TB Workflow",
      shortLabel: "Workflow",
      icon: Activity,
      description: "Complete tuberculosis treatment workflow process",
    },
    {
      id: "patients",
      label: "Patient Management",
      shortLabel: "Patients",
      icon: Users,
      description: "Comprehensive patient lifecycle management system",
    },
    {
      id: "treatment",
      label: "Treatment Plans",
      shortLabel: "Treatment",
      icon: ClipboardList,
      description: "WHO-compliant treatment plans with automated regimens",
    },
    {
      id: "monitoring",
      label: "Monitoring",
      shortLabel: "Monitor",
      icon: Monitor,
      description: "Real-time patient monitoring and adherence tracking",
    },
    {
      id: "analytics",
      label: "Analytics",
      shortLabel: "Analytics",
      icon: BarChart3,
      description: "Program insights, reports and performance metrics",
    },
    {
      id: "stats",
      label: "Platform Stats",
      shortLabel: "Stats",
      icon: Database,
      description: "System capabilities and platform performance data",
    },
    {
      id: "cta",
      label: "Get Started",
      shortLabel: "Start",
      icon: CheckCircle,
      description:
        "Ready to enhance TB treatment outcomes and join our platform",
    },
  ];

  return (
    <>
      {/* Mobile Navigation - Super Clean */}
      <div className="md:hidden sticky top-0 z-50 bg-background/95 backdrop-blur-xl border-b border-border/20">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 bg-gradient-to-br from-primary to-primary/80 rounded-md flex items-center justify-center">
                <Heart className="w-3.5 h-3.5 text-primary-foreground" />
              </div>
              <span className="text-sm font-bold text-foreground">
                TBPillPal
              </span>
            </div>

            {/* Current Section & Menu Button */}
            <div className="flex items-center gap-3">
              {/* Current Section Indicator */}
              <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 rounded-full">
                {(() => {
                  const currentSection = sections.find(
                    (s) => s.id === activeSection
                  );
                  return currentSection ? (
                    <>
                      <currentSection.icon className="w-3.5 h-3.5 text-primary" />
                      <span className="text-xs font-medium text-primary">
                        {currentSection.shortLabel}
                      </span>
                    </>
                  ) : null;
                })()}
              </div>

              {/* Hamburger Menu Button */}
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="w-8 h-8 rounded-lg bg-muted/50 hover:bg-muted transition-colors flex items-center justify-center touch-manipulation"
              >
                {isMobileMenuOpen ? (
                  <X className="w-4 h-4 text-foreground" />
                ) : (
                  <Menu className="w-4 h-4 text-foreground" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Menu Dropdown */}
          {isMobileMenuOpen && (
            <div className="mt-3 pb-2">
              <div className="bg-background/80 backdrop-blur-sm rounded-xl border border-border/30 shadow-lg">
                <div className="p-2 space-y-1">
                  {sections.map((section, index) => (
                    <button
                      key={section.id}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log("Navigation clicked:", section.id); // Debug log
                        setIsMobileMenuOpen(false);
                        // Small delay to ensure menu closes before scrolling
                        setTimeout(() => {
                          onSectionClick(section.id);
                        }, 100);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all duration-200 touch-manipulation ${
                        activeSection === section.id
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-foreground hover:bg-muted/50"
                      }`}
                    >
                      <section.icon className="w-4 h-4 flex-shrink-0" />
                      <div className="flex-1 text-left">
                        <div className="text-sm font-medium">
                          {section.label}
                        </div>
                        <div className="text-xs opacity-70 leading-tight">
                          {section.description.split(".")[0]}
                        </div>
                      </div>
                      {activeSection === section.id && (
                        <div className="w-2 h-2 bg-primary-foreground/50 rounded-full" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tablet Navigation - Compact */}
      <div className="hidden md:flex xl:hidden sticky top-4 z-50 mx-4 mb-6">
        <div className="bg-background/20 backdrop-blur-xl border border-border/30 rounded-2xl shadow-lg shadow-black/10 w-full">
          <div className="px-4 py-3">
            <div className="flex items-center justify-between">
              {/* Logo */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-gradient-to-br from-primary to-primary/80 rounded-lg flex items-center justify-center shadow-lg">
                  <Heart className="w-4 h-4 text-primary-foreground" />
                </div>
                <span className="text-lg font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
                  TBPillPal
                </span>
              </div>

              {/* Compact Navigation */}
              <div className="flex items-center gap-1">
                {sections.slice(0, 4).map((section) => (
                  <button
                    key={section.id}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onSectionClick(section.id);
                    }}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg transition-all duration-300 ease-out flex items-center gap-1.5 ${
                      activeSection === section.id
                        ? "bg-primary text-primary-foreground shadow-lg scale-105"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <section.icon className="w-3.5 h-3.5" />
                    <span>{section.shortLabel}</span>
                  </button>
                ))}

                {/* More menu for remaining items */}
                <div className="relative group">
                  <button className="px-2.5 py-2 text-xs font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors flex items-center gap-1">
                    <span>More</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  <div className="absolute top-full right-0 mt-2 opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none group-hover:pointer-events-auto">
                    <div className="bg-background/95 backdrop-blur-xl border border-border/30 rounded-xl p-2 shadow-xl min-w-[200px]">
                      {sections.slice(4).map((section) => (
                        <button
                          key={section.id}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onSectionClick(section.id);
                          }}
                          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left ${
                            activeSection === section.id
                              ? "bg-primary text-primary-foreground"
                              : "text-foreground hover:bg-muted/50"
                          }`}
                        >
                          <section.icon className="w-4 h-4" />
                          <span className="text-sm">{section.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Navigation - Full Featured */}
      <div className="hidden xl:block sticky top-4 z-50 mx-8 xl:mx-16 mb-6">
        <div className="bg-background/20 backdrop-blur-xl border border-border/30 rounded-2xl shadow-lg shadow-black/10">
          <div className="px-6 py-4">
            <nav className="flex items-center justify-center">
              <div className="flex items-center gap-1">
                {sections.map((section) => (
                  <div key={section.id} className="relative group">
                    <button
                      onClick={() => onSectionClick(section.id)}
                      className={`px-3 py-2.5 text-sm font-medium rounded-xl transition-all duration-300 ease-out relative overflow-hidden flex items-center gap-2 ${
                        activeSection === section.id
                          ? "bg-primary text-primary-foreground shadow-lg scale-105"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50 hover:scale-102"
                      }`}
                    >
                      <section.icon className="w-4 h-4" />
                      <span className="relative z-10">{section.label}</span>
                      {activeSection === section.id && (
                        <div className="absolute inset-0 bg-gradient-to-r from-primary/90 to-primary rounded-xl animate-pulse" />
                      )}
                    </button>

                    {/* Beautiful Animated Tooltip */}
                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 mt-2 opacity-0 group-hover:opacity-100 transition-all duration-300 ease-out -translate-y-2 group-hover:translate-y-0 pointer-events-none z-50">
                      <div className="bg-background/95 backdrop-blur-xl border border-border/30 rounded-xl p-4 shadow-2xl shadow-black/20 min-w-[280px]">
                        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2">
                          <div className="w-0 h-0 border-l-4 border-r-4 border-b-4 border-l-transparent border-r-transparent border-b-border/30"></div>
                          <div className="w-0 h-0 border-l-3 border-r-3 border-b-3 border-l-transparent border-r-transparent border-b-background/95 absolute top-px left-1/2 transform -translate-x-1/2"></div>
                        </div>
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                            <section.icon className="w-4 h-4 text-primary" />
                          </div>
                          <div className="space-y-1">
                            <div className="font-semibold text-foreground text-sm">
                              {section.label}
                            </div>
                            <div className="text-xs text-muted-foreground leading-relaxed">
                              {section.description}
                            </div>
                          </div>
                        </div>
                        <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-primary/20 via-transparent to-primary/20 opacity-50 pointer-events-none"></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </nav>
          </div>
        </div>
      </div>
    </>
  );
}

// Intersection Observer hook - only animate once
function useIntersectionObserver(options = {}) {
  const [hasAnimated, setHasAnimated] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          setHasAnimated(true);
        }
      },
      {
        threshold: 0.1,
        ...options,
      }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => {
      if (ref.current) {
        observer.unobserve(ref.current);
      }
    };
  }, [hasAnimated]);

  return [ref, hasAnimated] as const;
}

// Apple-style section component
function AppleSection({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  const [ref, hasAnimated] = useIntersectionObserver();

  return (
    <section
      ref={ref}
      id={id}
      className={`min-h-screen flex flex-col justify-center items-center px-4 sm:px-6 md:px-8 lg:px-12 xl:px-16 py-8 sm:py-12 md:py-16 lg:py-20 transition-all duration-1000 ease-out ${
        hasAnimated ? "opacity-100" : "opacity-0"
      } ${className}`}
    >
      {children}
    </section>
  );
}

// Apple-style hero title
function HeroTitle({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  const [ref, hasAnimated] = useIntersectionObserver();

  return (
    <div
      ref={ref}
      className="text-center space-y-4 sm:space-y-6 max-w-4xl px-4 sm:px-0"
    >
      <h1
        className={`text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-semibold leading-tight transition-all duration-1000 ease-out ${
          hasAnimated ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        }`}
      >
        <span className="bg-gradient-to-r from-foreground via-primary to-foreground bg-clip-text text-transparent">
          {children}
        </span>
      </h1>
      {subtitle && (
        <p
          className={`text-base sm:text-lg md:text-xl xl:text-2xl text-muted-foreground leading-relaxed transition-all duration-1000 delay-200 ease-out px-2 sm:px-0 ${
            hasAnimated
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-8"
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}

// Apple-style feature showcase
function FeatureShowcase({
  icon: Icon,
  title,
  description,
  visual,
  reversed = false,
}: {
  icon: any;
  title: string;
  description: string;
  visual: React.ReactNode;
  reversed?: boolean;
}) {
  const [ref, hasAnimated] = useIntersectionObserver();

  return (
    <div
      ref={ref}
      className={`grid grid-cols-1 lg:grid-cols-2 gap-8 sm:gap-12 lg:gap-16 xl:gap-20 items-center max-w-7xl w-full ${
        reversed ? "lg:grid-flow-col-dense" : ""
      }`}
    >
      <div
        className={`space-y-6 sm:space-y-8 ${
          reversed ? "lg:col-start-2" : ""
        } transition-all duration-1000 ease-out ${
          hasAnimated
            ? "opacity-100 translate-x-0"
            : `opacity-0 ${
                reversed
                  ? "translate-x-4 sm:translate-x-8"
                  : "-translate-x-4 sm:-translate-x-8"
              }`
        }`}
      >
        <div className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 bg-primary/10 rounded-xl sm:rounded-2xl flex items-center justify-center">
          <Icon className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-primary" />
        </div>
        <div className="space-y-3 sm:space-y-4">
          <h2 className="text-xl sm:text-2xl md:text-3xl lg:text-3xl xl:text-4xl font-semibold leading-tight">
            {title}
          </h2>
          <p className="text-sm sm:text-base md:text-lg xl:text-xl text-muted-foreground leading-relaxed">
            {description}
          </p>
        </div>
      </div>
      <div
        className={`${
          reversed ? "lg:col-start-1" : ""
        } transition-all duration-1000 delay-300 ease-out ${
          hasAnimated
            ? "opacity-100 translate-x-0"
            : `opacity-0 ${
                reversed
                  ? "-translate-x-4 sm:-translate-x-8"
                  : "translate-x-4 sm:translate-x-8"
              }`
        }`}
      >
        {visual}
      </div>
    </div>
  );
}

// Apple-style visual component
function VisualComponent({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-gradient-to-br from-primary/5 to-primary/10 rounded-xl sm:rounded-2xl lg:rounded-3xl p-4 sm:p-6 md:p-8 xl:p-12 border border-primary/10 shadow-xl ${className}`}
    >
      {children}
    </div>
  );
}

// Apple-style grid of features
function FeatureGrid({
  title,
  features,
}: {
  title: string;
  features: Array<{ icon: any; title: string; description: string }>;
}) {
  const [ref, hasAnimated] = useIntersectionObserver();

  return (
    <div ref={ref} className="space-y-8 sm:space-y-12 max-w-6xl w-full">
      <h2
        className={`text-xl sm:text-2xl md:text-3xl xl:text-4xl font-semibold text-center transition-all duration-1000 ease-out ${
          hasAnimated ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        }`}
      >
        {title}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 md:gap-8 xl:gap-12">
        {features.map((feature, index) => (
          <div
            key={index}
            className={`group bg-background/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-4 sm:p-6 xl:p-8 border border-border/30 hover:border-primary/30 transition-all duration-500 hover:scale-105 hover:shadow-xl touch-manipulation ${
              hasAnimated
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-8"
            }`}
            style={{ transitionDelay: `${index * 100}ms` }}
          >
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 rounded-lg sm:rounded-xl flex items-center justify-center mb-3 sm:mb-4 group-hover:bg-primary/20 transition-colors">
              <feature.icon className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
            </div>
            <h3 className="text-lg sm:text-xl font-semibold mb-2 sm:mb-3 leading-tight">
              {feature.title}
            </h3>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              {feature.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// Workflow steps component
function WorkflowSteps() {
  const [ref, hasAnimated] = useIntersectionObserver();

  const steps = [
    {
      icon: Users,
      title: "Patient Registration",
      description:
        "Register patients in the system with complete demographic information",
    },
    {
      icon: Stethoscope,
      title: "TB Screening",
      description: "Conduct TB symptom screening and risk assessment",
    },
    {
      icon: TestTube,
      title: "Lab Results",
      description:
        "Record diagnostic test results including GeneXpert and sputum tests",
    },
    {
      icon: ClipboardList,
      title: "Treatment Plans",
      description:
        "Create WHO-compliant treatment plans with automated regimen generation",
    },
    {
      icon: Pill,
      title: "Medication Tracking",
      description: "Track daily medication intake with video verification",
    },
    {
      icon: Calendar,
      title: "Monthly Checkups",
      description: "Schedule and conduct regular monitoring checkups",
    },
    {
      icon: CheckCircle,
      title: "Treatment Completion",
      description: "Evaluate cure and complete treatment documentation",
    },
  ];

  return (
    <div ref={ref} className="max-w-6xl w-full">
      <h2
        id="workflow-heading"
        className={`text-xl sm:text-2xl md:text-3xl xl:text-4xl font-semibold text-center mb-8 sm:mb-12 lg:mb-16 transition-all duration-1000 ease-out ${
          hasAnimated ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        }`}
      >
        Complete TB Treatment Workflow
      </h2>

      {/* Mobile: Simple Card Layout */}
      <div className="sm:hidden space-y-4">
        {steps.map((step, index) => (
          <div
            key={index}
            className={`bg-background/60 backdrop-blur-sm rounded-xl p-4 border border-border/30 shadow-lg transition-all duration-1000 ease-out ${
              hasAnimated
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-8"
            }`}
            style={{ transitionDelay: `${index * 150}ms` }}
          >
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <step.icon className="w-5 h-5 text-primary" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-base mb-1 leading-tight">
                  {step.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
              <div className="flex-shrink-0 text-xs font-bold text-primary/50 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                {index + 1}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tablet & Desktop: Vertical Timeline */}
      <div className="hidden sm:block relative">
        {/* Center vertical line */}
        <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary/20 via-primary/40 to-primary/20 transform -translate-x-px"></div>

        <div className="space-y-8 sm:space-y-12 lg:space-y-16">
          {steps.map((step, index) => {
            const isEven = index % 2 === 0;
            const isLast = index === steps.length - 1;

            return (
              <div
                key={index}
                className={`relative flex items-center transition-all duration-1000 ease-out ${
                  hasAnimated
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-8"
                } ${isEven ? "justify-start" : "justify-end"}`}
                style={{ transitionDelay: `${index * 200}ms` }}
              >
                {/* Content Card */}
                <div
                  className={`w-full max-w-md ${
                    isEven ? "sm:pr-6 md:pr-8" : "sm:pl-6 md:pl-8"
                  }`}
                >
                  <div
                    className={`bg-background/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-4 sm:p-6 border border-border/30 shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-105 ${
                      isEven ? "sm:mr-2 md:mr-4" : "sm:ml-2 md:ml-4"
                    }`}
                  >
                    <div
                      className={`flex items-start gap-3 sm:gap-4 ${
                        isEven ? "" : "sm:flex-row-reverse"
                      }`}
                    >
                      {/* Icon */}
                      <div className="flex-shrink-0">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 rounded-lg sm:rounded-xl flex items-center justify-center">
                          <step.icon className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                        </div>
                      </div>

                      {/* Content */}
                      <div
                        className={`flex-1 ${
                          isEven ? "text-left" : "sm:text-right"
                        }`}
                      >
                        <h3 className="font-semibold text-base sm:text-lg mb-1 sm:mb-2 leading-tight">
                          {step.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Center dot */}
                <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-3 h-3 sm:w-4 sm:h-4 bg-primary rounded-full border-2 sm:border-4 border-background shadow-lg z-10"></div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom summary */}
      <div
        className={`mt-12 text-center transition-all duration-1000 delay-700 ease-out ${
          hasAnimated ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        }`}
      >
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full border border-primary/20">
          <CheckCircle className="w-4 h-4 text-primary" />
          <span className="text-sm font-medium text-primary">
            End-to-end TB treatment management
          </span>
        </div>
      </div>
    </div>
  );
}

// Apple-style stats showcase
function StatsShowcase() {
  const [ref, hasAnimated] = useIntersectionObserver();
  const [animatedStats, setAnimatedStats] = useState([
    { value: "0+", label: "Feature Modules" },
    { value: "0%", label: "Web-Based Access" },
    { value: "24/7", label: "System Availability" },
    { value: "SMS", label: "Automated Notifications" },
  ]);

  useEffect(() => {
    if (hasAnimated) {
      setTimeout(() => {
        setAnimatedStats([
          { value: "15+", label: "Feature Modules" },
          { value: "100%", label: "Web-Based Access" },
          { value: "24/7", label: "System Availability" },
          { value: "SMS", label: "Automated Notifications" },
        ]);
      }, 500);
    }
  }, [hasAnimated]);

  return (
    <div ref={ref} className="max-w-4xl w-full">
      <div className="bg-gradient-to-br from-primary/10 via-primary/5 to-primary/10 rounded-xl sm:rounded-2xl lg:rounded-3xl p-4 sm:p-6 md:p-8 xl:p-12 border border-primary/20">
        <h3
          className={`text-lg sm:text-xl md:text-2xl xl:text-3xl font-semibold text-center mb-6 sm:mb-8 lg:mb-12 transition-all duration-1000 ease-out ${
            hasAnimated
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-8"
          }`}
        >
          Platform Capabilities
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 md:gap-8 xl:gap-12">
          {animatedStats.map((stat, index) => (
            <div
              key={index}
              className={`text-center transition-all duration-1000 ease-out ${
                hasAnimated ? "opacity-100 scale-100" : "opacity-0 scale-95"
              }`}
              style={{ transitionDelay: `${(index + 1) * 200}ms` }}
            >
              <div className="text-xl sm:text-2xl md:text-3xl xl:text-4xl font-bold text-primary mb-1 sm:mb-2">
                {stat.value}
              </div>
              <div className="text-xs sm:text-sm xl:text-base text-muted-foreground font-medium leading-tight">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// CTA Component
function CTAComponent() {
  const [ref, hasAnimated] = useIntersectionObserver();

  return (
    <div
      ref={ref}
      className={`text-center space-y-6 sm:space-y-8 transition-all duration-1000 ease-out ${
        hasAnimated ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
      }`}
    >
      <div className="inline-flex items-center gap-2 sm:gap-3 px-4 sm:px-6 py-2 sm:py-3 bg-primary/10 rounded-full border border-primary/20">
        <Stethoscope className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
        <span className="font-semibold text-primary text-sm sm:text-base">
          Healthcare Professional Platform
        </span>
      </div>
      <div className="space-y-3 sm:space-y-4">
        <h3 className="text-lg sm:text-xl md:text-2xl xl:text-3xl font-semibold px-4 sm:px-0">
          Ready to enhance TB treatment outcomes?
        </h3>
        <p className="text-muted-foreground text-sm sm:text-base md:text-lg max-w-2xl mx-auto px-4 sm:px-0 leading-relaxed">
          Join healthcare professionals using TB PillPal to streamline
          tuberculosis treatment workflows and improve patient care.
        </p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { loading } = useAuth();
  const [activeSection, setActiveSection] = useState("hero");
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const rightPanelRef = useRef<HTMLDivElement>(null);

  // Zustand store to check if login is in progress
  const { operations } = useLoadingStore();
  const isLoginInProgress = !!operations["login"];

  // Get auth user to reset modal state on successful login
  const { user } = useAuth();

  // Reset modal state when user successfully logs in
  useEffect(() => {
    if (user && isLoginModalOpen) {
      console.log("User logged in, closing modal and cleaning up"); // Debug log
      setIsLoginModalOpen(false);
      // Force cleanup ALL body styles that could block interactions
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.width = "";
      document.body.style.height = "";
      document.body.style.pointerEvents = "";
      document.body.style.touchAction = "";
      document.body.style.userSelect = "";
      document.body.removeAttribute("style"); // Nuclear option - remove all inline styles
      console.log("Post-login cleanup complete, body styles reset"); // Debug log
    }
  }, [user, isLoginModalOpen]);

  // Handle escape key for modal
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isLoginModalOpen && !isLoginInProgress) {
        setIsLoginModalOpen(false);
      }
    };

    if (isLoginModalOpen) {
      document.addEventListener("keydown", handleEscape);
      // Prevent body scroll when modal is open
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      // Reset ALL styles that could block interactions
      document.body.style.overflow = "";
      document.body.style.pointerEvents = "";
      document.body.style.touchAction = "";
      document.body.style.userSelect = "";
    };
  }, [isLoginModalOpen, isLoginInProgress]);

  // Comprehensive cleanup on component unmount
  useEffect(() => {
    return () => {
      console.log("LoginPage unmounting, forcing cleanup"); // Debug log
      // Force reset all potential modal-related styles
      document.body.style.overflow = "unset";
      document.body.style.position = "";
      document.body.style.width = "";
      document.body.style.height = "";
      document.body.style.touchAction = "";
      document.body.style.userSelect = "";
      document.body.style.pointerEvents = "";

      // Remove any potential overlay elements that might be blocking interactions
      const overlays = document.querySelectorAll(
        '[role="dialog"], [aria-modal="true"], .intensive-overlay-backdrop, .intensive-overlay-content'
      );
      overlays.forEach((overlay) => {
        if (overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
      });

      // Also check for any divs with pointer-events: none that might be left over
      const elementsWithPointerEventsNone = document.querySelectorAll("*");
      elementsWithPointerEventsNone.forEach((el) => {
        const style = window.getComputedStyle(el);
        if (
          style.pointerEvents === "none" &&
          (el as HTMLElement).style.pointerEvents === "none"
        ) {
          (el as HTMLElement).style.pointerEvents = "";
        }
      });

      // Reset any potential z-index issues
      document.documentElement.style.zIndex = "";
      document.body.style.zIndex = "";
    };
  }, []);

  // Immediate cleanup on component mount to fix any existing issues
  useEffect(() => {
    console.log("LoginPage mounting, checking for existing issues"); // Debug log

    // Check for any existing blocking styles
    const bodyStyle = window.getComputedStyle(document.body);
    if (
      bodyStyle.pointerEvents === "none" ||
      document.body.style.pointerEvents === "none"
    ) {
      console.warn("Found existing pointer-events: none on body, fixing..."); // Debug log
      document.body.style.pointerEvents = "";
    }

    if (
      bodyStyle.overflow === "hidden" ||
      document.body.style.overflow === "hidden"
    ) {
      console.warn("Found existing overflow: hidden on body, fixing..."); // Debug log
      document.body.style.overflow = "";
    }
  }, []);

  // Debug effect to monitor modal state
  useEffect(() => {
    console.log("Modal state debug:", {
      isLoginModalOpen,
      isLoginInProgress,
      userExists: !!user,
      bodyOverflow: document.body.style.overflow,
      bodyPointerEvents: document.body.style.pointerEvents,
    });
  }, [isLoginModalOpen, isLoginInProgress, user]);

  // Safety mechanism to prevent stuck modal states
  useEffect(() => {
    const checkAndFixStuckStates = () => {
      // If no modal is supposed to be open but body has blocking styles, reset them
      const hasBlockingStyles =
        document.body.style.overflow === "hidden" ||
        document.body.style.pointerEvents === "none" ||
        document.body.style.userSelect === "none" ||
        document.body.style.touchAction === "none";

      if (!isLoginModalOpen && hasBlockingStyles) {
        console.warn("Detected stuck modal/blocking state, fixing...", {
          overflow: document.body.style.overflow,
          pointerEvents: document.body.style.pointerEvents,
          userSelect: document.body.style.userSelect,
          touchAction: document.body.style.touchAction,
        }); // Debug log

        // Nuclear reset - remove all inline styles and force clean state
        document.body.removeAttribute("style");
        document.body.style.overflow = "";
        document.body.style.position = "";
        document.body.style.width = "";
        document.body.style.height = "";
        document.body.style.pointerEvents = "";
        document.body.style.touchAction = "";
        document.body.style.userSelect = "";
      }
    };

    // Check immediately and then periodically
    checkAndFixStuckStates();
    const interval = setInterval(checkAndFixStuckStates, 1000);

    return () => clearInterval(interval);
  }, [isLoginModalOpen]);

  // Handle section navigation
  const handleSectionClick = (sectionId: string) => {
    console.log("Attempting to scroll to section:", sectionId); // Debug log
    const element = document.getElementById(sectionId);
    if (element) {
      console.log("Element found:", element); // Debug log
      // Find the scroll container - different for mobile vs desktop
      const scrollContainer = rightPanelRef.current || document.documentElement;

      if (rightPanelRef.current) {
        // Desktop: use the right panel container
        const container = rightPanelRef.current;
        const containerHeight = container.clientHeight;
        let targetElement = element;
        let elementTop = element.offsetTop;
        let elementHeight = element.offsetHeight;

        // Special handling for workflow section - target the heading specifically
        if (sectionId === "workflow") {
          const workflowHeading = document.getElementById("workflow-heading");
          if (workflowHeading) {
            targetElement = workflowHeading;
            elementTop = workflowHeading.offsetTop;
            elementHeight = workflowHeading.offsetHeight;
          }
        }

        // Calculate position to center the target in viewport
        // Account for navigation bar height (approximately 100px including margins)
        const navAndMarginHeight = 120;
        const centerPosition =
          elementTop -
          (containerHeight - elementHeight) / 2 +
          navAndMarginHeight;

        container.scrollTo({
          top: Math.max(0, centerPosition),
          behavior: "smooth",
        });
      } else {
        // Mobile: scroll the entire page to the element
        const elementRect = element.getBoundingClientRect();
        const absoluteElementTop = elementRect.top + window.pageYOffset;
        const middle = absoluteElementTop - window.innerHeight / 2;

        window.scrollTo({
          top: Math.max(0, middle),
          behavior: "smooth",
        });
      }
    }
  };

  // Handle scroll to update active section
  useEffect(() => {
    const handleScroll = () => {
      const sections = [
        "hero",
        "workflow",
        "patients",
        "treatment",
        "monitoring",
        "analytics",
        "stats",
        "cta",
      ];

      let scrollPosition = 0;
      let containerHeight = 0;

      if (rightPanelRef.current) {
        // Desktop: use right panel scroll
        scrollPosition = rightPanelRef.current.scrollTop;
        containerHeight = rightPanelRef.current.clientHeight;
      } else {
        // Mobile: use window scroll
        scrollPosition = window.pageYOffset;
        containerHeight = window.innerHeight;
      }

      // Find which section is currently most visible in the viewport
      let activeId = sections[0];
      let maxVisibleArea = 0;

      sections.forEach((sectionId) => {
        const element = document.getElementById(sectionId);
        if (element) {
          let elementTop = 0;
          let elementBottom = 0;

          if (rightPanelRef.current) {
            // Desktop: use offset within container
            elementTop = element.offsetTop;
            elementBottom = elementTop + element.offsetHeight;
          } else {
            // Mobile: use absolute position
            const rect = element.getBoundingClientRect();
            elementTop = rect.top + scrollPosition;
            elementBottom = elementTop + rect.height;
          }

          const viewportTop = scrollPosition;
          const viewportBottom = scrollPosition + containerHeight;

          // Calculate visible area of this section
          const visibleTop = Math.max(elementTop, viewportTop);
          const visibleBottom = Math.min(elementBottom, viewportBottom);
          const visibleArea = Math.max(0, visibleBottom - visibleTop);
          const visiblePercentage = visibleArea / containerHeight;

          // If this section has more visible area than the current active, make it active
          if (visiblePercentage > maxVisibleArea) {
            maxVisibleArea = visiblePercentage;
            activeId = sectionId;
          }
        }
      });

      setActiveSection(activeId);
    };

    const rightPanel = rightPanelRef.current;
    if (rightPanel) {
      // Desktop: listen to right panel scroll
      rightPanel.addEventListener("scroll", handleScroll);
      handleScroll();
      return () => rightPanel.removeEventListener("scroll", handleScroll);
    } else {
      // Mobile: listen to window scroll
      window.addEventListener("scroll", handleScroll);
      handleScroll();
      return () => window.removeEventListener("scroll", handleScroll);
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center">
              <Shield className="w-8 h-8 text-primary" />
            </div>
            <Loader2 className="absolute -bottom-1 -right-1 w-5 h-5 animate-spin text-primary" />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">
              Authenticating
            </p>
            <p className="text-xs text-muted-foreground">
              Verifying your session...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          33% { transform: translateY(-15px) rotate(3deg); }
          66% { transform: translateY(8px) rotate(-3deg); }
        }
        
        .animate-float {
          animation: float 20s ease-in-out infinite;
        }
        
        .scrollbar-thin::-webkit-scrollbar {
          width: 4px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-track {
          background: transparent;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: hsl(var(--primary) / 0.2);
          border-radius: 2px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb:hover {
          background: hsl(var(--primary) / 0.3);
        }
        
        .hover\\:scale-102:hover {
          transform: scale(1.02);
        }
      `}</style>

      <div className="min-h-screen bg-background flex">
        {/* Left Panel - Tablet and Desktop */}
        <div className="hidden md:flex md:max-w-lg xl:max-w-xl h-screen overflow-hidden flex-col relative">
          <div className="px-8 xl:px-12 h-full flex flex-col relative">
            {/* Floating particles for left panel */}
            <FloatingParticles />

            <div className="w-full flex-1 flex flex-col relative z-10 py-8">
              {/* Header */}
              <div className="mb-8">
                <div className="flex items-center gap-2 mb-6">
                  <div className="w-8 h-8 bg-gradient-to-br from-primary to-primary/80 rounded-lg flex items-center justify-center shadow-lg">
                    <Heart className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <span className="text-xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
                    TBPillPal
                  </span>
                </div>

                <h1 className="text-3xl xl:text-4xl font-bold text-foreground leading-tight mb-4">
                  <span className="bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent">
                    TB PillPal
                  </span>
                </h1>

                <p className="text-muted-foreground text-base leading-relaxed">
                  Welcome back! Sign in to access your TB treatment dashboard.
                </p>
              </div>

              {/* Login Form - Takes remaining space */}
              <div className="flex-1 flex flex-col justify-center min-h-0">
                <LoginForm />
              </div>
            </div>
          </div>

          {/* Vertical Divider Line */}
          <div className="absolute right-0 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-border to-transparent"></div>
        </div>

        {/* Right Panel - Mobile First, Desktop Second */}
        <div className="flex-1 bg-gradient-to-br from-background via-primary/3 to-background relative h-screen flex-col flex">
          {/* Enhanced Pattern Background */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute inset-0 opacity-[0.08]">
              {/* Grid pattern */}
              <svg
                width="100%"
                height="100%"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <pattern
                    id="bg-grid"
                    width="60"
                    height="60"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 60 0 L 0 0 0 60"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1"
                    />
                  </pattern>
                  <pattern
                    id="bg-dots"
                    width="30"
                    height="30"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="15" cy="15" r="2" fill="currentColor" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#bg-grid)" />
                <rect width="100%" height="100%" fill="url(#bg-dots)" />
              </svg>
            </div>

            {/* Medical cross pattern */}
            <div className="absolute inset-0 opacity-[0.04]">
              {Array.from({ length: 20 }).map((_, i) => (
                <div
                  key={i}
                  className="absolute w-6 h-6 text-primary"
                  style={{
                    left: `${2 + i * 4.8}%`,
                    top: `${5 + (i % 6) * 15}%`,
                    transform: `rotate(${i * 18}deg)`,
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 8h-2V6a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v2H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2v2a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2h2a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2z" />
                  </svg>
                </div>
              ))}
            </div>

            {/* DNA helix pattern */}
            <div className="absolute inset-0 opacity-[0.02]">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="absolute w-full h-20 text-primary"
                  style={{
                    top: `${i * 8}%`,
                    transform: `rotate(${i * 8}deg)`,
                  }}
                >
                  <svg width="100%" height="100%" viewBox="0 0 200 20">
                    <path
                      d="M0,10 Q25,2 50,10 Q75,18 100,10 Q125,2 150,10 Q175,18 200,10"
                      stroke="currentColor"
                      strokeWidth="0.5"
                      fill="none"
                    />
                    <path
                      d="M0,10 Q25,18 50,10 Q75,2 100,10 Q125,18 150,10 Q175,2 200,10"
                      stroke="currentColor"
                      strokeWidth="0.5"
                      fill="none"
                    />
                  </svg>
                </div>
              ))}
            </div>

            {/* Enhanced radial gradients for depth */}
            <div className="absolute inset-0 opacity-[0.06]">
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage: `radial-gradient(circle at 15% 25%, hsl(var(--primary)) 1.2px, transparent 1.2px), radial-gradient(circle at 85% 75%, hsl(var(--primary)) 0.8px, transparent 0.8px), radial-gradient(circle at 50% 50%, hsl(var(--primary)) 0.4px, transparent 0.4px)`,
                  backgroundSize: "70px 70px, 45px 45px, 25px 25px",
                  backgroundPosition: "0 0, 35px 35px, 15px 15px",
                }}
              />
            </div>

            {/* Molecular structure pattern */}
            <div className="absolute inset-0 opacity-[0.03]">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="absolute text-primary"
                  style={{
                    left: `${10 + i * 8}%`,
                    top: `${15 + (i % 3) * 25}%`,
                  }}
                >
                  <svg width="40" height="40" viewBox="0 0 40 40">
                    <circle cx="20" cy="8" r="2" fill="currentColor" />
                    <circle cx="32" cy="20" r="2" fill="currentColor" />
                    <circle cx="20" cy="32" r="2" fill="currentColor" />
                    <circle cx="8" cy="20" r="2" fill="currentColor" />
                    <line
                      x1="20"
                      y1="8"
                      x2="32"
                      y2="20"
                      stroke="currentColor"
                      strokeWidth="0.5"
                    />
                    <line
                      x1="32"
                      y1="20"
                      x2="20"
                      y2="32"
                      stroke="currentColor"
                      strokeWidth="0.5"
                    />
                    <line
                      x1="20"
                      y1="32"
                      x2="8"
                      y2="20"
                      stroke="currentColor"
                      strokeWidth="0.5"
                    />
                    <line
                      x1="8"
                      y1="20"
                      x2="20"
                      y2="8"
                      stroke="currentColor"
                      strokeWidth="0.5"
                    />
                  </svg>
                </div>
              ))}
            </div>
          </div>

          {/* Floating particles */}
          <FloatingParticles />

          {/* Top Navigation - Fixed */}
          <div className="relative z-50">
            <TopNavigation
              activeSection={activeSection}
              onSectionClick={handleSectionClick}
            />
          </div>

          {/* Apple-style Scrollable Content */}
          <div
            ref={rightPanelRef}
            className="flex-1 relative overflow-y-auto scrollbar-thin scrollbar-thumb-primary/20 scrollbar-track-transparent"
          >
            {/* Hero Section */}
            <AppleSection
              id="hero"
              className="bg-gradient-to-b from-transparent to-primary/5"
            >
              <div className="text-center">
                {/* Logo Animation */}
                <div className="relative w-48 h-48 sm:w-56 sm:h-56 md:w-64 md:h-64 lg:w-72 lg:h-72 xl:w-80 xl:h-80 mx-auto">
                  <img
                    src="https://firebasestorage.googleapis.com/v0/b/pillpal2nd-a1hmj9.firebasestorage.app/o/assets%2Fpilly_logo.png?alt=media&token=e747e5e9-fc88-438e-ac1b-920cf6f17b20c"
                    alt="TB PillPal Logo"
                    className="w-full h-full object-contain select-none pointer-events-none"
                    draggable={false}
                  />
                </div>

                <HeroTitle subtitle="Comprehensive web-based platform for healthcare workers managing tuberculosis treatment workflows, patient monitoring, and automated care coordination.">
                  TB PillPal.
                  <br />
                  Built for Healthcare Excellence.
                </HeroTitle>
              </div>
            </AppleSection>

            {/* TB Workflow Section */}
            <AppleSection
              id="workflow"
              className="bg-gradient-to-b from-primary/5 to-transparent"
            >
              <WorkflowSteps />
            </AppleSection>

            {/* Patient Management Section */}
            <AppleSection id="patients">
              <FeatureShowcase
                icon={Users}
                title="Patient management. Comprehensive. Streamlined. Effective."
                description="Complete patient lifecycle management from registration through treatment completion. Includes demographic data, contact information, medical history, and treatment tracking with real-time status updates."
                visual={
                  <VisualComponent>
                    <div className="space-y-6">
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-semibold">Active Patients</span>
                        <span className="text-primary font-medium bg-primary/10 px-3 py-1 rounded-full text-sm">
                          147
                        </span>
                      </div>
                      <div className="space-y-4">
                        {[
                          {
                            status: "Active Treatment",
                            count: 89,
                            color: "blue",
                          },
                          {
                            status: "Monthly Checkup",
                            count: 23,
                            color: "green",
                          },
                          { status: "Completed", count: 35, color: "primary" },
                        ].map((item, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-3 bg-background/60 rounded-lg border"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-3 h-3 rounded-full bg-${item.color}-500`}
                              ></div>
                              <span className="font-medium">{item.status}</span>
                            </div>
                            <span className="text-sm font-semibold">
                              {item.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </VisualComponent>
                }
                reversed
              />
            </AppleSection>

            {/* Treatment Plans Section */}
            <AppleSection
              id="treatment"
              className="bg-gradient-to-b from-transparent to-primary/5"
            >
              <FeatureShowcase
                icon={ClipboardList}
                title="Treatment plans. WHO-compliant. Automated. Precise."
                description="Automated treatment plan generation following WHO guidelines with regimen selection, dosing calculations, phase management, and treatment modification capabilities for optimal patient outcomes."
                visual={
                  <VisualComponent>
                    <div className="space-y-6">
                      <div className="text-center mb-6">
                        <div className="text-lg font-semibold mb-2">
                          Treatment Plan Generator
                        </div>
                        <div className="text-sm text-muted-foreground">
                          WHO-compliant regimens
                        </div>
                      </div>
                      <div className="space-y-4">
                        <div className="bg-background/80 rounded-xl p-4 border">
                          <div className="flex items-center gap-3 mb-3">
                            <CheckCircle className="w-5 h-5 text-green-600" />
                            <span className="font-semibold">
                              Intensive Phase
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            2RHZE - 2 months daily therapy
                          </div>
                          <div className="mt-2 flex gap-2">
                            {["R", "H", "Z", "E"].map((drug, i) => (
                              <span
                                key={i}
                                className="bg-primary/10 text-primary px-2 py-1 rounded text-xs font-medium"
                              >
                                {drug}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="bg-background/80 rounded-xl p-4 border">
                          <div className="flex items-center gap-3 mb-3">
                            <Clock className="w-5 h-5 text-blue-600" />
                            <span className="font-semibold">
                              Continuation Phase
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            4RH - 4 months daily therapy
                          </div>
                          <div className="mt-2 flex gap-2">
                            {["R", "H"].map((drug, i) => (
                              <span
                                key={i}
                                className="bg-blue-500/10 text-blue-600 px-2 py-1 rounded text-xs font-medium"
                              >
                                {drug}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </VisualComponent>
                }
              />
            </AppleSection>

            {/* Monitoring Dashboard Section */}
            <AppleSection id="monitoring">
              <FeatureGrid
                title="Patient Monitoring & Analytics"
                features={[
                  {
                    icon: Monitor,
                    title: "Real-time Monitoring Dashboard",
                    description:
                      "Patient risk assessment, adherence tracking, and automated intervention alerts with comprehensive monitoring workflows.",
                  },
                  {
                    icon: Calendar,
                    title: "Monthly Checkup Management",
                    description:
                      "Automated scheduling, weight band adjustments, side effect monitoring, and treatment phase transition management.",
                  },
                  {
                    icon: Bell,
                    title: "SMS Notification System",
                    description:
                      "TextBee integration for automated medication reminders, checkup alerts, lab result notifications, and treatment milestone updates.",
                  },
                  {
                    icon: AlertTriangle,
                    title: "Adverse Reaction Tracking",
                    description:
                      "Digital adverse reaction forms with severity assessment, automated regimen modifications, and clinical decision support.",
                  },
                ]}
              />
            </AppleSection>

            {/* Analytics Section */}
            <AppleSection
              id="analytics"
              className="bg-gradient-to-b from-primary/5 to-transparent"
            >
              <FeatureGrid
                title="Analytics & Insights"
                features={[
                  {
                    icon: BarChart3,
                    title: "TB Program Dashboard",
                    description:
                      "Comprehensive analytics with treatment success rates, patient demographics, facility performance metrics, and outcome tracking.",
                  },
                  {
                    icon: TestTube,
                    title: "Lab Results Management",
                    description:
                      "GeneXpert processing, sputum examination tracking, AI-powered result interpretation using Groq integration.",
                  },
                  {
                    icon: Activity,
                    title: "Patient Timeline & History",
                    description:
                      "Complete treatment timeline with all events, interventions, lab results, checkups, and progress milestones.",
                  },
                  {
                    icon: Database,
                    title: "Firebase Data Management",
                    description:
                      "Real-time database with automated backups, data synchronization, and secure patient record management.",
                  },
                ]}
              />
            </AppleSection>

            {/* Stats Section */}
            <AppleSection id="stats">
              <StatsShowcase />
            </AppleSection>

            {/* Final CTA */}
            <AppleSection
              id="cta"
              className="bg-gradient-to-t from-primary/5 to-transparent"
            >
              <CTAComponent />
            </AppleSection>
          </div>

          {/* Floating Login Button - Mobile Only */}
          <div className="md:hidden fixed bottom-6 right-6 z-50">
            <button
              onClick={() => setIsLoginModalOpen(true)}
              className="w-14 h-14 bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary text-primary-foreground rounded-full shadow-2xl hover:shadow-3xl transform hover:scale-110 active:scale-95 transition-all duration-300 flex items-center justify-center touch-manipulation group"
            >
              <LogIn className="w-6 h-6 group-hover:scale-110 transition-transform duration-200" />

              {/* Pulse animation */}
              <div className="absolute inset-0 rounded-full bg-primary/30 animate-ping"></div>
              <div className="absolute inset-0 rounded-full bg-primary/20 animate-pulse"></div>
            </button>

            {/* Tooltip */}
            <div className="absolute bottom-16 right-0 mb-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
              <div className="bg-background/95 backdrop-blur-sm border border-border/30 rounded-lg px-3 py-2 shadow-lg">
                <p className="text-xs font-medium text-foreground whitespace-nowrap">
                  Sign In
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Custom Mobile Login Modal */}
        {isLoginModalOpen && (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in-0 duration-300"
              aria-hidden="true"
            />

            {/* Modal Content */}
            <div className="relative z-[10000] bg-background rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
              {/* Close Button */}
              <button
                onClick={() => {
                  if (!isLoginInProgress) {
                    setIsLoginModalOpen(false);
                  }
                }}
                disabled={isLoginInProgress}
                className={`absolute top-4 right-4 z-[10001] w-8 h-8 rounded-full transition-colors flex items-center justify-center touch-manipulation ${
                  isLoginInProgress
                    ? "bg-muted/40 cursor-not-allowed opacity-50"
                    : "bg-muted/80 hover:bg-muted"
                }`}
                aria-label={
                  isLoginInProgress
                    ? "Cannot close while signing in"
                    : "Close modal"
                }
              >
                {isLoginInProgress ? (
                  <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                ) : (
                  <X className="w-4 h-4 text-muted-foreground" />
                )}
              </button>

              {/* Modal Body - Scrollable */}
              <div className="overflow-y-auto max-h-[90vh] p-6 space-y-6">
                {/* Modal Header */}
                <div className="text-center space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-8 h-8 bg-gradient-to-br from-primary to-primary/80 rounded-lg flex items-center justify-center shadow-lg">
                      <Heart className="w-5 h-5 text-primary-foreground" />
                    </div>
                    <span className="text-xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
                      TBPillPal
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h2
                      id="modal-title"
                      className="text-2xl font-bold text-foreground leading-tight"
                    >
                      {isLoginInProgress ? "Signing In..." : "Sign In"}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {isLoginInProgress
                        ? "Please wait while we authenticate your account"
                        : "Access your TB treatment dashboard"}
                    </p>
                  </div>
                </div>

                {/* Login Form with Highest Z-Index for reCAPTCHA */}
                <div className="pt-2 relative">
                  <div className="relative z-[10002]">
                    <LoginForm />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
