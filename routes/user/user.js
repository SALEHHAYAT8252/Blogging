import express from "express";
import {
  getProfile,
  getPublicProfile,
  searchUsers,
  searchUsersApi,
  updatePassword,
  updateProfile,
  userDashboard,
} from "../../controller/user/user.js";
import { auth } from "../../middleware/auth.js";
import { upload } from "../../services/multer.js";

const router = express.Router();

// ─── Protected Routes (Require Authentication) ───
router.get("/dashboard", auth, userDashboard);
router.get("/profile", auth, getProfile);
router.post("/profile/edit", auth, upload.single("avatar"), updateProfile);
router.post("/profile/password", auth, updatePassword);

// ─── Public Search & Explore Authors (Accessible to all) ───
router.get("/search", searchUsers);
router.get("/api/search", searchUsersApi);

// ─── Public User Profile (Accessible to all) ───
router.get("/profile/:username", getPublicProfile);
router.get("/:username", getPublicProfile);

export default router;