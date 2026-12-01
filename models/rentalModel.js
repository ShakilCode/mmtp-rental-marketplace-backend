import mongoose from "mongoose";

// Stores important rental status changes for audit purposes.
const rentalHistorySchema = new mongoose.Schema(
    {
        action: {
            type: String,
            required: true,
            trim: true,
        },

        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        note: {
            type: String,
            default: "",
            maxlength: 2000,
        },

        fromStatus: {
            type: String,
            default: null,
        },

        toStatus: {
            type: String,
            default: null,
        },

        at: {
            type: Date,
            default: Date.now,
        },
    },
    {
        _id: false,
    }
);

// Rental schema.
const rentalSchema = new mongoose.Schema(
    {
        // Unique public rental reference.
        rentalId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        // Renter who created this rental request.
        renter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        // Product being rented.
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
            index: true,
        },

        // Product owner at the time of booking.
        lender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        // Snapshot of product information when requested.
        productSnapshot: {
            productId: {
                type: String,
                required: true,
            },

            title: {
                type: String,
                required: true,
            },

            image: {
                type: String,
                default: "",
            },

            category: {
                type: String,
                default: "",
            },

            condition: {
                type: String,
                default: "",
            },
        },

        // Rental duration type.
        rentalType: {
            type: String,
            enum: ["hourly", "daily"],
            required: true,
        },

        // Requested rental period.
        startAt: {
            type: Date,
            required: true,
        },

        endAt: {
            type: Date,
            required: true,
        },

        // Store calculated duration.
        duration: {
            type: Number,
            required: true,
            min: 1,
        },

        durationUnit: {
            type: String,
            enum: ["hours", "days"],
            required: true,
        },

        // Pricing snapshot.
        pricing: {
            rate: {
                type: Number,
                required: true,
                min: 0,
            },

            rentalSubtotal: {
                type: Number,
                required: true,
                min: 0,
            },

            deposit: {
                type: Number,
                required: true,
                min: 0,
            },

            totalAmount: {
                type: Number,
                required: true,
                min: 0,
            },

            currency: {
                type: String,
                default: "LKR",
            },
        },

        // Additional information from the renter.
        renterNote: {
            type: String,
            default: "",
            trim: true,
            maxlength: 2000,
        },

        // Rental lifecycle status.
        status: {
            type: String,
            enum: [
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
            ],
            default: "pending",
            index: true,
        },

        // Lender's response.
        lenderResponse: {
            note: {
                type: String,
                default: "",
                maxlength: 2000,
            },

            respondedAt: {
                type: Date,
                default: null,
            },
        },

        // Cancellation information.
        cancellation: {
            cancelledBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                default: null,
            },

            reason: {
                type: String,
                default: "",
                maxlength: 2000,
            },

            cancelledAt: {
                type: Date,
                default: null,
            },
        },

        // Complete rental history.
        history: {
            type: [rentalHistorySchema],
            default: [],
        },
    },
    {
        timestamps: true,
    }
);

// Efficiently find overlapping rentals for a product.
rentalSchema.index({
    product: 1,
    status: 1,
    startAt: 1,
    endAt: 1,
});

// Efficient renter rental history.
rentalSchema.index({
    renter: 1,
    createdAt: -1,
});

// Efficient lender rental requests.
rentalSchema.index({
    lender: 1,
    createdAt: -1,
});

// Create the Rental model.
const Rental = mongoose.model("Rental", rentalSchema);

export default Rental;