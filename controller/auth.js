import { User } from "../models/user.js";
import { setUser } from "../services/auth.js";
import { cloudinaryUpload } from "../services/cloudinary.js";
import { sendOtpEmail } from "../services/email.js";
import bcrypt from "bcrypt";
import validator from "validator";
import crypto from "crypto";

export const signupForm = (req, res) => {
  if (res.locals.user) return res.redirect("/blog");
  res.render("auth/signup", { formData: {}, error: null });
};

export const signinForm = (req, res) => {
  if (res.locals.user) return res.redirect("/blog");
  res.render("auth/signin", {
    formData: {},
    error: req.query.error || null,
    registered: req.query.registered === "true",
    reset: req.query.reset === "true",
  });
};

export const signup = async (req, res) => {
  let { username, email, password, confirmPassword, fullname } = req.body;
  username = (username || "").trim().toLowerCase();
  email = (email || "").trim().toLowerCase();
  fullname = (fullname || "").trim();

  const formData = { username, email, fullname };

  try {
    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).render("auth/signup", {
        formData,
        error: "All required fields must be filled.",
      });
    }

    // Username validation: alphanumeric, underscores, dots, 3-20 chars
    const usernameRegex = /^[a-zA-Z0-9_.]{3,20}$/;
    if (!usernameRegex.test(username)) {
      return res.status(400).render("auth/signup", {
        formData,
        error: "Username must be 3-20 characters long and contain only letters, numbers, dots, or underscores.",
      });
    }

    // Strict Email Format Validation
    if (!validator.isEmail(email)) {
      return res.status(400).render("auth/signup", {
        formData,
        error: "Please provide a valid email address (e.g. name@example.com).",
      });
    }

    if (password.length < 6) {
      return res.status(400).render("auth/signup", {
        formData,
        error: "Password must be at least 6 characters long.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).render("auth/signup", {
        formData,
        error: "Passwords do not match.",
      });
    }

    // Check existing user
    const existUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existUser) {
      const message =
        existUser.email === email
          ? "This email address is already registered."
          : "This username is already taken. Please pick another.";
      return res.status(400).render("auth/signup", { formData, error: message });
    }

    // Avatar upload
    let avatar = {
      url: "/images/uploads/default-avatar.png",
      public_id: "default-avatar",
    };

    if (req.file) {
      try {
        const result = await cloudinaryUpload(req.file.path, "blog/avatars");
        if (result && result.secure_url) {
          avatar = { url: result.secure_url, public_id: result.public_id };
        }
      } catch (uploadErr) {
        console.error("Avatar upload error during signup:", uploadErr);
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      username,
      email,
      password: hashedPassword,
      fullname,
      avatar,
      role: "USER",
    });

    const token = setUser({
      _id: newUser._id,
      username: newUser.username,
      email: newUser.email,
      fullname: newUser.fullname,
      role: newUser.role,
      avatar: newUser.avatar,
    });

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.redirect("/blog");
  } catch (err) {
    console.error("Signup error:", err);
    return res.status(500).render("auth/signup", {
      formData,
      error: "An unexpected error occurred during signup. Please try again.",
    });
  }
};

