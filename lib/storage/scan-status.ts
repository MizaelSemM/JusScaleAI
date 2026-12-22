export const UPLOADED_FILE_SCAN_STATUS_VALUES = [
  "NAO_VERIFICADO",
  "LIMPO",
  "INFECTADO",
] as const;

export type UploadedFileScanStatusValue =
  (typeof UPLOADED_FILE_SCAN_STATUS_VALUES)[number];
