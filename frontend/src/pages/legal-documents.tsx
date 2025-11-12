import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Shield,
  Lock,
  Database,
  Users,
  FileText,
  Phone,
  Mail,
  MapPin,
  Scale,
  Globe,
  UserCheck,
  CheckCircle,
  AlertTriangle,
  Clock,
  CreditCard,
} from "lucide-react";

export function LegalDocumentsPage() {
  const { documentType } = useParams<{ documentType?: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(documentType || "privacy");

  // Update active tab when URL parameter changes
  useEffect(() => {
    if (
      documentType &&
      (documentType === "privacy" || documentType === "terms")
    ) {
      setActiveTab(documentType);
    }
  }, [documentType]);

  // Handle tab change and update URL
  const handleTabChange = (value: string) => {
    setActiveTab(value);
    navigate(`/legal/${value}`, { replace: true });
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="flex h-screen flex-col lg:flex-row">
        {/* Sidebar Navigation - Mobile Responsive */}
        <div className="w-full lg:w-80 bg-sidebar border-b lg:border-b-0 lg:border-r border-sidebar-border flex flex-col lg:h-screen">
          {/* Header - Mobile Responsive */}
          <div className="p-3 sm:p-4 lg:p-6 border-b border-sidebar-border">
            <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
              <div className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 bg-primary rounded-lg shadow-glow">
                <Shield className="h-4 w-4 sm:h-4.5 sm:w-4.5 lg:h-5 lg:w-5 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-sidebar-foreground truncate">
                  Terms and Policies
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Legal documents
                </p>
              </div>
              {/* Mobile Back Button */}
              <div className="lg:hidden">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/")}
                  className="gap-1 text-xs px-2 py-1.5 min-h-[36px] touch-manipulation active:scale-95"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span className="hidden xs:inline">Back</span>
                </Button>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-3 sm:p-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 bg-primary rounded-full">
                  <FileText className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4 text-primary-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="font-semibold text-card-foreground text-xs sm:text-sm truncate">
                    TB PillPal
                  </h2>
                  <p className="text-muted-foreground text-xs truncate">
                    Your tuberculosis treatment companion
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Menu - Mobile Responsive */}
          <div className="flex-1 p-2 sm:p-3 lg:p-4">
            <nav className="space-y-1 sm:space-y-2">
              <button
                onClick={() => handleTabChange("privacy")}
                className={`w-full flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg text-left transition-all duration-200 min-h-[48px] touch-manipulation active:scale-[0.98] ${
                  activeTab === "privacy"
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "hover:bg-sidebar-accent/50 text-sidebar-foreground"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 rounded-full ${
                    activeTab === "privacy"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-xs sm:text-sm truncate">
                    Privacy Policy
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    Data protection & rights
                  </div>
                </div>
                {activeTab === "privacy" && (
                  <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full flex-shrink-0"></div>
                )}
              </button>

              <button
                onClick={() => handleTabChange("terms")}
                className={`w-full flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg text-left transition-all duration-200 min-h-[48px] touch-manipulation active:scale-[0.98] ${
                  activeTab === "terms"
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "hover:bg-sidebar-accent/50 text-sidebar-foreground"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 rounded-full ${
                    activeTab === "terms"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Scale className="h-3 w-3 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-xs sm:text-sm truncate">
                    Terms & Conditions
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    Usage agreement & policies
                  </div>
                </div>
                {activeTab === "terms" && (
                  <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-primary rounded-full flex-shrink-0"></div>
                )}
              </button>
            </nav>
          </div>

          {/* Footer Info - Mobile Responsive */}
          <div className="p-2 sm:p-3 lg:p-4 border-t border-sidebar-border">
            <div className="space-y-1.5 sm:space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3 flex-shrink-0" />
                <span className="truncate">
                  Effective {new Date().toLocaleDateString()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="h-3 w-3 flex-shrink-0" />
                <span className="truncate">
                  Philippines Healthcare Compliant
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="h-3 w-3 text-primary flex-shrink-0" />
                <span className="truncate">GDPR & DPA 2012 Aligned</span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Area - Mobile Responsive */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto p-3 sm:p-4 md:p-6 lg:p-8">
            {/* Content Header - Mobile Responsive */}
            <div className="mb-4 sm:mb-6 lg:mb-8">
              {/* Desktop Back Button - Hidden on Mobile since sidebar has mobile back button */}
              <div className="hidden lg:flex items-center gap-4 mb-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/")}
                  className="gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to App
                </Button>
              </div>

              <div className="bg-card border border-border rounded-lg p-3 sm:p-4 md:p-5 lg:p-6">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div
                    className={`flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 lg:w-12 lg:h-12 rounded-xl ${
                      activeTab === "privacy"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {activeTab === "privacy" ? (
                      <Shield className="h-5 w-5 sm:h-5.5 sm:w-5.5 lg:h-6 lg:w-6" />
                    ) : (
                      <Scale className="h-5 w-5 sm:h-5.5 sm:w-5.5 lg:h-6 lg:w-6" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-card-foreground truncate">
                      {activeTab === "privacy"
                        ? "Privacy Policy"
                        : "Terms & Conditions"}
                    </h1>
                    <p className="text-xs sm:text-sm lg:text-base text-muted-foreground">
                      {activeTab === "privacy"
                        ? "How we protect and handle your personal information"
                        : "Legal terms governing your use of TB PillPal"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Privacy Policy Content - Mobile Responsive */}
            {activeTab === "privacy" && (
              <div className="space-y-4 sm:space-y-6 lg:space-y-8">
                {/* Introduction */}
                <section>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground mb-3 sm:mb-4">
                    Introduction
                  </h2>
                  <div className="prose prose-gray max-w-none">
                    <div className="bg-card border border-border rounded-lg p-3 sm:p-4 md:p-5 lg:p-6 mb-4 sm:mb-6">
                      <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                        <div className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 bg-primary rounded-full flex-shrink-0">
                          <Shield className="h-4 w-4 sm:h-4.5 sm:w-4.5 lg:h-5 lg:w-5 text-primary-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-base sm:text-lg font-semibold text-card-foreground mb-2">
                            Your Privacy is Our Priority
                          </h3>
                          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-3">
                            Baliwag Rural Health Unit ("we," "our," or "us") is
                            committed to protecting and respecting your privacy.
                            This Privacy Policy explains how we collect, use,
                            disclose, and safeguard your information when you
                            use
                            <strong className="text-foreground">
                              {" "}
                              TB PillPal
                            </strong>{" "}
                            ("TB PillPal," "the App," or "the System") - a
                            comprehensive web-based platform for healthcare
                            workers managing tuberculosis treatment workflows,
                            patient monitoring, and automated care coordination.
                          </p>
                          <p className="text-xs sm:text-sm text-muted-foreground">
                            This policy applies to all users including TB
                            patients, healthcare workers, and administrators. By
                            using TB PillPal, you consent to the data practices
                            described in this policy.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
                      <div className="bg-card border border-border rounded-lg p-3 sm:p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Users className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                          <h4 className="font-semibold text-card-foreground text-sm sm:text-base">
                            TB Treatment Community
                          </h4>
                        </div>
                        <p className="text-muted-foreground text-xs sm:text-sm">
                          TB patients, healthcare workers, and facility
                          administrators
                        </p>
                      </div>

                      <div className="bg-card border border-border rounded-lg p-3 sm:p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Lock className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                          <h4 className="font-semibold text-card-foreground text-sm sm:text-base">
                            Healthcare-Grade Security
                          </h4>
                        </div>
                        <p className="text-muted-foreground text-xs sm:text-sm">
                          Firebase authentication with encrypted health data
                          storage
                        </p>
                      </div>

                      <div className="bg-card border border-border rounded-lg p-3 sm:p-4 sm:col-span-2 lg:col-span-1">
                        <div className="flex items-center gap-2 mb-2">
                          <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                          <h4 className="font-semibold text-card-foreground text-sm sm:text-base">
                            DOH Compliant
                          </h4>
                        </div>
                        <p className="text-muted-foreground text-xs sm:text-sm">
                          Philippines DOH, GDPR, and Data Privacy Act 2012
                          aligned
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Information We Collect */}
                <section>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground mb-3 sm:mb-4">
                    Information We Collect
                  </h2>
                  <div className="space-y-3 sm:space-y-4 lg:space-y-6">
                    <div className="bg-card border border-border rounded-lg p-3 sm:p-4 lg:p-6">
                      <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-4">
                        <div className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 bg-muted rounded-full flex-shrink-0">
                          <UserCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-card-foreground mb-2 sm:mb-3 text-sm sm:text-base">
                            Personal Information
                          </h3>
                          <ul className="space-y-1.5 sm:space-y-2 text-muted-foreground text-xs sm:text-sm">
                            <li>
                              • Full name, date of birth, sex, and civil status
                            </li>
                            <li>• Contact number and email address</li>
                            <li>
                              • Complete address (house number, street,
                              barangay, city, province)
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-6">
                      <div className="flex items-start gap-4">
                        <div className="flex items-center justify-center w-8 h-8 bg-muted rounded-full flex-shrink-0">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-card-foreground mb-3">
                            TB Treatment Information
                          </h3>
                          <ul className="space-y-2 text-muted-foreground">
                            <li>
                              • TB case numbers and treatment plans
                              (intensive/continuation phases)
                            </li>
                            <li>
                              • Medication intake records and adherence tracking
                            </li>
                            <li>
                              • Lab results (sputum tests, chest X-rays, drug
                              susceptibility tests)
                            </li>
                            <li>
                              • Monthly checkup records and treatment progress
                            </li>
                            <li>
                              • Healthcare worker notes and adverse reaction
                              reports
                            </li>
                            <li>• Weight monitoring and dosage calculations</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-6">
                      <div className="flex items-start gap-4">
                        <div className="flex items-center justify-center w-8 h-8 bg-muted rounded-full flex-shrink-0">
                          <Database className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-card-foreground mb-3">
                            System Usage Data
                          </h3>
                          <ul className="space-y-2 text-muted-foreground">
                            <li>• Login timestamps and session activity</li>
                            <li>
                              • Medication reminder interactions and response
                              times
                            </li>
                            <li>• Form submissions and data entry patterns</li>
                            <li>• SMS notification delivery status</li>
                            <li>
                              • Treatment milestone achievements and recovery
                              progress
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* How We Use Information */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    How We Use Your Information
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3 flex items-center gap-2">
                          <Shield className="h-5 w-5 text-primary" />
                          TB Treatment Management
                        </h3>
                        <ul className="space-y-2 text-muted-foreground text-sm">
                          <li>
                            • Create intensive and continuation phase treatment
                            plans
                          </li>
                          <li>
                            • Track daily medication adherence with automated
                            reminders
                          </li>
                          <li>
                            • Schedule monthly checkups and sputum evaluations
                          </li>
                          <li>• Monitor weight-based dosage calculations</li>
                          <li>• Generate treatment completion certificates</li>
                        </ul>
                      </div>
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3 flex items-center gap-2">
                          <Users className="h-5 w-5 text-primary" />
                          Healthcare Communication
                        </h3>
                        <ul className="space-y-2 text-muted-foreground text-sm">
                          <li>
                            • Send automated SMS treatment notifications to
                            patients
                          </li>
                          <li>
                            • Enable secure messaging between healthcare workers
                          </li>
                          <li>
                            • Share TB treatment progress with authorized
                            personnel
                          </li>
                          <li>
                            • Generate NTP (National TB Program) notification
                            forms
                          </li>
                          <li>• Create patient referral documents</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Data Security */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Data Security and Protection
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="flex items-center justify-center w-10 h-10 bg-primary rounded-full flex-shrink-0">
                        <Lock className="h-5 w-5 text-primary-foreground" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-card-foreground mb-2">
                          Healthcare-Grade Security Infrastructure
                        </h3>
                        <p className="text-muted-foreground mb-4">
                          TB PillPal uses Firebase's healthcare-compliant
                          infrastructure with multiple security layers to
                          protect your TB treatment data:
                        </p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Firebase Authentication with role-based access
                            control
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Encrypted Firestore database for health records
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Secure HTTPS transmission for all communications
                          </span>
                        </div>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Healthcare facility access restrictions
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Automated TB treatment data monitoring
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <div className="w-2 h-2 bg-primary rounded-full"></div>
                          <span className="text-sm text-muted-foreground">
                            Google Cloud backup and disaster recovery
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Your Rights */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Your Privacy Rights
                  </h2>
                  <div className="space-y-4">
                    <div className="bg-card border border-border rounded-lg p-4">
                      <h3 className="font-semibold text-card-foreground mb-2 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-primary" />
                        Access and Export TB Records
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        Request copies of your TB treatment data, medication
                        records, and progress reports in a structured format
                        suitable for transfer to other healthcare providers.
                      </p>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-4">
                      <h3 className="font-semibold text-card-foreground mb-2 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-primary" />
                        Update Treatment Information
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        Request corrections to inaccurate treatment information,
                        update contact details, and modify medication schedules
                        through your healthcare worker.
                      </p>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-4">
                      <h3 className="font-semibold text-card-foreground mb-2 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-primary" />
                        Data Retention and Withdrawal
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        Request deletion of your data after TB treatment
                        completion (subject to DOH recordkeeping requirements)
                        and withdraw consent for non-essential processing.
                      </p>
                    </div>
                  </div>
                </section>

                {/* Contact Information */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Contact Information
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3">
                          Data Protection Officer
                        </h3>
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4" />
                            <span>privacy@tbpillpal.ph</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4" />
                            <span>+63 (044) 760-0123</span>
                          </div>
                        </div>
                      </div>
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3">
                          Baliwag Rural Health Unit
                        </h3>
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <div className="flex items-start gap-2">
                            <MapPin className="h-4 w-4 mt-0.5" />
                            <span>
                              Poblacion, Baliwag, Bulacan 3006, Philippines
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* Terms & Conditions Content */}
            {activeTab === "terms" && (
              <div className="space-y-8">
                {/* Introduction */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Terms of Service
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6 mb-6">
                    <div className="flex items-start gap-4">
                      <div className="flex items-center justify-center w-10 h-10 bg-primary rounded-full flex-shrink-0">
                        <Scale className="h-5 w-5 text-primary-foreground" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-card-foreground mb-2">
                          Agreement to Terms
                        </h3>
                        <p className="text-muted-foreground leading-relaxed mb-3">
                          By accessing and using TB PillPal - a comprehensive
                          tuberculosis treatment management platform operated by
                          Baliwag Rural Health Unit - you agree to be bound by
                          these Terms and Conditions and all applicable
                          Philippine health regulations. If you do not agree
                          with any of these terms, you are prohibited from using
                          this service.
                        </p>
                        <p className="text-muted-foreground text-sm">
                          These terms apply to TB patients, healthcare workers,
                          and facility administrators and are effective as of
                          the date of your first system access.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* User Responsibilities */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    User Responsibilities
                  </h2>
                  <div className="space-y-4">
                    <div className="bg-card border border-border rounded-lg p-6">
                      <h3 className="font-semibold text-card-foreground mb-3 flex items-center gap-2">
                        <UserCheck className="h-5 w-5 text-primary" />
                        Account Security for TB Treatment
                      </h3>
                      <ul className="space-y-2 text-muted-foreground">
                        <li>
                          • Protect your login credentials to secure your TB
                          treatment records
                        </li>
                        <li>
                          • Notify your healthcare worker immediately of any
                          unauthorized access
                        </li>
                        <li>
                          • Use the system only for legitimate TB treatment
                          purposes
                        </li>
                        <li>
                          • Log out when accessing from shared computers at
                          healthcare facilities
                        </li>
                        <li>
                          • Report suspected security breaches to Baliwag RHU
                          staff immediately
                        </li>
                      </ul>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-6">
                      <h3 className="font-semibold text-card-foreground mb-3 flex items-center gap-2">
                        <Shield className="h-5 w-5 text-primary" />
                        TB Treatment Data Accuracy
                      </h3>
                      <ul className="space-y-2 text-muted-foreground">
                        <li>
                          • Provide accurate medication intake information and
                          adherence status
                        </li>
                        <li>
                          • Report adverse reactions and side effects promptly
                          to healthcare workers
                        </li>
                        <li>
                          • Update contact information to receive important
                          treatment notifications
                        </li>
                        <li>
                          • Ensure accurate weight measurements for proper
                          dosage calculations
                        </li>
                        <li>
                          • Inform healthcare workers of any changes in
                          treatment circumstances
                        </li>
                      </ul>
                    </div>

                    <div className="bg-card border border-border rounded-lg p-6">
                      <h3 className="font-semibold text-card-foreground mb-3 flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-destructive" />
                        Prohibited Activities
                      </h3>
                      <ul className="space-y-2 text-muted-foreground">
                        <li>
                          • Sharing your TB treatment account with unauthorized
                          persons
                        </li>
                        <li>
                          • Attempting to access other patients' TB records or
                          treatment data
                        </li>
                        <li>
                          • Providing false medication adherence information
                        </li>
                        <li>
                          • Using the system for non-TB related medical purposes
                        </li>
                        <li>
                          • Interfering with automated treatment reminders or
                          notifications
                        </li>
                      </ul>
                    </div>
                  </div>
                </section>

                {/* Service Availability */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Service Availability and Limitations
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-2">
                          TB Treatment System Availability
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          While we strive to maintain continuous access to your
                          TB treatment records and medication reminders,
                          scheduled maintenance and emergency updates may
                          temporarily limit system availability. Critical
                          treatment information remains accessible through your
                          healthcare worker during outages.
                        </p>
                      </div>

                      <div>
                        <h3 className="font-semibold text-card-foreground mb-2">
                          TB Treatment Data Backup
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          Your TB treatment data is automatically backed up to
                          Google Cloud infrastructure. We also maintain physical
                          copies of essential treatment records at Baliwag Rural
                          Health Unit as required by DOH guidelines.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Privacy and Data Protection */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Privacy and Data Protection
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <p className="text-muted-foreground mb-4">
                      Your privacy is protected under our comprehensive Privacy
                      Policy. Key points include:
                    </p>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm text-muted-foreground">
                            GDPR and DPA 2012 compliance
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm text-muted-foreground">
                            End-to-end data encryption
                          </span>
                        </div>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm text-muted-foreground">
                            Right to data access and deletion
                          </span>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                          <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm text-muted-foreground">
                            Secure healthcare data handling
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Limitation of Liability */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Limitation of Liability
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-2">
                          TB Treatment Support Tool Limitations
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          TB PillPal is a treatment management and monitoring
                          tool designed to support, not replace, professional
                          medical care. Final medical decisions remain with your
                          healthcare provider at Baliwag Rural Health Unit. The
                          system assists with medication tracking and adherence
                          monitoring but does not provide medical diagnosis or
                          treatment recommendations.
                        </p>
                      </div>

                      <div>
                        <h3 className="font-semibold text-card-foreground mb-2">
                          Technical Issues
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          We are not responsible for treatment delays caused by
                          technical failures, SMS delivery issues, or system
                          outages beyond our reasonable control. Always maintain
                          direct communication with your healthcare worker for
                          critical treatment matters.
                        </p>
                      </div>

                      <div>
                        <h3 className="font-semibold text-card-foreground mb-2">
                          External Resources
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          Links to external TB resources or referral facilities
                          are provided for convenience only. We do not endorse
                          or take responsibility for third-party healthcare
                          services or medical advice.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Contact and Support */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Contact and Support
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3">
                          Technical Support
                        </h3>
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4" />
                            <span>support@tbpillpal.ph</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4" />
                            <span>+63 (044) 760-0124</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4" />
                            <span>
                              Monday - Friday, 8:00 AM - 5:00 PM (PHT)
                            </span>
                          </div>
                        </div>
                      </div>
                      <div>
                        <h3 className="font-semibold text-card-foreground mb-3">
                          Legal Inquiries
                        </h3>
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4" />
                            <span>legal@tbpillpal.ph</span>
                          </div>
                          <div className="flex items-start gap-2">
                            <MapPin className="h-4 w-4 mt-0.5" />
                            <span>
                              Poblacion, Baliwag, Bulacan 3006, Philippines
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Updates to Terms */}
                <section>
                  <h2 className="text-xl font-bold text-foreground mb-4">
                    Updates to Terms
                  </h2>
                  <div className="bg-card border border-border rounded-lg p-6">
                    <p className="text-muted-foreground mb-4">
                      We may update these terms periodically to reflect changes
                      in our services or legal requirements. When we make
                      material changes:
                    </p>

                    <ul className="space-y-2 text-muted-foreground">
                      <li>
                        • We will notify you via email or in-app notification
                      </li>
                      <li>
                        • Changes will be posted on this page with an updated
                        effective date
                      </li>
                      <li>
                        • You will have 30 days to review changes before they
                        take effect
                      </li>
                      <li>
                        • Continued use after the effective date constitutes
                        acceptance
                      </li>
                    </ul>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
