// Import Mongoose so we can create schemas and models.
import mongoose from "mongoose";

// A schema defines the structure and validation rules of MongoDB documents.

// ------------------------------------------------------
// 1. RENTAL HISTORY SCHEMA
// ------------------------------------------------------

// This schema describes one entry in a rental's history.
// Whenever an important action happens to a rental,
// we can save information about that action.
//
// Example:
// A lender accepts a rental request.
// We can record who accepted it, when it happened,
// the previous status, and the new status.

const rentalHistorySchema = new mongoose.Schema(
    {
        // Describes what happened.
        // Examples: "request_created", "accepted", "cancelled".
        action: {
            type: String,       // The action must be stored as text.
            required: true,     // Every history entry must have an action.
            trim: true,         // Removes unnecessary spaces at the beginning and end.
        },

        // Stores the ID of the user who performed the action.
        actor: {
            type: mongoose.Schema.Types.ObjectId, // MongoDB document ID.
            ref: "User",                          // References the User model.
            required: true,                       // Every action must have an actor.
        },

        // Additional explanation about the action.
        // For example: "The renter no longer needs this product."
        note: {
            type: String,
            default: "",        // Uses an empty string when no note is provided.
            maxlength: 2000,    // The note cannot exceed 2,000 characters.
        },

        // The rental status before this action happened.
        // Null means there was no previous status to record.
        fromStatus: {
            type: String,
            default: null,
        },

        // The rental status after this action happened.
        toStatus: {
            type: String,
            default: null,
        },

        // The date and time when this history entry was created.
        // Date.now is a function reference; Mongoose calls it
        // when a new history entry needs its default date.
        at: {
            type: Date,
            default: Date.now,
        },
    },
    {
        // Do not create a separate MongoDB _id for each history entry.
        // The history entries are stored inside the parent Rental document.
        _id: false,
    }
);

// ------------------------------------------------------
// 2. MAIN RENTAL SCHEMA
// ------------------------------------------------------

// This schema defines the structure of a rental document.
// Every rental request saved in the database follows this structure.

