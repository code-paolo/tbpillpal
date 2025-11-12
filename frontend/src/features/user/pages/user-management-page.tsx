import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useUsers } from "../hooks/useUsers";
import { User } from "../user-types";
import { Button } from "@/components/ui/button";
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
} from "@/components/ui/alert-dialog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Edit,
  Trash2,
  Loader2,
  Search,
  X,
  ArrowUpDown,
  FileText,
  LayoutGrid,
  User as UserIcon,
  Phone,
  UserCircle,
  Calendar,
  Mail,
  MapPin,
  Shield,
  RotateCw,
} from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import { Timestamp } from "firebase/firestore";

// Constants for filters
const USER_TYPES = ["admin", "doctor", "nurse", "health_worker"] as const;
type UserType = (typeof USER_TYPES)[number];

// Helper functions
const formatDate = (dateValue: Date | Timestamp | undefined) => {
  if (!dateValue) return "N/A";
  const date = dateValue instanceof Timestamp ? dateValue.toDate() : dateValue;
  return date.toLocaleDateString();
};

const formatUserType = (userType: string | undefined): string => {
  if (!userType) return "Unknown";
  return (
    userType.charAt(0).toUpperCase() + userType.slice(1).replace(/_/g, " ")
  );
};

const formatSex = (sex: string | undefined): string => {
  if (!sex) return "Not specified";
  return sex.charAt(0).toUpperCase() + sex.slice(1).toLowerCase();
};

const formatUserAddress = (user: User) => {
  const parts = [];
  if (user.house_no) parts.push(user.house_no);
  if (user.street) parts.push(user.street);
  if (user.barangay) parts.push(user.barangay);
  if (user.city) parts.push(user.city);
  if (user.province) parts.push(user.province);
  return parts.length > 0 ? parts.join(", ") : "No address";
};

const getUserTypeStyles = (userType: string | undefined) => {
  const normalizedType = userType?.toLowerCase();

  switch (normalizedType) {
    case "admin":
      return "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300 border-red-300 font-medium";
    case "doctor":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 border-blue-300 font-medium";
    case "nurse":
      return "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300 border-green-300 font-medium";
    case "health_worker":
      return "bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300 border-purple-300 font-medium";
    default:
      return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300 border-gray-300 font-medium";
  }
};

