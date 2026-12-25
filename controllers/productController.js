// Import Mongoose.
// Mongoose helps Node.js communicate with MongoDB and work with MongoDB documents.
import mongoose from "mongoose";

// Import randomBytes from Node.js's built-in crypto module.
// We use it to generate random product reference numbers.
import { randomBytes } from "crypto";

// Import the Product model.
// We use this model to create, find, update, and delete product documents.
import Product from "../models/productModel.js";

// Import the User model.
// We use this model to find lenders, product owners, and user account information.
import User from "../models/userModel.js";


// ======================================================
// CONSTANTS
// ======================================================

// These are the product conditions that MMTP accepts.
// A lender cannot submit an arbitrary condition such as "excellent++".
const VALID_CONDITIONS = [
    "new",
    "like new",
    "good",
    "used",
];

// These are the statuses an admin can assign through the
// admin status-update function.
const VALID_STATUSES = [
    "approved",
    "rejected",
    "suspended",
];

// These are the fields a lender or admin is allowed to edit.
// This list is important because we must not allow a user to
// change protected fields such as owner, productId, or approvalStatus.
const EDITABLE_FIELDS = [
    "title",
    "description",
    "altNames",
    "category",
    "pricePerDay",
    "pricePerHour",
    "oldPrice",
    "deposit",
    "availability",
    "location",
    "images",
    "isAvailable",
    "condition",
];


// ======================================================
// HELPER FUNCTIONS
// ======================================================

// Return the user's ID.
// Depending on where the user object came from, the ID may be
// stored as "id" or "_id". The optional chaining operator (?.)
// prevents an error if user is null or undefined.
function getUserId(user) {
    return user?.id || user?._id;
}

// Escape special regular-expression characters in a search string.
// This ensures that user input is treated as normal text rather
// than as regular-expression instructions.
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Make a deep copy of a value.
// JSON.stringify converts the value into JSON text.
// JSON.parse converts that text back into a new JavaScript value.
// This is useful when saving a separate copy of proposed changes
// in the product's moderation history.
function cloneData(value) {
    // Do not try to JSON-copy null or undefined.
    if (value === null || value === undefined) {
        return null;
    }

    return JSON.parse(JSON.stringify(value));
}

// Generate a unique public product reference.
// Example: MMTP-A1B2C3D4
// randomBytes(4) creates 4 random bytes.
// Hexadecimal representation turns those bytes into 8 characters.
// The loop checks MongoDB to avoid using an existing product ID.
async function generateProductId() {
    let productId;

    do {
        productId = `MMTP-${randomBytes(4)
            .toString("hex")
            .toUpperCase()}`;

    } while (await Product.exists({ productId }));

    return productId;
}

// Add an entry to the product's moderation history.
// This creates an audit record showing what happened to the product.
function addHistory(
    product,                 // The product document being changed.
    action,                  // What happened, e.g. product-approved.
    actor,                   // The user/admin who performed the action.
    note = "",               // Optional explanation or note.
    fromStatus = null,       // Status before the action.
    toStatus = null,         // Status after the action.
    changes = null,          // Product fields that were changed.
    rejectionReason = ""     // Reason if a proposal was rejected.
) {
    // Add a new object to the product's moderationHistory array.
    product.moderationHistory.push({
        action,
        actor,
        note,
        fromStatus,
        toStatus,
        changes: cloneData(changes),
        rejectionReason,
        at: new Date(),       // Record the current date and time.
    });
}

// Convert an incoming date value into a JavaScript Date.
// Returns { value: null } when no date was supplied.
// Returns { error: ... } when the supplied date is invalid.
// Otherwise returns { value: date }.
function validateDate(value, fieldName) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return { value: null };
    }

    // Convert the supplied value into a Date object.
    const date = new Date(value);

    // getTime() returns NaN when the date is invalid.
    if (Number.isNaN(date.getTime())) {
        return {
            error: `${fieldName} is invalid`,
        };
    }

    return { value: date };
}


// ======================================================
// PRODUCT VALIDATION
// ======================================================

