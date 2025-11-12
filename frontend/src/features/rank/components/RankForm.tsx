import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { DialogFooter } from "@/components/ui/dialog"; // Assuming used in a dialog
import { Rank, RankFormData } from "../types/rank-types";

const rankFormSchema = z.object({
  name: z.string().min(1, "Rank name is required"),
  description: z.string().min(1, "Description is required"),
  experience_threshold: z.coerce
    .number()
    .min(0, "Experience threshold must be 0 or greater")
    .refine((value) => value % 100 === 0, {
      message:
        "Experience threshold must be a multiple of 100 (e.g., 0, 100, 200).",
    }),
  image_file: z
    .custom<File | null>()
    .refine((file) => file === null || file instanceof File, {
      message: "Image must be a file or null.",
    })
    .refine(
      (file) =>
        file === null || file === undefined || file.size <= 1024 * 1024 * 2,
      { message: "Image must be less than 2MB." }
    )
    .refine(
      (file) =>
        file === null ||
        file === undefined ||
        ["image/jpeg", "image/png", "image/gif"].includes(file.type),
      { message: "Only .jpg, .png, .gif formats are supported." }
    )
    .optional(),
  image_url: z.string().url().optional().nullable(), // For existing image URL display
});

interface RankFormProps {
  onSubmit: (data: RankFormData) => Promise<void>;
  initialData?: Rank | null;
  onCancel?: () => void;
  isLoading?: boolean;
}

export const RankForm: React.FC<RankFormProps> = ({
  onSubmit,
  initialData,
  onCancel,
  isLoading,
}) => {
  const form = useForm<RankFormData>({
    resolver: zodResolver(rankFormSchema),
    defaultValues: {
      name: initialData?.name || "",
      description: initialData?.description || "",
      experience_threshold: initialData?.experience_threshold || 0,
      image_file: null,
      image_url: initialData?.image_url || null,
    },
  });

  useEffect(() => {
    if (initialData) {
      form.reset({
        name: initialData.name,
        description: initialData.description,
        experience_threshold: initialData.experience_threshold,
        image_file: null, // Reset file input, don't try to set File object here
        image_url: initialData.image_url || null,
      });
    }
  }, [initialData, form]);

  const [preview, setPreview] = React.useState<string | null>(
    initialData?.image_url || null
  );

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      form.setValue("image_file", file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      form.setValue("image_url", undefined); // Clear existing image_url if new file is selected
    } else {
      form.setValue("image_file", null);
      setPreview(initialData?.image_url || null); // Revert to initial if file is cleared
    }
  };

  const removeImage = () => {
    form.setValue("image_file", null);
    form.setValue("image_url", null); // Signal to backend to remove image
    setPreview(null);
  };

  const handleSubmit = async (data: RankFormData) => {
    // If image_url is null (explicitly removed) and no new image_file, pass image_url as null
    // The service should handle this to delete the image.
    if (data.image_url === null && !data.image_file) {
      await onSubmit({ ...data, image_url: null });
    } else {
      await onSubmit(data);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Rank Name</FormLabel>
              <FormControl>
                <Input
                  placeholder="e.g., Bronze Tier"
                  {...field}
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Describe the rank and its benefits"
                  {...field}
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="experience_threshold"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Experience Threshold</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  placeholder="e.g., 500"
                  {...field}
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="image_file" // This field is for the File object, not directly displayed but used for validation
          render={({ field }) => (
            <FormItem>
              <FormLabel>Rank Image</FormLabel>
              <FormControl>
                <Input
                  type="file"
                  accept="image/png, image/jpeg, image/gif"
                  onChange={handleFileChange}
                  disabled={isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {(preview || form.getValues("image_url")) && (
          <div className="mt-2">
            <p className="text-sm font-medium">Image Preview:</p>
            <img
              src={preview || form.getValues("image_url")!}
              alt="Rank preview"
              className="mt-1 h-24 w-24 object-cover rounded-md border"
            />
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={removeImage}
              disabled={isLoading}
              className="text-red-500"
            >
              Remove Image
            </Button>
          </div>
        )}

        <DialogFooter>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isLoading}
            >
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={isLoading}>
            {isLoading
              ? initialData
                ? "Updating..."
                : "Creating..."
              : initialData
              ? "Update Rank"
              : "Create Rank"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
