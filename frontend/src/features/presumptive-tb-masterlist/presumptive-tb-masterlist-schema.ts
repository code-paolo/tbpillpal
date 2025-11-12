import { z } from "zod";

// Schema for patient screening data
export const patientScreeningSchema = z.object({
  id: z.string(),
  consultDate: z.string().optional(),
  fullName: z.string().optional(),
  age: z.string().optional(),
  sex: z.enum(["M", "F", ""]).optional(),
  address: z.string().optional(),
  contactNumber: z.string().optional(),
  referringFacility: z.string().optional(),
  modeOfScreening: z.enum(["FA", "NF", ""]).optional(),
  presumptiveTB: z.boolean().default(false),
  presumptiveDSTB: z.boolean().default(false),
  presumptiveDRTB: z.boolean().default(false),
});

export type PatientScreeningData = z.infer<typeof patientScreeningSchema>;

// Schema for diagnostic information
export const diagnosticInfoSchema = z.object({
  id: z.string(),
  patientName: z.string().optional(),
  xpertMtbRif: z.object({
    result: z.string().optional(),
    collectionDate: z.string().optional(),
  }),
  smearMicroscopy: z.object({
    result: z.string().optional(),
    date: z.string().optional(),
  }),
  chestXray: z.object({
    impression: z.string().optional(),
    date: z.string().optional(),
  }),
  tuberculinSkinTest: z.object({
    result: z.string().optional(),
    date: z.string().optional(),
  }),
  diagnosis: z.object({
    activeTB: z.boolean().default(false),
    tbInfection: z.boolean().default(false),
    notTB: z.boolean().default(false),
    dateNotified: z.string().optional(),
    caseNumber: z.string().optional(),
  }),
  actionTaken: z.string().optional(),
  referredTo: z.string().optional(),
  status: z.string().optional(),
  remarks: z.string().optional(),
});

export type DiagnosticInfoData = z.infer<typeof diagnosticInfoSchema>;

// Schema for screening activities
export const screeningActivitySchema = z.object({
  id: z.string(),
  date: z.string().optional(),
  modeOfScreening: z.enum(["A", "I", ""]).optional(),
  numberScreenedByCXR: z.number().default(0),
  numberOfPresumptiveTBIdentified: z.number().default(0),
  remarks: z.string().optional(),
});

export type ScreeningActivityData = z.infer<typeof screeningActivitySchema>;

// Combined schema for the entire masterlist
export const presumptiveTbMasterlistSchema = z.object({
  patientScreening: z.array(patientScreeningSchema),
  diagnosticInfo: z.array(diagnosticInfoSchema),
  screeningActivities: z.array(screeningActivitySchema),
});

export type PresumptiveTbMasterlistData = z.infer<
  typeof presumptiveTbMasterlistSchema
>;

// Default values for an empty patient screening record
export const defaultPatientScreeningData: PatientScreeningData = {
  id: "",
  consultDate: "",
  fullName: "",
  age: "",
  sex: "",
  address: "",
  contactNumber: "",
  referringFacility: "",
  modeOfScreening: "",
  presumptiveTB: false,
  presumptiveDSTB: false,
  presumptiveDRTB: false,
};

// Default values for an empty diagnostic info record
export const defaultDiagnosticInfoData: DiagnosticInfoData = {
  id: "",
  patientName: "",
  xpertMtbRif: {
    result: "",
    collectionDate: "",
  },
  smearMicroscopy: {
    result: "",
    date: "",
  },
  chestXray: {
    impression: "",
    date: "",
  },
  tuberculinSkinTest: {
    result: "",
    date: "",
  },
  diagnosis: {
    activeTB: false,
    tbInfection: false,
    notTB: false,
    dateNotified: "",
    caseNumber: "",
  },
  actionTaken: "",
  referredTo: "",
  status: "",
  remarks: "",
};

// Default values for an empty screening activity record
export const defaultScreeningActivityData: ScreeningActivityData = {
  id: "",
  date: "",
  modeOfScreening: "",
  numberScreenedByCXR: 0,
  numberOfPresumptiveTBIdentified: 0,
  remarks: "",
};

// Default values for an empty masterlist
export const defaultMasterlistData: PresumptiveTbMasterlistData = {
  patientScreening: [],
  diagnosticInfo: [],
  screeningActivities: [],
};
