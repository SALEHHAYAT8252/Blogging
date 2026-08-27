import mongoose from "mongoose";
import { Blog } from "../../models/blog.js";
import { User } from "../../models/user.js";
import { setUser } from "../../services/auth.js";
import { cloudinaryDelete, cloudinaryUpload } from "../../services/cloudinary.js";
import bcrypt from "bcrypt";
import validator from "validator";

// ─── GET /user/dashboard ──────────────────────────────────────────────────
export const userDashboard = async (req, res) => {
  try {
    const blogs = await Blog.find({ author: req.user._id }).sort({ createdAt: -1 });

    // Calculate metrics
    const totalPosts = blogs.length;
    const totalLikes = blogs.reduce((acc, b) => acc + (b.likes ? b.likes.length : 0), 0);

    // Get fresh user data
    const userDoc = await User.findById(req.user._id);

    return res.render("user/dashboard", {
      blogs,
      currentUser: userDoc || req.user,
      stats: {
        totalPosts,
        totalLikes,
      },
      error: null,
    });
  } catch (err) {
    console.error("getDashboard error:", err);
    return res.render("user/dashboard", {
      blogs: [],
      currentUser: req.user,
      stats: { totalPosts: 0, totalLikes: 0 },
      error: "Failed to load your dashboard. Please refresh.",
    });
  }
};

// ─── GET /user/profile (View & Manage Profile) ─────────────────────────────
export const getProfile = async (req, res) => {
  try {
    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      res.clearCookie("token");
      return res.redirect("/signin");
    }

    const blogs = await Blog.find({ author: req.user._id }).sort({ createdAt: -1 });
    const totalPosts = blogs.length;
    const totalLikes = blogs.reduce((acc, b) => acc + (b.likes ? b.likes.length : 0), 0);
    const totalDislikes = blogs.reduce((acc, b) => acc + (b.dislikes ? b.dislikes.length : 0), 0);

    const activeTab = req.query.tab || "overview";
    const successMsg = req.query.success || null;
    const errorMsg = req.query.error || null;

    return res.render("user/profile", {
      currentUser: userDoc,
      blogs,
      stats: {
        totalPosts,
        totalLikes,
        totalDislikes,
      },
      activeTab,
      success: successMsg,
      error: errorMsg,
    });
  } catch (err) {
    console.error("getProfile error:", err);
    return res.status(500).render("error", {
      statusCode: 500,
      title: "Profile Error",
      message: "An error occurred while loading your profile.",
    });
  }
};

// ─── POST /user/profile/edit (Update Profile Info & Avatar) ────────────────
export const updateProfile = async (req, res) => {
  let { fullname, username, email, bio } = req.body;
  fullname = (fullname || "").trim();
  username = (username || "").trim().toLowerCase();
  email = (email || "").trim().toLowerCase();
  bio = (bio || "").trim();

  try {
    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
      return res.redirect("/signin");
    }

    if (!username || !email) {
      return res.redirect(`/user/profile?tab=edit&error=${encodeURIComponent("Username and Email are required.")}`);
    }

    // Username format check
    const usernameRegex = /^[a-zA-Z0-9_.]{3,20}$/;
    if (!usernameRegex.test(username)) {
      return res.redirect(
        `/user/profile?tab=edit&error=${encodeURIComponent("Username must be 3-20 characters (letters, numbers, dots, underscores).")}`
      );
    }

    // Email format check
    if (!validator.isEmail(email)) {
      return res.redirect(`/user/profile?tab=edit&error=${encodeURIComponent("Please enter a valid email address.")}`);
    }

    // Check if username or email is already taken by another user
    const existingConflict = await User.findOne({
      _id: { $ne: req.user._id },
      $or: [{ username }, { email }],
    });

    if (existingConflict) {
      const msg =
        existingConflict.email === email
          ? "This email address is already in use by another account."
          : "This username is already taken by another user.";
      return res.redirect(`/user/profile?tab=edit&error=${encodeURIComponent(msg)}`);
    }

    // Handle Avatar Upload if provided
    if (req.file) {
      try {
        const result = await cloudinaryUpload(req.file.path, "blog/avatars");
        if (result && result.secure_url) {
          // Delete old avatar from Cloudinary if not default
          if (userDoc.avatar && userDoc.avatar.public_id && userDoc.avatar.public_id !== "default-avatar") {
            try {
              await cloudinaryDelete(userDoc.avatar.public_id);
            } catch (delErr) {
              console.error("Old avatar delete error:", delErr);
            }
          }
          userDoc.avatar = {
            url: result.secure_url,
            public_id: result.public_id,
          };
        }
      } catch (uploadErr) {
        console.error("Avatar upload error during profile update:", uploadErr);
      }
    }

    userDoc.fullname = fullname;
    userDoc.username = username;
    userDoc.email = email;
    userDoc.bio = bio;
    await userDoc.save();

    // Re-issue JWT cookie so navbar & user session update instantly
    const newToken = setUser({
      _id: userDoc._id,
      username: userDoc.username,
      email: userDoc.email,
      fullname: userDoc.fullname,
      role: userDoc.role,
      avatar: userDoc.avatar,
    });

    res.cookie("token", newToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.redirect(`/user/profile?tab=overview&success=${encodeURIComponent("Your profile has been updated successfully!")}`);
  } catch (err) {
    console.error("updateProfile error:", err);
    return res.redirect(`/user/profile?tab=edit&error=${encodeURIComponent("Failed to update profile. Please try again.")}`);
  }
};

