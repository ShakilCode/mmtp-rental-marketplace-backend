import mongoose from "mongoose";
import crypto from "crypto";

import Rental from "../models/rentalModel.js";
import Product from "../models/productModel.js";
import User from "../models/userModel.js";

// Rental statuses that reserve product availability.
const BLOCKING_STATUSES = [
    "pending",
    "accepted",
    "confirmed",
    "ongoing",
];

// Helper: safely obtain the authenticated user's ID.
function getUserId(user) {
    return user?.id || user?._id;
}

// Helper: generate a unique public rental ID.
function generateRentalId() {
    return `MMTP-R-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

// Helper: check whether a value is a valid MongoDB ObjectId.
function isValidObjectId(value) {
    return mongoose.Types.ObjectId.isValid(value);
}

// Helper: convert a value into a valid date.
function parseDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date;
}

// Helper: round monetary values to two decimal places.
function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

// Helper: return a rental's calculated duration and pricing.
function calculatePricing(product, rentalType, startAt, endAt) {
    const differenceInMilliseconds =
        endAt.getTime() - startAt.getTime();

    // One hour is 3,600,000 milliseconds.
    const ONE_HOUR = 60 * 60 * 1000;

    // One day is 24 hours.
    const ONE_DAY = 24 * ONE_HOUR;

    let duration;
    let durationUnit;
    let rate;

    // Hourly rental calculation.
    if (rentalType === "hourly") {
        if (
            product.pricePerHour === null ||
            product.pricePerHour === undefined ||
            product.pricePerHour <= 0
        ) {
            return {
                error: "This product is not available for hourly rentals.",
            };
        }

        // Partial hours are charged as a complete hour.
        duration = Math.ceil(
            differenceInMilliseconds / ONE_HOUR
        );

        durationUnit = "hours";
        rate = product.pricePerHour;
    }

    // Daily rental calculation.
    else if (rentalType === "daily") {
        // Partial days are charged as a complete day.
        duration = Math.ceil(
            differenceInMilliseconds / ONE_DAY
        );

        durationUnit = "days";
        rate = product.pricePerDay;
    }

    // Invalid rental type.
    else {
        return {
            error: "Rental type must be hourly or daily.",
        };
    }

    // Calculate rental charges.
    const rentalSubtotal = roundMoney(rate * duration);

    // Product deposit is captured as a snapshot.
    const deposit = roundMoney(product.deposit || 0);

    // Total amount before any future payment fees.
    const totalAmount = roundMoney(
        rentalSubtotal + deposit
    );

    return {
        duration,
        durationUnit,
        rate,
        rentalSubtotal,
        deposit,
        totalAmount,
    };
}

// Helper: find a rental using either its public ID or MongoDB ID.
async function findRentalById(rentalId, session = null) {
    let query;

    // Public rental ID.
    if (
        typeof rentalId === "string" &&
        rentalId.startsWith("MMTP-R-")
    ) {
        query = Rental.findOne({
            rentalId,
        });
    }

    // MongoDB document ID.
    else if (isValidObjectId(rentalId)) {
        query = Rental.findById(rentalId);
    }

    // Invalid ID.
    else {
        return null;
    }

    // Attach transaction session when supplied.
    if (session) {
        query = query.session(session);
    }

    return query;
}

// Helper: determine whether the user can view a rental.
function canViewRental(rental, userId, role) {
    const renterId = rental.renter.toString();
    const lenderId = rental.lender.toString();

    return (
        role === "admin" ||
        renterId === userId.toString() ||
        lenderId === userId.toString()
    );
}

// ======================================================
// CREATE RENTAL REQUEST
// POST /api/rentals/request
// ======================================================

export async function createRentalRequest(req, res) {
    let session;

    try {
        const renterId = getUserId(req.user);

        // Authentication is required.
        if (!renterId) {
            return res.status(401).json({
                message: "Please log in to request a rental.",
            });
        }

        // Only renters can create rental requests.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renter accounts can create rental requests.",
            });
        }

        // Read only allowed fields from the request.
        const {
            productId,
            rentalType,
            startAt,
            endAt,
            renterNote,
        } = req.body;

        // Validate required input.
        if (
            !productId ||
            !rentalType ||
            !startAt ||
            !endAt
        ) {
            return res.status(400).json({
                message:
                    "Product ID, rental type, start date and end date are required.",
            });
        }

        // Validate product identifier.
        if (typeof productId !== "string") {
            return res.status(400).json({
                message: "Invalid product ID.",
            });
        }

        // Validate rental type.
        if (!["hourly", "daily"].includes(rentalType)) {
            return res.status(400).json({
                message: "Rental type must be hourly or daily.",
            });
        }

        // Validate renter note.
        if (
            renterNote !== undefined &&
            typeof renterNote !== "string"
        ) {
            return res.status(400).json({
                message: "Renter note must be a text value.",
            });
        }

        if (
            typeof renterNote === "string" &&
            renterNote.trim().length > 2000
        ) {
            return res.status(400).json({
                message: "Renter note cannot exceed 2000 characters.",
            });
        }

        // Parse requested dates.
        const rentalStart = parseDate(startAt);
        const rentalEnd = parseDate(endAt);

        if (!rentalStart || !rentalEnd) {
            return res.status(400).json({
                message: "Please provide valid rental dates.",
            });
        }

        // Rentals must start in the future.
        if (rentalStart <= new Date()) {
            return res.status(400).json({
                message: "Rental start time must be in the future.",
            });
        }

        // End date must be later than start date.
        if (rentalEnd <= rentalStart) {
            return res.status(400).json({
                message: "Rental end time must be after the start time.",
            });
        }

        // Limit rental duration to 90 days for this foundation.
        const maximumRentalDuration =
            90 * 24 * 60 * 60 * 1000;

        if (
            rentalEnd.getTime() - rentalStart.getTime() >
            maximumRentalDuration
        ) {
            return res.status(400).json({
                message: "Rental duration cannot exceed 90 days.",
            });
        }

        // Validate product reference.
        const isPublicProductId =
            productId.startsWith("MMTP-");

        const isMongoProductId =
            isValidObjectId(productId);

        if (!isPublicProductId && !isMongoProductId) {
            return res.status(400).json({
                message: "Invalid product reference.",
            });
        }

        // Start a MongoDB transaction.
        session = await mongoose.startSession();

        let createdRental = null;

        await session.withTransaction(
            async () => {
                // Find the renter inside the transaction.
                const renter = await User.findById(renterId)
                    .session(session);

                // Verify that the renter still exists.
                if (!renter) {
                    throw new Error("RENTER_NOT_FOUND");
                }

                // Verify that the renter's account is not blocked.
                if (renter.isBlocked) {
                    throw new Error("RENTER_BLOCKED");
                }

                // Verify email account status.
                if (!renter.isEmailVerified) {
                    throw new Error("EMAIL_NOT_VERIFIED");
                }

                // Find the requested product.
                const productQuery = isPublicProductId
                    ? Product.findOne({
                        productId,
                    })
                    : Product.findById(productId);

                const product = await productQuery.session(session);

                // Product must exist.
                if (!product) {
                    throw new Error("PRODUCT_NOT_FOUND");
                }

                // Product must not be deleted.
                if (product.isDeleted) {
                    throw new Error("PRODUCT_DELETED");
                }

                // Product must be approved.
                if (product.approvalStatus !== "approved") {
                    throw new Error("PRODUCT_NOT_APPROVED");
                }

                // Product must be available.
                if (!product.isAvailable) {
                    throw new Error("PRODUCT_UNAVAILABLE");
                }

                // A renter cannot rent their own product.
                if (
                    product.owner.toString() === renterId.toString()
                ) {
                    throw new Error("OWN_PRODUCT");
                }

                // Find lender.
                const lender = await User.findById(product.owner)
                    .session(session);

                // Verify lender account.
                if (!lender) {
                    throw new Error("LENDER_NOT_FOUND");
                }

                // Prevent rentals from blocked lenders.
                if (lender.isBlocked) {
                    throw new Error("LENDER_BLOCKED");
                }

                // Product availability start-date validation.
                if (
                    product.availability?.startDate &&
                    rentalStart < product.availability.startDate
                ) {
                    throw new Error("BEFORE_PRODUCT_AVAILABILITY");
                }

                // Product availability end-date validation.
                if (
                    product.availability?.endDate &&
                    rentalEnd > product.availability.endDate
                ) {
                    throw new Error("AFTER_PRODUCT_AVAILABILITY");
                }

                // Atomically increment the booking revision.
                // This creates a write conflict if concurrent
                // transactions attempt to reserve the same product.
                const revisionUpdate =
                    await Product.updateOne(
                        {
                            _id: product._id,
                            approvalStatus: "approved",
                            isAvailable: true,
                            isDeleted: false,
                        },
                        {
                            $inc: {
                                bookingRevision: 1,
                            },
                        },
                        {
                            session,
                        }
                    );

                // Product was modified or became unavailable.
                if (revisionUpdate.modifiedCount !== 1) {
                    throw new Error("PRODUCT_CHANGED");
                }

                // Find overlapping rental requests.
                // Pending requests also reserve the time period.
                const overlappingRental =
                    await Rental.findOne({
                        product: product._id,

                        status: {
                            $in: BLOCKING_STATUSES,
                        },

                        // Overlap condition:
                        // Existing start < requested end
                        // AND existing end > requested start.
                        startAt: {
                            $lt: rentalEnd,
                        },

                        endAt: {
                            $gt: rentalStart,
                        },
                    }).session(session);

                // Reject if another rental occupies this period.
                if (overlappingRental) {
                    throw new Error("DATES_UNAVAILABLE");
                }

                // Calculate pricing on the backend.
                const pricing = calculatePricing(
                    product,
                    rentalType,
                    rentalStart,
                    rentalEnd
                );

                // Invalid pricing configuration.
                if (pricing.error) {
                    throw new Error("INVALID_PRICING");
                }

                // Create a unique public rental reference.
                const rentalId = generateRentalId();

                // Create rental request.
                const rental = new Rental({
                    rentalId,

                    renter: renter._id,

                    product: product._id,

                    lender: lender._id,

                    // Save product information at request time.
                    productSnapshot: {
                        productId: product.productId,
                        title: product.title,
                        image:
                            product.images?.[0] || "",
                        category: product.category,
                        condition: product.condition,
                    },

                    rentalType,

                    startAt: rentalStart,

                    endAt: rentalEnd,

                    duration: pricing.duration,

                    durationUnit: pricing.durationUnit,

                    pricing: {
                        rate: pricing.rate,
                        rentalSubtotal: pricing.rentalSubtotal,
                        deposit: pricing.deposit,
                        totalAmount: pricing.totalAmount,
                        currency: "LKR",
                    },

                    renterNote:
                        renterNote?.trim() || "",

                    status: "pending",

                    // Initial audit record.
                    history: [
                        {
                            action: "rental-request-created",
                            actor: renter._id,
                            note: "Renter submitted a rental request.",
                            fromStatus: null,
                            toStatus: "pending",
                            at: new Date(),
                        },
                    ],
                });

                // Save the rental inside the transaction.
                await rental.save({
                    session,
                });

                // Return the created document after transaction.
                createdRental = rental;
            },
            {
                // Atlas supports transaction options.
                readPreference: "primary",
                readConcern: {
                    level: "snapshot",
                },
                writeConcern: {
                    w: "majority",
                },
            }
        );

        // Transaction completed successfully.
        return res.status(201).json({
            message: "Rental request created successfully.",

            rental: createdRental,
        });

    } catch (error) {
        // Handle known validation/business errors.
        const errorMessages = {
            RENTER_NOT_FOUND: [
                404,
                "Renter account was not found.",
            ],

            RENTER_BLOCKED: [
                403,
                "Your account is blocked.",
            ],

            EMAIL_NOT_VERIFIED: [
                403,
                "Please verify your email before requesting rentals.",
            ],

            PRODUCT_NOT_FOUND: [
                404,
                "Product was not found.",
            ],

            PRODUCT_DELETED: [
                404,
                "This product is no longer available.",
            ],

            PRODUCT_NOT_APPROVED: [
                400,
                "This product has not been approved for rental.",
            ],

            PRODUCT_UNAVAILABLE: [
                400,
                "This product is currently unavailable.",
            ],

            OWN_PRODUCT: [
                400,
                "You cannot rent your own product.",
            ],

            LENDER_NOT_FOUND: [
                404,
                "Product lender was not found.",
            ],

            LENDER_BLOCKED: [
                403,
                "This lender account is currently unavailable.",
            ],

            BEFORE_PRODUCT_AVAILABILITY: [
                400,
                "Rental start date is outside the product availability period.",
            ],

            AFTER_PRODUCT_AVAILABILITY: [
                400,
                "Rental end date is outside the product availability period.",
            ],

            PRODUCT_CHANGED: [
                409,
                "Product availability changed. Please try again.",
            ],

            DATES_UNAVAILABLE: [
                409,
                "The product is already requested or booked for these dates.",
            ],

            INVALID_PRICING: [
                400,
                "This product does not support the selected rental type.",
            ],
        };

        // Return expected errors without exposing internals.
        if (errorMessages[error.message]) {
            const [status, message] =
                errorMessages[error.message];

            return res.status(status).json({
                message,
            });
        }

        // Log unexpected errors for debugging.
        console.error(
            "Create rental request error:",
            error
        );

        // Handle duplicate rental ID.
        if (error.code === 11000) {
            return res.status(409).json({
                message:
                    "Rental reference conflict. Please try again.",
            });
        }

        // Handle MongoDB transaction support errors.
        if (
            error.message?.includes("Transaction numbers are only allowed") ||
            error.message?.includes("replica set")
        ) {
            return res.status(500).json({
                message:
                    "MongoDB transactions are not available. Please verify your Atlas connection.",
            });
        }

        return res.status(500).json({
            message:
                "Unable to create rental request. Please try again.",
        });

    } finally {
        // Always release the MongoDB session.
        if (session) {
            await session.endSession();
        }
    }
}

// ======================================================
// GET MY RENTALS
// GET /api/rentals/my
// ======================================================

export async function getMyRentals(req, res) {
    try {
        const userId = getUserId(req.user);

        // Authentication check.
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }

        // Only renters may access this endpoint.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renters can view their rental history.",
            });
        }

        // Pagination parameters.
        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            50,
            Math.max(
                1,
                parseInt(req.query.limit, 10) || 10
            )
        );

        const skip = (page - 1) * limit;

        // Optional status filter.
        const allowedStatuses = [
            "pending",
            "accepted",
            "confirmed",
            "ongoing",
            "returned",
            "completed",
            "rejected",
            "cancelled",
            "expired",
            "disputed",
        ];

        const query = {
            renter: userId,
        };

        if (req.query.status) {
            if (
                !allowedStatuses.includes(req.query.status)
            ) {
                return res.status(400).json({
                    message: "Invalid rental status filter.",
                });
            }

            query.status = req.query.status;
        }

        // Retrieve renter's rentals.
        const [rentals, total] = await Promise.all([
            Rental.find(query)
                .populate(
                    "lender",
                    "firstName lastName image"
                )
                .populate(
                    "product",
                    "productId title images category location"
                )
                .sort({
                    createdAt: -1,
                })
                .skip(skip)
                .limit(limit)
                .lean(),

            Rental.countDocuments(query),
        ]);

        return res.status(200).json({
            rentals,

            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });

    } catch (error) {
        console.error(
            "Get renter rentals error:",
            error
        );

        return res.status(500).json({
            message: "Unable to retrieve rental history.",
        });
    }
}

// ======================================================
// GET RENTAL DETAILS
// GET /api/rentals/:rentalId
// ======================================================

export async function getRentalDetails(req, res) {
    try {
        const userId = getUserId(req.user);

        // Authentication check.
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }

        // Find rental using public ID or MongoDB ID.
        const rental = await findRentalById(
            req.params.rentalId
        );

        if (!rental) {
            return res.status(404).json({
                message: "Rental was not found.",
            });
        }

        // Only renter, lender or admin may view.
        if (
            !canViewRental(
                rental,
                userId,
                req.user.role
            )
        ) {
            return res.status(403).json({
                message:
                    "You are not allowed to view this rental.",
            });
        }

        // Populate safe user and product details.
        await rental.populate([
            {
                path: "renter",
                select: "firstName lastName email image",
            },
            {
                path: "lender",
                select: "firstName lastName email image",
            },
            {
                path: "product",
                select: "productId title images category location",
            },
        ]);

        return res.status(200).json({
            rental,
        });

    } catch (error) {
        console.error(
            "Get rental details error:",
            error
        );

        return res.status(500).json({
            message: "Unable to retrieve rental details.",
        });
    }
}

// ======================================================
// CANCEL RENTAL REQUEST
// PATCH /api/rentals/:rentalId/cancel
// ======================================================

export async function cancelRentalRequest(req, res) {
    try {
        const userId = getUserId(req.user);

        // Authentication check.
        if (!userId) {
            return res.status(401).json({
                message: "Authentication required.",
            });
        }

        // Only renters may cancel through this endpoint.
        if (req.user.role !== "renter") {
            return res.status(403).json({
                message: "Only renters can cancel their requests.",
            });
        }

        // Validate cancellation reason.
        const reason = req.body.reason || "";

        if (typeof reason !== "string") {
            return res.status(400).json({
                message: "Cancellation reason must be text.",
            });
        }

        if (reason.trim().length > 2000) {
            return res.status(400).json({
                message:
                    "Cancellation reason cannot exceed 2000 characters.",
            });
        }

        // Find the rental.
        const rental = await findRentalById(
            req.params.rentalId
        );

        if (!rental) {
            return res.status(404).json({
                message: "Rental was not found.",
            });
        }

        // Verify ownership.
        if (
            rental.renter.toString() !== userId.toString()
        ) {
            return res.status(403).json({
                message:
                    "You are not allowed to cancel this rental.",
            });
        }

        // Only pending requests may be cancelled in Stage 1.
        if (rental.status !== "pending") {
            return res.status(400).json({
                message:
                    "Only pending rental requests can be cancelled at this stage.",
            });
        }

        // Save previous status for audit history.
        const previousStatus = rental.status;

        // Update status.
        rental.status = "cancelled";

        // Save cancellation details.
        rental.cancellation = {
            cancelledBy: userId,
            reason: reason.trim(),
            cancelledAt: new Date(),
        };

        // Record cancellation history.
        rental.history.push({
            action: "rental-request-cancelled",
            actor: userId,
            note: reason.trim() || "Renter cancelled the request.",
            fromStatus: previousStatus,
            toStatus: "cancelled",
            at: new Date(),
        });

        // Save the updated rental.
        await rental.save();

        return res.status(200).json({
            message: "Rental request cancelled successfully.",

            rental,
        });

    } catch (error) {
        console.error(
            "Cancel rental request error:",
            error
        );

        return res.status(500).json({
            message: "Unable to cancel rental request.",
        });
    }
}