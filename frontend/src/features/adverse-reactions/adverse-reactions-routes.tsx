import { Route } from "react-router-dom";
import { AdverseReactionsPage } from "./adverse-reactions-page";
import { AdverseReactionEditPage } from "./adverse-reaction-edit-page";
import { TreatmentPlanPatientDebug } from "@/components/patient/treatment-plan-patient-debug";
import { AdverseReactionNewPage } from "./adverse-reaction-new-page";

export const AdverseReactionsRoutes = (
  <>
    <Route path="adverse-reactions" element={<AdverseReactionsPage />} />
    <Route path="adverse-reactions/new" element={<AdverseReactionNewPage />} />
    <Route
      path="adverse-reactions/edit/:id"
      element={<AdverseReactionEditPage />}
    />
    <Route
      path="adverse-reactions/debug"
      element={<TreatmentPlanPatientDebug />}
    />
  </>
);
