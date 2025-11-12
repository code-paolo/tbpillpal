import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useFacilities } from "../hooks/use-facilities";
import { Facility } from "@/features/common/types/models";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { DialogFooter } from "@/components/ui/dialog";

// Form schema
const formSchema = z.object({
  name: z.string().min(1, "Facility name is required"),
  address: z.string().min(1, "Address is required"),
  city: z.string().min(1, "City is required"),
  province: z.string().min(1, "Province is required"),
  contact_number: z.string().min(1, "Contact number is required"),
});

type FormValues = z.infer<typeof formSchema>;

interface FacilityFormProps {
  facility?: Facility & { id: string };
  onSuccess?: () => void;
}

export function FacilityForm({ facility, onSuccess }: FacilityFormProps) {
  const { createFacility, updateFacility } = useFacilities();

  // Initialize form
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: facility?.name || "",
      address: facility?.address || "",
      city: facility?.city || "",
      province: facility?.province || "",
      contact_number: facility?.contact_number || "",
    },
  });

  // Handle form submission
  const onSubmit = async (values: FormValues) => {
    try {
      if (facility) {
        // Update existing facility
        await updateFacility.mutateAsync({
          id: facility.id,
          data: values,
        });
      } else {
        // Create new facility
        await createFacility.mutateAsync(
          values as Omit<Facility, "id" | "created_at" | "updated_at">
        );
      }

      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error("Error saving facility:", error);
    }
  };

  const isLoading = createFacility.isPending || updateFacility.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Facility Name</FormLabel>
              <FormControl>
                <Input placeholder="Enter facility name" {...field} />
              </FormControl>
              <FormDescription>Name of the healthcare facility</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Address</FormLabel>
              <FormControl>
                <Input placeholder="Enter facility address" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormLabel>City</FormLabel>
                <FormControl>
                  <Input placeholder="Enter city" {...field} />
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
                  <Input placeholder="Enter province" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="contact_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Contact Number</FormLabel>
              <FormControl>
                <Input placeholder="Enter contact number" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <DialogFooter>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {facility ? "Update" : "Create"} Facility
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
