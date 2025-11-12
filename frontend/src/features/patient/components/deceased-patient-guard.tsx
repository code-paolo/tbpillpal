import { ReactNode } from "react";
import { Patient } from "../patient-schema";
import { DeceasedPatientBanner } from "./deceased-patient-banner";

interface DeceasedPatientGuardProps {
  patient: Patient;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * A component that displays a banner for deceased patients and optionally
 * prevents interaction with the wrapped components.
 *
 * @param patient - The patient object
 * @param children - Components to render when patient is not deceased
 * @param fallback - Optional component to render instead of children when patient is deceased
 */
export function DeceasedPatientGuard({
  patient,
  children,
  fallback,
}: DeceasedPatientGuardProps) {
  const isDeceased = patient.status === "deceased";

  return (
    <>
      {/* Always show the banner for deceased patients */}
      {isDeceased && <DeceasedPatientBanner patient={patient} />}

      {/* Show either the fallback or the children */}
      {isDeceased && fallback ? fallback : children}
    </>
  );
}

/**
 * A higher-order component that wraps a component and makes it read-only
 * if the patient is deceased.
 *
 * @param Component - The component to wrap
 * @returns A new component that handles deceased patient state
 */
export function withDeceasedPatientGuard<P extends { patient: Patient }>(
  Component: React.ComponentType<P>
) {
  return function WithDeceasedPatientGuard(props: P) {
    const { patient } = props;
    const isDeceased = patient.status === "deceased";

    if (isDeceased) {
      // Create a read-only version of the component
      // by adding a div overlay that prevents interaction
      return (
        <div className="relative">
          <DeceasedPatientBanner patient={patient} />
          <div className="opacity-70 pointer-events-none">
            <Component {...props} />
          </div>
        </div>
      );
    }

    // If patient is not deceased, render the component normally
    return <Component {...props} />;
  };
}