// Validate product information received from the frontend.
//
// body = the incoming request body.
// partial = false means this is a new product, so required fields
// must be present.
// partial = true means this is an update, so the user may send
// only the fields they want to change.
//
// The function returns:
// data   = cleaned and approved fields.
// errors = validation problems found in the request.
function validateProductData(body, partial = false) {
    const data = {};
    const errors = [];

    // The request body must be a normal object.
    // Arrays and null are not valid product data objects.
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        return {
            data,
            errors: ["Invalid request body"],
        };
    }

    // New products must contain these required fields.
    // Updates do not need to contain every required field.
    if (!partial) {
        for (const field of [
            "title",
            "description",
            "category",
            "pricePerDay",
        ]) {
            // Check whether a required value is missing or empty.
            if (
                body[field] === undefined ||
                body[field] === null ||
                body[field] === ""
            ) {
                errors.push(`${field} is required`);
            }
        }

        // A product must have a city in its location.
        if (!body.location?.city) {
            errors.push("location.city is required");
        }
    }

    // Validate text fields.
    for (const field of [
        "title",
        "description",
        "category",
    ]) {
        // If the user did not submit this field, skip it.
        if (!(field in body)) continue;

        // The field must be a non-empty string.
        if (
            typeof body[field] !== "string" ||
            !body[field].trim()
        ) {
            errors.push(
                `${field} must be a valid string`
            );
            continue;
        }

        // Store the trimmed value, not the original value.
        data[field] = body[field].trim();
    }

    // Set maximum allowed lengths for text fields.
    if (data.title?.length > 150) {
        errors.push(
            "Title cannot exceed 150 characters"
        );
    }

    if (data.description?.length > 5000) {
        errors.push(
            "Description cannot exceed 5000 characters"
        );
    }

    if (data.category?.length > 100) {
        errors.push(
            "Category cannot exceed 100 characters"
        );
    }

    // Validate all price-related fields.
    for (const field of [
        "pricePerDay",
        "pricePerHour",
        "oldPrice",
        "deposit",
    ]) {
        // Skip a price field if it was not submitted.
        if (!(field in body)) continue;

        const value = body[field];

        // Hourly price and old price are allowed to be null.
        // Null means that the optional value is not set.
        if (
            value === null &&
            ["pricePerHour", "oldPrice"].includes(field)
        ) {
            data[field] = null;
            continue;
        }

        // Reject empty strings, non-numbers, and negative values.
        if (
            value === "" ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0
        ) {
            errors.push(
                `${field} must be a non-negative number`
            );
            continue;
        }

        // Convert valid numeric input into a JavaScript Number.
        data[field] = Number(value);
    }

    // The daily rental price must be greater than zero.
    if (
        "pricePerDay" in data &&
        data.pricePerDay <= 0
    ) {
        errors.push(
            "pricePerDay must be greater than zero"
        );
    }

    // Validate alternative product names.
    if ("altNames" in body) {
        // altNames must be an array containing only strings.
        if (
            !Array.isArray(body.altNames) ||
            !body.altNames.every(
                name => typeof name === "string"
            )
        ) {
            errors.push(
                "altNames must be an array of strings"
            );
        } else {
            // Trim each name, remove empty names, and keep at most 20.
            data.altNames = body.altNames
                .map(name => name.trim())
                .filter(Boolean)
                .slice(0, 20);
        }
    }

    // Validate product images.
    if ("images" in body) {
        if (
            !Array.isArray(body.images) ||
            body.images.length > 10 ||
            !body.images.every(
                image =>
                    typeof image === "string" &&
                    image.trim() &&
                    (
                        image.trim().startsWith("/images/") ||
                        image.trim().startsWith("https://")
                    )
            )
        ) {
            errors.push(
                "Images must be valid HTTPS URLs or local image paths, with a maximum of 10 images"
            );
        } else {
            // Store trimmed image paths/URLs.
            data.images = body.images
                .map(image => image.trim());
        }
    }

    // Validate the product's availability date range.
    if ("availability" in body) {
        const availability = body.availability;

        // Availability must be an object, not null or an array.
        if (
            !availability ||
            typeof availability !== "object" ||
            Array.isArray(availability)
        ) {
            errors.push(
                "Invalid availability object"
            );
        } else {
            // Validate the start date.
            const start = validateDate(
                availability.startDate,
                "Availability start date"
            );

            // Validate the end date.
            const end = validateDate(
                availability.endDate,
                "Availability end date"
            );

            // Add date errors to the main errors array.
            if (start.error) errors.push(start.error);
            if (end.error) errors.push(end.error);

            // If both dates exist, the end must not be before the start.
            if (
                start.value &&
                end.value &&
                start.value > end.value
            ) {
                errors.push(
                    "Availability end date must be after start date"
                );
            }

            // Save the availability only when both dates are valid.
            if (!start.error && !end.error) {
                data.availability = {
                    startDate: start.value,
                    endDate: end.value,
                };
            }
        }
    }

    // Validate the product's location.
    if ("location" in body) {
        const location = body.location;

        // Location must be an object and must contain a non-empty city.
        if (
            !location ||
            typeof location !== "object" ||
            Array.isArray(location) ||
            typeof location.city !== "string" ||
            !location.city.trim()
        ) {
            errors.push(
                "A valid location.city is required"
            );
        } else {
            // Build a clean location object using only supported fields.
            data.location = {
                city: location.city.trim(),

                district:
                    typeof location.district === "string"
                        ? location.district.trim()
                        : "",

                country:
                    typeof location.country === "string" &&
                    location.country.trim()
                        ? location.country.trim()
                        : "Sri Lanka",
            };
        }
    }

    // Validate whether the product is available for rental.
    if ("isAvailable" in body) {
        // This field must be true or false, not "true" or "false".
        if (
            typeof body.isAvailable !== "boolean"
        ) {
            errors.push(
                "isAvailable must be a boolean"
            );
        } else {
            data.isAvailable = body.isAvailable;
        }
    }

    // Validate the product condition against our allowed list.
    if ("condition" in body) {
        if (
            !VALID_CONDITIONS.includes(body.condition)
        ) {
            errors.push(
                "Invalid product condition"
            );
        } else {
            data.condition = body.condition;
        }
    }

    // Check every submitted field against the allowed editing list.
    // This prevents users from submitting protected fields such as
    // owner, productId, approvalStatus, or moderationHistory.
    for (const field of Object.keys(body)) {
        if (!EDITABLE_FIELDS.includes(field)) {
            errors.push(
                `Field '${field}' is not allowed`
            );
        }
    }

    // Return both the cleaned data and all validation errors.
    return {
        data,
        errors,
    };
}


