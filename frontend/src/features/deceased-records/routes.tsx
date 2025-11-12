import React from "react";
import { RouteObject } from "react-router-dom";
import { DeceasedRecordsPage } from "./pages/deceased-records-page";
import { DeceasedRecordDetail } from "./pages/deceased-record-detail";

export const deceasedRecordsRoutes: RouteObject[] = [
  {
    path: "/dashboard/deceased-records",
    element: <DeceasedRecordsPage />,
  },
  {
    path: "/dashboard/deceased-records/:recordId",
    element: <DeceasedRecordDetail />,
  },
];