export const UserManagementPage: React.FC = () => {
  const { user: authUser } = useAuth();
  const navigate = useNavigate();
  const { users, isLoadingUsers } = useUsers();

  // State for filters and display
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [userTypeFilter, setUserTypeFilter] = useState<string>("all");
  const [sexFilter, setSexFilter] = useState<string>("all");
  const [barangayFilter, setBarangayFilter] = useState<string[]>([]);
  const [ageFilter, setAgeFilter] = useState<{
    min?: number;
    max?: number;
    error?: string;
  }>({});
  const [sortBy, setSortBy] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  // Filter and sort handlers
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
  };

  const clearFilters = () => {
    setSearchTerm("");
    setUserTypeFilter("all");
    setSexFilter("all");
    setBarangayFilter([]);
    setAgeFilter({});
  };

  const handleUserTypeFilterChange = (value: string) => {
    setUserTypeFilter(value);
  };

  const handleSexFilterChange = (value: string) => {
    setSexFilter(value);
  };

  const handleBarangayFilterChange = (barangay: string) => {
    setBarangayFilter((prev) =>
      prev.includes(barangay)
        ? prev.filter((b) => b !== barangay)
        : [...prev, barangay]
    );
  };

  // Navigation handlers
  const handleAddUser = () => {
    navigate("/dashboard/admin/create-user");
  };

  const handleEditUser = (user: User) => {
    navigate(`/dashboard/admin/edit-user/${user.id}`, {
      state: { userData: user },
    });
  };

  // Unique values for filters
  const getUniqueValues = (field: keyof User) => {
    if (!users) return [];
    const values = new Set<string>();
    users.forEach((user: any) => {
      if (user[field]) {
        values.add(user[field] as string);
      }
    });
    return Array.from(values).sort();
  };

  const uniqueUserTypes = useMemo(() => getUniqueValues("user_type"), [users]);
  const uniqueSexValues = useMemo(() => {
    if (!users) return [];
    const values = new Set<string>();
    users.forEach((user: any) => {
      if (user.sex) {
        // Normalize to lowercase to avoid duplicates like "male" and "Male"
        values.add(user.sex.toLowerCase());
      }
    });
    return Array.from(values).sort();
  }, [users]);
  const uniqueBarangays = useMemo(() => getUniqueValues("barangay"), [users]);

  // Filtering logic
  useEffect(() => {
    if (!users || users.length === 0) {
      setFilteredUsers([]);
      return;
    }

    let filtered = [...users];

    // Search filter
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((user) => {
        const firstName = user.first_name?.toLowerCase() || "";
        const lastName = user.last_name?.toLowerCase() || "";
        const email = user.email_address?.toLowerCase() || "";
        const contactNumber = (user.contact_number || "").toLowerCase();
        const fullName = `${firstName} ${lastName}`.trim().toLowerCase();

        return (
          firstName.includes(searchLower) ||
          lastName.includes(searchLower) ||
          fullName.includes(searchLower) ||
          email.includes(searchLower) ||
          contactNumber.includes(searchLower)
        );
      });
    }

    // User type filter
    if (userTypeFilter && userTypeFilter !== "all") {
      filtered = filtered.filter((user) => {
        return user.user_type === userTypeFilter;
      });
    }

    // Sex filter
    if (sexFilter && sexFilter !== "all") {
      filtered = filtered.filter((user) => {
        // Normalize both values to lowercase for comparison
        return user.sex && user.sex.toLowerCase() === sexFilter.toLowerCase();
      });
    }

    // Barangay filter (multi-select)
    if (barangayFilter.length > 0) {
      filtered = filtered.filter((user) => {
        return user.barangay && barangayFilter.includes(user.barangay);
      });
    }

    // Age filter
    if (!ageFilter.error) {
      if (ageFilter.min !== undefined || ageFilter.max !== undefined) {
        filtered = filtered.filter((user) => {
          if (!user.birth_date) return false;

          let birthDate: Date;
          try {
            if (user.birth_date instanceof Date) {
              birthDate = user.birth_date;
            } else if (
              typeof user.birth_date === "object" &&
              (user.birth_date as any).seconds
            ) {
              birthDate = new Date((user.birth_date as any).seconds * 1000);
            } else if (
              typeof user.birth_date === "object" &&
              (user.birth_date as any).toDate
            ) {
              birthDate = (user.birth_date as any).toDate();
            } else {
              birthDate = new Date(user.birth_date as any);
            }

            if (isNaN(birthDate.getTime())) return false;

            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const m = today.getMonth() - birthDate.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }

            if (ageFilter.min !== undefined && age < ageFilter.min)
              return false;
            if (ageFilter.max !== undefined && age > ageFilter.max)
              return false;

            return true;
          } catch (error) {
            console.warn("Error parsing birth date for user:", user.id, error);
            return false;
          }
        });
      }
    }

    setFilteredUsers(filtered);
  }, [searchTerm, userTypeFilter, sexFilter, barangayFilter, ageFilter, users]);

  // Sorting logic
  const sortedUsers = useMemo(() => {
    if (!filteredUsers.length) return [];

    return [...filteredUsers].sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case "name":
          comparison = `${a.first_name || ""} ${
            a.last_name || ""
          }`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`);
          break;
        case "email":
          comparison = (a.email_address || "").localeCompare(
            b.email_address || ""
          );
          break;
        case "type":
          comparison = (a.user_type || "").localeCompare(b.user_type || "");
          break;
        case "sex":
          comparison = (a.sex || "").localeCompare(b.sex || "");
          break;
        case "location":
          comparison = formatUserAddress(a).localeCompare(formatUserAddress(b));
          break;
        case "date":
          const dateA = a.created_at
            ? (a.created_at as any) instanceof Timestamp
              ? (a.created_at as Timestamp).toDate()
              : (a.created_at as any) instanceof Date
              ? (a.created_at as unknown as Date)
              : new Date(0)
            : new Date(0);
          const dateB = b.created_at
            ? (b.created_at as any) instanceof Timestamp
              ? (b.created_at as Timestamp).toDate()
              : (b.created_at as any) instanceof Date
              ? (b.created_at as unknown as Date)
              : new Date(0)
            : new Date(0);
          comparison = dateA.getTime() - dateB.getTime();
          break;
        default:
          comparison = `${a.first_name || ""} ${
            a.last_name || ""
          }`.localeCompare(`${b.first_name || ""} ${b.last_name || ""}`);
      }

      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [filteredUsers, sortBy, sortOrder]);

  // Skeleton loading component
  const renderSkeletonRows = () => {
    return Array(5)
      .fill(0)
      .map((_, index) => (
        <TableRow key={`skeleton-${index}`}>
          <TableCell>
            <Skeleton className="h-4 w-[200px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[150px]" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-[80px]" />
          </TableCell>
          <TableCell className="hidden lg:table-cell">
            <Skeleton className="h-4 w-[60px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[120px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[100px]" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-[100px]" />
          </TableCell>
          <TableCell className="text-right">
            <Skeleton className="h-9 w-[80px]" />
          </TableCell>
        </TableRow>
      ));
  };

  if (authUser?.userType !== "admin") {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xl text-muted-foreground">
          Access Denied. User management is for administrators only.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-none p-3 py-4 sm:py-6 px-1 sm:px-2">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">
          User Management
        </h1>
        <p className="text-muted-foreground">
          Manage system users and their permissions
        </p>
      </div>

      {/* Enhanced filter section */}
      <Card className="mb-6 bg-muted/10 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="search"
                className="text-sm font-medium text-primary"
              >
                Search Users
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Search by name, email, or contact number..."
                  className="pl-8 bg-background border-primary/20"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                <div className="space-y-1">
                  <label
                    htmlFor="type"
                    className="text-sm font-medium text-primary"
                  >
                    User Type
                  </label>
                  <SimpleSelect
                    options={[
                      { value: "all", label: "Any type" },
                      ...uniqueUserTypes.map((type) => ({
                        value: type,
                        label: formatUserType(type),
                      })),
                    ]}
                    value={userTypeFilter}
                    onChange={handleUserTypeFilterChange}
                    placeholder="Any type"
                    className="bg-background border-primary/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="sex"
                    className="text-sm font-medium text-primary"
                  >
                    Sex
                  </label>
                  <SimpleSelect
                    options={[
                      { value: "all", label: "Any sex" },
                      ...uniqueSexValues.map((sex) => ({
                        value: sex,
                        label: formatSex(sex),
                      })),
                    ]}
                    value={sexFilter}
                    onChange={handleSexFilterChange}
                    placeholder="Any sex"
                    className="bg-background border-primary/20"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="barangay-filter"
                    className="text-sm font-medium text-primary"
                  >
                    Barangay
                  </label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        className="w-full justify-between bg-background border-primary/20 min-h-[40px] items-center"
                      >
                        <span className="truncate">
                          {barangayFilter.length === 0
                            ? "Any barangay"
                            : barangayFilter.length === 1
                            ? barangayFilter[0]
                            : `${barangayFilter.length} selected`}
                        </span>
                        <ArrowUpDown className="ml-2 h-4 w-4 opacity-50 shrink-0" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56">
                      <DropdownMenuLabel>Filter by Barangay</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuCheckboxItem
                        checked={barangayFilter.length === 0}
                        onCheckedChange={() => setBarangayFilter([])}
                      >
                        Any barangay
                      </DropdownMenuCheckboxItem>
                      {uniqueBarangays.map((barangay) => (
                        <DropdownMenuCheckboxItem
                          key={barangay}
                          checked={barangayFilter.includes(barangay)}
                          onCheckedChange={() =>
                            handleBarangayFilterChange(barangay)
                          }
                        >
                          {barangay}
                        </DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="age-min"
                    className="text-sm font-medium text-primary"
                  >
                    Min Age
                  </label>
                  <Input
                    id="age-min"
                    type="number"
                    placeholder="Min"
                    className={`bg-background border-primary/20 ${
                      ageFilter.error ? "border-red-500" : ""
                    }`}
                    value={ageFilter.min === undefined ? "" : ageFilter.min}
                    onChange={(e) => {
                      const value = e.target.value
                        ? parseInt(e.target.value)
                        : undefined;
                      setAgeFilter((prev) => {
                        const newFilter = {
                          ...prev,
                          min: value,
                          error: undefined,
                        };
                        if (value !== undefined) {
                          if (value < 0) {
                            newFilter.error = "Min age cannot be negative";
                          } else if (
                            newFilter.max !== undefined &&
                            value > newFilter.max
                          ) {
                            newFilter.error =
                              "Min age cannot be greater than max age";
                          }
                        }
                        return newFilter;
                      });
                    }}
                    min={0}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="age-max"
                    className="text-sm font-medium text-primary"
                  >
                    Max Age
                  </label>
                  <Input
                    id="age-max"
                    type="number"
                    placeholder="Max"
                    className={`bg-background border-primary/20 ${
                      ageFilter.error ? "border-red-500" : ""
                    }`}
                    value={ageFilter.max === undefined ? "" : ageFilter.max}
                    onChange={(e) => {
                      const value = e.target.value
                        ? parseInt(e.target.value)
                        : undefined;
                      setAgeFilter((prev) => {
                        const newFilter = {
                          ...prev,
                          max: value,
                          error: undefined,
                        };
                        if (value !== undefined) {
                          if (value < 0) {
                            newFilter.error = "Max age cannot be negative";
                          } else if (
                            newFilter.min !== undefined &&
                            value < newFilter.min
                          ) {
                            newFilter.error =
                              "Max age cannot be less than min age";
                          } else if (value > 120) {
                            newFilter.error = "Please enter a reasonable age";
                          }
                        }
                        return newFilter;
                      });
                    }}
                    min={0}
                    max={120}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between mt-2">
                <div className="flex flex-col">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="text-sm border-primary/20"
                    disabled={
                      !searchTerm &&
                      userTypeFilter === "all" &&
                      sexFilter === "all" &&
                      barangayFilter.length === 0 &&
                      (ageFilter.min === undefined || ageFilter.min === null) &&
                      (ageFilter.max === undefined || ageFilter.max === null)
                    }
                  >
                    <X className="mr-1 h-4 w-4" />
                    Clear Filters
                  </Button>
                  {ageFilter.error && (
                    <p className="text-xs text-red-500 mt-1">
                      {ageFilter.error}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex rounded-md overflow-hidden border border-primary/20 bg-background">
                    <Button
                      type="button"
                      variant={viewMode === "table" ? "default" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("table")}
                      className={
                        viewMode === "table"
                          ? "rounded-r-none"
                          : "rounded-r-none hover:bg-muted"
                      }
                      aria-label="View as table"
                    >
                      <FileText className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant={viewMode === "cards" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setViewMode("cards")}
                      className={
                        viewMode === "cards"
                          ? "rounded-l-none"
                          : "rounded-l-none hover:bg-muted"
                      }
                      aria-label="View as cards"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </Button>
                  </div>

                  <Button onClick={handleAddUser} className="shrink-0">
                    <Plus className="mr-2 h-4 w-4" /> Add User
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results */}
      {isLoadingUsers ? (
        <div className="flex justify-center items-center p-8 h-[50vh]">
          <div className="text-center">
            <div className="relative w-16 h-16 mx-auto mb-6">
              <div className="absolute inset-0 rounded-full border-4 border-muted animate-pulse"></div>
              <RotateCw className="absolute inset-0 m-auto h-8 w-8 animate-spin text-primary" />
            </div>
            <h3 className="text-lg font-medium mb-2">Loading users</h3>
            <p className="text-muted-foreground">
              Please wait while we retrieve user data...
            </p>
          </div>
        </div>
      ) : sortedUsers.length > 0 ? (
        <>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              Showing {sortedUsers.length} of {users.length} users
            </div>
          </div>

          {viewMode === "table" ? (
            <div className="rounded-md border shadow-sm bg-background overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[220px] md:w-[300px]">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("name")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        User
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("email")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Email
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("type")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        User Type
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="hidden lg:table-cell">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("sex")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Sex
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      Contact
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("location")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Location
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      <Button
                        variant="ghost"
                        onClick={() => handleSort("date")}
                        className="flex items-center px-0 font-medium hover:bg-transparent"
                      >
                        Created
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingUsers
                    ? renderSkeletonRows()
                    : sortedUsers.map((user) => (
                        <TableRow
                          key={user.id}
                          className="group hover:bg-muted/50"
                        >
                          <TableCell className="font-medium">
                            <div className="flex items-center space-x-3">
                              <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                                <UserIcon className="h-5 w-5 text-primary" />
                              </div>
                              <div>
                                <div className="font-medium">
                                  {user.first_name} {user.last_name}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  {user.birth_date && (
                                    <span>
                                      Born: {formatDate(user.birth_date)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center">
                              <Mail className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                              <span>{user.email_address}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={getUserTypeStyles(user.user_type)}
                            >
                              {formatUserType(user.user_type)}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">
                            {formatSex(user.sex)}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {user.contact_number ? (
                              <div className="flex items-center">
                                <Phone className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                                <span>{user.contact_number}</span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground italic">
                                Not provided
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <div className="flex items-start gap-2">
                              <MapPin className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                              <span
                                className="text-sm break-words leading-tight"
                                title={formatUserAddress(user)}
                              >
                                {formatUserAddress(user)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {formatDate(user.created_at)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditUser(user)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              {sortedUsers.map((user) => (
                <Card
                  key={user.id}
                  className="overflow-hidden hover:shadow-md transition-all duration-300 border-l-4 border-muted h-full flex flex-col"
                >
                  <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-primary/5 to-transparent">
                    <div className="flex items-center">
                      <div className="p-2 rounded-full bg-primary/10 text-primary mr-3">
                        <UserCircle className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="font-medium text-primary">
                          {user.first_name} {user.last_name}
                        </h3>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          <span className="font-medium text-primary">
                            {formatUserType(user.user_type)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={getUserTypeStyles(user.user_type)}
                    >
                      {formatUserType(user.user_type)}
                    </Badge>
                  </div>

                  <CardContent className="p-4 flex-1">
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-primary" />
                        <span className="text-muted-foreground truncate">
                          {user.email_address}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserIcon className="h-4 w-4 text-primary" />
                        <span className="text-muted-foreground">
                          {formatSex(user.sex)}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">
                          {formatUserAddress(user)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-primary" />
                        <span className="text-muted-foreground">
                          {user.contact_number || "No contact number"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-primary" />
                        <span className="text-muted-foreground">
                          Created: {formatDate(user.created_at)}
                        </span>
                      </div>
                    </div>
                  </CardContent>

                  <CardFooter className="bg-muted/30 px-4 py-3 flex justify-between items-center mt-auto">
                    <div className="text-xs text-muted-foreground">
                      ID: {user.id.slice(0, 8)}...
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEditUser(user)}
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <Card className="border-dashed bg-muted/10 shadow-md border-primary/10">
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
              <UserIcon className="h-8 w-8 text-primary/70" />
            </div>
            <h3 className="text-xl font-medium mb-2 text-primary">
              No users found
            </h3>
            <p className="text-muted-foreground text-center max-w-md mb-6">
              {searchTerm ||
              userTypeFilter !== "all" ||
              sexFilter !== "all" ||
              barangayFilter.length > 0 ||
              ageFilter.min !== undefined ||
              ageFilter.max !== undefined
                ? "Try adjusting your search or filters to find users."
                : "No users found in the system."}
            </p>
            {searchTerm ||
            userTypeFilter !== "all" ||
            sexFilter !== "all" ||
            barangayFilter.length > 0 ||
            ageFilter.min !== undefined ||
            ageFilter.max !== undefined ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear all filters
              </Button>
            ) : (
              <Button onClick={handleAddUser}>
                <Plus className="mr-2 h-4 w-4" /> Add First User
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
};
