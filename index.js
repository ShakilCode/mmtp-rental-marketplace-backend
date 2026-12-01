import express from "express";
import dotenv from "dotenv";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import cors from "cors";

import userRouter from "./router/userRouter.js";
import productRouter from "./router/productRouter.js";
import rentalRouter from "./router/rentalRouter.js";

import authorizeUser from "./middleware/jwtMiddleware.js";

// Load environment variables.
dotenv.config();

// MongoDB connection string.
const mongoURI = process.env.MONGO_URI;

// Create Express application.
const app = express();

// ======================================================
// MIDDLEWARE
// ======================================================

// Parse JSON request bodies.
app.use(express.json());

// Parse cookies.
app.use(cookieParser());

// Allow frontend requests.
app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
    })
);

// Optional JWT authentication.
// Public endpoints can still be accessed without a token.
app.use(authorizeUser);

// ======================================================
// ROUTES
// ======================================================

// Authentication and user routes.
app.use("/api/users", userRouter);

// Product routes.
// Guests can access public product routes.
app.use("/api/products", productRouter);

// Rental routes.
// Every protected rental route requires authentication.
app.use("/api/rentals", rentalRouter);

// ======================================================
// DATABASE CONNECTION
// ======================================================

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

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});