// ======================================================
// LENDER: CREATE PRODUCT
// ======================================================

// This controller handles:
// POST /api/products
//
// It allows a lender to submit a new product for admin approval.
export async function addProduct(req, res) {
    try {
        // Get the authenticated user's ID.
        const ownerId = getUserId(req.user);

        // A user must be logged in to create a product.
        if (!ownerId) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }

        // Validate and clean the submitted product information.
        // false means this is a new product, so required fields apply.
        const { data, errors } = validateProductData(
            req.body,
            false
        );

        // If validation found errors, do not save the product.
        if (errors.length) {
            return res.status(400).json({
                message: "Product validation failed",
                errors,
            });
        }

        // Find the lender in MongoDB.
        // select() retrieves only the role and isBlocked fields.
        const lender = await User.findById(ownerId)
            .select("role isBlocked");

        // The authenticated account must still exist.
        if (!lender) {
            return res.status(401).json({
                message: "User account not found",
            });
        }

        // Blocked users cannot submit products.
        if (lender.isBlocked) {
            return res.status(403).json({
                message: "Your account is blocked",
            });
        }

        // Only users with the lender role can submit products.
        if (lender.role !== "lender") {
            return res.status(403).json({
                message: "Only lenders can submit products",
            });
        }

        // Create a new product document in MongoDB.
        const product = await Product.create({
            // Add the validated fields.
            ...data,

            // Generate a unique public product reference.
            productId: await generateProductId(),

            // Link the product to its lender.
            owner: ownerId,

            // New products must wait for admin approval.
            approvalStatus: "pending",

            // No admin has reviewed this product yet.
            reviewedBy: null,
            reviewedAt: null,

            // No rejection reason exists yet.
            rejectionReason: "",

            // No proposed update exists for a new product.
            pendingChanges: null,
            pendingUpdateStatus: null,
            pendingUpdateRejectionReason: "",
            pendingUpdateReviewedBy: null,
            pendingUpdateReviewedAt: null,

            // New products are initially marked available.
            // Public queries still exclude them until approved.
            isAvailable: true,
            isDeleted: false,

            // Use submitted images, or a default image if none were sent.
            images:
                data.images?.length
                    ? data.images
                    : ["/images/default-product.png"],

            // Default deposit to zero if it was not supplied.
            deposit: data.deposit ?? 0,

            // Default condition to "good" if it was not supplied.
            condition: data.condition || "good",

            // Use supplied availability or an unrestricted date range.
            availability: data.availability || {
                startDate: null,
                endDate: null,
            },

            // Create the first moderation history record.
            moderationHistory: [
                {
                    action: "product-submitted",
                    actor: ownerId,
                    note: "Initial product submission",
                    fromStatus: null,
                    toStatus: "pending",
                    at: new Date(),
                },
            ],
        });

        // 201 means a new resource was created successfully.
        return res.status(201).json({
            message: "Product submitted for admin approval",
            product,
        });

    } catch (error) {
        // Log the complete error for developers.
        console.error("Add product error:", error);

        // MongoDB error code 11000 means a unique value was duplicated.
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Duplicate product reference",
            });
        }

        return res.status(500).json({
            message: "Error creating product",
        });
    }
}


// ======================================================
// LENDER: VIEW OWN PRODUCTS
// ======================================================

// This controller returns all non-deleted products belonging
// to the currently logged-in lender.
export async function getMyProducts(req, res) {
    try {
        const ownerId = getUserId(req.user);

        const products = await Product.find({
            owner: ownerId,       // Only this lender's products.
            isDeleted: false,     // Exclude withdrawn/deleted products.
        })
            .sort({ createdAt: -1 }) // Newest products first.
            .lean();                // Return plain JavaScript objects.

        return res.status(200).json({
            count: products.length,
            products,
        });

    } catch (error) {
        console.error("Get lender products error:", error);

        return res.status(500).json({
            message: "Error retrieving your products",
        });
    }
}


// ======================================================
// LENDER: VIEW ONE OWNED PRODUCT
// ======================================================

// Return one product, but only if the logged-in lender owns it.
export async function getMyProductById(req, res) {
    try {
        const { id } = req.params; // Read the product ID from the URL.
        const ownerId = getUserId(req.user);

        // The URL ID must be a valid MongoDB ObjectId.
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        // Search using both the product ID and owner ID.
        // This prevents a lender from retrieving another lender's product.
        const product = await Product.findOne({
            _id: id,
            owner: ownerId,
            isDeleted: false,
        });

        if (!product) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        return res.status(200).json({
            product,
        });

    } catch (error) {
        console.error("Get lender product error:", error);

        return res.status(500).json({
            message: "Error retrieving product",
        });
    }
}


// ======================================================
// PUBLIC: VIEW PRODUCTS
// ======================================================

