import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { userService } from "../services/user-service";
import { User, UserFormData, UserUpdateData } from "../user-types";
import { useToast } from "@/components/ui/use-toast";

const USER_QUERY_KEY = "users";

export const useUsers = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    data: users = [],
    isLoading: isLoadingUsers,
    error: usersError,
  } = useQuery<User[], Error>({
    queryKey: [USER_QUERY_KEY],
    queryFn: userService.getAllUsers,
  });

  const { mutateAsync: createUser, isPending: isCreatingUser } = useMutation<
    string,
    Error,
    UserFormData
  >({
    mutationFn: userService.createUser,
    onSuccess: (userId, variables) => {
      queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
      toast({
        title: "User Created",
        description: `${variables.first_name} ${variables.last_name} has been successfully created.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Error Creating User",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    },
  });

  const { mutateAsync: updateUser, isPending: isUpdatingUser } = useMutation<
    void,
    Error,
    { id: string; data: UserUpdateData }
  >({
    mutationFn: ({ id, data }) => userService.updateUser(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
      queryClient.invalidateQueries({
        queryKey: [USER_QUERY_KEY, variables.id],
      });
      toast({
        title: "User Updated",
        description: "User details have been successfully updated.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error Updating User",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    },
  });

  const { mutateAsync: deleteUser, isPending: isDeletingUser } = useMutation<
    void,
    Error,
    string // userId
  >({
    mutationFn: userService.deleteUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [USER_QUERY_KEY] });
      toast({
        title: "User Deleted",
        description: "The user has been successfully deleted.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error Deleting User",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    },
  });

  return {
    users,
    isLoadingUsers,
    usersError,
    createUser,
    isCreatingUser,
    updateUser,
    isUpdatingUser,
    deleteUser,
    isDeletingUser,
  };
};
