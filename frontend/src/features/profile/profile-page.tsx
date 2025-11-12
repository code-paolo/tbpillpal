import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Mail, Phone, MapPin, Shield } from "lucide-react";
import { format } from "date-fns";

// Define a more comprehensive user type based on the database schema
interface ExtendedUser {
  uid: string;
  id?: string;
  email_address: string;
  user_type: "admin" | "healthcare_worker" | "patient";
  first_name: string;
  last_name: string;
  middle_name?: string;
  suffix?: string;
  sex?: string;
  birth_date?: any; // Could be Date, Timestamp, or string
  contact_number?: string;
  house_no?: string;
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
}

export function ProfilePage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [extendedUser, setExtendedUser] = useState<ExtendedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch complete user data from Firestore
  useEffect(() => {
    const fetchUserData = async () => {
      if (!user?.uid) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const userDoc = await getDoc(doc(db, "users", user.uid));

        if (userDoc.exists()) {
          const userData = userDoc.data();
          setExtendedUser({
            uid: user.uid,
            id: userDoc.id,
            email_address: userData.email_address || user.email || "",
            user_type: userData.user_type || "patient",
            first_name: userData.first_name || "",
            last_name: userData.last_name || "",
            middle_name: userData.middle_name || "",
            suffix: userData.suffix || "",
            sex: userData.sex || "",
            birth_date: userData.birth_date || null,
            contact_number: userData.contact_number || "",
            house_no: userData.house_no || "",
            street: userData.street || "",
            barangay: userData.barangay || "",
            city: userData.city || "",
            province: userData.province || "",
          });
        } else {
          setError("User profile not found");
        }
      } catch (err) {
        console.error("Error fetching user data:", err);
        setError("Failed to load user profile");
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [user?.uid, user?.email]);

  // Helper function to get user initials
  const getUserInitials = () => {
    if (!extendedUser?.first_name && !extendedUser?.last_name) return "U";
    return `${extendedUser?.first_name?.[0] || ""}${
      extendedUser?.last_name?.[0] || ""
    }`;
  };

  // Format date function
  const formatDate = (date: any) => {
    if (!date) return "N/A";
    try {
      if (typeof date === "string") {
        return format(new Date(date), "PPP");
      } else if (date.toDate) {
        return format(date.toDate(), "PPP");
      }
      return "N/A";
    } catch (error) {
      return "N/A";
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="container mx-auto py-6">
        <h1 className="text-3xl font-bold mb-6">User Profile</h1>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar skeleton */}
          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex flex-col items-center">
                <Skeleton className="h-24 w-24 rounded-full mb-4" />
                <Skeleton className="h-6 w-32 mb-2" />
                <Skeleton className="h-4 w-24 mb-6" />
                <div className="w-full space-y-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 flex-1" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 flex-1" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 flex-1" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Main content skeleton */}
          <div className="lg:col-span-3">
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-64" />
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i}>
                      <Skeleton className="h-4 w-24 mb-2" />
                      <Skeleton className="h-5 w-32" />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="container mx-auto py-6">
        <h1 className="text-3xl font-bold mb-6">User Profile</h1>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-8">
              <Shield className="mx-auto h-12 w-12 text-red-500 mb-4" />
              <h3 className="text-lg font-medium mb-2">
                Error Loading Profile
              </h3>
              <p className="text-muted-foreground">{error}</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => window.location.reload()}
              >
                Try Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <h1 className="text-3xl font-bold mb-6">User Profile</h1>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar with user info */}
        <Card className="lg:col-span-1">
          <CardContent className="pt-6">
            <div className="flex flex-col items-center">
              <Avatar className="h-24 w-24 mb-4">
                <AvatarFallback className="text-xl bg-primary/10 text-primary">
                  {getUserInitials()}
                </AvatarFallback>
              </Avatar>
              <h2 className="text-xl font-semibold">
                {extendedUser?.first_name} {extendedUser?.last_name}
              </h2>
              <p className="text-sm text-muted-foreground capitalize mt-1">
                {extendedUser?.user_type?.replace("_", " ")}
              </p>

              <div className="w-full mt-6 space-y-4">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {extendedUser?.email_address || "N/A"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">
                    {extendedUser?.contact_number || "N/A"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm truncate">
                    {[
                      extendedUser?.house_no,
                      extendedUser?.street,
                      extendedUser?.barangay,
                      extendedUser?.city,
                      extendedUser?.province,
                    ]
                      .filter(Boolean)
                      .join(", ") || "N/A"}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main content area */}
        <div className="lg:col-span-3 space-y-6">
          <Tabs
            defaultValue="overview"
            className="w-full"
            onValueChange={setActiveTab}
          >
            <TabsList className="grid grid-cols-2 mb-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="details">Personal Details</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Profile Overview</CardTitle>
                  <CardDescription>
                    Basic information about your account
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Full Name
                        </h3>
                        <p>
                          {extendedUser?.first_name}{" "}
                          {extendedUser?.middle_name
                            ? `${extendedUser.middle_name} `
                            : ""}
                          {extendedUser?.last_name} {extendedUser?.suffix || ""}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          User Type
                        </h3>
                        <p className="capitalize">
                          {extendedUser?.user_type?.replace("_", " ") || "N/A"}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Email Address
                        </h3>
                        <p>{extendedUser?.email_address || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Contact Number
                        </h3>
                        <p>{extendedUser?.contact_number || "N/A"}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="details" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Personal Details</CardTitle>
                  <CardDescription>
                    Your detailed personal information
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          First Name
                        </h3>
                        <p>{extendedUser?.first_name || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Middle Name
                        </h3>
                        <p>{extendedUser?.middle_name || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Last Name
                        </h3>
                        <p>{extendedUser?.last_name || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Suffix
                        </h3>
                        <p>{extendedUser?.suffix || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Sex
                        </h3>
                        <p>{extendedUser?.sex || "N/A"}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-muted-foreground">
                          Birth Date
                        </h3>
                        <p>{formatDate(extendedUser?.birth_date)}</p>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t">
                      <h3 className="text-sm font-medium text-muted-foreground mb-2">
                        Address
                      </h3>
                      <p>
                        {[
                          extendedUser?.house_no,
                          extendedUser?.street,
                          extendedUser?.barangay,
                          extendedUser?.city,
                          extendedUser?.province,
                        ]
                          .filter(Boolean)
                          .join(", ") || "N/A"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