// ─── POST /user/profile/password (Change Password) ────────────────────────
export const updatePassword = async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;

  try {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.redirect(
        `/user/profile?tab=security&error=${encodeURIComponent("All password fields are required.")}`
      );
    }

    if (newPassword.length < 6) {
      return res.redirect(
        `/user/profile?tab=security&error=${encodeURIComponent("New password must be at least 6 characters long.")}`
      );
    }

    if (newPassword !== confirmPassword) {
      return res.redirect(
        `/user/profile?tab=security&error=${encodeURIComponent("New password and confirm password do not match.")}`
      );
    }

    const userDoc = await User.findById(req.user._id).select("+password");
    if (!userDoc) {
      return res.redirect("/signin");
    }

    const isMatch = await bcrypt.compare(currentPassword, userDoc.password);
    if (!isMatch) {
      return res.redirect(
        `/user/profile?tab=security&error=${encodeURIComponent("Current password is incorrect.")}`
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);

    userDoc.password = hashed;
    await userDoc.save();

    return res.redirect(
      `/user/profile?tab=security&success=${encodeURIComponent("Password changed successfully!")}`
    );
  } catch (err) {
    console.error("updatePassword error:", err);
    return res.redirect(
      `/user/profile?tab=security&error=${encodeURIComponent("Failed to change password. Please try again.")}`
    );
  }
};

// ─── GET /user/:username (Public Profile) ──────────────────────────────────
export const getPublicProfile = async (req, res) => {
  try {
    const { username } = req.params;
    if (!username) {
      return res.redirect("/blog");
    }

    const trimmed = username.trim();

    // Look up by username (case-insensitive regex escape)
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let userDoc = await User.findOne({
      username: { $regex: new RegExp(`^${escaped}$`, "i") },
    });

    // Fallback: lookup by ObjectId if valid
    if (!userDoc && mongoose.isValidObjectId(trimmed)) {
      userDoc = await User.findById(trimmed);
    }

    if (!userDoc) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "User Not Found",
        message: `We couldn't find any account for "@${trimmed}". The user may have changed their username or deleted their account.`,
      });
    }

    // Fetch all published stories by this author
    const blogs = await Blog.find({ author: userDoc._id }).sort({ createdAt: -1 });

    const totalPosts = blogs.length;
    const totalLikes = blogs.reduce((acc, b) => acc + (b.likes ? b.likes.length : 0), 0);
    const totalDislikes = blogs.reduce((acc, b) => acc + (b.dislikes ? b.dislikes.length : 0), 0);

    const isOwner = req.user && req.user._id.toString() === userDoc._id.toString();

    return res.render("user/public-profile", {
      profileUser: userDoc,
      blogs,
      stats: {
        totalPosts,
        totalLikes,
        totalDislikes,
      },
      isOwner,
    });
  } catch (err) {
    console.error("getPublicProfile error:", err);
    return res.status(500).render("error", {
      statusCode: 500,
      title: "Error Loading Profile",
      message: "An unexpected error occurred while loading this user's profile.",
    });
  }
};

// ─── GET /user/search (Search & Explore Authors) ──────────────────────────
export const searchUsers = async (req, res) => {
  try {
    const searchQuery = (req.query.q || "").trim();
    let filter = {};

    if (searchQuery) {
      const cleanQuery = searchQuery.startsWith("@") ? searchQuery.slice(1) : searchQuery;
      const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter = {
        $or: [
          { username: { $regex: escaped, $options: "i" } },
          { fullname: { $regex: escaped, $options: "i" } },
          { bio: { $regex: escaped, $options: "i" } },
        ],
      };
    }

    // Fetch users matching filter
    const users = await User.find(filter, "username fullname bio avatar role createdAt")
      .sort({ createdAt: -1 })
      .limit(50);

    // Compute stats (story count and likes) for each user
    const userIds = users.map((u) => u._id);
    const blogs = await Blog.find({ author: { $in: userIds } }, "author likes");

    // Map blog stats by author ID
    const statsMap = {};
    for (const b of blogs) {
      const aId = b.author.toString();
      if (!statsMap[aId]) {
        statsMap[aId] = { postCount: 0, totalLikes: 0 };
      }
      statsMap[aId].postCount += 1;
      statsMap[aId].totalLikes += b.likes ? b.likes.length : 0;
    }

    const creators = users.map((u) => {
      const s = statsMap[u._id.toString()] || { postCount: 0, totalLikes: 0 };
      return {
        _id: u._id,
        username: u.username,
        fullname: u.fullname,
        bio: u.bio,
        avatar: u.avatar,
        role: u.role,
        createdAt: u.createdAt,
        postCount: s.postCount,
        totalLikes: s.totalLikes,
      };
    });

    return res.render("user/search", {
      creators,
      searchQuery,
      error: null,
    });
  } catch (err) {
    console.error("searchUsers error:", err);
    return res.render("user/search", {
      creators: [],
      searchQuery: req.query.q || "",
      error: "Failed to search authors. Please try again.",
    });
  }
};

// ─── GET /user/api/search (JSON Search API) ────────────────────────────────
export const searchUsersApi = async (req, res) => {
  try {
    const searchQuery = (req.query.q || "").trim();
    if (!searchQuery) {
      return res.json({ success: true, users: [] });
    }

    const cleanQuery = searchQuery.startsWith("@") ? searchQuery.slice(1) : searchQuery;
    const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const users = await User.find(
      {
        $or: [
          { username: { $regex: escaped, $options: "i" } },
          { fullname: { $regex: escaped, $options: "i" } },
        ],
      },
      "username fullname avatar role"
    ).limit(8);

    return res.json({ success: true, users });
  } catch (err) {
    console.error("searchUsersApi error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
};