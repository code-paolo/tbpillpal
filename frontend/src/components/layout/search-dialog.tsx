import React, { useState, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { navLinks, NavLink } from "@/constants/navigation";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

interface SearchDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchResults: NavLink[];
  handleNavigation: () => void;
}

// Extended NavLink type with match quality properties
interface ExtendedNavLink extends NavLink {
  matchQuality?: "exact" | "high" | "medium" | "low";
  matchIndex?: number;
}

export function SearchDialog({
  isOpen,
  onOpenChange,
  handleNavigation,
}: Omit<
  SearchDialogProps,
  "searchQuery" | "setSearchQuery" | "searchResults"
>) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);

  // Flatten navLinks to include all items (including children)
  const flattenedNavLinks = useMemo(() => {
    const flattened: NavLink[] = [];

    const flatten = (links: NavLink[]) => {
      links.forEach((link) => {
        flattened.push(link);
        if (link.children && link.children.length > 0) {
          flatten(link.children);
        }
      });
    };

    // Filter based on user role first
    const filteredLinks = navLinks.filter((link) => {
      if (
        link.requiresRole &&
        (!user?.userType || !link.requiresRole.includes(user.userType))
      ) {
        return false;
      }
      return true;
    });

    flatten(filteredLinks);
    return flattened;
  }, [user?.userType]);

  // Filter navLinks based on search query
  const searchResults = useMemo(() => {
    if (searchQuery.trim() === "") {
      return [];
    }

    const query = searchQuery.toLowerCase();
    const results = flattenedNavLinks.filter((link) =>
      link.label.toLowerCase().includes(query)
    );

    // Sort results by relevance
    results.sort((a, b) => {
      const aIndex = a.label.toLowerCase().indexOf(query);
      const bIndex = b.label.toLowerCase().indexOf(query);

      // Exact matches first
      if (a.label.toLowerCase() === query) return -1;
      if (b.label.toLowerCase() === query) return 1;

      // Then matches at the beginning
      if (aIndex === 0 && bIndex !== 0) return -1;
      if (bIndex === 0 && aIndex !== 0) return 1;

      // Then by position of the match
      return aIndex - bIndex;
    });

    // Calculate match quality for each result
    const resultsWithQuality = results.map((link) => {
      const labelLower = link.label.toLowerCase();
      const queryLower = query.toLowerCase();
      const matchIndex = labelLower.indexOf(queryLower);

      let matchQuality: "exact" | "high" | "medium" | "low" = "low";

      // Exact match
      if (labelLower === queryLower) {
        matchQuality = "exact";
      }
      // Match at beginning
      else if (matchIndex === 0) {
        matchQuality = "high";
      }
      // More than half the string matches
      else if (queryLower.length > labelLower.length / 2) {
        matchQuality = "medium";
      }

      return {
        ...link,
        matchQuality,
        matchIndex,
      } as ExtendedNavLink;
    });

    return resultsWithQuality;
  }, [searchQuery, flattenedNavLinks]);

  // Reset selected index when search query changes
  useEffect(() => {
    setSelectedIndex(-1);
  }, [searchQuery]);

  // Reset search when dialog closes
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  // Handle search result click
  const handleSearchResultClick = (path: string) => {
    navigate(path);
    setSearchQuery("");
    onOpenChange(false);
    handleNavigation();
  };

  // Function to highlight matched text
  const highlightMatch = (text: string, query: string) => {
    if (!query.trim()) return text;

    const index = text.toLowerCase().indexOf(query.toLowerCase());
    if (index === -1) return text;

    const before = text.substring(0, index);
    const match = text.substring(index, index + query.length);
    const after = text.substring(index + query.length);

    return (
      <>
        {before}
        <span className="font-semibold text-primary">{match}</span>
        {after}
      </>
    );
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Do nothing if no search results
    if (searchResults.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < searchResults.length - 1 ? prev + 1 : prev
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
        break;
      case "Enter":
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < searchResults.length) {
          handleSearchResultClick(searchResults[selectedIndex].path);
        }
        break;
      case "Escape":
        e.preventDefault();
        onOpenChange(false);
        break;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] p-0 gap-0 overflow-hidden bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <DialogHeader className="p-4 pb-2">
          <DialogTitle>Search</DialogTitle>
        </DialogHeader>

        <div className="px-4 pb-3 pt-1">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              className="pl-9 bg-muted/50 border-muted focus-visible:ring-primary/30"
              placeholder="Search pages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
        </div>

        <div className="max-h-[300px] overflow-y-auto">
          {searchResults.length > 0 ? (
            <div className="divide-y divide-border">
              {searchResults.map((result, index) => {
                const Icon = result.icon;
                const isExactMatch = result.matchQuality === "exact";

                // Determine if there's any exact match in the results
                const hasExactMatch = searchResults.some(
                  (r) => r.matchQuality === "exact"
                );

                // If there's an exact match, mark non-exact matches as filtered-out
                const isFilteredOut = hasExactMatch && !isExactMatch;

                // Determine match quality classes based on match quality
                let matchQualityClass = "";
                if (result.matchQuality === "high") {
                  matchQualityClass = "border-l-2 border-primary";
                } else if (result.matchQuality === "medium") {
                  matchQualityClass = "border-l-2 border-primary/70";
                } else if (result.matchQuality === "low") {
                  matchQualityClass = "border-l-2 border-primary/40";
                }

                return (
                  <div
                    key={index}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors",
                      isExactMatch && "bg-muted/60",
                      selectedIndex === index && "bg-muted",
                      isFilteredOut && "opacity-60",
                      matchQualityClass,
                      "hover:bg-muted/50"
                    )}
                    onClick={() => handleSearchResultClick(result.path)}
                    tabIndex={0}
                  >
                    <div className="h-9 w-9 rounded-md bg-primary/10 flex items-center justify-center">
                      <div className="h-5 w-5 text-primary">
                        <Icon />
                      </div>
                    </div>
                    <div>
                      <div className="font-medium">
                        {highlightMatch(result.label, searchQuery)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {result.group || "Navigation"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : searchQuery ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-3">
                <Search className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-medium mb-1">No results found</h3>
              <p className="text-sm text-muted-foreground">
                We couldn't find anything matching '{searchQuery}'
              </p>
            </div>
          ) : (
            <div className="py-6 text-center">
              <p className="text-sm text-muted-foreground">
                Type to start searching...
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
