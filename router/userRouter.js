import express from "express";

import {
    registerUser,
    loginUser,
    verifyEmailOTP,
    verifyLoginOTP,
    resendOTP,
} from "../controllers/userController.js";

// Import profile management functions.
import {
    getMyProfile,
    updateMyProfile,
} from "../controllers/profileController.js";

// Import authentication middleware.
import requireAuth from "../middleware/requireAuth.js";

// Create the user router.
const userRouter = express.Router();


// ==============================
// Authentication Routes
// ==============================

// Register a new account.
userRouter.post("/register", registerUser);

// Login using email and password.
userRouter.post("/login", loginUser);

// Verify email after registration.
userRouter.post("/verify-email", verifyEmailOTP);

// Verify OTP during login.
userRouter.post("/verify-login-otp", verifyLoginOTP);

// Resend email verification or login OTP.
userRouter.post("/resend-otp", resendOTP);


// ==============================
// User Profile Routes
// ==============================

// Get the profile of the logged-in user.
userRouter.get(
    "/profile",
    requireAuth,
    getMyProfile
);

// Update the profile of the logged-in user.
userRouter.put(
    "/profile",
    requireAuth,
    updateMyProfile
);


export default userRouter;