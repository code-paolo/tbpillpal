import React, { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useUsers } from "../hooks/useUsers";
import { UserForm } from "../components/UserForm";
import { User, UserUpdateData } from "../user-types";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { userService } from "../services/user-service"; // For fetching single user
import { useQuery } from "@tanstack/react-query";

const EditUserPage: React.FC = () => {
  const navigate = useNavigate();
  const { userId } = useParams<{ userId: string }>();
  const { updateUser, isUpdatingUser } = useUsers();

  const {
    data: userToEdit,
    isLoading: isLoadingUser,
    error: userError,
  } = useQuery<User | null, Error>({
    queryKey: ["user", userId], // Unique query key for a single user
    queryFn: () =>
      userId ? userService.getUserById(userId) : Promise.resolve(null),
    enabled: !!userId, // Only run query if userId is available
  });

  useEffect(() => {
    if (userError) {
      toast.error(userError.message || "Failed to fetch user details.");
      navigate("/dashboard/admin/users");
    }
  }, [userError, navigate]);

  if (!userId) {
    navigate("/dashboard/admin/users");
    toast.error("No user ID provided for editing.");
    return null;
  }

  const handleSubmit = async (data: UserUpdateData) => {
    try {
      await updateUser({ id: userId, data });
      // Toast for success is handled by the useUsers hook
      navigate("/dashboard/admin/users");
    } catch (error) {
      // Toast for error is also handled by useUsers hook
      // console.error("Failed to update user:", error);
    }
  };

  const handleCancel = () => {
    navigate("/dashboard/admin/users");
  };

  if (isLoadingUser) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="ml-2">Loading user details...</p>
      </div>
    );
  }

  if (!userToEdit) {
    // This case should ideally be caught by useEffect redirecting on error or if userId is missing
    // Or if getUserById returns null explicitly for a non-existent user without throwing an error
    if (!userError) toast.error("User not found or could not be loaded.");
    // navigate("/dashboard/admin/users"); // Avoid navigation during render
    return (
      <div className="container mx-auto p-4 text-center">
        <p>User not found. You might be redirected shortly.</p>
        <Button onClick={() => navigate("/dashboard/admin/users")}>
          Go to User List
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4">
      <Card className="max-w-4xl mx-auto">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={handleCancel}
                className="h-8 w-8"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="sr-only">Back to User List</span>
              </Button>
              <CardTitle>
                Edit User: {userToEdit.first_name} {userToEdit.last_name}
              </CardTitle>
            </div>
          </div>
          <CardDescription>
            Update the details for the selected user.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserForm
            user={userToEdit} // Pass the fetched user data
            onSubmit={handleSubmit}
            isSubmitting={isUpdatingUser}
            onCancel={handleCancel}
          />
        </CardContent>
      </Card>
    </div>
  );
};

export default EditUserPage;
