import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  UserForm,
  convertUserTableDataToFormData,
} from "../components/user-form";
import { toast } from "sonner";

/**
 * Page for editing an existing user
 * Accessed via /dashboard/admin/edit-user/:id
 */
export const UserEditPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();

  // Get user data from navigation state
  const userData = location.state?.userData;

  const handleUserSuccess = () => {
    // Called when user is successfully updated
    toast.success("User updated successfully!");

    // Navigate back to admin dashboard
    navigate("/dashboard/admin");
  };

  const handleCancel = () => {
    navigate("/dashboard/admin");
  };

  // If no user data is available, redirect back
  if (!userData) {
    console.warn("No user data available for editing");
    navigate("/dashboard/admin");
    return null;
  }

  // Convert user table data to form initial data
  const initialFormData = convertUserTableDataToFormData(userData);

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button
          variant="ghost"
          onClick={handleCancel}
          className="flex items-center space-x-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Admin Dashboard</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edit User</CardTitle>
          <CardDescription>
            Update user information for {userData.first_name}{" "}
            {userData.last_name}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserForm
            onSuccess={handleUserSuccess}
            onCancel={handleCancel}
            mode="edit"
            userId={id}
            initialData={initialFormData}
            embedded={true}
          />
        </CardContent>
      </Card>
    </div>
  );
};