// Return approved and available products for public browsing.
// Supports search, category, location, price filters and pagination.
export async function getPublicProducts(req, res) {
    try {
        // Read search and filter values from the URL query string.
        const {
            search,
            category,
            city,
            district,
            minPrice,
            maxPrice,
            page = 1,
            limit = 12,
        } = req.query;

        // Page must be at least 1.
        const currentPage = Math.max(
            1,
            Number.parseInt(page, 10) || 1
        );

        // Return at least 1 item and no more than 50 items per page.
        const pageSize = Math.min(
            50,
            Math.max(
                1,
                Number.parseInt(limit, 10) || 12
            )
        );

        // These conditions apply to every public product search.
        const filter = {
            approvalStatus: "approved",
            isAvailable: true,
            isDeleted: false,
        };

        // If a search term was provided, search title, description,
        // and alternative names.
        if (
            typeof search === "string" &&
            search.trim()
        ) {
            // "i" makes the search case-insensitive.
            const regex = new RegExp(
                escapeRegex(search.trim()),
                "i"
            );

            // $or means at least one of these fields must match.
            filter.$or = [
                { title: regex },
                { description: regex },
                { altNames: regex },
            ];
        }

        // Match the selected category if one was supplied.
        if (category) {
            filter.category = category;
        }

        // Match the city exactly, ignoring letter case.
        if (city) {
            filter["location.city"] = new RegExp(
                `^${escapeRegex(city)}$`,
                "i"
            );
        }

        // Match the district exactly, ignoring letter case.
        if (district) {
            filter["location.district"] = new RegExp(
                `^${escapeRegex(district)}$`,
                "i"
            );
        }

        // Validate the minimum price if supplied.
        if (
            minPrice !== undefined &&
            (
                !Number.isFinite(Number(minPrice)) ||
                Number(minPrice) < 0
            )
        ) {
            return res.status(400).json({
                message: "Invalid minimum price",
            });
        }

        // Validate the maximum price if supplied.
        if (
            maxPrice !== undefined &&
            (
                !Number.isFinite(Number(maxPrice)) ||
                Number(maxPrice) < 0
            )
        ) {
            return res.status(400).json({
                message: "Invalid maximum price",
            });
        }

        // Add a price range to the MongoDB query when needed.
        if (
            minPrice !== undefined ||
            maxPrice !== undefined
        ) {
            filter.pricePerDay = {};

            // $gte means greater than or equal to.
            if (minPrice !== undefined) {
                filter.pricePerDay.$gte =
                    Number(minPrice);
            }

            // $lte means less than or equal to.
            if (maxPrice !== undefined) {
                filter.pricePerDay.$lte =
                    Number(maxPrice);
            }
        }

        // The minimum price cannot be higher than the maximum.
        if (
            minPrice !== undefined &&
            maxPrice !== undefined &&
            Number(minPrice) > Number(maxPrice)
        ) {
            return res.status(400).json({
                message: "Minimum price cannot exceed maximum price",
            });
        }

        // Run the product query and count query at the same time.
        const [products, total] = await Promise.all([
            Product.find(filter)
                // Do not expose internal moderation information publicly.
                .select(
                    "-moderationHistory -pendingChanges -pendingUpdateRejectionReason -rejectionReason -reviewedBy -pendingUpdateReviewedBy -pendingUpdateReviewedAt -deletedBy -deletionReason"
                )
                .sort({ createdAt: -1 })
                // Calculate how many documents to skip for this page.
                .skip((currentPage - 1) * pageSize)
                .limit(pageSize)
                .lean(),

            // Count every product matching the filter, not just this page.
            Product.countDocuments(filter),
        ]);

        return res.status(200).json({
            count: products.length,  // Number returned on this page.
            total,                   // Total matching products.
            page: currentPage,
            pages: Math.ceil(total / pageSize),
            products,
        });

    } catch (error) {
        console.error("Get public products error:", error);

        return res.status(500).json({
            message: "Error retrieving products",
        });
    }
}


// ======================================================
// PUBLIC: VIEW ONE PRODUCT
// ======================================================

// Return one approved, available, non-deleted product.
// The user may identify it using either the public productId
// or the MongoDB _id.
export async function getPublicProductById(req, res) {
    try {
        const { id } = req.params;

        // Always try the public product reference.
        const conditions = [
            { productId: id },
        ];

        // If the supplied value is also a valid MongoDB ObjectId,
        // allow searching by _id as well.
        if (mongoose.isValidObjectId(id)) {
            conditions.push({ _id: id });
        }

        const product = await Product.findOne({
            // $or allows either identifier to match.
            $or: conditions,

            // Public users can only see approved, available products.
            approvalStatus: "approved",
            isAvailable: true,
            isDeleted: false,
        })
            // Hide internal admin/moderation fields.
            .select(
                "-moderationHistory -pendingChanges -pendingUpdateRejectionReason -rejectionReason -reviewedBy -pendingUpdateReviewedBy -pendingUpdateReviewedAt -deletedBy -deletionReason"
            )
            .lean();

        if (!product) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        return res.status(200).json({
            product,
        });

    } catch (error) {
        console.error("Get public product error:", error);

        return res.status(500).json({
            message: "Error retrieving product",
        });
    }
}


// ======================================================
// ADMIN: VIEW PENDING PRODUCTS AND UPDATES
// ======================================================

