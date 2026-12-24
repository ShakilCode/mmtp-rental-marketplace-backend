// Import Express.
// Express allows us to create API routes and organise them
// using a separate router.
import express from "express";


// Import JWT authentication middleware.
// This middleware checks the JWT token sent by the frontend.
// If the token is valid, it attaches the decoded user information
// to req.user so that later middleware and controllers can use it.
import authorizeUser from "../middleware/jwtMiddleware.js";


// Import role-checking middleware.
// This checks whether the authenticated user's role
// is allowed to access a particular route.
import { authorizerole } from "../middleware/authorizeRoleMiddleware.js";


// Import product-related controller functions.
// These functions contain the actual product business logic.
import {
    addProduct,              // Creates a new product listing.
    getMyProducts,           // Retrieves products belonging to the logged-in lender.
    getMyProductById,        // Retrieves one product belonging to that lender.
    getPublicProducts,       // Retrieves publicly available products.
    getPublicProductById,    // Retrieves details of one public product.
    getPendingProducts,      // Retrieves products or updates waiting for admin review.
    getAdminProducts,        // Retrieves/searches/filters products for admins.
    getAdminProductById,     // Retrieves complete details of one product for admins.
    reviewProduct,           // Approves or rejects a product or proposed update.
    updateProduct,           // Allows a lender to submit product changes for review.
    adminUpdateProduct,      // Allows an admin to directly update a product.
    adminUpdateProductStatus,// Allows an admin to change a product's approval status.
    deleteMyProduct,         // Allows a lender to withdraw their own product.
    adminDeleteProduct,      // Allows an admin to soft-delete a product.
    adminRestoreProduct,     // Allows an admin to restore a deleted product.
} from "../controllers/productController.js";


// Import the image-upload controller.
// We rename its imported name to uploadImagesController
// so it is easy to distinguish it from the upload middleware.
//
// "as" gives the imported function a different local name.
// The original exported name remains uploadProductImages.
import {
    uploadProductImages as uploadImagesController
} from "../controllers/imageUploadController.js";


// Import the image-upload middleware.
// We rename this import to uploadMiddleware.
//
// This middleware receives uploaded files using Multer,
// checks upload errors and prepares the files for the controller.
import {
    uploadProductImages as uploadMiddleware
} from "../middleware/uploadMiddleware.js";


// Create a separate Express router for product-related endpoints.
// The main server will import this router and mount it
// under a base path such as /api/products.
const productRouter = express.Router();


// ======================================================
// PUBLIC ROUTES
// These routes allow users to browse publicly available products.
// They do not directly include authentication or role middleware.
// ======================================================


// GET /public
// Retrieves the public product list.
// The controller handles search, filtering and pagination.
productRouter.get(
    "/public",
    getPublicProducts
);


// GET /public/:id
// Retrieves the details of one public product.
// ":id" is a dynamic URL parameter containing the product ID.
productRouter.get(
    "/public/:id",
    getPublicProductById
);


// ======================================================
// LENDER ROUTES
// These routes allow authenticated lenders to manage their products.
// ======================================================


// POST /upload-images
// Uploads product images to Supabase Storage.
//
// Step 1: authorizeUser verifies the JWT.
// Step 2: authorizerole checks that the user is a lender.
// Step 3: uploadMiddleware receives and validates the uploaded files.
// Step 4: uploadImagesController uploads the validated files to Supabase
//         and returns their public URLs.
productRouter.post(
    "/upload-images",
    authorizeUser,
    authorizerole("lender"),
    uploadMiddleware,
    uploadImagesController
);


// POST /add
// Creates a new product listing.
//
// Step 1: Verify the JWT.
// Step 2: Check that the user is a lender.
// Step 3: Run addProduct to validate and save the product.
productRouter.post(
    "/add",
    authorizeUser,
    authorizerole("lender"),
    addProduct
);


// GET /my
// Retrieves all products belonging to the logged-in lender.
//
// The controller uses the authenticated user's ID
// to find only that lender's products.
productRouter.get(
    "/my",
    authorizeUser,
    authorizerole("lender"),
    getMyProducts
);


// GET /my/:id
// Retrieves one product belonging to the logged-in lender.
//
// The controller checks the product ID and ownership
// before returning the product details.
productRouter.get(
    "/my/:id",
    authorizeUser,
    authorizerole("lender"),
    getMyProductById
);


// PATCH /:id/update
// Allows a lender to submit changes to an existing product.
//
// The controller handles the update rules.
// For an approved product, proposed changes are saved
// as pending changes until an admin reviews them.
productRouter.patch(
    "/:id/update",
    authorizeUser,
    authorizerole("lender"),
    updateProduct
);


// DELETE /:id
// Allows a lender to withdraw their own product listing.
//
// The controller checks ownership and performs a soft delete.
// This means the product is marked as deleted instead of
// being permanently removed from MongoDB.
productRouter.delete(
    "/:id",
    authorizeUser,
    authorizerole("lender"),
    deleteMyProduct
);


// ======================================================
// ADMIN ROUTES
// These routes allow authenticated administrators
// to manage and moderate product listings.
// ======================================================


// GET /admin/pending
// Retrieves new products waiting for initial approval
// and changes to existing products waiting for review.
productRouter.get(
    "/admin/pending",
    authorizeUser,
    authorizerole("admin"),
    getPendingProducts
);


// GET /admin/all
// Retrieves products for the admin dashboard.
// The controller supports searching, filtering and pagination.
productRouter.get(
    "/admin/all",
    authorizeUser,
    authorizerole("admin"),
    getAdminProducts
);


// GET /admin/:id
// Retrieves complete details of one product for an admin.
// The controller can also return moderation and deletion information.
productRouter.get(
    "/admin/:id",
    authorizeUser,
    authorizerole("admin"),
    getAdminProductById
);


// PATCH /admin/:id/review
// Allows an admin to approve or reject a new product
// or an update submitted by a lender.
productRouter.patch(
    "/admin/:id/review",
    authorizeUser,
    authorizerole("admin"),
    reviewProduct
);


// PATCH /admin/:id/update
// Allows an admin to directly change product information.
// Unlike a lender's proposed changes, this admin update
// does not wait for another admin review.
productRouter.patch(
    "/admin/:id/update",
    authorizeUser,
    authorizerole("admin"),
    adminUpdateProduct
);


// PATCH /admin/:id/status
// Allows an admin to change a product's approval status,
// such as approving, rejecting or suspending it.
productRouter.patch(
    "/admin/:id/status",
    authorizeUser,
    authorizerole("admin"),
    adminUpdateProductStatus
);


// DELETE /admin/:id
// Allows an admin to soft-delete a product.
// The controller records deletion information instead
// of permanently removing the database document.
productRouter.delete(
    "/admin/:id",
    authorizeUser,
    authorizerole("admin"),
    adminDeleteProduct
);


// PATCH /admin/:id/restore
// Allows an admin to restore a previously deleted product.
// The controller updates the deletion information
// and determines whether the product can become available again.
productRouter.patch(
    "/admin/:id/restore",
    authorizeUser,
    authorizerole("admin"),
    adminRestoreProduct
);


// Export the router.
// The main server file can import productRouter
// and connect it to the Express application.
export default productRouter;