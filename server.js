import dotenv from "dotenv";
dotenv.config({ path: "./config/.env" });
dotenv.config();

import { app } from "./app.js";
import { dbConnect } from "./database/db.js";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.cloud_name,
  api_key: process.env.api_key,
  api_secret: process.env.api_secret,
});

const PORT = process.env.PORT || 4000;

const startServer = async () => {
  try {
    await dbConnect();
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Blogify Server running on http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
    });
  } catch (err) {
    console.error("Failed to start server due to database connection error:", err);
    process.exit(1);
  }
};

startServer();

