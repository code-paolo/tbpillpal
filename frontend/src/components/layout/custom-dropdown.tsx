import { useState, useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

interface CustomDropdownProps {
  children: React.ReactNode;
  align?: "left" | "right";
}

export const CustomDropdown = ({
  children,
  align = "left",
}: CustomDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({
    vertical: "bottom",
    maxHeight: 300,
    horizontalAlign: align,
  });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const calculatePosition = () => {
    if (!buttonRef.current) return;

    const buttonRect = buttonRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    // Get dropdown height (if available) or use estimated height
    const dropdownHeight = dropdownRef.current?.offsetHeight || 300;
    const dropdownWidth = dropdownRef.current?.offsetWidth || 224; // Default width (56 * 4px = 224px)

    // Check vertical space
    const spaceBelow = viewportHeight - buttonRect.bottom - 8; // 8px safety margin
    const spaceAbove = buttonRect.top - 8; // 8px safety margin

    // Determine vertical position
    let vertical = "bottom";
    let maxHeight = Math.min(300, spaceBelow); // Default max height

    if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {
      vertical = "top";
      maxHeight = Math.min(300, spaceAbove);
    }

    // Determine horizontal alignment
    let horizontalAlign = align;

    // If dropdown would extend beyond right edge, align left instead
    if (align === "right" && buttonRect.left < dropdownWidth) {
      horizontalAlign = "left";
    }

    // If dropdown would extend beyond left edge, align right instead
    if (align === "left" && buttonRect.right + dropdownWidth > viewportWidth) {
      horizontalAlign = "right";
    }

    setPosition({
      vertical,
      maxHeight,
      horizontalAlign,
    });
  };

  const toggleDropdown = () => {
    const newState = !isOpen;
    setIsOpen(newState);

    if (newState) {
      setTimeout(calculatePosition, 0);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      if (isOpen) {
        calculatePosition();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    document.addEventListener("mousedown", handleClickOutside);

    // Calculate position on initial render if open
    if (isOpen) {
      calculatePosition();
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative">
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon"
        className="rounded-full"
        onClick={toggleDropdown}
      >
        <ChevronDown
          className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")}
        />
      </Button>

      {isOpen && (
        <div
          ref={dropdownRef}
          style={{ maxHeight: `${position.maxHeight}px` }}
          className={cn(
            "z-50 w-56 rounded-md border bg-card shadow-lg absolute",
            position.vertical === "top" ? "bottom-full mb-2" : "top-full mt-2",
            position.horizontalAlign === "right" ? "right-0" : "left-0",
            "overflow-y-auto"
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
};
