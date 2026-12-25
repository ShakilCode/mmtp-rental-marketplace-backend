// Import the Express package.
// Express helps us create our backend server and API routes.
import express from "express";


// Import authentication-related controller functions
// from the userController.js file.
import {
    registerUser,       // Handles new user registration.
    loginUser,          // Handles login using email and password.
    verifyEmailOTP,     // Checks the OTP sent during email verification.
    verifyLoginOTP,     // Checks the OTP sent during login.
    resendOTP,          // Sends another email verification or login OTP.
} from "../controllers/userController.js";


// Import profile-related controller functions
// from the profileController.js file.
import {
    getMyProfile,       // Retrieves the logged-in user's profile.
    updateMyProfile,    // Updates the logged-in user's profile.
} from "../controllers/profileController.js";


// Import authentication middleware.
// This checks whether a logged-in user's information
// is available on the request before accessing protected routes.
import requireAuth from "../middleware/requireAuth.js";


// Create a separate Express router.
// We use this router to organise all user-related API endpoints.
const userRouter = express.Router();


// ==============================
// Authentication Routes
// ==============================


// POST /register
// Handles the registration request.
// When the frontend sends a POST request to this route,
// Express calls the registerUser controller.
userRouter.post("/register", registerUser);


// POST /login
// Handles the login request using email and password.
// Express sends the request to the loginUser controller.
userRouter.post("/login", loginUser);


// POST /verify-email
// Handles the OTP submitted after registration.
// The verifyEmailOTP controller checks the submitted OTP
// and verifies the user's email if the OTP is correct.
userRouter.post("/verify-email", verifyEmailOTP);


// POST /verify-login-otp
// Handles the OTP submitted during login.
// The verifyLoginOTP controller checks the login OTP
// before completing the login process.
userRouter.post("/verify-login-otp", verifyLoginOTP);


// POST /resend-otp
// Allows the frontend to request another OTP.
// The resendOTP controller decides whether to send
// an email verification OTP or a login OTP.
userRouter.post("/resend-otp", resendOTP);


// ==============================
// User Profile Routes
// ==============================


// GET /profile
// Retrieves the profile of the currently logged-in user.
//
// requireAuth runs first.
// If the user is not authenticated, the request is rejected.
//
// If authentication succeeds, Express continues to getMyProfile,
// which retrieves the user's profile from MongoDB.
userRouter.get(
    "/profile",
    requireAuth,
    getMyProfile
);


// PUT /profile
// Updates the profile of the currently logged-in user.
//
// requireAuth runs first to ensure that the request
// has an authenticated user.
//
// If authentication succeeds, updateMyProfile runs
// and saves the permitted profile changes to MongoDB.
userRouter.put(
    "/profile",
    requireAuth,
    updateMyProfile
);


// Export the router so that the main server file
// can import it and connect it to the Express application.
export default userRouter;