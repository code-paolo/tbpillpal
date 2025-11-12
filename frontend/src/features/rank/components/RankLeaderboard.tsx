import React, { useEffect, useState } from "react";
import { LeaderboardEntry } from "@/features/users/user-types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Trophy,
  UserCircle2,
  Filter as FilterIcon,
  XCircle,
} from "lucide-react";
import {
  LeaderboardFilters as LeaderboardFiltersType,
  rankService,
} from "@/features/rank/rank-service";
import { Rank } from "@/features/rank/types/rank-types";
import {
  PatientStatus,
  PatientStatusEnum,
} from "@/features/patient/patient-types";

interface RankLeaderboardProps {
  leaderboardData: LeaderboardEntry[];
  isLoading: boolean;
  error: Error | null;
  title?: string;
  description?: string;
  initialFilters: LeaderboardFiltersType;
  onFilterChange: (filters: LeaderboardFiltersType) => void;
  currentPageNumber: number;
  hasNextPage: boolean;
  onGoToNextPage: () => void;
  onGoToPreviousPage: () => void;
}

const activityPeriodOptions: {
  label: string;
  value: LeaderboardFiltersType["activityPeriod"];
}[] = [
  { label: "All Time", value: "all" },
  { label: "Updated in Last 7 Days", value: "last_7_days" },
  { label: "Updated in Last 30 Days", value: "last_30_days" },
];

const patientStatusOptions = PatientStatusEnum.map((status) => ({
  label: status.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
  value: status,
}));

const getMedalColor = (index: number) => {
  if (index === 0) return "text-yellow-500"; // Gold
  if (index === 1) return "text-gray-400"; // Silver
  if (index === 2) return "text-yellow-700"; // Bronze (using a brownish yellow)
  return "text-muted-foreground";
};

