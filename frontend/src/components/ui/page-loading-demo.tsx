import React, { useState } from "react";
import { PageLoading } from "./page-loading";

export function PageLoadingDemo() {
  const [activeVariant, setActiveVariant] = useState<string | null>(null);
  const [size, setSize] = useState<"sm" | "md" | "lg">("md");

  const variants = [
    {
      key: "medical",
      label: "Medical Records",
      message: "Accessing TB treatment history...",
    },
    {
      key: "heartbeat",
      label: "Vital Monitoring",
      message: "Monitoring patient vitals...",
    },
    {
      key: "pulse",
      label: "Medication Sync",
      message: "Syncing pill schedules...",
    },
    {
      key: "users",
      label: "Patient Profiles",
      message: "Loading TB patient data...",
    },
    {
      key: "database",
      label: "Treatment Database",
      message: "Connecting to TB registry...",
    },
    {
      key: "admin",
      label: "Healthcare Admin",
      message: "Verifying medical access...",
    },
    {
      key: "facility",
      label: "TB Facilities",
      message: "Loading treatment centers...",
    },
    {
      key: "documents",
      label: "Medical Reports",
      message: "Processing TB test results...",
    },
    { key: "default", label: "General", message: "Loading TB PillPal..." },
  ] as const;

  const customTips = {
    medical: [
      "Securing TB patient data...",
      "Validating treatment records...",
      "Preparing medication interface...",
      "Loading TB treatment protocols...",
      "Checking medication adherence...",
    ],
    users: [
      "Fetching TB patient profiles...",
      "Validating healthcare permissions...",
      "Loading medication preferences...",
      "Preparing treatment dashboard...",
    ],
    database: [
      "Establishing TB registry connection...",
      "Indexing treatment records...",
      "Optimizing medication queries...",
      "Syncing adherence data...",
    ],
    heartbeat: [
      "Monitoring vital signs...",
      "Checking medication effects...",
      "Tracking health improvements...",
      "Analyzing treatment progress...",
    ],
    facility: [
      "Loading TB treatment centers...",
      "Checking facility availability...",
      "Updating clinic schedules...",
      "Preparing appointment slots...",
    ],
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center space-x-3 mb-4">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-lg">
              <span className="text-primary-foreground font-bold text-xl">
                TB
              </span>
            </div>
            <h1 className="text-4xl font-bold text-primary">
              PillPal Loading Components
            </h1>
          </div>
          <p className="text-lg text-gray-600 font-medium">
            Tuberculosis Treatment Companion - Enhanced Loading Experience
          </p>
        </div>

        {/* Controls */}
        <div className="mb-8 text-center space-y-4">
          {/* Size Controls */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Size
            </label>
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
              {(["sm", "md", "lg"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    size === s
                      ? "bg-blue-500 text-white"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {s.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Lively Toggle */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Animation Mode
            </label>
            <div className="inline-flex items-center space-x-4">
              <span className="text-sm text-gray-600">
                🌟 Super Lively & Animated
              </span>
              <div className="bg-gradient-to-r from-green-400 to-blue-500 text-white px-4 py-2 rounded-full text-sm font-medium">
                ✨ Enhanced Mode Active
              </div>
            </div>
          </div>
        </div>

        {/* Variant Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {variants.map((variant) => (
            <div
              key={variant.key}
              className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
            >
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {variant.label}
              </h3>
              <p className="text-gray-600 text-sm mb-4">{variant.message}</p>
              <button
                onClick={() => setActiveVariant(variant.key)}
                className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              >
                Show {variant.label}
              </button>
            </div>
          ))}
        </div>

        {/* Instructions */}
        <div className="mt-12 bg-blue-50 border border-blue-200 rounded-xl p-6">
          <h2 className="text-xl font-semibold text-blue-900 mb-4">
            How to Use
          </h2>
          <div className="space-y-3 text-blue-800">
            <p>
              <strong>✨ TB Patient Monitoring:</strong>{" "}
              <code className="bg-blue-100 px-2 py-1 rounded text-sm">
                &lt;PageLoading variant="heartbeat" message="Monitoring TB
                patient vitals..." /&gt;
              </code>
            </p>
            <p>
              <strong>🎨 Medication Schedule:</strong>{" "}
              <code className="bg-blue-100 px-2 py-1 rounded text-sm">
                tips=
                {`{["Syncing pill schedules...", "Checking adherence..."]}`}
              </code>
            </p>
            <p>
              <strong>📐 Different Sizes:</strong>{" "}
              <code className="bg-blue-100 px-2 py-1 rounded text-sm">
                size="sm" | "md" | "lg"
              </code>
            </p>
            <p>
              <strong>⚡ Animation Speed:</strong>{" "}
              <code className="bg-blue-100 px-2 py-1 rounded text-sm">
                speed="slow" | "normal" | "fast"
              </code>
            </p>
            <p className="text-green-700 font-semibold">
              🌟 Features: Floating particles, breathing animations, dynamic
              heartbeat, shimmer effects, orbital elements!
            </p>
          </div>
        </div>
      </div>

      {/* Active Loading Demo */}
      {activeVariant && (
        <PageLoading
          variant={activeVariant as any}
          size={size}
          message={variants.find((v) => v.key === activeVariant)?.message}
          tips={customTips[activeVariant as keyof typeof customTips]}
          showProgress={true}
        />
      )}

      {/* Close Demo */}
      {activeVariant && (
        <button
          onClick={() => setActiveVariant(null)}
          className="fixed top-4 right-4 z-[60] bg-red-500 text-white px-4 py-2 rounded-lg hover:bg-red-600 transition-colors"
        >
          Close Demo
        </button>
      )}
    </div>
  );
}
