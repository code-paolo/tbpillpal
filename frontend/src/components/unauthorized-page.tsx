import { Link } from "react-router-dom";
import { Button } from "./ui/button";

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-4xl font-bold tracking-tight text-primary">
          Unauthorized Access
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          You don't have permission to access this page. Please contact your
          administrator if you believe this is an error.
        </p>
        <div className="mt-6">
          <Button asChild>
            <Link to="/dashboard">Return to Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
