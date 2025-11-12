import { Spinner } from "./spinner";

interface LoadingFallbackProps {
  message?: string;
}

export function LoadingFallback({ message }: LoadingFallbackProps) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <Spinner size="lg" />
      {message && (
        <p className="mt-4 text-lg text-muted-foreground">{message}</p>
      )}
    </div>
  );
}
