import React, { useState, useRef, useEffect, useId } from "react";
import { cn } from "@/lib/utils";
import { ChevronDown, Check, X, Search } from "lucide-react";

export interface CustomComboboxOption {
  value: string;
  label: string;
}

interface CustomComboboxProps {
  options: CustomComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowOther?: boolean;
  otherValue?: string;
  onOtherValueChange?: (value: string) => void;
  error?: boolean;
  id?: string;
}

export function CustomCombobox({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  className,
  disabled = false,
  allowOther = false,
  otherValue = "",
  onOtherValueChange,
  error = false,
  id: providedId,
}: CustomComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const internalId = useId();
  const componentId = providedId || internalId;
  const listboxId = `${componentId}-listbox`;
  const getOptionId = (optionVal: string) =>
    `${componentId}-option-${optionVal.replace(/\W/g, "_")}`;

  const comboboxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const optionsListRef = useRef<HTMLDivElement>(null);

  const isOtherSelected = allowOther && value === "other";

  const selectedOption = options.find((option) => option.value === value);
  const displayValue = value
    ? isOtherSelected
      ? "Other"
      : selectedOption?.label || value
    : "";

  const filteredOptions = options.filter((option) =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        comboboxRef.current &&
        !comboboxRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
      setHighlightedIndex(-1);
    } else if (!isOpen && triggerButtonRef.current) {
    }
  }, [isOpen]);

  useEffect(() => {
    if (
      highlightedIndex >= 0 &&
      highlightedIndex < filteredOptions.length &&
      optionsListRef.current
    ) {
      const optionElement = optionsListRef.current.querySelector(
        `#${getOptionId(filteredOptions[highlightedIndex].value)}`
      );
      if (optionElement) {
        optionElement.scrollIntoView({ block: "nearest" });
      }
    }
  }, [highlightedIndex, filteredOptions, getOptionId]);

  const handleToggle = () => {
    if (!disabled) {
      setIsOpen(!isOpen);
      if (!isOpen) {
        setSearchTerm("");
      }
    }
  };

  const selectOption = (optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
    setSearchTerm("");
    setHighlightedIndex(-1);
    triggerButtonRef.current?.focus();
  };

  const handleOptionSelect = (optionValue: string) => {
    selectOption(optionValue);
  };

  const handleOtherSelect = () => {
    selectOption("other");
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setHighlightedIndex(-1);
    if (!isOpen) setIsOpen(true);
  };

  const handleOtherValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (onOtherValueChange) {
      onOtherValueChange(e.target.value);
    }
  };

  const handleComboboxKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;

    // Check if the event is coming from the "Other" input field
    const isFromOtherInput =
      isOtherSelected &&
      e.target instanceof HTMLInputElement &&
      e.target.getAttribute("aria-label") === "Specify other reason";

    switch (e.key) {
      case "Escape":
        setIsOpen(false);
        setHighlightedIndex(-1);
        triggerButtonRef.current?.focus();
        break;
      case "Enter":
      case " ":
        // Don't intercept space key if it's coming from the "Other" input field
        if (e.key === " " && isFromOtherInput) {
          return; // Let the input field handle the space naturally
        }

        if (!isOpen) {
          e.preventDefault();
          handleToggle();
        } else if (
          highlightedIndex !== -1 &&
          filteredOptions[highlightedIndex]
        ) {
          e.preventDefault();
          selectOption(filteredOptions[highlightedIndex].value);
        } else if (
          allowOther &&
          searchTerm === "" &&
          highlightedIndex === filteredOptions.length
        ) {
          e.preventDefault();
          handleOtherSelect();
        }
        break;
      case "ArrowDown":
        e.preventDefault();
        if (!isOpen) setIsOpen(true);
        setHighlightedIndex((prevIndex) => {
          const numOptions = filteredOptions.length + (allowOther ? 1 : 0);
          return prevIndex === numOptions - 1 ? 0 : prevIndex + 1;
        });
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!isOpen) setIsOpen(true);
        setHighlightedIndex((prevIndex) => {
          const numOptions = filteredOptions.length + (allowOther ? 1 : 0);
          return prevIndex <= 0 ? numOptions - 1 : prevIndex - 1;
        });
        break;
      case "Home":
        e.preventDefault();
        if (!isOpen) setIsOpen(true);
        setHighlightedIndex(0);
        break;
      case "End":
        e.preventDefault();
        if (!isOpen) setIsOpen(true);
        setHighlightedIndex(filteredOptions.length + (allowOther ? 1 : 0) - 1);
        break;
      default:
        break;
    }
  };

  const handleSearchInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (
      e.key === "Enter" &&
      highlightedIndex !== -1 &&
      filteredOptions[highlightedIndex]
    ) {
      e.preventDefault();
      selectOption(filteredOptions[highlightedIndex].value);
    } else if (
      e.key === "Enter" &&
      allowOther &&
      searchTerm === "" &&
      highlightedIndex === filteredOptions.length
    ) {
      e.preventDefault();
      handleOtherSelect();
    }
  };

  const handleClearSelection = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
    setSearchTerm("");
    setHighlightedIndex(-1);
    triggerButtonRef.current?.focus();
  };

  const activeDescendantId =
    isOpen && highlightedIndex !== -1
      ? highlightedIndex < filteredOptions.length
        ? getOptionId(filteredOptions[highlightedIndex].value)
        : allowOther && highlightedIndex === filteredOptions.length
        ? `${componentId}-option-other`
        : undefined
      : undefined;

  return (
    <div
      className={cn("relative w-full", className)}
      ref={comboboxRef}
      onKeyDown={handleComboboxKeyDown}
      role="combobox"
      aria-expanded={isOpen}
      aria-haspopup="listbox"
      aria-controls={listboxId}
      aria-owns={isOpen ? listboxId : undefined}
    >
      <button
        ref={triggerButtonRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        className={cn(
          "flex items-center justify-between w-full px-3 py-2 text-sm rounded-md border border-input bg-background text-left",
          disabled && "opacity-50 cursor-not-allowed",
          error && "border-destructive",
          isOpen && "ring-2 ring-ring ring-offset-background"
        )}
        aria-label={placeholder || "Select an option"}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        id={`${componentId}-trigger`}
      >
        <div className="flex-1 truncate">
          {displayValue || (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </div>
        <div className="flex items-center gap-1 ml-1">
          {value && (
            <button
              type="button"
              className="p-0.5 rounded-full hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              onClick={handleClearSelection}
              aria-label="Clear selection"
              disabled={disabled}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 opacity-50 transition-transform",
              isOpen && "transform rotate-180"
            )}
            aria-hidden="true"
          />
        </div>
      </button>

      {isOpen && (
        <div
          className="absolute z-50 w-full mt-1 bg-background rounded-md border border-input shadow-md"
          role="listbox"
          id={listboxId}
          aria-labelledby={`${componentId}-trigger`}
        >
          <div className="flex items-center px-3 py-2 border-b border-input">
            <Search
              className="mr-2 h-4 w-4 shrink-0 opacity-70"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              className="flex-grow w-full bg-transparent outline-none placeholder:text-muted-foreground text-sm h-full"
              placeholder="Search..."
              value={searchTerm}
              onChange={handleSearchChange}
              disabled={disabled}
              role="searchbox"
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-activedescendant={activeDescendantId}
              aria-label="Search options"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  inputRef.current?.focus();
                }}
                className="ml-1 p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-full"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            ref={optionsListRef}
            className="max-h-[200px] overflow-y-auto p-1"
            role="none"
          >
            {filteredOptions.length === 0 && searchTerm && (
              <div
                className="px-2 py-1.5 text-center text-sm text-muted-foreground"
                role="option"
                aria-disabled="true"
              >
                No results found for "{searchTerm}"
              </div>
            )}
            {filteredOptions.length === 0 && !searchTerm && (
              <div
                className="px-2 py-1.5 text-center text-sm text-muted-foreground"
                role="option"
                aria-disabled="true"
              >
                No options available
              </div>
            )}

            {filteredOptions.map((option, index) => (
              <div
                key={option.value}
                id={getOptionId(option.value)}
                role="option"
                aria-selected={value === option.value}
                className={cn(
                  "flex items-center px-2 py-1.5 text-sm rounded-sm cursor-pointer outline-none",
                  value === option.value
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/50 focus-visible:bg-accent/50",
                  highlightedIndex === index &&
                    "bg-accent/75 ring-1 ring-accent-foreground/50"
                )}
                onClick={() => handleOptionSelect(option.value)}
                onMouseEnter={() => setHighlightedIndex(index)}
              >
                <div className="w-5 h-4 mr-2 flex items-center justify-center shrink-0">
                  {value === option.value && <Check className="h-4 w-4" />}
                </div>
                <span className="flex-grow truncate">{option.label}</span>
              </div>
            ))}

            {allowOther && (
              <div
                id={`${componentId}-option-other`}
                role="option"
                aria-selected={value === "other"}
                className={cn(
                  "flex items-center px-2 py-1.5 text-sm rounded-sm cursor-pointer outline-none",
                  value === "other"
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-accent/50 focus-visible:bg-accent/50",
                  highlightedIndex === filteredOptions.length &&
                    "bg-accent/75 ring-1 ring-accent-foreground/50"
                )}
                onClick={handleOtherSelect}
                onMouseEnter={() => setHighlightedIndex(filteredOptions.length)}
              >
                <div className="w-5 h-4 mr-2 flex items-center justify-center shrink-0">
                  {value === "other" && <Check className="h-4 w-4" />}
                </div>
                <span className="flex-grow">Other</span>
              </div>
            )}
          </div>
        </div>
      )}

      {isOtherSelected && onOtherValueChange && (
        <input
          type="text"
          className={cn(
            "mt-2 w-full px-3 py-2 text-sm rounded-md border border-input bg-background",
            disabled && "opacity-50 cursor-not-allowed",
            error && "border-destructive focus-visible:ring-destructive",
            !error &&
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          )}
          placeholder="Please specify other reason..."
          value={otherValue}
          onChange={handleOtherValueChange}
          disabled={disabled}
          aria-label="Specify other reason"
        />
      )}
    </div>
  );
}
