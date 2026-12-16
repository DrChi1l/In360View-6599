export const CHECK_OUT_INSPECTION = "Check-Out Inventory";
export const CHECK_IN_PDF_MAX_BYTES = 10 * 1024 * 1024;
export const CHECK_IN_PDF_MIME = "application/pdf";

export function checkInFileError(file: { name: string; size: number; type: string }): string | null {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== CHECK_IN_PDF_MIME)) {
    return "Choose a PDF of the previous check-in report.";
  }
  if (file.size < 16 || file.size > CHECK_IN_PDF_MAX_BYTES) {
    return "Choose a PDF no larger than 10 MB.";
  }
  return null;
}
