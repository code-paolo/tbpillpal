import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { adminService } from "../admin/admin-service";
import { useAuth } from "@/hooks/use-auth";

// Define the extended user type to match what's in profile-page.tsx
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

// Creating a schema for profile editing without password fields
const profileEditSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  middle_name: z.string().optional(),
  last_name: z.string().min(1, "Last name is required"),
  suffix: z.string().optional(),
  sex: z.enum(["male", "female", "other"]),
  birth_date: z.string().refine((date) => !isNaN(Date.parse(date)), {
    message: "The birth date is required",
  }),
  contact_number: z.string().min(1, "Contact number is required"),
  house_no: z.string().optional(),
  street: z.string().optional(),
  barangay: z.string().min(1, "Barangay is required"),
  city: z.string().min(1, "City is required"),
  province: z.string().min(1, "Province is required"),
});

type ProfileFormData = z.infer<typeof profileEditSchema>;

export function ProfileEditForm() {
  const { user, logout } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cast user to ExtendedUser type
  const extendedUser = user as unknown as ExtendedUser;

  // Format date for form input (yyyy-MM-dd)
  const formatDateForInput = (date: any): string => {
    if (!date) return "";
    try {
      let dateObj;
      if (typeof date === "string") {
        dateObj = new Date(date);
      } else if (date.toDate) {
        dateObj = date.toDate();
      } else {
        return "";
      }
      return format(dateObj, "yyyy-MM-dd");
    } catch (error) {
      console.error("Error formatting date:", error);
      return "";
    }
  };

  // Initialize form with current user data
  const form = useForm<ProfileFormData>({
    resolver: zodResolver(profileEditSchema),
    defaultValues: {
      first_name: extendedUser?.first_name || "",
      middle_name: extendedUser?.middle_name || "",
      last_name: extendedUser?.last_name || "",
      suffix: extendedUser?.suffix || "",
      sex: (extendedUser?.sex as "male" | "female" | "other") || "male",
      birth_date: formatDateForInput(extendedUser?.birth_date) || "",
      contact_number: extendedUser?.contact_number || "",
      house_no: extendedUser?.house_no || "",
      street: extendedUser?.street || "",
      barangay: extendedUser?.barangay || "",
      city: extendedUser?.city || "",
      province: extendedUser?.province || "",
    },
  });

  const handleSubmit = async (data: ProfileFormData) => {
    if (!extendedUser?.uid) {
      toast.error("User ID not found. Please log in again.");
      return;
    }

    setIsSubmitting(true);

    try {
      // Convert birth_date string to Date object for Firestore
      const birthDate = new Date(data.birth_date);

      await adminService.updateUser(extendedUser.uid, {
        ...data,
        birth_date: birthDate,
      });

      toast.success("Profile updated successfully");

      // The useAuth hook doesn't provide a refreshUser method, so we use a simple page reload
      // In a production app, you'd implement a proper refreshUser method in the auth context
      toast.info("Refreshing your profile information...");
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error) {
      console.error("Error updating profile:", error);
      toast.error("Failed to update profile. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit Profile</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="first_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="middle_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Middle Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="last_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Last Name</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="suffix"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Suffix</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="sex"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Sex</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select sex" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="male">Male</SelectItem>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="birth_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Birth Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="contact_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contact Number</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="house_no"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>House No.</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="street"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Street</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="barangay"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Barangay</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>City</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="province"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Province</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
