import React from "react";
import { useNavigate } from "react-router-dom";
import { useUsers } from "../hooks/useUsers";
import { UserForm } from "../components/UserForm";
import { UserFormData } from "../user-types";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

const AddUserPage: React.FC = () => {
  const navigate = useNavigate();
  const { createUser, isCreatingUser } = useUsers();

  const handleSubmit = async (data: UserFormData) => {
    try {
      await createUser(data);
      toast.success("User created successfully!");
      navigate("/dashboard/admin/users");
    } catch (error) {
      // Error is already handled by the mutation's onError in useUsers hook (shows toast)
      // console.error("Failed to create user:", error);
    }
  };

  const handleCancel = () => {
    navigate("/dashboard/admin/users");
  };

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
              <CardTitle>Create New User</CardTitle>
            </div>
          </div>
          <CardDescription>
            Fill in the details below to add a new user to the system.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserForm
            onSubmit={handleSubmit}
            isSubmitting={isCreatingUser}
            onCancel={handleCancel}
          />
        </CardContent>
      </Card>
    </div>
  );
};

export default AddUserPage;
