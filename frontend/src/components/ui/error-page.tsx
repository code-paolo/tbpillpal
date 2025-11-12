import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./button";
import { AlertCircle, Home, ArrowLeft, RefreshCw } from "lucide-react";

interface ErrorPageProps {
  resetErrorBoundary?: () => void;
  error?: Error | unknown;
  statusCode?: number;
}

export function ErrorPage({
  resetErrorBoundary,
  error,
  statusCode,
}: ErrorPageProps) {
  // Use navigate if available (might not be in some contexts)
  let navigate;
  try {
    navigate = useNavigate();
  } catch (err) {
    // Navigate not available
    console.warn("Navigation not available in this context");
  }

  // Log error to console for debugging
  useEffect(() => {
    if (error) {
      console.error("Application error:", error);
    }
  }, [error]);

  // Determine if it's a 404 error
  const is404 = statusCode === 404;

  // Get appropriate error message
  const getErrorMessage = () => {
    if (error instanceof Error) {
      return error.message;
    } else if (typeof error === "object" && error !== null) {
      return String(error);
    } else {
      return "An unexpected error occurred";
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md text-center">
        <div className="mb-6 flex justify-center">
          <div className="rounded-full bg-destructive/10 p-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
          </div>
        </div>

        <h1 className="text-2xl font-bold mb-2">
          {is404 ? "Page Not Found" : "Something went wrong"}
        </h1>

        <p className="text-muted-foreground mb-6">
          {is404
            ? "The page you're looking for doesn't exist or has been moved."
            : getErrorMessage()}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {navigate && (
            <Button
              variant="outline"
              onClick={() => navigate(-1)}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Go Back
            </Button>
          )}

          {navigate && (
            <Button
              variant="outline"
              onClick={() => navigate("/")}
              className="flex items-center gap-2"
            >
              <Home className="h-4 w-4" />
              Go Home
            </Button>
          )}

          {!is404 && resetErrorBoundary && (
            <Button
              onClick={resetErrorBoundary}
              className="flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
