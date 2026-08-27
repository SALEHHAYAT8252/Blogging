import mongoose from "mongoose";
import { Blog } from "../../models/blog.js";
import { Comment } from "../../models/comment.js";
import { cloudinaryDelete, cloudinaryUpload } from "../../services/cloudinary.js";

// Helper function to calculate estimated reading time
export const calculateReadingTime = (text) => {
  const wordsPerMinute = 200;
  const wordCount = (text || "").trim().split(/\s+/).length;
  const minutes = Math.ceil(wordCount / wordsPerMinute);
  return minutes || 1;
};

// ─── GET /blog (Feed / Explore) ──────────────────────────────────────────
export const getAllBlogs = async (req, res) => {
  try {
    const searchQuery = (req.query.q || "").trim();
    const filter = {};

    if (searchQuery) {
      filter.$or = [
        { title: { $regex: searchQuery, $options: "i" } },
        { content: { $regex: searchQuery, $options: "i" } },
      ];
    }

    const blogs = await Blog.find(filter)
      .populate("author", "username avatar fullname")
      .sort({ createdAt: -1 });

    return res.render("blog/index", {
      blogs,
      searchQuery,
      error: null,
    });
  } catch (err) {
    console.error("getAllBlogs error:", err);
    return res.render("blog/index", {
      blogs: [],
      searchQuery: "",
      error: "Failed to load blog posts. Please refresh.",
    });
  }
};

// ─── GET /blog/api/search (Live Search Suggestions) ──────────────────────
export const searchBlogsApi = async (req, res) => {
  try {
    const searchQuery = (req.query.q || "").trim();
    if (!searchQuery) {
      return res.json({ success: true, blogs: [] });
    }

    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const blogs = await Blog.find(
      {
        $or: [
          { title: { $regex: escaped, $options: "i" } },
          { content: { $regex: escaped, $options: "i" } },
        ],
      },
      "title coverImage createdAt author"
    )
      .populate("author", "username fullname avatar")
      .limit(6);

    return res.json({ success: true, blogs });
  } catch (err) {
    console.error("searchBlogsApi error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

// ─── GET /blog/new ────────────────────────────────────────────────────────
export const getNewBlog = (req, res) => {
  return res.render("blog/new", { error: null, formData: {} });
};

// ─── GET /blog/:id (Article Detail) ───────────────────────────────────────
export const getBlog = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "Article Not Found",
        message: "The requested blog post does not exist or has an invalid link.",
      });
    }

    const blog = await Blog.findById(id).populate("author", "username avatar fullname");

    if (!blog) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "Post Not Found",
        message: "This post may have been removed or deleted by the author.",
      });
    }

    const comments = await Comment.find({ blog: id })
      .populate("author", "username avatar fullname")
      .sort({ createdAt: -1 });

    const readingTime = calculateReadingTime(blog.content);

    return res.render("blog/detail", {
      blog,
      comments,
      readingTime,
    });
  } catch (err) {
    console.error("getBlog error:", err);
    return res.status(500).render("error", {
      statusCode: 500,
      title: "Error Loading Post",
      message: "An unexpected error occurred while loading this article.",
    });
  }
};

// ─── POST /blog/new ───────────────────────────────────────────────────────
export const createBlog = async (req, res) => {
  const { title, content } = req.body;
  const formData = { title: title || "", content: content || "" };

  try {
    if (!title || !content || title.trim() === "" || content.trim() === "") {
      return res.status(400).render("blog/new", {
        error: "Title and content are required.",
        formData,
      });
    }

    if (title.trim().length < 5) {
      return res.status(400).render("blog/new", {
        error: "Title must be at least 5 characters long.",
        formData,
      });
    }

    if (content.trim().length < 10) {
      return res.status(400).render("blog/new", {
        error: "Content must be at least 10 characters long.",
        formData,
      });
    }

    let coverImage = {
      url: "/images/uploads/default-cover.png",
      public_id: "default-cover",
    };

    if (req.file) {
      try {
        const uploadResult = await cloudinaryUpload(req.file.path, "blog/covers");
        if (uploadResult && uploadResult.secure_url) {
          coverImage = {
            url: uploadResult.secure_url,
            public_id: uploadResult.public_id,
          };
        }
      } catch (uploadErr) {
        console.error("Cover image upload failed:", uploadErr);
        // We gracefully continue or let the user know
      }
    }

    const newBlog = await Blog.create({
      title: title.trim(),
      content: content.trim(),
      coverImage,
      author: req.user._id,
    });

    return res.redirect(`/blog/${newBlog._id}`);
  } catch (err) {
    console.error("createBlog error:", err);
    return res.status(500).render("blog/new", {
      error: "Something went wrong while publishing. Please try again.",
      formData,
    });
  }
};