// Admins need to review two different things:
// 1. New products that have not yet been approved.
// 2. Changes proposed by lenders for already-approved products.
export async function getPendingProducts(req, res) {
    try {
        // Find new products awaiting their first review.
        const initialPending = await Product.find({
            isDeleted: false,
            approvalStatus: "pending",
        })
            // Include selected information about the product owner.
            .populate(
                "owner",
                "firstName lastName email phone isPhoneVerified role isBlocked"
            )
            .sort({ createdAt: 1 }) // Oldest submissions first.
            .lean();

        // Find approved products that have a pending update proposal.
        const updatesPending = await Product.find({
            isDeleted: false,
            approvalStatus: "approved",
            pendingUpdateStatus: "pending",
            pendingChanges: { $ne: null },
        })
            .populate(
                "owner",
                "firstName lastName email phone isPhoneVerified role isBlocked"
            )
            .sort({ updatedAt: 1 })
            .lean();

        // Add a reviewType so the frontend knows these are new products.
        const initialReviews = initialPending.map(product => ({
            ...product,
            reviewType: "new_product",
            proposedChanges: null,
        }));

        // Mark the other results as product updates and include
        // the proposed changes for the admin to inspect.
        const updateReviews = updatesPending.map(product => ({
            ...product,
            reviewType: "product_update",
            proposedChanges: product.pendingChanges,
        }));

        // Combine both types of reviews into one array.
        const products = [
            ...initialReviews,
            ...updateReviews,
        ].sort(
            (a, b) =>
                new Date(a.createdAt) -
                new Date(b.createdAt)
        );

        return res.status(200).json({
            count: products.length,
            newProductsCount: initialReviews.length,
            pendingUpdatesCount: updateReviews.length,
            products,
        });

    } catch (error) {
        console.error("Get pending products error:", error);

        return res.status(500).json({
            message: "Error retrieving pending reviews",
        });
    }
}


// ======================================================
// ADMIN: VIEW ALL PRODUCTS
// ======================================================

// Admin can browse all products and filter by status, category,
// search term, and whether deleted products should be included.
export async function getAdminProducts(req, res) {
    try {
        const {
            search,
            status,
            category,
            includeDeleted = "false",
            page = 1,
            limit = 20,
        } = req.query;

        // Validate pagination values.
        const currentPage = Math.max(
            1,
            Number.parseInt(page, 10) || 1
        );

        // Admin page size is limited to 100.
        const pageSize = Math.min(
            100,
            Math.max(
                1,
                Number.parseInt(limit, 10) || 20
            )
        );

        // Start with an empty filter.
        const filter = {};

        // Deleted products are excluded unless includeDeleted=true.
        if (includeDeleted !== "true") {
            filter.isDeleted = false;
        }

        // Validate and apply the requested approval status.
        if (status) {
            if (
                ![
                    "pending",
                    "approved",
                    "rejected",
                    "suspended",
                ].includes(status)
            ) {
                return res.status(400).json({
                    message: "Invalid product status",
                });
            }

            filter.approvalStatus = status;
        }

        // Apply the category filter.
        if (category) {
            filter.category = category;
        }

        // Search product title, public ID, category, and city.
        if (
            typeof search === "string" &&
            search.trim()
        ) {
            const regex = new RegExp(
                escapeRegex(search.trim()),
                "i"
            );

            filter.$or = [
                { title: regex },
                { productId: regex },
                { category: regex },
                { "location.city": regex },
            ];
        }

        // Retrieve the page of products and the total count together.
        const [products, total] = await Promise.all([
            Product.find(filter)
                // Include selected owner details for admin review.
                .populate(
                    "owner",
                    "firstName lastName email phone isPhoneVerified role isBlocked"
                )
                // Include the admin who reviewed the original listing.
                .populate(
                    "reviewedBy",
                    "firstName lastName email"
                )
                // Include the admin who reviewed the latest update.
                .populate(
                    "pendingUpdateReviewedBy",
                    "firstName lastName email"
                )
                .sort({ createdAt: -1 })
                .skip((currentPage - 1) * pageSize)
                .limit(pageSize)
                .lean(),

            Product.countDocuments(filter),
        ]);

        return res.status(200).json({
            count: products.length,
            total,
            page: currentPage,
            pages: Math.ceil(total / pageSize),
            products,
        });

    } catch (error) {
        console.error("Get admin products error:", error);

        return res.status(500).json({
            message: "Error retrieving products",
        });
    }
}


// ======================================================
// ADMIN: VIEW ONE PRODUCT
// ======================================================

// Return one product with additional owner, reviewer, and deletion details.
export async function getAdminProductById(req, res) {
    try {
        const { id } = req.params;

        // Validate the MongoDB document ID.
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        const product = await Product.findById(id)
            .populate(
                "owner",
                "firstName lastName email phone isPhoneVerified role isBlocked"
            )
            .populate(
                "reviewedBy",
                "firstName lastName email"
            )
            .populate(
                "pendingUpdateReviewedBy",
                "firstName lastName email"
            )
            .populate(
                "deletedBy",
                "firstName lastName email"
            );

        if (!product) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        return res.status(200).json({
            product,
        });

    } catch (error) {
        console.error("Get admin product error:", error);

        return res.status(500).json({
            message: "Error retrieving product",
        });
    }
}


// ======================================================
// ADMIN: APPROVE OR REJECT PRODUCT / UPDATE
// ======================================================

