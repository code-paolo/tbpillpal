import React from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface IntakeSkeletonCardProps {
  titleIcon?: React.ReactNode;
  title: string;
  rowCount?: number;
  showActionColumn?: boolean;
}

export const IntakeSkeletonCard: React.FC<IntakeSkeletonCardProps> = ({
  titleIcon,
  title,
  rowCount = 3, // Default to 3 rows for the skeleton table
  showActionColumn = false,
}) => {
  return (
    <Card className="overflow-hidden border-l-4 border-l-gray-300 dark:border-l-gray-700 flex flex-col">
      <CardHeader className="pb-3 bg-muted/30">
        <CardTitle className="text-lg flex items-center">
          {titleIcon ? (
            <Skeleton className="h-5 w-5 mr-2 rounded-full" />
          ) : (
            <Skeleton className="h-5 w-5 mr-2" />
          )}
          <Skeleton className="h-5 w-24" />
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 flex-grow">
        <div className="max-h-[400px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Skeleton className="h-4 w-20" />
                </TableHead>
                <TableHead>
                  <Skeleton className="h-4 w-24" />
                </TableHead>
                <TableHead>
                  <Skeleton className="h-4 w-16" />
                </TableHead>
                {showActionColumn && (
                  <TableHead className="w-[80px]">
                    <Skeleton className="h-4 w-12" />
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: rowCount }).map((_, index) => (
                <TableRow key={index} className="hover:bg-muted/50">
                  <TableCell>
                    <Skeleton className="h-4 w-28 mb-1" />
                    <Skeleton className="h-3 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  {showActionColumn && (
                    <TableCell>
                      <Skeleton className="h-8 w-8 rounded" />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      {/* Optionally, add a skeleton for a footer if your cards have footers when loading more, etc. */}
      {/* <CardFooter className="p-3 border-t">
        <Skeleton className="h-8 w-full" />
      </CardFooter> */}
    </Card>
  );
};
