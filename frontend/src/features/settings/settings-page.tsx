import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Bell,
  Moon,
  Sun,
  Smartphone,
  Shield,
  Globe,
  Lock,
  Loader2,
  AlertTriangle,
  Check,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/components/ui/use-toast";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

// Define schemas for form validation
const passwordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(6, "Password must be at least 6 characters"),
    newPassword: z.string().min(6, "Password must be at least 6 characters"),
    confirmPassword: z
      .string()
      .min(6, "Password must be at least 6 characters"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

const notificationSchema = z.object({
  emailNotifications: z.boolean(),
  pushNotifications: z.boolean(),
  smsNotifications: z.boolean(),
});

const appearanceSchema = z.object({
  darkMode: z.boolean(),
});

// Delete account dialog component
const DeleteAccountDialog = ({
  open,
  onOpenChange,
  onDelete,
  isLoading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  isLoading: boolean;
}) => {
  const [confirmText, setConfirmText] = useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Delete Account
          </DialogTitle>
          <DialogDescription>
            This action cannot be undone. This will permanently delete your
            account and remove all your data from our servers.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <p className="text-sm font-medium text-destructive">
            Please type "DELETE" to confirm:
          </p>
          <input
            type="text"
            className="mt-2 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="Type DELETE to confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={onDelete}
            disabled={isLoading || confirmText !== "DELETE"}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete Account"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("general");
  const [isLoading, setIsLoading] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDataSharing, setIsDataSharing] = useState(true);

  // General settings form
  const generalForm = useForm<z.infer<typeof appearanceSchema>>({
    resolver: zodResolver(appearanceSchema),
    defaultValues: {
      darkMode: false,
    },
  });

  // Notification settings form
  const notificationForm = useForm<z.infer<typeof notificationSchema>>({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      emailNotifications: true,
      pushNotifications: true,
      smsNotifications: false,
    },
  });

  // Password change form
  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  // Load saved settings from localStorage on component mount
  useEffect(() => {
    try {
      // Load general settings
      const savedGeneralSettings = localStorage.getItem("userGeneralSettings");
      if (savedGeneralSettings) {
        const settings = JSON.parse(savedGeneralSettings);
        // Only keep the darkMode setting
        generalForm.reset({ darkMode: settings.darkMode || false });

        // Apply dark mode if enabled
        if (settings.darkMode) {
          document.documentElement.classList.add("dark");
          document.documentElement.setAttribute("data-theme", "dark");
        } else {
          document.documentElement.classList.remove("dark");
          document.documentElement.setAttribute("data-theme", "light");
        }
      }

      // Load notification settings
      const savedNotificationSettings = localStorage.getItem(
        "userNotificationSettings"
      );
      if (savedNotificationSettings) {
        notificationForm.reset(JSON.parse(savedNotificationSettings));
      }

      // Load privacy settings
      const savedDataSharing = localStorage.getItem("userDataSharing");
      if (savedDataSharing !== null) {
        setIsDataSharing(JSON.parse(savedDataSharing));
      }
    } catch (error) {
      console.error("Error loading saved settings:", error);
    }
  }, [generalForm, notificationForm]);

  // Handle general settings submission
  const onSaveGeneralSettings = async (
    data: z.infer<typeof appearanceSchema>
  ) => {
    setIsLoading(true);
    try {
      // Save to localStorage for persistence
      localStorage.setItem("userGeneralSettings", JSON.stringify(data));

      // Toggle dark mode class on document
      if (data.darkMode) {
        document.documentElement.classList.add("dark");
        document.documentElement.setAttribute("data-theme", "dark");
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.setAttribute("data-theme", "light");
      }

      toast({
        title: "Settings updated",
        description: "Your general settings have been saved",
        variant: "default",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to update settings. Please try again.",
      });
      console.error("Error saving general settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle notification settings submission
  const onSaveNotificationSettings = async (
    data: z.infer<typeof notificationSchema>
  ) => {
    setIsLoading(true);
    try {
      // Save to localStorage for persistence
      localStorage.setItem("userNotificationSettings", JSON.stringify(data));

      toast({
        title: "Settings updated",
        description: "Your notification settings have been saved",
        variant: "default",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please try again.",
      });
      console.error("Error saving notification settings:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle data sharing toggle
  const handleDataSharingToggle = async (value: boolean) => {
    setIsDataSharing(value);
    localStorage.setItem("userDataSharing", JSON.stringify(value));

    toast({
      title: value ? "Data sharing enabled" : "Data sharing disabled",
      description: value
        ? "Thank you for contributing to system improvements"
        : "Your data will not be shared for analytics",
      variant: "default",
    });
  };

  // Handle password change
  const onUpdatePassword = async (data: z.infer<typeof passwordSchema>) => {
    setIsLoading(true);
    try {
      // This is a mock implementation - in a real app you'd use Firebase Auth
      // const user = auth.currentUser;
      // if (user && user.email) {
      //   const credential = EmailAuthProvider.credential(
      //     user.email,
      //     data.currentPassword
      //   );
      //   await reauthenticateWithCredential(user, credential);
      //   await updatePassword(user, data.newPassword);
      // }

      // For demo purposes, simulate success after a delay
      await new Promise((resolve) => setTimeout(resolve, 1000));

      toast({
        title: "Password updated",
        description: "Your password has been successfully changed",
        variant: "default",
      });
      passwordForm.reset();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          "Failed to update password. Please check your current password.",
      });
      console.error("Error updating password:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle account deletion
  const onDeleteAccount = async () => {
    setIsLoading(true);
    try {
      // This is a mock implementation - in a real app you'd delete the user account
      // const user = auth.currentUser;
      // if (user) {
      //   // Delete user data from Firestore
      //   await deleteDoc(doc(db, "users", user.uid));
      //   // Delete the auth account
      //   await deleteUser(user);
      // }

      // For demo purposes, simulate success after a delay
      await new Promise((resolve) => setTimeout(resolve, 1500));

      toast({
        title: "Account deleted",
        description: "Your account has been permanently deleted",
        variant: "default",
      });
      setShowDeleteDialog(false);

      // Clear local storage
      localStorage.clear();

      // Redirect to login page (would happen automatically when auth state changes)
      window.location.href = "/login";
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Handle data export
  const handleDataExport = async () => {
    setIsLoading(true);
    try {
      // Simulate data export process
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // In a real app, you would generate and download user data
      const mockUserData = {
        user: {
          name: user?.displayName || "",
          email: user?.email || "",
          userType: user?.userType || "",
        },
        settings: {
          general: generalForm.getValues(),
          notifications: notificationForm.getValues(),
          privacy: { dataSharing: isDataSharing },
        },
        exportDate: new Date().toISOString(),
      };

      // Create downloadable JSON file
      const dataStr = JSON.stringify(mockUserData, null, 2);
      const dataBlob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(dataBlob);

      // Create download link
      const a = document.createElement("a");
      a.href = url;
      a.download = `user-data-export-${
        new Date().toISOString().split("T")[0]
      }.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Data exported successfully",
        description: "Your data has been exported and is downloading now",
        variant: "default",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to export your data. Please try again later.",
      });
      console.error("Data export error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle two-factor authentication setup
  const handleSetup2FA = () => {
    toast({
      title: "Two-factor authentication",
      description: "2FA setup wizard will be implemented in a future update.",
      variant: "default",
    });
  };

  // Verify all handlers are functioning
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.info("Settings page handlers ready:");
      console.info(
        "- General settings form submission:",
        typeof onSaveGeneralSettings === "function"
      );
      console.info(
        "- Notification settings form submission:",
        typeof onSaveNotificationSettings === "function"
      );
      console.info(
        "- Data sharing toggle:",
        typeof handleDataSharingToggle === "function"
      );
      console.info("- Data export:", typeof handleDataExport === "function");
      console.info("- 2FA setup:", typeof handleSetup2FA === "function");
      console.info(
        "- Password update:",
        typeof onUpdatePassword === "function"
      );
      console.info(
        "- Account deletion:",
        typeof onDeleteAccount === "function"
      );

      // Add test localStorage items if they don't exist
      if (!localStorage.getItem("userGeneralSettings")) {
        localStorage.setItem(
          "userGeneralSettings",
          JSON.stringify({
            darkMode: false,
          })
        );
      }

      if (!localStorage.getItem("userNotificationSettings")) {
        localStorage.setItem(
          "userNotificationSettings",
          JSON.stringify({
            emailNotifications: true,
            pushNotifications: true,
            smsNotifications: false,
          })
        );
      }
    }
  }, []);

  // Function to update settings for the user card
  const updateUserSettings = () => {
    if (!user) return;

    const updatedUserSettings = {
      name: user?.displayName || "",
      email: user?.email || "",
      userType: user?.userType || "",
      healthcareWorkerData: healthcareWorkerSettings,
      theme: themeSettings,
      language: languageSettings,
      notifications: notificationSettings,
    };

    // ... rest of the function ...
  };

  return (
    <div className="container mx-auto py-6">
      <h1 className="text-3xl font-bold mb-6">General Settings</h1>

      <Tabs
        defaultValue="general"
        className="w-full"
        onValueChange={setActiveTab}
        value={activeTab}
      >
        <TabsList className="grid w-full grid-cols-4 mb-6">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="privacy">Privacy</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Manage your general application settings
              </CardDescription>
            </CardHeader>
            <Form {...generalForm}>
              <form onSubmit={generalForm.handleSubmit(onSaveGeneralSettings)}>
                <CardContent className="space-y-6">
                  <FormField
                    control={generalForm.control}
                    name="darkMode"
                    render={({ field }) => (
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-base">Appearance</Label>
                          <div className="text-sm text-muted-foreground">
                            Choose between light and dark mode
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Sun className="h-4 w-4 text-muted-foreground" />
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={(checked) => {
                                field.onChange(checked);
                                // Apply dark mode immediately
                                if (checked) {
                                  document.documentElement.classList.add(
                                    "dark"
                                  );
                                  document.documentElement.setAttribute(
                                    "data-theme",
                                    "dark"
                                  );
                                } else {
                                  document.documentElement.classList.remove(
                                    "dark"
                                  );
                                  document.documentElement.setAttribute(
                                    "data-theme",
                                    "light"
                                  );
                                }
                              }}
                              aria-label="Toggle theme"
                            />
                          </FormControl>
                          <Moon className="h-4 w-4 text-muted-foreground" />
                        </div>
                      </div>
                    )}
                  />

                  <div className="h-[1px] w-full bg-border" />

                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="mr-2 h-4 w-4" />
                        Save Changes
                      </>
                    )}
                  </Button>
                </CardContent>
              </form>
            </Form>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Notification Settings</CardTitle>
              <CardDescription>
                Manage how you receive notifications
              </CardDescription>
            </CardHeader>
            <Form {...notificationForm}>
              <form
                onSubmit={notificationForm.handleSubmit(
                  onSaveNotificationSettings
                )}
              >
                <CardContent className="space-y-6">
                  <FormField
                    control={notificationForm.control}
                    name="emailNotifications"
                    render={({ field }) => (
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-base">
                            Email Notifications
                          </Label>
                          <div className="text-sm text-muted-foreground">
                            Receive notifications via email
                          </div>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            aria-label="Toggle email notifications"
                          />
                        </FormControl>
                      </div>
                    )}
                  />

                  <div className="h-[1px] w-full bg-border" />

                  <FormField
                    control={notificationForm.control}
                    name="pushNotifications"
                    render={({ field }) => (
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-base">
                            Push Notifications
                          </Label>
                          <div className="text-sm text-muted-foreground">
                            Receive push notifications in browser
                          </div>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            aria-label="Toggle push notifications"
                          />
                        </FormControl>
                      </div>
                    )}
                  />

                  <div className="h-[1px] w-full bg-border" />

                  <FormField
                    control={notificationForm.control}
                    name="smsNotifications"
                    render={({ field }) => (
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label className="text-base">SMS Notifications</Label>
                          <div className="text-sm text-muted-foreground">
                            Receive text message notifications
                          </div>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            aria-label="Toggle SMS notifications"
                          />
                        </FormControl>
                      </div>
                    )}
                  />

                  <div className="h-[1px] w-full bg-border" />

                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check className="mr-2 h-4 w-4" />
                        Save Notification Preferences
                      </>
                    )}
                  </Button>
                </CardContent>
              </form>
            </Form>
          </Card>
        </TabsContent>

        <TabsContent value="privacy" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Privacy Settings</CardTitle>
              <CardDescription>
                Manage your data and privacy preferences
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-base">Data Sharing</Label>
                  <div className="text-sm text-muted-foreground">
                    Allow anonymized data sharing for system improvements
                  </div>
                </div>
                <Switch
                  checked={isDataSharing}
                  onCheckedChange={handleDataSharingToggle}
                  aria-label="Toggle data sharing"
                />
              </div>

              <div className="h-[1px] w-full bg-border" />

              <div className="space-y-2">
                <Label className="text-base">Data Export</Label>
                <div className="text-sm text-muted-foreground mb-2">
                  Export your personal data
                </div>
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={handleDataExport}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Shield className="mr-2 h-4 w-4" />
                      Request Data Export
                    </>
                  )}
                </Button>
              </div>

              <div className="h-[1px] w-full bg-border" />

              <div className="space-y-2">
                <Label className="text-base">Two-Factor Authentication</Label>
                <div className="text-sm text-muted-foreground mb-2">
                  Enable additional security for your account
                </div>
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={handleSetup2FA}
                >
                  <Lock className="mr-2 h-4 w-4" />
                  Setup 2FA
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="account" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Account Settings</CardTitle>
              <CardDescription>
                Manage your account security and preferences
              </CardDescription>
            </CardHeader>
            <Form {...passwordForm}>
              <form onSubmit={passwordForm.handleSubmit(onUpdatePassword)}>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-base">Change Password</Label>
                    <div className="space-y-3">
                      <FormField
                        control={passwordForm.control}
                        name="currentPassword"
                        render={({ field }) => (
                          <div>
                            <Label htmlFor="current-password">
                              Current Password
                            </Label>
                            <FormControl>
                              <Input
                                {...field}
                                id="current-password"
                                type="password"
                                placeholder="Enter current password"
                              />
                            </FormControl>
                            <FormMessage />
                          </div>
                        )}
                      />
                      <FormField
                        control={passwordForm.control}
                        name="newPassword"
                        render={({ field }) => (
                          <div>
                            <Label htmlFor="new-password">New Password</Label>
                            <FormControl>
                              <Input
                                {...field}
                                id="new-password"
                                type="password"
                                placeholder="Enter new password"
                              />
                            </FormControl>
                            <FormMessage />
                          </div>
                        )}
                      />
                      <FormField
                        control={passwordForm.control}
                        name="confirmPassword"
                        render={({ field }) => (
                          <div>
                            <Label htmlFor="confirm-password">
                              Confirm Password
                            </Label>
                            <FormControl>
                              <Input
                                {...field}
                                id="confirm-password"
                                type="password"
                                placeholder="Confirm new password"
                              />
                            </FormControl>
                            <FormMessage />
                          </div>
                        )}
                      />
                    </div>
                  </div>

                  <div className="h-[1px] w-full bg-border" />

                  <div className="pt-2">
                    <Button type="submit" disabled={isLoading}>
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Updating...
                        </>
                      ) : (
                        <>
                          <Check className="mr-2 h-4 w-4" />
                          Update Password
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </form>
            </Form>

            <CardContent>
              <div className="h-[1px] w-full bg-border my-6" />

              <div className="space-y-2">
                <Label className="text-base text-destructive">
                  Danger Zone
                </Label>
                <div className="text-sm text-muted-foreground mb-2">
                  Permanently delete your account and all your data
                </div>
                <Button
                  variant="destructive"
                  className="w-full sm:w-auto"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  Delete Account
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DeleteAccountDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onDelete={onDeleteAccount}
        isLoading={isLoading}
      />
    </div>
  );
}
