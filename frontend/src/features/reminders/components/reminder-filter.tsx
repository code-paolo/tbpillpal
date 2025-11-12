import React from "react";
import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ReminderFilterProps {
  onFilterChange: (filters: ReminderFilters) => void;
  filters: ReminderFilters;
}

export interface ReminderFilters {
  search: string;
  status: string[];
  types: string[];
}

const STATUS_OPTIONS = [
  { value: "Pending", label: "Pending" },
  { value: "Completed", label: "Completed" },
  { value: "Missed", label: "Missed" },
  { value: "Invalid", label: "Invalid" },
  { value: "For Review", label: "For Review" },
];

const TYPE_OPTIONS = [
  { value: "Medication", label: "Medication" },
  { value: "MonthlyCheckup", label: "Monthly Checkup" },
];

export function ReminderFilter({
  onFilterChange,
  filters,
}: ReminderFilterProps) {
  const [searchValue, setSearchValue] = React.useState(filters.search);
  const [openStatus, setOpenStatus] = React.useState(false);
  const [openTypes, setOpenTypes] = React.useState(false);

  // Handle search input changes
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchValue(e.target.value);
  };

  // Apply search filter on enter or when search button is clicked
  const applySearch = () => {
    onFilterChange({
      ...filters,
      search: searchValue,
    });
  };

  // Handle keyboard events for search input
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      applySearch();
    }
  };

  // Toggle status filter
  const toggleStatus = (value: string) => {
    const updatedStatuses = filters.status.includes(value)
      ? filters.status.filter((status) => status !== value)
      : [...filters.status, value];

    onFilterChange({
      ...filters,
      status: updatedStatuses,
    });
  };

  // Toggle type filter
  const toggleType = (value: string) => {
    const updatedTypes = filters.types.includes(value)
      ? filters.types.filter((type) => type !== value)
      : [...filters.types, value];

    onFilterChange({
      ...filters,
      types: updatedTypes,
    });
  };

  // Reset all filters
  const resetFilters = () => {
    setSearchValue("");
    onFilterChange({
      search: "",
      status: [],
      types: [],
    });
  };

  // Check if any filters are active
  const hasActiveFilters =
    filters.search || filters.status.length > 0 || filters.types.length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        {/* Search input */}
        <div className="relative flex-1">
          <Input
            placeholder="Search reminders..."
            value={searchValue}
            onChange={handleSearchChange}
            onKeyDown={handleKeyDown}
            className="pl-8"
          />
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
          {searchValue && (
            <Button
              variant="ghost"
              className="absolute right-0 top-0 h-full px-2 text-gray-500"
              onClick={() => {
                setSearchValue("");
                if (filters.search) {
                  onFilterChange({
                    ...filters,
                    search: "",
                  });
                }
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Status filter */}
        <Popover open={openStatus} onOpenChange={setOpenStatus}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="justify-between">
              Status
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[200px] p-0" align="end">
            <Command>
              <CommandInput placeholder="Search status..." />
              <CommandList>
                <CommandEmpty>No status found.</CommandEmpty>
                <CommandGroup>
                  {STATUS_OPTIONS.map((status) => (
                    <CommandItem
                      key={status.value}
                      onSelect={() => toggleStatus(status.value)}
                      className="cursor-pointer"
                    >
                      <div
                        className={cn(
                          "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                          filters.status.includes(status.value)
                            ? "bg-primary text-primary-foreground"
                            : "opacity-50 [&_svg]:invisible"
                        )}
                      >
                        <Check className="h-3 w-3" />
                      </div>
                      <span>{status.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {/* Type filter */}
        <Popover open={openTypes} onOpenChange={setOpenTypes}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="justify-between">
              Type
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[220px] p-0" align="end">
            <Command>
              <CommandInput placeholder="Search reminder type..." />
              <CommandList>
                <CommandEmpty>No types found.</CommandEmpty>
                <CommandGroup>
                  {TYPE_OPTIONS.map((type) => (
                    <CommandItem
                      key={type.value}
                      onSelect={() => toggleType(type.value)}
                      className="cursor-pointer"
                    >
                      <div
                        className={cn(
                          "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                          filters.types.includes(type.value)
                            ? "bg-primary text-primary-foreground"
                            : "opacity-50 [&_svg]:invisible"
                        )}
                      >
                        <Check className="h-3 w-3" />
                      </div>
                      <span>{type.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {/* Button to apply search */}
        <Button onClick={applySearch} className="shrink-0">
          <Search className="h-4 w-4 mr-2" />
          Search
        </Button>
      </div>

      {/* Active filters display */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">Active filters:</span>

          {filters.status.map((status) => (
            <Badge
              key={`status-${status}`}
              variant="secondary"
              className="flex items-center gap-1 text-xs"
            >
              {status}
              <Button
                variant="ghost"
                size="icon"
                className="h-3 w-3 p-0"
                onClick={() => toggleStatus(status)}
              >
                <X className="h-2.5 w-2.5" />
              </Button>
            </Badge>
          ))}

          {filters.types.map((type) => (
            <Badge
              key={`type-${type}`}
              variant="outline"
              className="flex items-center gap-1 text-xs"
            >
              {type}
              <Button
                variant="ghost"
                size="icon"
                className="h-3 w-3 p-0"
                onClick={() => toggleType(type)}
              >
                <X className="h-2.5 w-2.5" />
              </Button>
            </Badge>
          ))}

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs"
              onClick={resetFilters}
            >
              Reset all
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
