import {
  forgotPasswordForm,
  logout,
  resendOtp,
  resetPassword,
  resetPasswordForm,
  sendPasswordResetOtp,
  signin,
  signinForm,
  signup,
  signupForm,
  verifyOtp,
  verifyOtpForm,
} from "../controller/auth.js";
import express from "express";
import { upload } from "../services/multer.js";

const router = express.Router();

// Root redirect
router.get("/", (req, res) => {
  res.redirect("/blog");
});

// Signup
router.get("/signup", signupForm);
router.post("/signup", upload.single("avatar"), signup);

// Signin & Logout
router.get("/signin", signinForm);
router.post("/signin", signin);
router.get("/logout", logout);

// Forgot Password / OTP Verification Flow
router.get("/forgot-password", forgotPasswordForm);
router.post("/forgot-password", sendPasswordResetOtp);

router.get("/verify-otp", verifyOtpForm);
router.post("/verify-otp", verifyOtp);
router.post("/resend-otp", resendOtp);

router.get("/reset-password", resetPasswordForm);
router.post("/reset-password", resetPassword);

export default router;