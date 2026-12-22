import type { UploadedFileScanStatusValue } from "@/lib/storage/scan-status";

export type PublicActionFailure = {
  ok: false;
  reason: "unavailable" | "rate_limited" | "error";
  error: string;
};

export type UploadStartActionResult =
  | {
      ok: true;
      fileId: string;
      upload: {
        url: string;
        method: "PUT";
        headers: Record<string, string>;
        expiresAt: string;
      };
    }
  | PublicActionFailure;

export type UploadConfirmActionResult =
  | {
      ok: true;
      file: {
        fileId: string;
        originalName: string;
        mimeType: string;
        sizeBytes: number;
        scanStatus: UploadedFileScanStatusValue;
      };
    }
  | PublicActionFailure;

export type SubmitActionResult = { ok: true } | PublicActionFailure;
