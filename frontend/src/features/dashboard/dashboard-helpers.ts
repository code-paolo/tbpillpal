// Color utility functions for dashboard visualizations

/**
 * Get a color for region based on index
 */
export function getRegionColor(index: number): string {
  const colors = [
    "#36A2EB", // Blue
    "#FF6384", // Pink
    "#4BC0C0", // Teal
    "#FFCE56", // Yellow
    "#9966FF", // Purple
    "#FF9F40", // Orange
    "#C9CBCF", // Grey
    "#4C9AFF", // Light Blue
    "#FFB6C1", // Light Pink
    "#20B2AA", // Light Sea Green
  ];

  return colors[index % colors.length];
}

/**
 * Get a color for age group
 */
export function getAgeGroupColor(ageGroup: string): string {
  const colors: Record<string, string> = {
    "0-14": "#FF6384", // Pink
    "15-24": "#36A2EB", // Blue
    "25-34": "#FFCE56", // Yellow
    "35-44": "#4BC0C0", // Teal
    "45-54": "#9966FF", // Purple
    "55-64": "#FF9F40", // Orange
    "65+": "#C9CBCF", // Grey
  };

  return colors[ageGroup] || "#C9CBCF"; // Default to grey
}

/**
 * Get a color for treatment phase
 */
export function getPhaseColor(phase: string): string {
  const colors: Record<string, string> = {
    Intensive: "#FF6384",
    Continuation: "#36A2EB",
    Completed: "#4BC0C0",
    Pending: "#9966FF",
    Unknown: "#C9CBCF",
  };

  return colors[phase] || "#FFCE56"; // Default to yellow
}

/**
 * Get a color for treatment outcome
 */
export function getOutcomeColor(outcome: string): string {
  const colors: Record<string, string> = {
    Cured: "#4BC0C0",
    Completed: "#36A2EB",
    Failed: "#FF6384",
    Died: "#C9CBCF",
    "Lost to Follow-up": "#FF9F40",
    "Not Evaluated": "#9966FF",
    Unknown: "#FFCE56",
  };

  return colors[outcome] || "#FFCE56"; // Default to yellow
}

/**
 * Format percentage with % symbol
 */
export function formatPercentage(value: number): string {
  return `${Math.round(value)}%`;
}

/**
 * Format date in a consistent way for the dashboard
 */
export function formatDashboardDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
