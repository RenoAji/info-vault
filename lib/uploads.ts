import fs from "fs";
import path from "path";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

/** Deletes a stored upload. Refuses anything not directly in UPLOAD_DIR. */
export async function removeUpload(storedPath: string) {
  const filePath = path.resolve(storedPath);
  if (path.dirname(filePath) !== UPLOAD_DIR) {
    console.warn("Skipping file outside the upload directory:", filePath);
    return;
  }
  await fs.promises.rm(filePath, { force: true });
}
