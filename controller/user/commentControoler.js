import mongoose from "mongoose";
import { Comment } from "../../models/comment.js";
import { Blog } from "../../models/blog.js";

// ─── POST /blog/:id/comment ───────────────────────────────────────────────
export const addComment = async (req, res) => {
  try {
    const { content } = req.body;
    const blogId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(blogId)) {
      return res.redirect("/blog");
    }

    if (!content || content.trim() === "") {
      return res.redirect(`/blog/${blogId}#comments`);
    }

    // Verify blog exists
    const blog = await Blog.findById(blogId);
    if (!blog) {
      return res.redirect("/blog");
    }

    await Comment.create({
      author: req.user._id,
      content: content.trim().substring(0, 1000),
      blog: blogId,
    });

    return res.redirect(`/blog/${blogId}#comments`);
  } catch (err) {
    console.error("addComment error:", err);
    return res.redirect(`/blog/${req.params.id}#comments`);
  }
};

// ─── POST /blog/:id/comment/:commentId/delete ─────────────────────────────
export const deleteComment = async (req, res) => {
  try {
    const { id, commentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(commentId)) {
      return res.redirect(`/blog/${id}#comments`);
    }

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.redirect(`/blog/${id}#comments`);
    }

    // Only comment author or blog owner can delete
    const blog = await Blog.findById(id);
    const isCommentAuthor = comment.author.toString() === req.user._id.toString();
    const isBlogAuthor = blog && blog.author.toString() === req.user._id.toString();

    if (!isCommentAuthor && !isBlogAuthor) {
      return res.redirect(`/blog/${id}#comments`);
    }

    await Comment.findByIdAndDelete(commentId);
    return res.redirect(`/blog/${id}#comments`);
  } catch (err) {
    console.error("deleteComment error:", err);
    return res.redirect(`/blog/${req.params.id}#comments`);
  }
};

// ─── POST /blog/:id/like ──────────────────────────────────────────────────
export const toggleLike = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid blog ID." });
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found." });
    }

    const userId = req.user._id.toString();
    const likeIndex = blog.likes.findIndex((uid) => uid.toString() === userId);
    const dislikeIndex = blog.dislikes.findIndex((uid) => uid.toString() === userId);

    if (likeIndex === -1) {
      blog.likes.push(req.user._id); // add like
      if (dislikeIndex !== -1) {
        blog.dislikes.splice(dislikeIndex, 1); // remove dislike
      }
    } else {
      blog.likes.splice(likeIndex, 1); // toggle like off
    }

    await blog.save();

    return res.json({
      success: true,
      likes: blog.likes.length,
      dislikes: blog.dislikes.length,
      liked: likeIndex === -1,
      disliked: false,
    });
  } catch (err) {
    console.error("toggleLike error:", err);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

// ─── POST /blog/:id/dislike ───────────────────────────────────────────────
export const toggleDislike = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid blog ID." });
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).json({ success: false, message: "Blog not found." });
    }

    const userId = req.user._id.toString();
    const dislikeIndex = blog.dislikes.findIndex((uid) => uid.toString() === userId);
    const likeIndex = blog.likes.findIndex((uid) => uid.toString() === userId);

    if (dislikeIndex === -1) {
      blog.dislikes.push(req.user._id); // add dislike
      if (likeIndex !== -1) {
        blog.likes.splice(likeIndex, 1); // remove like
      }
    } else {
      blog.dislikes.splice(dislikeIndex, 1); // toggle dislike off
    }

    await blog.save();

    return res.json({
      success: true,
      likes: blog.likes.length,
      dislikes: blog.dislikes.length,
      liked: false,
      disliked: dislikeIndex === -1,
    });
  } catch (err) {
    console.error("toggleDislike error:", err);
    return res.status(500).json({ success: false, message: "Internal server error." });
  }
};

