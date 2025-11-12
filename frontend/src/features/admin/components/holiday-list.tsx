import React, { useState, useMemo } from "react";
import { format } from "date-fns";
import {
  Edit,
  Trash2,
  Calendar,
  MapPin,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Holiday {
  id?: string;
  name: string;
  date: Date;
  type: "regular" | "special_non_working" | "special_working" | "custom";
  description?: string;
  is_recurring: boolean;
  source: "philippine" | "custom" | "government";
  scope: "national" | "local";
}

interface HolidayListProps {
  holidays: Holiday[];
  onEdit: (holiday: Holiday) => void;
  onDelete: (holidayId: string) => void;
  isLoading?: boolean;
}

type SortField = "name" | "date" | "type" | "source" | "recurring";
type SortDirection = "asc" | "desc" | null;

export function HolidayList({
  holidays,
  onEdit,
  onDelete,
  isLoading = false,
}: HolidayListProps) {
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);

  const getTypeColor = (type: string) => {
    switch (type) {
      case "regular":
        return "bg-red-100 text-red-800 border-red-200";
      case "special_non_working":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "special_working":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "custom":
        return "bg-green-100 text-green-800 border-green-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getSourceIcon = (source: string) => {
    switch (source) {
      case "philippine":
        return <MapPin className="h-3 w-3" />;
      case "local":
        return <MapPin className="h-3 w-3 text-purple-600" />;
      default:
        return <Calendar className="h-3 w-3" />;
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      // Cycle through: asc -> desc -> null
      if (sortDirection === "asc") {
        setSortDirection("desc");
      } else if (sortDirection === "desc") {
        setSortDirection(null);
        setSortField(null);
      }
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ChevronsUpDown className="h-4 w-4 text-gray-400" />;
    }

    if (sortDirection === "asc") {
      return <ChevronUp className="h-4 w-4 text-blue-600" />;
    } else if (sortDirection === "desc") {
      return <ChevronDown className="h-4 w-4 text-blue-600" />;
    }

    return <ChevronsUpDown className="h-4 w-4 text-gray-400" />;
  };

  const sortedHolidays = useMemo(() => {
    if (!sortField || !sortDirection) {
      return holidays;
    }

    return [...holidays].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortField) {
        case "name":
          aValue = a.name.toLowerCase();
          bValue = b.name.toLowerCase();
          break;
        case "date":
          aValue = a.date.getTime();
          bValue = b.date.getTime();
          break;
        case "type":
          aValue = a.type;
          bValue = b.type;
          break;
        case "source":
          aValue = a.source;
          bValue = b.source;
          break;
        case "recurring":
          aValue = a.is_recurring ? 1 : 0;
          bValue = b.is_recurring ? 1 : 0;
          break;
        default:
          return 0;
      }

      if (aValue < bValue) {
        return sortDirection === "asc" ? -1 : 1;
      }
      if (aValue > bValue) {
        return sortDirection === "asc" ? 1 : -1;
      }
      return 0;
    });
  }, [holidays, sortField, sortDirection]);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Holidays</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (holidays.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Holidays</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No holidays found
            </h3>
            <p className="text-gray-500">
              Add custom holidays or they will be loaded automatically.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Holidays ({holidays.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Button
                    variant="ghost"
                    className="h-auto p-0 font-semibold hover:bg-transparent"
                    onClick={() => handleSort("name")}
                  >
                    <div className="flex items-center gap-2">
                      Holiday Name
                      {getSortIcon("name")}
                    </div>
                  </Button>
                </TableHead>
                <TableHead>
                  <Button
                    variant="ghost"
                    className="h-auto p-0 font-semibold hover:bg-transparent"
                    onClick={() => handleSort("date")}
                  >
                    <div className="flex items-center gap-2">
                      Date
                      {getSortIcon("date")}
                    </div>
                  </Button>
                </TableHead>
                <TableHead>
                  <Button
                    variant="ghost"
                    className="h-auto p-0 font-semibold hover:bg-transparent"
                    onClick={() => handleSort("type")}
                  >
                    <div className="flex items-center gap-2">
                      Type
                      {getSortIcon("type")}
                    </div>
                  </Button>
                </TableHead>
                <TableHead>
                  <Button
                    variant="ghost"
                    className="h-auto p-0 font-semibold hover:bg-transparent"
                    onClick={() => handleSort("source")}
                  >
                    <div className="flex items-center gap-2">
                      Source
                      {getSortIcon("source")}
                    </div>
                  </Button>
                </TableHead>
                <TableHead>
                  <Button
                    variant="ghost"
                    className="h-auto p-0 font-semibold hover:bg-transparent"
                    onClick={() => handleSort("recurring")}
                  >
                    <div className="flex items-center gap-2">
                      Recurring
                      {getSortIcon("recurring")}
                    </div>
                  </Button>
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedHolidays.map((holiday) => (
                <TableRow
                  key={
                    holiday.id || `${holiday.name}-${holiday.date.getTime()}`
                  }
                >
                  <TableCell className="font-medium">
                    <div>
                      <div className="font-medium">{holiday.name}</div>
                      {holiday.description && (
                        <div className="text-sm text-muted-foreground mt-1">
                          {holiday.description}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">
                        {format(holiday.date, "MMM dd, yyyy")}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {format(holiday.date, "EEEE")}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={getTypeColor(holiday.type)}
                    >
                      {holiday.type === "regular"
                        ? "Regular"
                        : holiday.type === "special_non_working" ||
                          holiday.type === "special_working"
                        ? "Special"
                        : "Custom"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getSourceIcon(holiday.source)}
                      <span className="text-sm">
                        {holiday.source === "philippine"
                          ? "Philippine"
                          : holiday.source === "government"
                          ? "Government"
                          : "Custom"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={holiday.is_recurring ? "default" : "secondary"}
                    >
                      {holiday.is_recurring ? "Yes" : "No"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {holiday.source === "custom" && holiday.id && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onEdit(holiday)}
                            className="h-8 w-8 p-0"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Delete Holiday
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete "
                                  {holiday.name}"? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => onDelete(holiday.id!)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </>
                      )}
                      {holiday.source === "philippine" && (
                        <span className="text-sm text-muted-foreground px-2">
                          Built-in
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
