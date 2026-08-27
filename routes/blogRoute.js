import express from "express";
import { auth } from "../middleware/auth.js";
import {
  createBlog,
  deleteBlog,
  getAllBlogs,
  getBlog,
  getNewBlog,
  getEditBlog,
  searchBlogsApi,
  updateBlogPartial,
} from "../controller/blog/blog.js";
import { upload } from "../services/multer.js";
import {
  addComment,
  deleteComment,
  toggleDislike,
  toggleLike,
} from "../controller/user/commentControoler.js";

const router = express.Router();

// Public routes (open to all readers)
router.get("/", getAllBlogs);
router.get("/api/search", searchBlogsApi);
router.get("/new", auth, getNewBlog);
router.get("/:id", getBlog);

// Protected blog actions (require auth)
router.post("/new", auth, upload.single("coverImage"), createBlog);
router.get("/:id/edit", auth, getEditBlog);
router.post("/:id/edit", auth, upload.single("coverImage"), updateBlogPartial);
router.post("/:id/delete", auth, deleteBlog);

// Protected interactions
router.post("/:id/like", auth, toggleLike);
router.post("/:id/dislike", auth, toggleDislike);
router.post("/:id/comment", auth, addComment);
router.post("/:id/comment/:commentId/delete", auth, deleteComment);

export default router;