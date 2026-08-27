import express from "express";
import { config } from "dotenv";
import { dbConnect } from "./database/db.js";
import authRoute from "./routes/authRoute.js";
import userRoute from "./routes/user/user.js";
import cookieParser from "cookie-parser";
import blogRoute from "./routes/blogRoute.js";
import { setUserContext } from "./middleware/auth.js";
import multer from "multer";

export const app = express();

// Load .env from config/ folder if present, or fallback to system environment variables
config({ path: "./config/.env" });
config();

// Trust proxy for production (secure cookies behind Render/Railway/Cloudflare)
app.set("trust proxy", 1);

app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.set("view engine", "ejs");
app.set("views", "views");

// Set universal user context for all routes and views
app.use(setUserContext);

// Routes
app.use("/", authRoute);
app.use("/user", userRoute);
app.use("/blog", blogRoute);

// 404 Catch-all handler
app.use((req, res, next) => {
  res.status(404).render("error", {
    statusCode: 404,
    title: "Page Not Found",
    message: `We couldn't find the page "${req.originalUrl}". It might have been moved or deleted.`,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Unhandled Server Error:", err);

  // Handle Multer upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).render("error", {
        statusCode: 400,
        title: "File Too Large",
        message: "The uploaded file exceeds the 5MB size limit. Please choose a smaller image.",
      });
    }
    return res.status(400).render("error", {
      statusCode: 400,
      title: "Upload Error",
      message: err.message || "An error occurred during file upload.",
    });
  }

  // Handle custom upload/type errors
  if (err.message && err.message.includes("allowed")) {
    return res.status(400).render("error", {
      statusCode: 400,
      title: "Invalid File Type",
      message: err.message,
    });
  }

  // General 500 Server Error
  const statusCode = err.status || 500;
  res.status(statusCode).render("error", {
    statusCode: statusCode,
    title: "Internal Server Error",
    message: process.env.NODE_ENV === "production"
      ? "An unexpected error occurred. Please try again later."
      : (err.message || "Something went wrong on our servers."),
  });
});

dbConnect();

