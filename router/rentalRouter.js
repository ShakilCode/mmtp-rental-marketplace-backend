import express from "express";

// Import middleware that checks whether an authenticated
// user is available on the request.
import requireAuth from "../middleware/requireAuth.js";

// Import role-checking middleware.
// It checks whether the logged-in user's role is allowed
// to access a particular route.
import { authorizerole } from "../middleware/authorizeRoleMiddleware.js";

// Import the rental controller functions.
// These functions contain the actual rental-related logic.
import {
    createRentalRequest,  // Creates a new rental request.
    getMyRentals,         // Retrieves the logged-in renter's rentals.
    getRentalDetails,     // Retrieves details of one rental.
    cancelRentalRequest,  // Cancels a pending rental request.
} from "../controllers/rentalController.js";


// Create a separate Express router for rental-related endpoints.
// We will export this router and connect it to the main Express app.
const rentalRouter = express.Router();


// ======================================================
// RENTER ROUTES
// These endpoints are used for renter-related rental actions.
// ======================================================


// POST /request
// Creates a new rental request.
//
// Step 1: requireAuth checks that an authenticated user exists.
// Step 2: authorizerole("renter") checks that the user's role is renter.
// Step 3: createRentalRequest performs the actual booking logic.
//
// If either middleware rejects the request,
// the controller will not run.
rentalRouter.post(
    "/request",
    requireAuth,
    authorizerole("renter"),
    createRentalRequest
);


// GET /my
// Retrieves the rental history belonging to the logged-in renter.
//
// Step 1: Check that the user is authenticated.
// Step 2: Check that the user's role is renter.
// Step 3: Retrieve that renter's rental records.
rentalRouter.get(
    "/my",
    requireAuth,
    authorizerole("renter"),
    getMyRentals
);


// GET /:rentalId
// Retrieves the details of one rental.
//
// ":rentalId" is a dynamic route parameter.
// For example, the URL might contain:
// /MMTP-R-ABC12345
//
// Step 1: Check that the user is authenticated.
// Step 2: getRentalDetails finds the requested rental.
// Step 3: The controller checks whether the user is
//         the renter, lender, or an admin who can view it.
rentalRouter.get(
    "/:rentalId",
    requireAuth,
    getRentalDetails
);


// PATCH /:rentalId/cancel
// Cancels a pending rental request.
//
// Step 1: Check that the user is authenticated.
// Step 2: Check that the user's role is renter.
// Step 3: The controller checks ownership and whether
//         the rental is still in the pending status.
// Step 4: If the checks pass, the controller cancels it.
rentalRouter.patch(
    "/:rentalId/cancel",
    requireAuth,
    authorizerole("renter"),
    cancelRentalRequest
);


// Export the rental router.
// The main server file can import it and mount it
// under a base path such as /api/rentals.
export default rentalRouter;