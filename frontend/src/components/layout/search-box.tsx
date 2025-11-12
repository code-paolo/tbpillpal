import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Input } from "../ui/input";
import { navLinks, NavLink } from "../../constants/navigation";

interface SearchBoxProps {
  onNavigate: () => void;
}

export const SearchBox = ({ onNavigate }: SearchBoxProps) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NavLink[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Flatten navLinks to include all items (including children)
  const flattenedNavLinks = () => {
    const flattened: NavLink[] = [];

    const flatten = (links: NavLink[]) => {
      links.forEach((link) => {
        flattened.push(link);
        if (link.children && link.children.length > 0) {
          flatten(link.children);
        }
      });
    };

    flatten(navLinks);
    return flattened;
  };

  // Filter navLinks based on search query
  useEffect(() => {
    if (searchQuery.trim() === "") {
      setSearchResults([]);
      return;
    }

    const query = searchQuery.toLowerCase();
    const results = flattenedNavLinks().filter((link) =>
      link.label.toLowerCase().includes(query)
    );

    setSearchResults(results);
  }, [searchQuery]);

  // Close search results when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchResults([]);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleResultClick = (path: string) => {
    navigate(path);
    setSearchQuery("");
    setSearchResults([]);
    onNavigate();
  };

  return (
    <div className="relative" ref={searchRef}>
      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input
        className="pl-8 bg-muted/50 border-muted focus-visible:ring-primary/20"
        placeholder="Search..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      {searchResults.length > 0 && (
        <div className="absolute w-full mt-1 rounded-md border bg-card shadow-md z-50 max-h-[240px] overflow-y-auto">
          {searchResults.map((result, index) => {
            const Icon = result.icon;
            return (
              <div
                key={index}
                className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-muted"
                onClick={() => handleResultClick(result.path)}
              >
                <Icon className="h-4 w-4 text-muted-foreground" />
                <span>{result.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