// This function handles two different review processes:
// 1. Reviewing a new product.
// 2. Reviewing changes proposed for an approved product.
export async function reviewProduct(req, res) {
    try {
        const { id } = req.params;

        // Read the review decision and optional text from the request.
        const {
            status,
            rejectionReason = "",
            note = "",
        } = req.body;

        const adminId = getUserId(req.user);

        // The product ID must be a valid MongoDB ObjectId.
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        // This endpoint accepts only approval or rejection.
        if (
            !["approved", "rejected"].includes(status)
        ) {
            return res.status(400).json({
                message: "Status must be approved or rejected",
            });
        }

        // A rejection must include an explanation.
        if (
            status === "rejected" &&
            (
                typeof rejectionReason !== "string" ||
                !rejectionReason.trim()
            )
        ) {
            return res.status(400).json({
                message: "A rejection reason is required",
            });
        }

        // Find the product being reviewed.
        const product = await Product.findById(id);

        // Deleted or missing products cannot be reviewed.
        if (!product || product.isDeleted) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        // ====================================
        // REVIEW PROPOSED PRODUCT UPDATE
        // ====================================

        // If the original product is approved and has a pending proposal,
        // this review is for the proposed changes, not a new product.
        if (
            product.approvalStatus === "approved" &&
            product.pendingUpdateStatus === "pending" &&
            product.pendingChanges !== null
        ) {
            // Make a copy so the proposed changes remain available
            // even after pendingChanges is cleared.
            const proposedChanges =
                cloneData(product.pendingChanges);

            if (status === "approved") {
                // Apply each proposed field to the actual product.
                for (
                    const [field, value]
                    of Object.entries(proposedChanges)
                ) {
                    // Only fields in the allowlist can be applied.
                    if (EDITABLE_FIELDS.includes(field)) {
                        product.set(field, value);
                    }
                }

                // Mark the proposed update as approved.
                product.pendingUpdateStatus = "approved";
                product.pendingUpdateRejectionReason = "";

                // Record which admin reviewed it and when.
                product.pendingUpdateReviewedBy = adminId;
                product.pendingUpdateReviewedAt = new Date();

                // Clear the pending proposal because it has been applied.
                product.pendingChanges = null;

                // Add an audit record for the approved update.
                addHistory(
                    product,
                    "product-update-approved",
                    adminId,
                    note.trim(),
                    "update-pending",
                    "approved",
                    proposedChanges
                );

                await product.save();

                return res.status(200).json({
                    message: "Product update approved successfully",
                    reviewType: "product_update",
                    product,
                });
            }

            // If the admin rejected the proposal, the original product
            // fields are not changed.
            product.pendingUpdateStatus = "rejected";

            // Save the reason for rejecting the proposed changes.
            product.pendingUpdateRejectionReason =
                rejectionReason.trim();

            product.pendingUpdateReviewedBy = adminId;
            product.pendingUpdateReviewedAt = new Date();

            // Clear the active proposal after recording its contents
            // in the moderation history.
            product.pendingChanges = null;

            addHistory(
                product,
                "product-update-rejected",
                adminId,
                note.trim(),
                "update-pending",
                "rejected",
                proposedChanges,
                rejectionReason.trim()
            );

            await product.save();

            return res.status(200).json({
                message: "Product update rejected. Original listing remains unchanged.",
                reviewType: "product_update",
                product,
            });
        }

        // ====================================
        // REVIEW NEW PRODUCT
        // ====================================

        // A new product must still be pending.
        // Otherwise, it has already been reviewed or its status changed.
        if (product.approvalStatus !== "pending") {
            return res.status(409).json({
                message: "Product is not awaiting initial approval",
            });
        }

        // Remember the old status for the history record.
        const previousStatus =
            product.approvalStatus;

        // Apply the admin's decision.
        product.approvalStatus = status;

        // Record the reviewing admin and review time.
        product.reviewedBy = adminId;
        product.reviewedAt = new Date();

        // Keep a rejection reason only when the product is rejected.
        product.rejectionReason =
            status === "rejected"
                ? rejectionReason.trim()
                : "";

        // Only approved products become available.
        product.isAvailable =
            status === "approved";

        // Record the review in moderation history.
        addHistory(
            product,
            `product-${status}`,
            adminId,
            note.trim(),
            previousStatus,
            status,
            null,
            rejectionReason.trim()
        );

        await product.save();

        return res.status(200).json({
            message: `Product ${status} successfully`,
            reviewType: "new_product",
            product,
        });

    } catch (error) {
        console.error("Review product error:", error);

        return res.status(500).json({
            message: "Failed to review product",
        });
    }
}


// ======================================================
// LENDER: UPDATE PRODUCT
// ======================================================