export const RankLeaderboard: React.FC<RankLeaderboardProps> = ({
  leaderboardData,
  isLoading,
  error,
  title = "Top Patient Achievers",
  description = "Patients with the highest experience points.",
  initialFilters,
  onFilterChange,
  currentPageNumber,
  hasNextPage,
  onGoToNextPage,
  onGoToPreviousPage,
}) => {
  const [filters, setFilters] =
    useState<LeaderboardFiltersType>(initialFilters);
  const [availableRanks, setAvailableRanks] = useState<Rank[]>([]);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  useEffect(() => {
    rankService.getAllRanks().then(setAvailableRanks).catch(console.error);
  }, []);

  useEffect(() => {
    // Sync local filter state if initialFilters prop changes from parent
    setFilters(initialFilters);
  }, [initialFilters]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value === "" ? undefined : Number(value),
    }));
  };

  const handleSelectChange = (
    name: keyof LeaderboardFiltersType,
    value: string
  ) => {
    setFilters((prev) => ({
      ...prev,
      [name]: value === "all" || value === "" ? undefined : value,
    }));
  };

  const handleSubmitFilters = (e?: React.FormEvent) => {
    e?.preventDefault();
    onFilterChange(filters);
    setIsPopoverOpen(false); // Close popover on apply
  };

  const handleClearFiltersInPopover = () => {
    const clearedFilters: LeaderboardFiltersType = {
      rankId: undefined,
      patientStatus: undefined,
      minExperience: undefined,
      maxExperience: undefined,
      activityPeriod: "all",
    };
    setFilters(clearedFilters);
    onFilterChange(clearedFilters); // Apply immediately or wait for submit?
    // For now, apply immediately and close popover
    setIsPopoverOpen(false);
  };

  const hasActiveFilters = () => {
    return Object.entries(filters).some(([key, value]) => {
      if (key === "activityPeriod" && value === "all") return false;
      return (
        value !== undefined && (typeof value === "string" ? value !== "" : true)
      );
    });
  };

  const renderSkeleton = () =>
    [...Array(5)].map((_, i) => (
      <TableRow key={`skeleton-${i}`}>
        <TableCell className="w-12 text-center">
          <Skeleton className="h-5 w-5 rounded-full mx-auto" />
        </TableCell>
        <TableCell>
          <div className="flex items-center space-x-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-4 w-32" />
          </div>
        </TableCell>
        <TableCell className="text-right">
          <Skeleton className="h-4 w-12 ml-auto" />
        </TableCell>
      </TableRow>
    ));

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-red-500 text-center py-4">
            Error loading leaderboard: {error.message}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="relative">
              <FilterIcon className="h-4 w-4" />
              {hasActiveFilters() && (
                <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-primary flex items-center justify-center text-xs text-primary-foreground">
                  !
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80" align="end">
            <form onSubmit={handleSubmitFilters} className="space-y-4">
              <div className="space-y-2">
                <h4 className="font-medium leading-none">Filter Leaderboard</h4>
                <p className="text-sm text-muted-foreground">
                  Adjust filters to refine the leaderboard.
                </p>
              </div>
              <div className="grid gap-4">
                {/* Rank Filter */}
                <div className="grid grid-cols-3 items-center gap-4">
                  <Label htmlFor="rankId-popover" className="col-span-1">
                    Rank
                  </Label>
                  <Select
                    name="rankId"
                    value={filters.rankId || ""}
                    onValueChange={(value) =>
                      handleSelectChange("rankId", value)
                    }
                  >
                    <SelectTrigger
                      id="rankId-popover"
                      className="col-span-2 h-8"
                    >
                      <SelectValue placeholder="Select Rank" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableRanks.map((rank) => (
                        <SelectItem key={rank.id} value={rank.id}>
                          {rank.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Patient Status Filter */}
                <div className="grid grid-cols-3 items-center gap-4">
                  <Label htmlFor="patientStatus-popover" className="col-span-1">
                    Status
                  </Label>
                  <Select
                    name="patientStatus"
                    value={filters.patientStatus || ""}
                    onValueChange={(value) =>
                      handleSelectChange(
                        "patientStatus",
                        value as PatientStatus
                      )
                    }
                  >
                    <SelectTrigger
                      id="patientStatus-popover"
                      className="col-span-2 h-8"
                    >
                      <SelectValue placeholder="Select Status" />
                    </SelectTrigger>
                    <SelectContent>
                      {patientStatusOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Activity Period Filter */}
                <div className="grid grid-cols-3 items-center gap-4">
                  <Label
                    htmlFor="activityPeriod-popover"
                    className="col-span-1"
                  >
                    Activity
                  </Label>
                  <Select
                    name="activityPeriod"
                    value={filters.activityPeriod || "all"}
                    onValueChange={(value) =>
                      handleSelectChange("activityPeriod", value)
                    }
                  >
                    <SelectTrigger
                      id="activityPeriod-popover"
                      className="col-span-2 h-8"
                    >
                      <SelectValue placeholder="Select Period" />
                    </SelectTrigger>
                    <SelectContent>
                      {activityPeriodOptions.map((option) => (
                        <SelectItem
                          key={option.value || "all"}
                          value={option.value || "all"}
                        >
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Min Experience Filter */}
                <div className="grid grid-cols-3 items-center gap-4">
                  <Label htmlFor="minExperience-popover" className="col-span-1">
                    Min XP
                  </Label>
                  <Input
                    type="number"
                    id="minExperience-popover"
                    name="minExperience"
                    placeholder="e.g., 100"
                    value={
                      filters.minExperience === undefined
                        ? ""
                        : filters.minExperience
                    }
                    onChange={handleInputChange}
                    min="0"
                    className="col-span-2 h-8"
                  />
                </div>

                {/* Max Experience Filter */}
                <div className="grid grid-cols-3 items-center gap-4">
                  <Label htmlFor="maxExperience-popover" className="col-span-1">
                    Max XP
                  </Label>
                  <Input
                    type="number"
                    id="maxExperience-popover"
                    name="maxExperience"
                    placeholder="e.g., 5000"
                    value={
                      filters.maxExperience === undefined
                        ? ""
                        : filters.maxExperience
                    }
                    onChange={handleInputChange}
                    min={
                      filters.minExperience !== undefined
                        ? String(filters.minExperience)
                        : "0"
                    }
                    className="col-span-2 h-8"
                  />
                </div>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                {hasActiveFilters() && (
                  <Button
                    type="button"
                    variant="link"
                    onClick={handleClearFiltersInPopover}
                    className="text-sm h-8 px-2"
                  >
                    <XCircle className="mr-1 h-3 w-3" /> Clear
                  </Button>
                )}
                <Button type="submit" size="sm">
                  Apply
                </Button>
              </div>
            </form>
          </PopoverContent>
        </Popover>
      </CardHeader>
      <CardContent>
        {isLoading && !leaderboardData.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">#</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead className="text-right">XP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>{renderSkeleton()}</TableBody>
          </Table>
        ) : leaderboardData.length > 0 ? (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead className="text-right">XP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaderboardData.map((entry, index) => {
                  const rankNumber = (currentPageNumber - 1) * 5 + index + 1; // LEADERBOARD_PAGE_SIZE is 5
                  const userFullName =
                    entry.userProfile &&
                    (entry.userProfile.first_name !== "N/A" ||
                      entry.userProfile.last_name !== "N/A")
                      ? `${entry.userProfile.first_name || ""} ${
                          entry.userProfile.last_name || ""
                        }`.trim()
                      : "Patient Details Unavailable";

                  return (
                    <TableRow key={entry.patientId}>
                      <TableCell
                        className={`w-12 text-center font-medium ${getMedalColor(
                          rankNumber - 1 // Medal color for top 3 overall, adjust if only for page
                        )}`}
                      >
                        {rankNumber}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <UserCircle2 className="h-8 w-8 text-muted-foreground" />
                          <div>
                            <div className="font-medium">{userFullName}</div>
                            <div className="text-xs text-muted-foreground">
                              TB Code: {entry.tbCode}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {entry.experience}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="mt-4 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={onGoToPreviousPage}
                disabled={currentPageNumber <= 1 || isLoading}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {currentPageNumber}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={onGoToNextPage}
                disabled={!hasNextPage || isLoading}
              >
                Next
              </Button>
            </div>
          </>
        ) : (
          <p className="text-center py-4 text-muted-foreground">
            No patient data available for the current filters.
          </p>
        )}
        {/* Show loading skeleton even if there is old data, if isLoading is true for new page */}
        {isLoading && leaderboardData.length > 0 && (
          <Table>
            <TableBody>{renderSkeleton()}</TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};
