import { getUser } from "../services/auth.js";

// Global middleware: Populates res.locals.user and req.user if a valid token exists, without forcing redirect
export const setUserContext = (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    res.locals.user = null;
    req.user = null;
    return next();
  }

  const user = getUser(token);
  if (!user) {
    res.locals.user = null;
    req.user = null;
    return next();
  }

  req.user = user;
  res.locals.user = user;
  next();
};

// Route-level middleware: Requires authentication, redirects to signin if not authenticated
export const auth = (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    return res.redirect("/signin");
  }

  const user = getUser(token);
  if (!user) {
    res.clearCookie("token");
    return res.redirect("/signin");
  }

  req.user = user;
  res.locals.user = user;
  next();
};