export const signin = async (req, res) => {
  const loginInput = (req.body.username || req.body.email || req.body.identifier || "").trim();
  const { password } = req.body;
  const loginInputLower = loginInput.toLowerCase();

  const formData = { username: loginInput };

  try {
    if (!loginInput || !password) {
      return res.status(400).render("auth/signin", {
        formData,
        error: "Please enter your email/username and password.",
        registered: false,
        reset: false,
      });
    }

    // Escape regex special characters for safe fallback search
    const escapedInput = loginInput.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // Find user by either exact email/username or case-insensitive match
    const existUser = await User.findOne({
      $or: [
        { email: loginInputLower },
        { username: loginInputLower },
        { email: new RegExp(`^${escapedInput}$`, "i") },
        { username: new RegExp(`^${escapedInput}$`, "i") },
      ],
    }).select("+password");

    if (!existUser) {
      return res.status(401).render("auth/signin", {
        formData,
        error: "Invalid email, username, or password.",
        registered: false,
        reset: false,
      });
    }

    const matchPassword = await bcrypt.compare(password, existUser.password);
    if (!matchPassword) {
      return res.status(401).render("auth/signin", {
        formData,
        error: "Invalid email, username, or password.",
        registered: false,
        reset: false,
      });
    }

    const token = setUser({
      _id: existUser._id,
      username: existUser.username,
      email: existUser.email,
      fullname: existUser.fullname,
      role: existUser.role,
      avatar: existUser.avatar,
    });

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.redirect("/blog");
  } catch (err) {
    console.error("Signin error:", err);
    return res.status(500).render("auth/signin", {
      formData,
      error: "An error occurred during sign-in. Please try again.",
      registered: false,
      reset: false,
    });
  }
};

export const logout = (req, res) => {
  res.clearCookie("token");
  return res.redirect("/signin");
};

// ─── FORGOT PASSWORD: Step 1 (Request OTP) ──────────────────────────────────

export const forgotPasswordForm = (req, res) => {
  if (res.locals.user) return res.redirect("/blog");
  res.render("auth/forgot-password", {
    email: req.query.email || "",
    error: req.query.error || null,
    success: null,
  });
};

export const sendPasswordResetOtp = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();

  if (!email) {
    return res.status(400).render("auth/forgot-password", {
      email,
      error: "Please enter your registered email address.",
      success: null,
    });
  }

  if (!validator.isEmail(email)) {
    return res.status(400).render("auth/forgot-password", {
      email,
      error: "Please enter a valid email format.",
      success: null,
    });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).render("auth/forgot-password", {
        email,
        error: "No account found with this email address.",
        success: null,
      });
    }

    // Generate secure 6-digit numeric OTP
    const otp = crypto.randomInt(100000, 999999).toString();

    // Hash OTP before storing
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);

    user.resetPasswordOtp = hashedOtp;
    user.resetPasswordOtpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;
    await user.save();

    // Send email with OTP
    await sendOtpEmail({
      to: user.email,
      username: user.fullname || user.username,
      otp,
    });

    return res.redirect(`/verify-otp?email=${encodeURIComponent(user.email)}`);
  } catch (err) {
    console.error("sendPasswordResetOtp error:", err);
    return res.status(500).render("auth/forgot-password", {
      email,
      error: "Failed to process password reset request. Please try again.",
      success: null,
    });
  }
};

// ─── FORGOT PASSWORD: Step 2 (Verify OTP) ───────────────────────────────────

export const verifyOtpForm = (req, res) => {
  if (res.locals.user) return res.redirect("/blog");
  const email = (req.query.email || "").trim().toLowerCase();
  if (!email) return res.redirect("/forgot-password");

  res.render("auth/verify-otp", {
    email,
    error: req.query.error || null,
    success: req.query.resend === "true" ? "A new 6-digit code has been sent to your email." : null,
  });
};

