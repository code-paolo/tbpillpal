import { useState, useEffect } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { usePatients } from "@/features/patient/hooks/use-patients";
import type { Patient } from "@/features/common/types";

interface PatientSearchProps {
  selectedPatientId: string | null;
  onPatientSelect: (patient: Patient | null) => void;
  disabled?: boolean;
  className?: string;
}

export function PatientSearch({
  selectedPatientId,
  onPatientSelect,
  disabled = false,
  className,
}: PatientSearchProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  const { data: patients, isLoading } = usePatients({
    searchQuery: searchQuery.length > 0 ? searchQuery : undefined,
    limit: 10,
  });

  // Reset selected patient when selectedPatientId becomes null
  useEffect(() => {
    if (!selectedPatientId) {
      setSelectedPatient(null);
    }
  }, [selectedPatientId]);

  // Set selected patient when patients data loads and we have a selectedPatientId
  useEffect(() => {
    if (selectedPatientId && patients) {
      const foundPatient = patients.find((p) => p.id === selectedPatientId);
      if (foundPatient) {
        setSelectedPatient(foundPatient);
      }
    }
  }, [selectedPatientId, patients]);

  const handlePatientSelect = (patient: Patient) => {
    setSelectedPatient(patient);
    onPatientSelect(patient);
    setOpen(false);
  };

  const handleClearPatient = () => {
    setSelectedPatient(null);
    onPatientSelect(null);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn(
              "w-full justify-between text-left font-normal",
              !selectedPatient && "text-muted-foreground"
            )}
            disabled={disabled}
          >
            {selectedPatient ? (
              <div className="flex items-center gap-2">
                <span className="truncate">
                  {selectedPatient.first_name} {selectedPatient.last_name}
                </span>
                {selectedPatient.tb_code && (
                  <Badge variant="secondary" className="text-xs">
                    {selectedPatient.tb_code}
                  </Badge>
                )}
              </div>
            ) : (
              "Select patient"
            )}
            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="p-0 w-[300px] max-h-[400px]">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search patients..."
              value={searchQuery}
              onValueChange={setSearchQuery}
            />
            <CommandList>
              <CommandEmpty>
                {isLoading ? "Loading..." : "No patients found."}
              </CommandEmpty>
              <CommandGroup>
                {patients?.map((patient) => (
                  <CommandItem
                    key={patient.id}
                    value={patient.id}
                    onSelect={() => handlePatientSelect(patient)}
                    className="flex flex-col items-start"
                  >
                    <div className="flex items-center w-full">
                      <span className="font-medium">
                        {patient.first_name} {patient.last_name}
                      </span>
                    </div>
                    <div className="flex gap-2 text-xs text-muted-foreground">
                      {patient.tb_code && (
                        <Badge variant="outline" className="text-xs">
                          {patient.tb_code}
                        </Badge>
                      )}
                      {patient.contact_number && (
                        <span>{patient.contact_number}</span>
                      )}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedPatient && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClearPatient}
          className="text-xs h-auto p-1"
          disabled={disabled}
        >
          Clear selection
        </Button>
      )}
    </div>
  );
}
