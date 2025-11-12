export function isPositiveSputumResult(result: string | undefined): boolean {
  if (!result) return false;

  const positiveIndicators = ["positive", "detected", "+", "present"];

  return positiveIndicators.some((indicator) =>
    result.toLowerCase().includes(indicator)
  );
}
