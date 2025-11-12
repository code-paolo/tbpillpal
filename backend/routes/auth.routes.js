const { Router } = require("express");
const {
  login,
  refresh,
  logout,
  checkToken,
} = require("../controllers/auth.controller");
const { verifyToken } = require("../middleware/auth.middleware");

const router = Router();

// Auth routes
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", verifyToken, logout);
router.get("/check", checkToken);

module.exports = router;