// ─── POST /blog/:id/delete ────────────────────────────────────────────────
export const deleteBlog = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.redirect("/blog");
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.redirect("/blog");
    }

    // Only the author can delete
    if (blog.author.toString() !== req.user._id.toString()) {
      return res.status(403).render("error", {
        statusCode: 403,
        title: "Access Denied",
        message: "You are not authorized to delete this post.",
      });
    }

    // Delete cover image from Cloudinary if custom
    if (blog.coverImage?.public_id && blog.coverImage.public_id !== "default-cover") {
      await cloudinaryDelete(blog.coverImage.public_id);
    }

    // Delete all associated comments
    await Comment.deleteMany({ blog: id });

    // Delete the blog
    await Blog.findByIdAndDelete(id);

    return res.redirect("/user/dashboard");
  } catch (err) {
    console.error("deleteBlog error:", err);
    return res.redirect("/blog");
  }
};

// ─── GET /blog/:id/edit ───────────────────────────────────────────────────
export const getEditBlog = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "Post Not Found",
        message: "Invalid blog ID.",
      });
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "Post Not Found",
        message: "The post you are trying to edit does not exist.",
      });
    }

    if (blog.author.toString() !== req.user._id.toString()) {
      return res.status(403).render("error", {
        statusCode: 403,
        title: "Access Denied",
        message: "You do not have permission to edit this post.",
      });
    }

    return res.render("blog/edit", { blog, error: null });
  } catch (err) {
    console.error("getEditBlog error:", err);
    return res.redirect("/blog");
  }
};

// ─── POST /blog/:id/edit ──────────────────────────────────────────────────
export const updateBlogPartial = async (req, res) => {
  const { id } = req.params;

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.redirect("/blog");
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).render("error", {
        statusCode: 404,
        title: "Post Not Found",
        message: "The post you are trying to update does not exist.",
      });
    }

    if (blog.author.toString() !== req.user._id.toString()) {
      return res.status(403).render("error", {
        statusCode: 403,
        title: "Access Denied",
        message: "You do not have permission to modify this post.",
      });
    }

    const { title, content } = req.body;
    const updates = {};

    if (title && title.trim() !== "") {
      if (title.trim().length < 5) {
        return res.status(400).render("blog/edit", {
          blog,
          error: "Title must be at least 5 characters long.",
        });
      }
      if (title.trim() !== blog.title) {
        updates.title = title.trim();
      }
    }

    if (content && content.trim() !== "" && content.trim() !== blog.content) {
      if (content.trim().length < 10) {
        return res.status(400).render("blog/edit", {
          blog,
          error: "Content must be at least 10 characters long.",
        });
      }
      updates.content = content.trim();
    }

    if (req.file) {
      if (blog.coverImage?.public_id && blog.coverImage.public_id !== "default-cover") {
        await cloudinaryDelete(blog.coverImage.public_id);
      }
      const result = await cloudinaryUpload(req.file.path, "blog/covers");
      if (result && result.secure_url) {
        updates.coverImage = { url: result.secure_url, public_id: result.public_id };
      }
    }

    if (Object.keys(updates).length > 0) {
      await Blog.findByIdAndUpdate(id, { $set: updates }, { runValidators: true });
    }

    return res.redirect(`/blog/${blog._id}`);
  } catch (err) {
    console.error("updateBlogPartial error:", err);
    const blog = await Blog.findById(id).catch(() => null);
    return res.status(500).render("blog/edit", {
      blog: blog || { _id: id, title: "", content: "" },
      error: "Something went wrong while saving changes.",
    });
  }
};

