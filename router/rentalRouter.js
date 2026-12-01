import express from "express";

import requireAuth from "../middleware/requireAuth.js";
import { authorizerole } from "../middleware/authorizeRoleMiddleware.js";

import {
    createRentalRequest,
    getMyRentals,
    getRentalDetails,
    cancelRentalRequest,
} from "../controllers/rentalController.js";

// Create rental router.
const rentalRouter = express.Router();

// ======================================================
// RENTER ROUTES
// ======================================================

// Create a rental request.
// Only authenticated renters can request products.
rentalRouter.post(
    "/request",
    requireAuth,
    authorizerole("renter"),
    createRentalRequest
);

// Retrieve the logged-in renter's rental history.
rentalRouter.get(
    "/my",
    requireAuth,
    authorizerole("renter"),
    getMyRentals
);

// Retrieve rental details.
// Controller verifies renter/lender/admin access.
rentalRouter.get(
    "/:rentalId",
    requireAuth,
    getRentalDetails
);

// Cancel a pending rental request.
// Only authenticated renters can cancel their requests.
rentalRouter.patch(
    "/:rentalId/cancel",
    requireAuth,
    authorizerole("renter"),
    cancelRentalRequest
);

// Export router.
export default rentalRouter;