// A lender can update their own product.
// If it is approved, the proposed changes go to admin review.
// If it was rejected, the lender can correct and resubmit it.
export async function updateProduct(req, res) {
    try {
        const { id } = req.params;
        const ownerId = getUserId(req.user);

        // Validate the MongoDB product ID.
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        // Find a non-deleted product owned by this lender.
        const product = await Product.findOne({
            _id: id,
            owner: ownerId,
            isDeleted: false,
        });

        if (!product) {
            return res.status(404).json({
                message: "Product not found or not owned by you",
            });
        }

        // Do not allow changes while the initial submission is pending.
        if (product.approvalStatus === "pending") {
            return res.status(409).json({
                message: "Your product is awaiting initial approval",
            });
        }

        // Do not allow a second proposal while the first is being reviewed.
        if (
            product.pendingUpdateStatus === "pending" &&
            product.pendingChanges !== null
        ) {
            return res.status(409).json({
                message: "Your previous update is awaiting admin review",
            });
        }

        // Validate only the fields submitted for this update.
        const { data, errors } = validateProductData(
            req.body,
            true
        );

        if (errors.length) {
            return res.status(400).json({
                message: "Product update validation failed",
                errors,
            });
        }

        // There must be at least one valid field to update.
        if (!Object.keys(data).length) {
            return res.status(400).json({
                message: "No valid product fields provided",
            });
        }

        // ------------------------------------
        // RESUBMIT A REJECTED PRODUCT
        // ------------------------------------

        if (product.approvalStatus === "rejected") {
            const previousStatus =
                product.approvalStatus;

            // Apply the lender's corrected fields to the product.
            for (
                const [field, value]
                of Object.entries(data)
            ) {
                product.set(field, value);
            }

            // Send the corrected product back for admin review.
            product.approvalStatus = "pending";
            product.isAvailable = false;

            // Reset the previous review information.
            product.reviewedBy = null;
            product.reviewedAt = null;
            product.rejectionReason = "";

            // Clear old update-review information.
            product.pendingChanges = null;
            product.pendingUpdateStatus = null;
            product.pendingUpdateRejectionReason = "";
            product.pendingUpdateReviewedBy = null;
            product.pendingUpdateReviewedAt = null;

            // Record that the lender resubmitted the product.
            addHistory(
                product,
                "product-resubmitted",
                ownerId,
                "Rejected product corrected and resubmitted",
                previousStatus,
                "pending",
                data
            );

            await product.save();

            return res.status(200).json({
                message: "Product corrected and resubmitted for approval",
                product,
            });
        }

        // Suspended products cannot be updated through this lender endpoint.
        if (product.approvalStatus === "suspended") {
            return res.status(403).json({
                message: "This product is suspended. Contact the administrator.",
            });
        }

        // ------------------------------------
        // UPDATE AN APPROVED PRODUCT
        // ------------------------------------

        // Do not immediately overwrite an approved public listing.
        // Store the proposed changes until an admin approves them.
        if (product.approvalStatus === "approved") {
            product.pendingChanges = data;
            product.pendingUpdateStatus = "pending";

            // Clear any previous update rejection/review details.
            product.pendingUpdateRejectionReason = "";
            product.pendingUpdateReviewedBy = null;
            product.pendingUpdateReviewedAt = null;

            // Record that the lender submitted a new proposal.
            addHistory(
                product,
                "product-update-submitted",
                ownerId,
                "Changes submitted for admin review",
                "approved",
                "update-pending",
                data
            );

            await product.save();

            return res.status(200).json({
                message: "Product update submitted for admin approval",
                product,
            });
        }

        // Catch any status that does not fit the supported workflows.
        return res.status(400).json({
            message: "This product cannot be updated",
        });

    } catch (error) {
        console.error("Update product error:", error);

        return res.status(500).json({
            message: "Error submitting product update",
        });
    }
}


// ======================================================
// ADMIN: DIRECT UPDATE PRODUCT
// ======================================================

// Admins can directly update product information without
// waiting for the lender's normal update approval process.
export async function adminUpdateProduct(req, res) {
    try {
        const { id } = req.params;
        const adminId = getUserId(req.user);

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        const product = await Product.findById(id);

        if (!product || product.isDeleted) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        // Validate the admin's submitted changes.
        const { data, errors } = validateProductData(
            req.body,
            true
        );

        if (errors.length) {
            return res.status(400).json({
                message: "Product update validation failed",
                errors,
            });
        }

        if (!Object.keys(data).length) {
            return res.status(400).json({
                message: "No valid product fields provided",
            });
        }

        // Record the admin action before applying the changes.
        addHistory(
            product,
            "admin-product-updated",
            adminId,
            "Product updated directly by administrator",
            product.approvalStatus,
            product.approvalStatus,
            data
        );

        // Apply each validated field to the product document.
        for (
            const [field, value]
            of Object.entries(data)
        ) {
            product.set(field, value);
        }

        // Admin intervention clears any pending lender proposal.
        product.pendingChanges = null;
        product.pendingUpdateStatus = null;
        product.pendingUpdateRejectionReason = "";
        product.pendingUpdateReviewedBy = null;
        product.pendingUpdateReviewedAt = null;

        await product.save();

        return res.status(200).json({
            message: "Product updated successfully by admin",
            product,
        });

    } catch (error) {
        console.error("Admin update product error:", error);

        return res.status(500).json({
            message: "Error updating product",
        });
    }
}


// ======================================================
// ADMIN: CHANGE PRODUCT STATUS
// ======================================================

