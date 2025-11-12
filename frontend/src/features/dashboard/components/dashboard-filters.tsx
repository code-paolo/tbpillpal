import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FilterState } from "../types";
import { format, subDays } from "date-fns";
import {
  X,
  Filter,
  Search,
  CalendarDays,
  MapPin,
  ListChecks,
  Users2,
  UserPlus,
} from "lucide-react";

interface DashboardFiltersProps {
  filter: FilterState;
  onFilterChange: (name: string, value: string) => void;
  onDateRangeChange: (value: string) => void;
  onResetFilters: () => void;
  barangays: string[];
  phases: string[];
  ageGroups: string[];
}

export function DashboardFilters({
  filter,
  onFilterChange,
  onDateRangeChange,
  onResetFilters,
  barangays,
  phases,
  ageGroups,
}: DashboardFiltersProps) {
  const DATE_FILTERS = {
    all: "All Time",
    today: "Today",
    yesterday: "Yesterday",
    last7days: "Last 7 Days",
    last30days: "Last 30 Days",
    thisMonth: "This Month",
    lastMonth: "Last Month",
    custom: "Custom Range",
  };

  return (
    <Card className="mb-6 shadow-sm">
      <CardHeader className="py-4 px-6 border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold flex items-center text-primary">
            <Filter className="h-5 w-5 mr-2.5 text-accent" />
            Filter Dashboard Data
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={onResetFilters}
            className="h-9 px-3 text-muted-foreground hover:text-destructive transition-colors"
            aria-label="Reset all filters"
          >
            <X className="h-4 w-4 mr-1.5" />
            Reset Filters
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-6">
        <div className="grid gap-x-6 gap-y-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1 xl:col-span-1">
            <Label htmlFor="search-filter" className="text-xs font-medium">
              Search Activities
            </Label>
            <div className="relative flex items-center">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="search-filter"
                placeholder="Patient name, TB code, activity..."
                className="pl-10 h-10 text-sm"
                value={filter.searchTerm}
                onChange={(e) => onFilterChange("searchTerm", e.target.value)}
                aria-label="Search by patient name, TB code, or activity keyword"
              />
              {filter.searchTerm && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 transform -translate-y-1/2 h-7 w-7"
                  onClick={() => onFilterChange("searchTerm", "")}
                  aria-label="Clear search term"
                >
                  <X className="h-4 w-4 text-muted-foreground" />
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="date-range" className="text-xs font-medium">
              Date Range
            </Label>
            <Select value={filter.dateRange} onValueChange={onDateRangeChange}>
              <SelectTrigger id="date-range" className="h-10 text-sm">
                <CalendarDays className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Select date range" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DATE_FILTERS).map(([key, label]) => (
                  <SelectItem key={key} value={key} className="text-sm">
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filter.dateRange === "custom" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="start-date" className="text-xs font-medium">
                  Start Date
                </Label>
                <Input
                  id="start-date"
                  type="date"
                  value={filter.startDate}
                  onChange={(e) => onFilterChange("startDate", e.target.value)}
                  className="h-10 text-sm"
                  aria-label="Select start date for custom range"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end-date" className="text-xs font-medium">
                  End Date
                </Label>
                <Input
                  id="end-date"
                  type="date"
                  value={filter.endDate}
                  onChange={(e) => onFilterChange("endDate", e.target.value)}
                  className="h-10 text-sm"
                  aria-label="Select end date for custom range"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="barangay-filter" className="text-xs font-medium">
              Barangay
            </Label>
            <Select
              value={filter.barangay}
              onValueChange={(value) => onFilterChange("barangay", value)}
            >
              <SelectTrigger id="barangay-filter" className="h-10 text-sm">
                <MapPin className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="All Barangays" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">
                  All Barangays
                </SelectItem>
                {barangays.map((barangay) => (
                  <SelectItem
                    key={barangay}
                    value={barangay}
                    className="text-sm"
                  >
                    {barangay}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phase-filter" className="text-xs font-medium">
              Treatment Phase
            </Label>
            <Select
              value={filter.treatmentPhase}
              onValueChange={(value) => onFilterChange("treatmentPhase", value)}
            >
              <SelectTrigger id="phase-filter" className="h-10 text-sm">
                <ListChecks className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="All Phases" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">
                  All Phases
                </SelectItem>
                {phases.map((phase) => (
                  <SelectItem key={phase} value={phase} className="text-sm">
                    {phase}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="age-group-filter" className="text-xs font-medium">
              Age Group
            </Label>
            <Select
              value={filter.ageGroup}
              onValueChange={(value) => onFilterChange("ageGroup", value)}
            >
              <SelectTrigger id="age-group-filter" className="h-10 text-sm">
                <Users2 className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="All Age Groups" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">
                  All Age Groups
                </SelectItem>
                {ageGroups.map((ageGroup) => (
                  <SelectItem
                    key={ageGroup}
                    value={ageGroup}
                    className="text-sm"
                  >
                    {ageGroup}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="patient-type-filter"
              className="text-xs font-medium"
            >
              Patient Type
            </Label>
            <Select
              value={filter.patientType}
              onValueChange={(value) => onFilterChange("patientType", value)}
            >
              <SelectTrigger id="patient-type-filter" className="h-10 text-sm">
                <UserPlus className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-sm">
                  All Types
                </SelectItem>
                <SelectItem value="new" className="text-sm">
                  New
                </SelectItem>
                <SelectItem value="returning" className="text-sm">
                  Returning
                </SelectItem>
                <SelectItem value="referred" className="text-sm">
                  Referred
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
