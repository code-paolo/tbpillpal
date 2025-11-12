import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  UserPlus,
  User,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { UserForm } from "../components/user-form";

/**
 * User Creation Page for Admin
 * Comprehensive form for creating different types of users (patients, healthcare workers, admin)
 */
export function UserCreationPage() {
  const navigate = useNavigate();

  const handleSuccess = () => {
    // Navigate back to admin panel or user management
    navigate("/dashboard/admin", {
      state: {
        message: "User created successfully!",
        activeTab: "users",
      },
    });
  };

  const handleCancel = () => {
    navigate("/dashboard/admin");
  };

  return (
    <div className="container mx-auto py-4 sm:py-6 px-4 sm:px-6 max-w-7xl">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard/admin")}
            className="flex items-center gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Admin Panel
          </Button>
        </div>
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <UserPlus className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
              Create New User
            </h1>
            <p className="text-muted-foreground">
              Register a new user in the system with comprehensive information
            </p>
          </div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <User className="h-4 w-4 text-green-600" />
              Patient
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <CardDescription className="text-xs">
              Individuals receiving TB treatment and care services
            </CardDescription>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-blue-600" />
              Healthcare Worker
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <CardDescription className="text-xs">
              Medical professionals providing TB care and treatment
            </CardDescription>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-purple-600" />
              Administrator
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <CardDescription className="text-xs">
              System administrators with full access and management rights
            </CardDescription>
          </CardContent>
        </Card>
      </div>

      {/* User Creation Form */}
      <UserForm
        mode="create"
        onSuccess={handleSuccess}
        onCancel={handleCancel}
      />
    </div>
  );
}

export default UserCreationPage;