export const verifyOtp = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();
  // Support both single "otp" input and 6 individual box inputs ("otp1", "otp2", ...)
  let otp = (req.body.otp || "").trim();
  if (!otp && req.body.otp1) {
    otp = [
      req.body.otp1,
      req.body.otp2,
      req.body.otp3,
      req.body.otp4,
      req.body.otp5,
      req.body.otp6,
    ].join("").trim();
  }

  if (!email || !otp) {
    return res.status(400).render("auth/verify-otp", {
      email,
      error: "Please enter the 6-digit verification code.",
      success: null,
    });
  }

  if (otp.length !== 6 || !/^\d{6}$/.test(otp)) {
    return res.status(400).render("auth/verify-otp", {
      email,
      error: "Verification code must be exactly 6 digits.",
      success: null,
    });
  }

  try {
    const user = await User.findOne({ email });
    if (!user || !user.resetPasswordOtp || !user.resetPasswordOtpExpires) {
      return res.status(400).render("auth/verify-otp", {
        email,
        error: "No active verification request found. Please request a new OTP.",
        success: null,
      });
    }

    if (user.resetPasswordOtpExpires < new Date()) {
      return res.status(400).render("auth/verify-otp", {
        email,
        error: "Verification code has expired. Please click 'Resend Code'.",
        success: null,
      });
    }

    const isMatch = await bcrypt.compare(otp, user.resetPasswordOtp);
    if (!isMatch) {
      return res.status(400).render("auth/verify-otp", {
        email,
        error: "Incorrect verification code. Please check and try again.",
        success: null,
      });
    }

    // OTP verified! Generate a single-use reset token valid for 15 minutes
    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordOtp = null;
    user.resetPasswordOtpExpires = null;
    user.resetPasswordToken = resetToken;
    user.resetPasswordTokenExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    return res.redirect(`/reset-password?email=${encodeURIComponent(email)}&token=${resetToken}`);
  } catch (err) {
    console.error("verifyOtp error:", err);
    return res.status(500).render("auth/verify-otp", {
      email,
      error: "An unexpected error occurred. Please try again.",
      success: null,
    });
  }
};

export const resendOtp = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();

  if (!email || !validator.isEmail(email)) {
    return res.redirect("/forgot-password");
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).render("auth/forgot-password", {
        email,
        error: "No account found with this email address.",
        success: null,
      });
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);

    user.resetPasswordOtp = hashedOtp;
    user.resetPasswordOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;
    await user.save();

    await sendOtpEmail({
      to: user.email,
      username: user.fullname || user.username,
      otp,
    });

    return res.redirect(`/verify-otp?email=${encodeURIComponent(email)}&resend=true`);
  } catch (err) {
    console.error("resendOtp error:", err);
    return res.redirect(`/verify-otp?email=${encodeURIComponent(email)}&error=Failed to resend code.`);
  }
};

// ─── FORGOT PASSWORD: Step 3 (Set New Password) ─────────────────────────────

export const resetPasswordForm = async (req, res) => {
  if (res.locals.user) return res.redirect("/blog");
  const email = (req.query.email || "").trim().toLowerCase();
  const token = (req.query.token || "").trim();

  if (!email || !token) {
    return res.redirect("/forgot-password?error=Invalid password reset link.");
  }

  try {
    const user = await User.findOne({
      email,
      resetPasswordToken: token,
      resetPasswordTokenExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.redirect("/forgot-password?error=Password reset link is invalid or has expired.");
    }

    res.render("auth/reset-password", {
      email,
      token,
      error: null,
    });
  } catch (err) {
    console.error("resetPasswordForm error:", err);
    return res.redirect("/forgot-password?error=An error occurred.");
  }
};

export const resetPassword = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const token = (req.body.token || "").trim();
  const { password, confirmPassword } = req.body;

  if (!email || !token) {
    return res.redirect("/forgot-password?error=Session expired. Please request a new OTP.");
  }

  if (!password || !confirmPassword) {
    return res.status(400).render("auth/reset-password", {
      email,
      token,
      error: "Please enter and confirm your new password.",
    });
  }

  if (password.length < 6) {
    return res.status(400).render("auth/reset-password", {
      email,
      token,
      error: "Password must be at least 6 characters long.",
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).render("auth/reset-password", {
      email,
      token,
      error: "Passwords do not match.",
    });
  }

  try {
    const user = await User.findOne({
      email,
      resetPasswordToken: token,
      resetPasswordTokenExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.redirect("/forgot-password?error=Password reset link has expired. Please try again.");
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    user.password = hashedPassword;
    user.resetPasswordOtp = null;
    user.resetPasswordOtpExpires = null;
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;
    await user.save();

    return res.redirect("/signin?reset=true");
  } catch (err) {
    console.error("resetPassword error:", err);
    return res.status(500).render("auth/reset-password", {
      email,
      token,
      error: "Failed to reset password. Please try again.",
    });
  }
};