/*
========================================================
MMTP BACKEND - MAIN SERVER FILE (index.js)
========================================================

This is the main entry point of our backend application.

It connects:
1. Express - handles incoming HTTP requests.
2. MongoDB - stores our application data.
3. Middleware - processes incoming requests.
4. Routers - directs requests to the correct controllers.
5. JWT middleware - identifies authenticated users.
6. CORS and cookies - support communication with the frontend.

When we run this file, the backend server starts.
*/


// Import Express.
// Express helps us create the backend server and API routes.
import express from "express";


// Import dotenv.
// dotenv reads environment variables from our .env file.
// This allows us to keep sensitive values outside our source code.
import dotenv from "dotenv";


// Import Mongoose.
// Mongoose helps our Node.js application communicate with MongoDB.
// We use it to connect to MongoDB Atlas and work with our models.
import mongoose from "mongoose";


// Import cookie-parser.
// This middleware reads cookies sent by the browser
// and makes them available through req.cookies.
import cookieParser from "cookie-parser";


// Import CORS.
// CORS controls which frontend origins are allowed
// to communicate with our backend through a browser.
import cors from "cors";


// Import our application routers.
// Each router contains endpoints for a particular section of MMTP.

// Handles registration, login, OTP and user profile routes.
import userRouter from "./router/userRouter.js";

// Handles public products, lender products and admin product routes.
import productRouter from "./router/productRouter.js";

// Handles rental request, rental history, rental details and cancellation routes.
import rentalRouter from "./router/rentalRouter.js";


// Import JWT authentication middleware.
// This checks the JWT token on incoming requests.
// If a valid token is found, it attaches the decoded user
// information to req.user.
import authorizeUser from "./middleware/jwtMiddleware.js";


// ======================================================
// LOAD ENVIRONMENT VARIABLES
// ======================================================


// Load environment variables from the .env file.
// After this runs, values can be accessed using process.env.
dotenv.config();


// Read the MongoDB connection string from the environment.
// We keep the actual connection string in .env instead of
// writing sensitive database credentials directly in this file.
const mongoURI = process.env.MONGO_URI;


// ======================================================
// CREATE EXPRESS APPLICATION
// ======================================================


// Create the main Express application.
// The app variable represents our backend server application.
// We use app to register middleware, routes and start the server.
const app = express();


// ======================================================
// MIDDLEWARE
// ======================================================


// 1. JSON BODY PARSER
// Read JSON data sent by the frontend in the request body.
// After parsing, we can access that data using req.body.
//
// Example:
// Frontend sends { "email": "example@gmail.com" }
// Backend can access req.body.email.
app.use(express.json());


// 2. COOKIE PARSER
// Read cookies sent by the browser.
// After this middleware runs, cookies can be accessed
// using req.cookies.
//
// This is important for MMTP's trusted-device login system.
app.use(cookieParser());


// 3. CORS CONFIGURATION
// Allow the configured frontend origin to communicate with this backend.
//
// origin:
// Only the frontend URL stored in CLIENT_URL is allowed.
//
// credentials:
// Allows browser requests to include credentials such as cookies.
app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
    })
);


// 4. OPTIONAL JWT AUTHENTICATION
// Run JWT authentication middleware for incoming requests.
//
// If the request contains a valid token:
// The decoded user information is attached to req.user.
//
// If no token is provided:
// The middleware allows the request to continue.
//
// This supports both:
// - Public users who browse without logging in.
// - Logged-in users who access protected resources.
//
// Protected routes must still use authentication/role checks.
app.use(authorizeUser);


// ======================================================
// ROUTES
// ======================================================


// USER ROUTES
// All routes inside userRouter will start with /api/users.
//
// Example:
// /api/users/register
// /api/users/login
// /api/users/profile
app.use("/api/users", userRouter);


// PRODUCT ROUTES
// All routes inside productRouter will start with /api/products.
//
// Example:
// /api/products/public
// /api/products/add
// /api/products/my
//
// Guests can access the public product routes.
// Lender and admin routes have their own middleware checks.
app.use("/api/products", productRouter);


// RENTAL ROUTES
// All routes inside rentalRouter will start with /api/rentals.
//
// Example:
// /api/rentals/request
// /api/rentals/my
// /api/rentals/MMTP-R-ABC12345
//
// Protected rental routes use authentication and role checks.
app.use("/api/rentals", rentalRouter);


// ======================================================
// DATABASE CONNECTION
// ======================================================


// Connect our backend application to MongoDB Atlas.
//
// mongoose.connect() uses the connection string stored in mongoURI.
//
// .then() runs when the database connection succeeds.
//
// .catch() runs when the connection attempt fails.
//
// The backend will print a success or error message
// depending on the result of the connection attempt.
mongoose
    .connect(mongoURI)
    .then(() => {
        console.log("Connected to MongoDB Atlas successfully.");
    })
    .catch((error) => {
        console.error(
            "MongoDB connection error:",
            error.message
        );
    });


// ======================================================
// SERVER
// ======================================================


// Get the port number from the environment variables.
//
// If PORT is not available in .env,
// use 3000 as the default port.
const PORT = process.env.PORT || 3000;


// Start the Express server and make it listen for incoming requests.
//
// PORT tells the server which port to listen on.
//
// The callback function runs after the server starts successfully.
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});