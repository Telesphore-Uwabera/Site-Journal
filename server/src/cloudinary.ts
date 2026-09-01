import { v2 as cloudinary } from "cloudinary";
import type { UploadApiResponse } from "cloudinary";
import { Readable } from "node:stream";

// Configured once at module load — reads from process.env
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true
});

const FOLDER = "site-journal";

/**
 * Upload a file buffer to Cloudinary.
 * Returns the public_id (used to build URLs and for deletion later).
 */
export async function uploadToCloudinary(
  buffer: Buffer,
  mimeType: string,
  publicId: string
): Promise<{ publicId: string; url: string }> {
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: `${FOLDER}/${publicId}`,
        folder:    FOLDER,
        resource_type: "image",
        overwrite: true,
        // Auto-quality and auto-format keep file sizes small
        transformation: [{ quality: "auto", fetch_format: "auto" }]
      },
      (error, result) => {
        if (error || !result) return reject(error ?? new Error("Cloudinary upload failed"));
        resolve(result);
      }
    );
    Readable.from(buffer).pipe(stream);
  });

  return { publicId: result.public_id, url: result.secure_url };
}

/**
 * Delete an asset from Cloudinary by its stored public_id.
 * Fails silently — a missing asset should never block a delete operation.
 */
export async function deleteFromCloudinary(publicId: string): Promise<void> {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch {
    // Non-fatal — log but don't throw
    console.warn(`Cloudinary delete failed for public_id: ${publicId}`);
  }
}

/**
 * Build a full secure URL from a stored public_id.
 * Works even if the URL was already stored in full form.
 */
export function cloudinaryUrl(publicId: string): string | undefined {
  if (!publicId) return undefined;
  // If it was stored as a full URL (legacy), return it as-is
  if (publicId.startsWith("http")) return publicId;
  return cloudinary.url(publicId, { secure: true, fetch_format: "auto", quality: "auto" });
}
