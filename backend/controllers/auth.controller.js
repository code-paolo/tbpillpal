const jose = require("jose");
const {
  JWT_SECRET,
  JWT_EXPIRES_IN,
  REFRESH_TOKEN_EXPIRES_IN,
} = require("../config/jwt.config");

// Hybrid auth approach: Direct with Firebase Auth data
const login = async (req, res) => {
  try {
    const { email, uid, userType, firstName, middleName, lastName, suffix } =
      req.body;

    // Verify the required data is provided
    if (!email || !uid) {
      return res
        .status(400)
        .json({ message: "Missing required authentication data" });
    }

    // Simplified validation - trust the Firebase auth that happened on frontend
    // We're removing firebase-admin dependency as requested

    // Create tokens with user info
    const token = await new jose.SignJWT({
      email,
      uid,
      user_type: userType,
      name: `${firstName || ""} ${middleName ? middleName + " " : ""}${
        lastName || ""
      } ${suffix || ""}`.trim(),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(JWT_EXPIRES_IN)
      .sign(JWT_SECRET);

    const refreshToken = await new jose.SignJWT({
      email,
      uid,
      user_type: userType,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(REFRESH_TOKEN_EXPIRES_IN)
      .sign(JWT_SECRET);

    // Set cookies
    res.cookie("token", token, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
    });
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
    });

    // Return token and user info in response
    return res.json({
      token,
      uid,
      user_type: userType,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Login failed" });
  }
};

// Refresh token endpoint
const refresh = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ message: "No refresh token" });
    }

    const { payload } = await jose.jwtVerify(refreshToken, JWT_SECRET);

    const newToken = await new jose.SignJWT(payload)
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(JWT_EXPIRES_IN)
      .sign(JWT_SECRET);

    res.cookie("token", newToken, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
    });

    return res.json({ token: newToken });
  } catch (error) {
    return res.status(401).json({ message: "Invalid refresh token" });
  }
};

// Logout endpoint
const logout = async (req, res) => {
  res.clearCookie("token", { httpOnly: true, secure: true, sameSite: "none" });
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: true,
    sameSite: "none",
  });
  return res.json({ message: "Logged out successfully" });
};

// Token verification endpoint

// Get token info endpoint
const checkToken = async (req, res) => {
  try {
    const token =
      req.cookies.token ||
      (req.headers.authorization && req.headers.authorization.split(" ")[1]);

    if (!token) {
      return res.status(401).json({ message: "No token provided" });
    }

    const { payload } = await jose.jwtVerify(token, JWT_SECRET);

    // Return essential user info from token
    return res.json({
      uid: payload.uid,
      email: payload.email,
      user_type: payload.user_type,
      first_name: payload.first_name || null,
      middle_name: payload.middle_name || null,
      last_name: payload.last_name || null,
      suffix: payload.suffix || null,
    });
  } catch (error) {
    res.clearCookie("token", {
      httpOnly: true,
      secure: true,
      sameSite: "none",
    });
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: true,
      sameSite: "none",
    });
    return res.status(401).json({ message: "Invalid token" });
  }
};

module.exports = {
  login,
  refresh,
  logout,
  checkToken,
};