// Admin can approve, reject, or suspend a product through this endpoint.
// Pending products must use reviewProduct() instead.
export async function adminUpdateProductStatus(req, res) {
    try {
        const { id } = req.params;

        const {
            status,
            reason = "",
        } = req.body;

        const adminId = getUserId(req.user);

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        // Only statuses in VALID_STATUSES are accepted.
        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({
                message: "Invalid product status",
            });
        }

        // Rejected and suspended statuses require an explanation.
        if (
            ["rejected", "suspended"].includes(status) &&
            (
                typeof reason !== "string" ||
                !reason.trim()
            )
        ) {
            return res.status(400).json({
                message: "A reason is required for this status",
            });
        }

        const product = await Product.findById(id);

        if (!product || product.isDeleted) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        // A product awaiting its initial review must use reviewProduct().
        if (product.approvalStatus === "pending") {
            return res.status(409).json({
                message: "Use the product review endpoint for pending products",
            });
        }

        const previousStatus =
            product.approvalStatus;

        // Apply the new status.
        product.approvalStatus = status;

        // Record the admin and time of this status change.
        product.reviewedBy = adminId;
        product.reviewedAt = new Date();

        // Store the reason only when the new status is rejected.
        product.rejectionReason =
            status === "rejected"
                ? reason.trim()
                : "";

        // Only approved products are marked available.
        product.isAvailable =
            status === "approved";

        // Record the status change in the audit history.
        addHistory(
            product,
            `admin-status-${status}`,
            adminId,
            reason.trim(),
            previousStatus,
            status,
            null,
            reason.trim()
        );

        await product.save();

        return res.status(200).json({
            message: `Product status updated to ${status}`,
            product,
        });

    } catch (error) {
        console.error("Admin status update error:", error);

        return res.status(500).json({
            message: "Error updating product status",
        });
    }
}


// ======================================================
// LENDER: WITHDRAW PRODUCT
// ======================================================

// This is a soft delete.
// The product document remains in MongoDB, but is marked deleted
// and removed from public availability.
export async function deleteMyProduct(req, res) {
    try {
        const { id } = req.params;
        const ownerId = getUserId(req.user);

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        // Find the product only if this lender owns it.
        const product = await Product.findOne({
            _id: id,
            owner: ownerId,
            isDeleted: false,
        });

        if (!product) {
            return res.status(404).json({
                message: "Product not found or not owned by you",
            });
        }

        // Mark the product as deleted without removing its document.
        product.isDeleted = true;
        product.deletedAt = new Date();
        product.deletedBy = ownerId;
        product.deletionReason =
            "Withdrawn by product owner";

        // A withdrawn product cannot be rented.
        product.isAvailable = false;

        // Record the withdrawal in moderation history.
        addHistory(
            product,
            "product-withdrawn",
            ownerId,
            "Product withdrawn by lender",
            product.approvalStatus,
            "deleted"
        );

        await product.save();

        return res.status(200).json({
            message: "Product withdrawn successfully",
        });

    } catch (error) {
        console.error("Delete lender product error:", error);

        return res.status(500).json({
            message: "Error withdrawing product",
        });
    }
}


// ======================================================
// ADMIN: DELETE PRODUCT
// ======================================================

// Admin can soft-delete a product and record the reason.
// The document is retained for history and possible restoration.
export async function adminDeleteProduct(req, res) {
    try {
        const { id } = req.params;
        const adminId = getUserId(req.user);

        // Use an empty object if req.body is missing.
        const { reason = "" } = req.body || {};

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        const product = await Product.findById(id);

        if (!product || product.isDeleted) {
            return res.status(404).json({
                message: "Product not found",
            });
        }

        // Mark the product as deleted and record who did it.
        product.isDeleted = true;
        product.deletedAt = new Date();
        product.deletedBy = adminId;

        // Save a trimmed reason if the supplied value is a string.
        product.deletionReason =
            typeof reason === "string"
                ? reason.trim()
                : "";

        // Deleted products are unavailable.
        product.isAvailable = false;

        // Add an audit record for the admin deletion.
        addHistory(
            product,
            "admin-product-deleted",
            adminId,
            product.deletionReason,
            product.approvalStatus,
            "deleted",
            null,
            product.deletionReason
        );

        await product.save();

        return res.status(200).json({
            message: "Product removed successfully",
        });

    } catch (error) {
        console.error("Admin delete product error:", error);

        return res.status(500).json({
            message: "Error deleting product",
        });
    }
}


// ======================================================
// ADMIN: RESTORE PRODUCT
// ======================================================

// Restore a previously soft-deleted product.
// It becomes available only if its approval status is still approved.
export async function adminRestoreProduct(req, res) {
    try {
        const { id } = req.params;
        const adminId = getUserId(req.user);

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                message: "Invalid product ID",
            });
        }

        const product = await Product.findById(id);

        // The product must exist and currently be deleted.
        if (!product || !product.isDeleted) {
            return res.status(404).json({
                message: "Deleted product not found",
            });
        }

        // Clear the soft-delete information.
        product.isDeleted = false;
        product.deletedAt = null;
        product.deletedBy = null;
        product.deletionReason = "";

        // Restore availability only if the product is approved.
        product.isAvailable =
            product.approvalStatus === "approved";

        // Record the restoration in moderation history.
        addHistory(
            product,
            "admin-product-restored",
            adminId,
            "Product restored by administrator",
            "deleted",
            product.approvalStatus
        );

        await product.save();

        return res.status(200).json({
            message: "Product restored successfully",
            product,
        });

    } catch (error) {
        console.error("Admin restore product error:", error);

        return res.status(500).json({
            message: "Error restoring product",
        });
    }
}