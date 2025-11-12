const jose = require("jose");
const { JWT_SECRET } = require("../config/jwt.config");

const verifyToken = async (req, res, next) => {
  try {
    const token =
      req.cookies.token ||
      (req.headers.authorization && req.headers.authorization.split(" ")[1]);

    if (!token) {
      return res.status(401).json({ message: "No token provided" });
    }

    const { payload } = await jose.jwtVerify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (error) {
    res.clearCookie("token", { httpOnly: true, secure: true });
    return res.status(401).json({ message: "Invalid token" });
  }
};

module.exports = {
  verifyToken,
};