const rentalSchema = new mongoose.Schema(
    {
        // --------------------------------------------------
        // RENTAL IDENTIFICATION
        // --------------------------------------------------

        // A unique public reference for the rental.
        // Example: MMTP-RENT-2026-0001.
        // This is separate from MongoDB's automatically generated _id.
        rentalId: {
            type: String,       // The rental reference is text.
            required: true,     // Every rental must have this reference.
            unique: true,       // Two rentals cannot use the same rentalId.
            trim: true,         // Removes unnecessary spaces.
        },

        // --------------------------------------------------
        // RENTAL PARTICIPANTS
        // --------------------------------------------------

        // The renter is the user who created the rental request.
        renter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",        // Connects this field to the User model.
            required: true,
            index: true,        // Creates an index to help find rentals by renter.
        },

        // The product that the renter wants to rent.
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",     // Connects this field to the Product model.
            required: true,
            index: true,        // Helps search rentals for a particular product.
        },

        // The lender is the user who owns the product.
        lender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,        // Helps find rental requests belonging to a lender.
        },

        // --------------------------------------------------
        // PRODUCT SNAPSHOT
        // --------------------------------------------------

        // Stores selected product details as they were
        // when the renter submitted the rental request.
        //
        // Why do we need this?
        // The original product information may change later.
        // This snapshot helps preserve what was shown at booking time.
        productSnapshot: {
            // Public product reference at the time of booking.
            productId: {
                type: String,
                required: true,
            },

            // Product title at the time of booking.
            title: {
                type: String,
                required: true,
            },

            // Product image at the time of booking.
            image: {
                type: String,
                default: "",
            },

            // Product category at the time of booking.
            category: {
                type: String,
                default: "",
            },

            // Product condition at the time of booking.
            condition: {
                type: String,
                default: "",
            },
        },

        // --------------------------------------------------
        // RENTAL TYPE AND DURATION
        // --------------------------------------------------

        // Defines whether the renter is renting by the hour or by the day.
        rentalType: {
            type: String,
            enum: ["hourly", "daily"], // Only these two values are allowed.
            required: true,
        },

        // The exact date and time when the rental should begin.
        startAt: {
            type: Date,
            required: true,
        },

        // The exact date and time when the rental should end.
        endAt: {
            type: Date,
            required: true,
        },

        // Stores the calculated rental duration.
        // Example: 5 hours or 3 days.
        duration: {
            type: Number,
            required: true,
            min: 1,             // Duration must be at least 1.
        },

        // Describes the unit used by the duration field.
        durationUnit: {
            type: String,
            enum: ["hours", "days"], // Only hours or days are accepted.
            required: true,
        },

        // --------------------------------------------------
        // PRICING INFORMATION
        // --------------------------------------------------

        // Stores the pricing information calculated for this rental.
        // These values are snapshots, not live product prices.
        pricing: {
            // Price per hour or per day, depending on rentalType.
            rate: {
                type: Number,
                required: true,
                min: 0,         // Price cannot be negative.
            },

            // Rental charge before adding the deposit.
            rentalSubtotal: {
                type: Number,
                required: true,
                min: 0,
            },

            // Security deposit required for this rental.
            deposit: {
                type: Number,
                required: true,
                min: 0,
            },

            // Complete amount calculated for the rental.
            // The controller must calculate this correctly.
            totalAmount: {
                type: Number,
                required: true,
                min: 0,
            },

            // Currency used for the pricing values.
            currency: {
                type: String,
                default: "LKR",
            },
        },

        // --------------------------------------------------
        // RENTER NOTE
        // --------------------------------------------------

        // Optional message provided by the renter.
        // Example: "I need this camera for a photography event."
        renterNote: {
            type: String,
            default: "",
            trim: true,         // Removes unnecessary spaces.
            maxlength: 2000,    // Maximum length is 2,000 characters.
        },

        // --------------------------------------------------
        // RENTAL STATUS
        // --------------------------------------------------

        // Represents the current stage of the rental process.
        status: {
            type: String,

            // Only these statuses are accepted.
            enum: [
                "pending",      // Waiting for the lender's response.
                "accepted",     // Lender accepted the request.
                "confirmed",    // Rental has been confirmed.
                "ongoing",      // Product is currently being rented.
                "returned",     // Product has been returned.
                "completed",    // Rental process is finished.
                "rejected",     // Lender rejected the request.
                "cancelled",    // Rental was cancelled.
                "expired",      // Request or rental expired.
                "disputed",     // A problem or disagreement was reported.
            ],

            // New rental requests start with pending status
            // unless another valid status is explicitly provided.
            default: "pending",

            // Helps queries that search rentals by status.
            index: true,
        },

        // --------------------------------------------------
        // LENDER RESPONSE
        // --------------------------------------------------

        // Stores information about the lender's response.
        lenderResponse: {
            // Optional message from the lender.
            note: {
                type: String,
                default: "",
                maxlength: 2000,
            },

            // Date and time when the lender responded.
            // Null means no response has been recorded yet.
            respondedAt: {
                type: Date,
                default: null,
            },
        },

        // --------------------------------------------------
        // CANCELLATION INFORMATION
        // --------------------------------------------------

        // Stores information when a rental is cancelled.
        cancellation: {
            // The user who cancelled the rental.
            // This can be the renter, lender, or another permitted user,
            // depending on the cancellation rules in the controller.
            cancelledBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                default: null,
            },

            // Explanation for why the rental was cancelled.
            reason: {
                type: String,
                default: "",
                maxlength: 2000,
            },

            // Date and time when cancellation happened.
            // Null means the rental has not been cancelled.
            cancelledAt: {
                type: Date,
                default: null,
            },
        },

        // --------------------------------------------------
        // RENTAL HISTORY
        // --------------------------------------------------

        // An array containing the history entries for this rental.
        // Each entry follows rentalHistorySchema defined above.
        history: {
            type: [rentalHistorySchema],
            default: [],        // A new rental starts with an empty history array.
        },
    },
    {
        // Automatically adds two date fields:
        //
        // createdAt = when the rental document was first created.
        // updatedAt = when the rental document was last updated.
        timestamps: true,
    }
);

// ------------------------------------------------------
// 3. DATABASE INDEXES
// ------------------------------------------------------

// This compound index helps MongoDB search for rentals
// associated with a product and their statuses and date ranges.
//
// It can help the application find rentals that may overlap
// with a new booking request.
//
// IMPORTANT:
// Creating an index does not itself prevent overlapping bookings.
// The controller must still check date ranges and rental statuses.
rentalSchema.index({
    product: 1,     // Ascending order by product ID.
    status: 1,      // Then by rental status.
    startAt: 1,     // Then by rental start date.
    endAt: 1,       // Then by rental end date.
});

// This index helps retrieve a renter's rental history.
// The newest rentals can be found first because createdAt is descending.
rentalSchema.index({
    renter: 1,      // Search by renter ID.
    createdAt: -1,  // Sort newest rentals first.
});

// This index helps retrieve rental requests for a lender.
// The newest requests can be found first.
rentalSchema.index({
    lender: 1,      // Search by lender ID.
    createdAt: -1,  // Sort newest requests first.
});

// ------------------------------------------------------
// 4. CREATE THE RENTAL MODEL
// ------------------------------------------------------

// mongoose.model() creates a model using the rentalSchema.
// The model is the object we use in controllers to work with
// Rental documents in MongoDB.
//
// Example:
// Rental.create(...)
// Rental.find(...)
// Rental.findById(...)
// Rental.findOne(...)
const Rental = mongoose.model("Rental", rentalSchema);

// Export the model so other backend files can import and use it.
export default Rental;