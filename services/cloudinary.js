import { v2 as cloudinary } from "cloudinary";
import fs from "fs";

export async function cloudinaryUpload(filePath, folder = "blog") {
  try {
    const uploadResult = await cloudinary.uploader.upload(filePath, {
      folder: folder,
    });
    // Remove local temp file after upload
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, (err) => {
        if (err) console.error("Error deleting temp file:", err.message);
      });
    }
    return uploadResult;
  } catch (error) {
    // Make sure temp file is cleaned up even on error
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, (err) => {
        if (err) console.error("Error deleting temp file on upload error:", err.message);
      });
    }
    console.error("Cloudinary upload error:", error);
    throw error;
  }
}

export async function cloudinaryDelete(public_id) {
  try {
    if (!public_id || public_id === "default-cover" || public_id === "default-avatar") {
      return null;
    }
    return await cloudinary.uploader.destroy(public_id);
  } catch (error) {
    console.error("Cloudinary delete error:", error);
    return null;
  }
}